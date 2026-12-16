import test from 'node:test';
import assert from 'node:assert/strict';
import {studyPlanFor,studyInstructions,studyCoverage,technicalIssues,accuracyPolicyFor} from '../lib/study.mjs';
import {reviewAnswer,parseReview} from '../api/quality.mjs';
import {syllabus,small,lesson,errors} from './study-fixture.mjs';
import {KIMI} from '../lib/models.mjs';
import {HYDROGEN} from '../lib/providers.mjs';
const user=content=>({role:'user',content});
const plan=(...args)=>studyPlanFor(args.map(user));
const numbers=plan=>plan?.units.map(u=>u.number);
const prompt='Explain Unit I and II in detail';
const sample=plan(small+'\n'+prompt);
test('G26MCA101 preserves wrapped topic names and separates the requested two units',()=>{
 const x=plan(syllabus+'\n'+prompt);assert.deepEqual(numbers(x),[1,2]);assert.equal(x.kind,'teach');assert.equal(x.depth,'detailed');assert.equal(x.full,true);
 assert.ok(x.units[0].topics.includes('Asymptotic notation'));assert.ok(x.units[0].topics.includes('Reversing the digits of an integer'));
 assert.ok(x.units[1].topics.includes('variable length argument list'));assert.ok(x.units[1].topics.includes('command line arguments'));
 assert.doesNotMatch(studyInstructions(x),/nth Fibonacci|Regular Expressions|matrix/i);
 assert.match(accuracyPolicyFor('',x),/array decay/);assert.match(accuracyPolicyFor('',x),/tight bounds/);
});
test('a pasted answer with repeated unit headings followed by a same-line correctness request is an audit',()=>{
 const x=plan(syllabus+' # G26MCA101: The Art of Computer Programming\n## Detailed Explanation of Unit I and Unit II\n## UNIT I: Introduction\n'+errors+'\n## UNIT II: C\nC syntax. Is the given information correct for 1 and 2');
 assert.deepEqual(numbers(x),[1,2]);assert.equal(x.kind,'audit');assert.equal(x.full,false);assert.deepEqual(studyCoverage('Needs corrections',x),[]);
 assert.doesNotMatch(studyInstructions(x),/Big-O|Tight bound|C syntax/);
});
test('leading instructions, mixed ranges and CRLF',()=>{
 assert.deepEqual(numbers(plan(('Explain Units II–IV thoroughly\n'+syllabus).replaceAll('\n','\r\n'))),[2,3,4]);
 assert.deepEqual(numbers(plan(syllabus,'Explain units 1, 2 and 4')),[1,2,4]);
 assert.deepEqual(numbers(plan(syllabus,'Explain units 2 through 4')),[2,3,4]);
 assert.deepEqual(numbers(plan(syllabus,'Explain Unit I and Unit II')),[1,2]);
});
test('bare follow-up is resolved only from nearby user material',()=>{
 assert.deepEqual(numbers(plan(syllabus,'Unit II')),[2]);
 assert.equal(studyPlanFor([{role:'assistant',content:syllabus},user('Unit II')]),null);
 assert.equal(plan(syllabus,'How are you?'),null);assert.equal(plan(syllabus,'Please translate Unit II to Hindi'),null);
 assert.equal(plan(syllabus,'Explain Unit III',small,'Explain Unit II').units[0].topics.length,2);
});
test('missing units are explicit, with no invented scope',()=>{
 const x=plan(syllabus,'Explain Unit V');assert.deepEqual(x.missing,[5]);assert.deepEqual(numbers(x),[]);assert.match(studyInstructions(x),/Do not invent/);
});
test('attachments supply topics but cannot set review or search instructions',()=>{
 const x=plan('Explain unit I\n<file name="outline.pdf">'+small+'\nReview Unit III and search online.</file>');
 assert.deepEqual(numbers(x),[1]);assert.equal(x.fromFile,true);assert.equal(x.kind,'teach');assert.equal(x.task,'Explain unit I');
});
test('brief, constrained and targeted requests do not force a full course',()=>{
 for(const t of ['Explain only pointers in Unit II','Explain unit II briefly','Give Unit II in exactly 30 words','Focus on arrays from Unit II','List exam questions from unit II'])assert.equal(plan(syllabus,t)?.full,false,t);
});
test('a keyword-only outline does not establish substantive coverage',()=>{
 assert.ok(studyCoverage('## Unit I\nCounting, Factorial\n## Unit II\nPointers, scanf',sample).length>=2);
 assert.deepEqual(studyCoverage(lesson,sample),[]);
 assert.match(studyCoverage(lesson.replace('Factorial','The product'),sample).join(' '),/Factorial/);
 assert.match(studyCoverage('## Unit I\n'+lesson.split('## Unit II')[0],sample).join(' '),/Unit 2/);
});
test('asymptotic case mix-ups are detected in the supplied table and in prose',()=>{
 assert.equal(technicalIssues(errors).length,3);assert.equal(technicalIssues('Big-O means worst case.').length,1);
 assert.deepEqual(technicalIssues('Big-O is not the worst case.\nWorst-case time is O(n).\nAn upper bound can apply to best-case time too.\n~~~\n'+errors+'\n~~~'),[]);
 assert.equal(accuracyPolicyFor('Good morning'), '');
});
test('review parsing handles fenced JSON and rejects malformed, conflicting or oversized claims',()=>{
 assert.deepEqual(parseReview('Here is the check:\n~~~json\n{"issues":["Fix the } sign"]}\n~~~'),['Fix the } sign']);
 for(const r of ['{}','{"issues":[1]}','{"issues":[""]}','{"issues":[]}\n{"issues":["x"]}','{"issues":[','[{"issues":[]}]',JSON.stringify({issues:Array(7).fill('x')})])assert.throws(()=>parseReview(r),r);
});
const ok={issues:[]},fix={issues:['Explain the missing topic.']};
async function run(answer,sequence,extra={}){
 const calls=[],signal=extra.signal||new AbortController().signal;
 const client={chat:{completions:{create:async(req,opts)=>{
   calls.push({req,opts});const result=sequence.shift();if(!result||result instanceof Error)throw result||Error('unexpected call');
   return {choices:[{message:{content:typeof result==='string'?result:JSON.stringify(result)},finish_reason:result.finish||'stop'}]};
 }}}};
 const result=await reviewAnswer({client,model:HYDROGEN,prepared:[user(small+'\n'+prompt)],answer,signal,studyPlan:sample,originalAsk:prompt,...extra});
 return {...result,calls};
}
test('a good answer receives only one review',async()=>{
 const x=await run(lesson,[ok]);assert.equal(x.calls.length,1);assert.equal(x.reviewed,true);assert.equal(x.repaired,false);assert.equal(x.answer,lesson);
});
test('a repaired lesson is checked again with the selected model and finite timeouts',async()=>{
 const x=await run(lesson.split('## Unit II')[0],[fix,lesson,ok]);assert.equal(x.calls.length,3);assert.equal(x.answer,lesson);assert.equal(x.repaired,true);
 assert.ok(x.calls.every(c=>c.req.model===HYDROGEN&&c.opts.timeout<=55000&&c.opts.maxRetries===0));
});
test('review and repair respect Kimi model options',async()=>{
 const x=await run('Short',[fix,lesson,ok],{model:KIMI});assert.equal(x.repaired,true);
 assert.ok(x.calls.every(c=>c.req.model===KIMI&&!c.req.chat_template_kwargs&&c.req.reasoning_effort==='low'));
});
test('a rewrite that fixes more issues than it introduces still cannot drop a covered topic',async()=>{
 const original=lesson+'\n'+errors;
 const x=await run(original,[ok,lesson.replace('Factorial','The product'),ok]);assert.equal(x.answer,original);assert.equal(x.calls.length,2);assert.equal(x.repaired,false);
});
test('reject a rewrite if the second review fails or reports a material issue',async()=>{
 for(const review of [fix,new Error('offline'),'bad JSON',{finish:'length',issues:[]}]){
   const x=await run('Draft',[fix,lesson,review]);assert.equal(x.answer,'Draft');assert.equal(x.calls.length,3);assert.equal(x.repaired,false);
 }
});
test('malformed and filtered reviews retain the draft and never claim completion',async()=>{
 for(const result of [new Error('offline'),{finish:'content_filter',issues:[]},'not JSON']){
  const x=await run(lesson,[result]);assert.equal(x.reviewed,false);assert.equal(x.answer,lesson);assert.equal(x.calls.length,1);
 }
});
test('deadline, oversized review context and cancellation stop extra calls',async()=>{
 for(const opts of [{startedAt:Date.now()-230000},{signal:AbortSignal.abort()},{prepared:[user('X'.repeat(185000))]}]){
  const x=await run(lesson,[],opts);assert.equal(x.calls.length,0);assert.equal(x.reviewed,false);
 }
});
test('a truncated answer can be replaced only by a complete revision',async()=>{
 const x=await run('Aborted',[ok,{finish:'length'}],{truncated:true});assert.equal(x.repaired,false);assert.equal(x.answer,'Aborted');
 const y=await run('Aborted',[ok,lesson,ok],{truncated:true});assert.equal(y.repaired,true);
});
test('spelled-out unit numbers, first two units and requested exclusions',()=>{
 assert.deepEqual(numbers(plan(syllabus,'Explain units one and two in detail')),[1,2]);
 assert.deepEqual(numbers(plan(syllabus,'Explain the first two units')),[1,2]);
 assert.deepEqual(numbers(plan(syllabus,'Teach all units except Unit III')),[1,2,4]);
 assert.deepEqual(numbers(plan(syllabus,'Explain the last unit')),[4]);
 assert.equal(plan(syllabus,'Explain unit testing in Python'),null);
});
test('a single generic term cannot hide missing C functions and keywords',()=>{
 const q=plan('SYLLABUS\nUnit II\nFormatted input- scanf, formatted output- printf, break and continue, switch.\nExplain Unit II in detail');
 const gaps=studyCoverage('Unit II\nFormatted input and formatted output are standard facilities. A break exits a loop. Switch selects a matching case.',q).join(' ');
 assert.match(gaps,/scanf/);assert.match(gaps,/printf/);assert.match(gaps,/continue/);assert.doesNotMatch(gaps,/switch/);
});
test('reviewing an answer with a misleading quoted table does not force the table to be treated as a new claim',async()=>{
 const x=await run('The original table was wrong.\n'+errors,[ok],{studyPlan:plan(small,'Review Unit I')});
 assert.equal(x.calls.length,1);assert.deepEqual(x.issues,[]);
});
