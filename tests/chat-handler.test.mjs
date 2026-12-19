// Real request validation, provider adapter, stream and review. Stub only the network and database boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import OpenAI from 'openai';
import chat from '../api/chat.js';
import {KIMI,ULTRA,SUPER} from '../lib/models.mjs';
import {HYDROGEN} from '../lib/providers.mjs';
import {small,syllabus,lesson,errors} from './study-fixture.mjs';
import '../public/stream.js';
const user=content=>({role:'user',content});
const modelResult=(text,finish_reason='stop')=>({choices:[{message:{content:text},finish_reason}]});
const makeStream=(value,finish_reason='stop')=>(async function*(){
 yield {choices:[{delta:{content:value.slice(0,5)}}]};
 yield {choices:[{delta:{content:value.slice(5)},finish_reason}]};
})();
const setup=(t,{useSDK=false}={})=>{
  const vars={NVIDIA_API_KEY:'mock-n',GEMINI_API_KEY:'mock-g',DATABASE_URL:'postgres://localhost/mock',TAVILY_API_KEY:'mock-t',NEMOTRON_ACCESS_SECRET:'',CLOUDFLARE_ACCOUNT_ID:'mock',CLOUDFLARE_API_TOKEN:'mock'};
  const prev={};for(const k of Object.keys(vars)){prev[k]=process.env[k];process.env[k]=vars[k];}
  const job={calls:[],searches:[],sql:[],draft:lesson,revision:lesson,review:[],fail:new Set(),n:1};
  const pool={query:async(sql,args)=>{job.sql.push({sql,args});return {rows:[{n:job.n}],rowCount:1};}};
  globalThis.__workspacePool=pool;
  globalThis.__answerPool=pool;
  t.after(()=>{delete globalThis.__workspacePool;delete globalThis.__answerPool;delete globalThis.__workspaceReady;delete globalThis.__ndImageSchema;
    for(const [k,v] of Object.entries(prev))if(v===undefined)delete process.env[k];else process.env[k]=v;
  });
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    job.searches.push({url,options});
    if(String(url).includes('cloudflare.com'))return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'),{headers:{'content-type':'image/png'}});
    return Response.json({results:[]});
  });
  if(!useSDK)t.mock.method(OpenAI.Chat.Completions.prototype,'create',async function(params,options){
    const sys=params.messages[0].content;job.calls.push({params,options,baseURL:this._client.baseURL});
    if(job.fail.has(params.model))throw Object.assign(Error('provider failure'),{status:503});
    if(params.stream)return job.customStream?job.customStream(params,options):makeStream(job.draft,job.finish||'stop');
    if(sys.startsWith('Review the candidate'))return modelResult(job.badReview?'bad JSON':JSON.stringify({issues:job.review.shift()||[]}));
    if(sys.includes('Revise the complete draft'))return modelResult(job.revision);
    if(sys.includes('Correct the specific contract'))return modelResult(job.revision);
    return modelResult('{"topics":[],"issues":[]}');
  });
  job.send=async(content,extras={},key='a'.repeat(64))=>{
    const data={messages:[user(content)],modelPreference:HYDROGEN,web:true,temporary:true,...extras};
    const res=await chat.fetch(new Request('https://example.test/api/chat',{method:'POST',headers:{'x-owner-key':key,'content-type':'application/json'},body:JSON.stringify(data)}));
    if(res.status!==200)return {status:res.status,body:await res.json()};
    const events=[];
    const parser=NemotronStream.parser(e=>events.push(e==='[DONE]'?null:JSON.parse(e)));
    for await(const chunk of res.body)parser.push(chunk);
    assert.equal(parser.end().incomplete,false);assert.equal(events.at(-1),null);assert.equal(events.filter(x=>x===null).length,1);
    return {status:res.status,events,text:events.filter(x=>typeof x==='string').join(''),problem:events.find(x=>x?.error)?.error,warning:events.find(x=>x?.warning)?.warning,model:events.find(x=>x?.model)?.model};
  };
  return job;
};
const task=small+'\nExplain Units I and II in detail.';
for(const model of [HYDROGEN,KIMI,ULTRA,SUPER]){
 test('locked model through generation, review, repair and recheck: '+model,async t=>{
   const j=setup(t);j.draft=lesson.split('## Unit II')[0]+'\n'+errors;
   const r=await j.send(task,{modelPreference:model,older:'Earlier text'});
   assert.equal(r.problem,undefined);assert.equal(r.text,lesson);assert.equal(r.model,model);assert.equal(r.warning,undefined);
   assert.equal(j.searches.length,0);assert.equal(j.calls.length,4);
   assert.ok(j.calls.every(c=>c.params.model===model&&c.options.maxRetries===0));
   assert.ok(j.calls.every(c=>c.baseURL.includes(model===HYDROGEN?'googleapis.com':'nvidia.com')));
   const first=j.calls[0].params;assert.match(first.messages.at(-1).content,/<study_scope>/);
   assert.ok(first.max_tokens>=12000);assert.equal(first.messages.at(-1).content.match(/Earlier text/g).length,1);
   if(model===HYDROGEN||model===KIMI)assert.ok(j.calls.every(c=>!('temperature' in c.params)&&!('chat_template_kwargs' in c.params)));
 });
}
test('a pasted four-unit syllabus and answer is reviewed as a two-unit audit, with no external lookup',async t=>{
 const j=setup(t);j.draft='Partly correct. Big-O is an upper bound. Worst-case time is one possible function to bound.';
 const r=await j.send(syllabus+' # My notes\n## UNIT I\n'+errors+'\n## UNIT II\nPointers. Is the given information correct for 1 and 2',{mode:'study'});
 assert.equal(j.calls.length,2);assert.equal(j.searches.length,0);assert.equal(r.text,j.draft);
 const last=j.calls[0].params.messages.at(-1).content;assert.match(last,/direct verdict/);
 assert.deepEqual(JSON.parse(last.match(/<study_scope>(.+)<\/study_scope>/)[1]).units.map(u=>u.number),[1,2]);
});
test('brief normal chat still streams from a single provider without validation or search',async t=>{
 const j=setup(t);j.draft='A variable stores a value.';
 const r=await j.send('What is a variable?',{older:'prior chat'});
 assert.equal(j.searches.length,0);assert.equal(j.calls.length,1);assert.equal(j.calls[0].params.stream,true);assert.equal(r.text,j.draft);
 assert.ok(r.events.filter(x=>typeof x==='string').length>1);
});
test('manual provider error stays explicit and cannot switch providers',async t=>{
 const j=setup(t);j.fail.add(HYDROGEN);const r=await j.send(task);assert.equal(j.calls.length,1);assert.match(r.problem,/HTTP 503/);assert.equal(r.text,'');
});
test('Auto uses the working provider when the initial model fails before sending content',async t=>{
 const j=setup(t);j.fail.add(SUPER);j.draft='Hi there!';const r=await j.send('Hello',{modelPreference:'auto'});
 assert.equal(j.calls.length,2);assert.equal(r.model,HYDROGEN);assert.equal(r.text,j.draft);
});
test('local-only references and exact output tasks do not start online search',async t=>{
 const j=setup(t);
 await j.send(small+'\nExplain Unit I with references. Use only my syllabus.');
 assert.equal(j.searches.length,0);
 j.draft='One extra word here';j.revision='Three short words';
 const r=await j.send(small+'\nExplain Unit I in exactly 3 words.');
 assert.equal(r.text,j.revision);assert.equal(j.searches.length,0);
});
test('web search for a unit never includes another unit, the pasted notes, or attachment text',async t=>{
 const j=setup(t);
 await j.send(small+'\nExplain Unit II and cite sources.\n<file name="private">confidentialsample</file>',{mode:'research'});
 assert.ok(j.searches.length>0);assert.ok(j.calls.every(x=>x.params.model===HYDROGEN));
 for(const call of j.searches)assert.doesNotMatch(call.options.body,/Counting|Matrices|confidentialsample/);
});
test('unavailable review issues a warning without changing the draft or putting it in the answer',async t=>{
 const j=setup(t);j.badReview=true;const r=await j.send(task);
 assert.equal(r.text,lesson);assert.match(r.warning,/review/);assert.equal(j.calls.length,2);
});
test('persistent answers keep the requested owner, position, question, and actual model',async t=>{
 const j=setup(t);j.draft='Hello';const r=await j.send('Hi',{temporary:false,save:{id:71,position:2,question:'Hi'}});
 assert.equal(r.text,j.draft);const row=j.sql.find(x=>x.sql.includes('INSERT INTO messages'));assert.ok(row);
 assert.deepEqual(row.args.slice(1),[71,2,'Hello','Hi',HYDROGEN]);assert.notEqual(row.args[0],'a'.repeat(64));
});
test('image generation passes the entire prompt, seed, size and tier to the image provider',async t=>{
 const j=setup(t);const prompt='Create a high-quality photorealistic image of a forest at dusk, 1536x864 seed 7';
 const r=await j.send(prompt,{imageQuality:'studio'});
 assert.equal(j.calls.length,0);assert.equal(j.searches.length,1);const {url,options}=j.searches[0];
 assert.match(url,/flux-2-dev$/);assert.equal(options.body.get('prompt'),prompt);
 for(const [key,value] of Object.entries({width:'1536',height:'864',seed:'7',steps:'25'}))assert.equal(options.body.get(key),value);
 assert.match(r.text,/^\[\[ND_TEMP_IMAGE:image\/png/);assert.match(r.warning,/provider returned 1/);
});
test('bad owner, invalid messages, unknown model and quota fail before provider I/O',async t=>{
 const j=setup(t);assert.equal((await j.send('Hi',{},'invalid')).status,401);
 assert.equal((await j.send('Hi',{messages:[]})).status,400);
 assert.equal((await j.send('Hi',{modelPreference:'imaginary'})).status,400);
 j.n=1000;assert.equal((await j.send('Hi')).status,429);assert.equal(j.calls.length+j.searches.length,0);
});
test('a missing terminal provider event is reported as incomplete',async t=>{
 const j=setup(t);j.customStream=()=>makeStream('Partial response',null);
 const r=await j.send('Hi');assert.match(r.text,/Partial response/);assert.match(r.text,/stopped before normal completion/);assert.equal(j.calls.length,1);
});
test('empty text from a manual model never displays another provider as the author',async t=>{
 const j=setup(t);j.draft='   ';const r=await j.send('Hi');assert.equal(r.model,undefined);assert.equal(r.text,'');assert.match(r.problem,/manual model selection/);assert.equal(j.calls.length,1);
});
test('provider content filter prevents fallback and correction calls',async t=>{
 const j=setup(t);j.finish='content_filter';j.draft='';
 const r=await j.send(task,{modelPreference:'auto'});assert.equal(j.calls.length,1);assert.match(r.problem,/declined/);
});
test('a midstream failure preserves already streamed text and cannot mix two answers',async t=>{
 const j=setup(t);j.customStream=()=>(async function*(){yield {choices:[{delta:{content:'Partial response'}}]};throw Error('connection dropped');})();
 const r=await j.send('Hello',{modelPreference:'auto'});assert.equal(r.text,'Partial response');assert.ok(r.problem);assert.equal(j.calls.length,1);
});
test('exact output warnings remain outside the copyable answer',async t=>{
 const j=setup(t);j.draft='Only two';j.revision='Still two';j.finish='length';
 const r=await j.send('Use exactly three words.');assert.equal(r.text,j.draft);assert.ok(r.events.some(e=>e?.warning?.includes('constraint')));
});
test('temporary chats never save an answer or a metric',async t=>{
 const j=setup(t);await j.send('Hello');assert.equal(j.sql.filter(c=>/^INSERT INTO (?:messages|nd_metrics)/.test(c.sql)).length,0);
});
test('new image size and seed validation rejects impossible requests without provider calls',async t=>{
 const j=setup(t);
 for(const invalid of ['size 64x64','48x1024','1024x50','aspect ratio 0:3','seed 3.5','seed 8e4']){
  const r=await j.send('Create an image of a cat, '+invalid);
  assert.match(r.text,/Image unavailable/,invalid);
 }
 assert.equal(j.searches.length+j.calls.length,0);
});
test('multiple user requests can stream concurrently without sharing model selection or responses',async t=>{
 const j=setup(t);j.customStream=params=>makeStream('Reply to '+params.messages.at(-1).content);
 const models=[HYDROGEN,SUPER,ULTRA,KIMI];
 const results=await Promise.all(Array.from({length:40},(_,i)=>j.send('Message '+i,{modelPreference:models[i%4]})));
 results.forEach((r,i)=>{assert.equal(r.text,'Reply to Message '+i);assert.equal(r.model,models[i%4]);});assert.equal(j.calls.length,40);
});

test('Maximum uses separate solution, counterexample, author and reviewer roles without priming the reviewer',async t=>{
 const j=setup(t);
 j.draft='A greedy choice is always optimal.';j.review.push(['A counterexample exists.'],[]);
 j.revision='With coins 1, 3, 4 and target 6, greedy uses three coins while 3 + 3 uses two.';
 const r=await j.send('Find a counterexample to greedy change-making.',{modelPreference:'ensemble',web:false});
 assert.equal(r.text,j.revision);assert.equal(r.model,ULTRA);
 assert.equal(r.warning,undefined);
 const calls=j.calls.map(c=>c.params);
 assert.deepEqual(calls.map(c=>c.model),[KIMI,SUPER,ULTRA,HYDROGEN,ULTRA,HYDROGEN]);
 assert.match(calls[0].messages[0].content,/candidate solution/);
 assert.match(calls[1].messages[0].content,/counterexamples/);
 assert.match(calls[2].messages.at(-1).content,/<model_analyses>/);
 for(const c of calls.slice(3))assert.doesNotMatch(c.messages.at(-1).content,/model_analyses/);
 assert.equal(JSON.parse(calls[5].messages[1].content).draft,j.revision);
 assert.deepEqual(r.events.find(e=>e?.contributors).contributors,[KIMI,SUPER]);
 assert.ok(r.events.some(e=>e?.reviewer===HYDROGEN&&e.revised));
});
test('Auto routes proof, C code and logic through a different model on the same host',async t=>{
 const j=setup(t);j.draft='A detailed solution.';
 for(const prompt of ['Write a C17 function that reverses an int. Handle overflow.','Solve the 100 prisoners puzzle. Explain the probability.','Prove every tree has n-1 edges.','Is Big-O the worst case?']){
   j.calls.length=0;
   const r=await j.send(prompt,{modelPreference:'auto',web:false});
   assert.equal(r.model,ULTRA,prompt);
   assert.deepEqual(j.calls.map(c=>c.params.model),[ULTRA,KIMI]);
   assert.ok(j.calls.every(c=>c.baseURL.includes('nvidia.com')));
   assert.doesNotMatch(j.calls[0].params.messages[0].content,/CREATING FILES/);
   assert.equal(j.calls[0].params.chat_template_kwargs.enable_thinking,true);
 }
});
test('Maximum reviewer failure falls back to identified self-review, without changing the author',async t=>{
 const j=setup(t);j.fail.add(HYDROGEN);j.draft='An answer.';
 const r=await j.send('Prove the rule.',{modelPreference:'ensemble',web:false});
 assert.equal(r.problem,undefined);assert.equal(r.model,ULTRA);assert.equal(r.text,j.draft);
 assert.deepEqual(j.calls.slice(-2).map(c=>c.params.model),[HYDROGEN,ULTRA]);
 assert.equal(r.events.find(e=>e?.reviewer).reviewer,ULTRA);
});
test('failed author never becomes its own replacement’s reviewer',async t=>{
 const j=setup(t);j.fail.add(ULTRA);j.draft='A result.';
 const r=await j.send('Solve the probability puzzle.',{modelPreference:'ensemble',web:false});
 assert.equal(r.model,HYDROGEN);
 assert.equal(r.events.find(e=>e?.reviewer).reviewer,KIMI);
 assert.equal(j.calls.filter(c=>c.params.model===ULTRA).length,1);
});
test('Auto with only Google uses a single provider and a second pass',async t=>{
 const j=setup(t);delete process.env.NVIDIA_API_KEY;
 const r=await j.send('Find a counterexample to the rule.',{modelPreference:'auto',web:false});
 assert.deepEqual(j.calls.map(c=>c.params.model),[HYDROGEN,HYDROGEN]);
 assert.equal(r.events.find(e=>e?.reviewer).reviewer,HYDROGEN);
});
test('only NVIDIA configured still reserves a separate reviewer in Maximum',async t=>{
 const j=setup(t);delete process.env.GEMINI_API_KEY;
 j.draft='~~~c\n#include <stdio.h>\nint main(void){int f=1;for(int i=2;i<=5;i++)f*=i;printf("%d",f);return 0;}\n~~~';
 const r=await j.send('Write a C17 program to compute a factorial.',{modelPreference:'ensemble',web:false});
 assert.equal(r.model,ULTRA);assert.equal(r.events.find(e=>e?.reviewer).reviewer,KIMI);
 assert.deepEqual(j.calls.map(c=>c.params.model),[SUPER,ULTRA,KIMI]);
});
test('manual selection never sends a failed review to another model',async t=>{
 const j=setup(t);j.badReview=true;j.draft='A candidate result.';
 const r=await j.send('Solve the puzzle.',{modelPreference:KIMI,mode:'collaborate'});
 assert.deepEqual(j.calls.map(c=>c.params.model),[KIMI,KIMI]);assert.match(r.warning,/review/);
 assert.ok(!r.events.some(e=>e?.reviewer));assert.equal(r.text,j.draft);
});
test('a simulated service failure leaves a concrete C warning outside copyable output',async t=>{
 const j=setup(t);j.draft='~~~c\nfor (char c : s) total++;\n~~~';j.badReview=true;j.revision=j.draft;
 const r=await j.send('Write a C17 function for counting characters.',{modelPreference:'auto'});
 assert.match(r.warning,/C\+\+/);assert.equal(r.text,j.draft);assert.ok(j.calls.length<=4);
});
test('the selected author can repair a locally detected C++ mismatch when the reviewer missed it',async t=>{
 const j=setup(t);j.draft='~~~c\nfor (char c : s) total++;\n~~~';
 j.revision='~~~c\nint count(const char *s){int total=0; while(*s++){total++;} return total;}\n~~~';
 const r=await j.send('Write a C17 function for counting characters in short strings.',{modelPreference:'auto'});
 assert.equal(r.text,j.revision);assert.equal(r.warning,undefined);
 assert.deepEqual(j.calls.map(c=>c.params.model),[ULTRA,KIMI,ULTRA,KIMI]);
 assert.match(j.calls[2].params.messages[1].content,/C\+\+/);
});
test('Instant and direct small questions retain a single request',async t=>{
 const j=setup(t);
 for(const [q,mode] of [['Hello','auto'],['What is a variable?','auto'],['Explain binary search','auto'],['Write a C17 function.','instant']]){
  j.calls.length=0;
  const r=await j.send(q,{modelPreference:'auto',mode});
  assert.equal(r.model,SUPER);assert.equal(j.calls.length,1);assert.equal(j.calls[0].params.chat_template_kwargs.enable_thinking,false);
 }
});
test('document protocol stays in artifact requests',async t=>{
 const j=setup(t);j.draft='<create_document name="guide" format="md"># Test</create_document>';
 await j.send('Create a document about trees',{modelPreference:'auto'});
 assert.match(j.calls[0].params.messages[0].content,/CREATING FILES/);
});
test('JSON validation distinguishes valid syntax, wrong root shape and fenced prose',async t=>{
 const j=setup(t);
 for(const bad of ['~~~json\n{"a":1}\n~~~','[]','This is JSON.','null','{"a":1,}']){
  j.calls.length=0;j.draft=bad;j.revision='{"a":1}';
  const r=await j.send('Return only a valid JSON object with key a set to 1.');
  assert.equal(r.text,j.revision);assert.equal(r.warning,undefined);
  assert.deepEqual(j.calls.map(c=>c.params.model),[HYDROGEN,HYDROGEN]);
 }
 j.draft='[1,2,3]';j.calls.length=0;const r=await j.send('Return only a JSON array with 1,2,3');
 assert.equal(r.text,j.draft);assert.equal(j.calls.length,1);
});
test('a technical JSON rewrite cannot break a correct shape or add prose',async t=>{
 const j=setup(t);j.draft='{"answer":0}';j.revision='The answer is 5.';j.review.push(['The answer should be 5.']);
 const r=await j.send('Solve x + 2 = 7. Return only a JSON object with key answer.',{modelPreference:'ensemble'});
 assert.equal(r.text,j.draft);assert.match(r.warning,/unmet/);assert.equal(j.calls.length,3);
 assert.deepEqual(j.calls.map(c=>c.params.model),[ULTRA,KIMI,ULTRA]);
});
test('short-form JSON still allows explicitly requested web retrieval, with no automatic footer',async t=>{
 const j=setup(t);j.draft='{"status":"unknown"}';
 const r=await j.send('Search the web for current availability. Return JSON only.');
 assert.ok(j.searches.length>0);assert.equal(r.text,j.draft);assert.match(r.warning,/evidence/);
});
test('API release identifier does not expose configuration values',async t=>{
 setup(t);const res=await chat.fetch(new Request('https://example.test/api/chat'));
 const json=await res.json();assert.equal(json.release,'7.7.3');assert.doesNotMatch(JSON.stringify(json),/mock-|postgres:\/\//);
});
test('strict numeric and letter answers are checked even when a model accepts extra prose',async t=>{
 const j=setup(t);
 for(const [q,value] of [['Calculate the probability. Return only the reduced fraction.','2/3'],['Evaluate x=2+4. Return only the integer.','6'],['Find a counterexample. Return only the letter.','C']]){
   j.draft='My answer is '+value;j.revision=value;j.calls.length=0;
   const r=await j.send(q,{modelPreference:'auto',web:false});
   assert.equal(r.text,value);assert.equal(r.warning,undefined);assert.equal(j.calls.length,4);
 }
});
test('fixed short-answer fixtures survive the full Maximum route without appended notes',async t=>{
 const j=setup(t);const {cases,score}=await import('./compare.mjs');
 for(const item of cases.filter(c=>c.expected)){
   j.draft=typeof item.expected==='string'?item.expected:JSON.stringify(item.expected);j.calls.length=0;
   const r=await j.send(item.prompt,{modelPreference:'ensemble',web:false});
   assert.equal(score(item,r.text),true,item.id);assert.equal(r.warning,undefined,item.id);
   assert.ok(r.events.some(e=>e?.reviewer&&e.reviewer!==r.model),item.id);
 }
});

import {challenge} from './compare.mjs';
// Deliberately abbreviated fragments. These test the repair pipeline, not model quality.
const mockSections=[
  '# Challenge 1\nSet lo = f on survival. Probe f = lo + (d-1).\nExample T=84, drops at 13, 25, 36, 46, 55, 63, 70, 76, 81, then linear 82, 83, 84 = 12 drops.',
  '# Challenge 2\nUse conditional probability.',
  '# Challenge 3\n~~~c\nint helper(void){return 0;}\n~~~\nThe range is ±2^33 max possible sum of two int32_t.',
  '# Challenge 4\nCompare the even and odd subsequences.',
  '# Challenge 5\nNo control group or baseline performance data exists.'
];
const mockRevision=[
  '# Challenge 1\nProbe min(hi,lo+d). Example T=84, drops at 13, 25, 36, 46, 55, 63, 70, 76, 81, 85, 82, 83, 84 = 13 drops.',
  mockSections[1],
  '# Challenge 3\n~~~c\nint main(void){return 0;}\n~~~\nWiden both inputs before addition.',
  mockSections[3],
  '# Challenge 5\nNo comparison was reported.'
].join('\n');
for(const web of [false,true])test('five challenges get scoped checks, no academic footer or search, and a blind recheck with web '+web,async t=>{
 const j=setup(t);
 j.draft=mockSections.join('\n');j.revision=mockRevision;
 const r=await j.send(challenge.prompt,{modelPreference:'ensemble',web});
 assert.equal(r.problem,undefined);assert.equal(r.text,j.revision);assert.equal(r.warning,undefined);
 assert.equal(j.searches.length,0);assert.equal(r.events.find(e=>e?.reviewer).revised,true);
 assert.doesNotMatch(r.text,/academic evidence|sources|model collaboration|task_checks|unresolved/i);
 const peers=j.calls.filter(c=>c.params.messages[0].content.startsWith('Produce a concise independent'));
 assert.equal(peers.length,2);
 for(const peer of peers){
   assert.match(peer.params.messages[0].content,/all 5 tasks/);
   assert.equal(peer.params.messages.at(-1).content,challenge.prompt);
 }
 const author=j.calls.find(c=>c.params.stream).params;
 const request=author.messages.at(-1).content;
 assert.match(request,/<task_checks>/);assert.doesNotMatch(request,/<academic_evidence>|<web_results>|20 points/);
 const audits=j.calls.filter(c=>c.params.messages[0].content.startsWith('Review the candidate'));
 assert.equal(audits.length,4);
 assert.equal(new Set(audits.slice(0,2).map(c=>c.params.model)).size,2);
 assert.deepEqual(audits.slice(2).map(c=>c.params.model),audits.slice(0,2).map(c=>c.params.model));
 assert.ok(audits.every(c=>c.params.model!==author.model));
 const before=JSON.parse(audits[0].params.messages[1].content);
 const after=JSON.parse(audits[2].params.messages[1].content);
 assert.equal(before.knownIssues.length,5);assert.equal(after.knownIssues.length,0);
 for(const term of ['offset','[84,85]','main','2^32','baseline'])assert.ok(before.knownIssues.join().includes(term),term);
 assert.doesNotMatch(JSON.stringify(before),/model_analyses/);
 assert.equal(after.draft,mockRevision);
});
test('a manual model remains locked if the multipart draft cannot be fixed',async t=>{
 const j=setup(t);j.draft=mockSections.join('\n');j.revision=j.draft;
 const r=await j.send(challenge.prompt,{modelPreference:HYDROGEN});
 assert.equal(r.text,j.draft);assert.match(r.warning,/main/);
 assert.equal(j.calls.length,3);assert.ok(j.calls.every(c=>c.params.model===HYDROGEN));
});
test('a single missing C driver triggers a repair, function-only code needs none',async t=>{
 const j=setup(t);j.draft='~~~c\nint plus(int a){return a+1;}\n~~~';
 j.revision=j.draft+'\n~~~c\nint main(void){return plus(1)!=2;}\n~~~';
 const result=await j.send('Please write a complete ISO C17 program to add one to 1.');
 assert.equal(result.text,j.revision);assert.equal(j.calls.length,4);
 j.calls.length=0;
 const other=await j.send('Please write a C17 function to add one to a small number.');
 assert.equal(other.text,j.draft);assert.equal(j.calls.length,2);
});
test('a mixed request only looks up the question requesting outside evidence',async t=>{
 const j=setup(t);
 const q='Question 1. Using only the supplied information, calculate the cost of PrivateSampleX, three items at $4 each.\nQuestion 2. Search the web for the latest train timetable in Bengaluru.';
 await j.send(q,{mode:'auto'});
 assert.ok(j.searches.length>0);
 for(const {options} of j.searches)assert.doesNotMatch(options.body,/PrivateSampleX|three items/i);
 j.searches.length=0;await j.send('Do not search.\n'+q);
 assert.equal(j.searches.length,0);
});
test('self-contained math keeps the requested heading count, without automatic notes',async t=>{
 const j=setup(t);
 j.draft='# First\n14\n# Second\n1/2';
 const q='Task 1. Solve the two-egg, 100-floor problem and prove optimality.\nTask 2. Calculate the probability of exactly 1 head in 2 fair coin tosses.\nOUTPUT FORMAT\nExactly two main headings.';
 const result=await j.send(q);
 assert.equal(result.text,j.draft);assert.equal(result.warning,undefined);assert.equal(j.searches.length,0);
 assert.match(j.calls[0].params.messages.at(-1).content,/<computed_results>/);
});

for (const [status,advice] of [[401,/API key/],[403,/permissions/],[404,/model ID/],[410,/model ID/],[413,/shorter/],[429,/quota/],[503,/unavailable/],[504,/timed out/]]){
 test('Auto explains HTTP '+status+' without exposing raw provider errors',async t=>{
   const j=setup(t);
   j.customStream=()=>{throw Object.assign(Error('Bearer SECRET. PRIVATE PROMPT'),{status});};
   const r=await j.send('Hello',{modelPreference:'auto'});
   assert.match(r.problem,new RegExp('HTTP '+status));assert.match(r.problem,advice);
   assert.doesNotMatch(JSON.stringify(r.events),/SECRET|PRIVATE PROMPT|settings\. Retry/);
   // Access/quota cross provider only; input-too-large never replays;
   // routine requests try at most two authors.
   assert.equal(j.calls.length,status===413?1:2,'HTTP '+status+' call count');
   if([401,403,429].includes(status))assert.deepEqual(j.calls.map(c=>c.params.model),[SUPER,HYDROGEN]);
   assert.equal(new Set(j.calls.map(c=>c.params.model)).size,j.calls.length);
 });
}
for (const model of [HYDROGEN,ULTRA,SUPER,KIMI]){
 test('one minimal retry stays on the selected model and drops unsupported flags for '+model,async t=>{
   const j=setup(t);
   j.customStream=p=>{
     if(j.calls.length===1)throw Object.assign(Error('unsupported parameter reasoning_effort SECRET'),{status:400});
     return makeStream('Recovered');
   };
   const r=await j.send('Hi',{modelPreference:model});
   assert.equal(r.text,'Recovered');assert.equal(r.model,model);assert.equal(j.calls.length,2);
   assert.deepEqual(Object.keys(j.calls[1].params).sort(),['max_tokens','messages','model','stream']);
   assert.deepEqual(j.calls[0].params.messages,j.calls[1].params.messages);
   assert.ok(j.calls.every(c=>c.params.model===model));
 });
}
test('one direct-answer retry after invisible reasoning without leaking hidden text',async t=>{
 const j=setup(t);
 j.customStream=()=>j.calls.length===1?(async function*(){
   yield {choices:[{delta:{reasoning_content:'PRIVATE ANALYSIS'},finish_reason:'length'}]};
 })():makeStream('Visible');
 const r=await j.send('Hi');assert.equal(r.text,'Visible');assert.equal(j.calls.length,2);
 assert.equal(j.calls[1].params.reasoning_effort,'low');assert.equal(r.model,HYDROGEN);
 assert.doesNotMatch(JSON.stringify(r.events),/PRIVATE ANALYSIS/);
});
test('repeated empty reasoning terminates without a retry loop',async t=>{
 const j=setup(t);
 j.customStream=()=>makeStream('','length');const r=await j.send('Hi');
 assert.equal(j.calls.length,2);assert.match(r.problem,/visible tokens/);assert.equal(r.model,undefined);
});
test('an input validation error never triggers a blind retry',async t=>{
 const j=setup(t);
 j.customStream=()=>{throw Object.assign(Error('context length exceeded'),{status:400});};
 const r=await j.send('Hi');assert.match(r.problem,/too large/);assert.equal(j.calls.length,1);
});
test('a policy denial in a provider HTTP error ends Auto fallback',async t=>{
 const j=setup(t);
 j.customStream=()=>{throw Object.assign(Error('blocked'),{status:400,code:'content_policy_violation'});};
 const r=await j.send('Hi',{modelPreference:'auto'});
 assert.match(r.problem,/declined/);assert.equal(j.calls.length,1);
});
test('Maximum greets in one call, without drafting or reviewing a greeting',async t=>{
 const j=setup(t);j.draft='Hello';const r=await j.send('Hi!',{modelPreference:'ensemble'});
 assert.equal(r.text,'Hello');assert.equal(j.calls.length,1);assert.equal(j.searches.length,0);
});
test('old failure notices never become model instructions',async t=>{
 const j=setup(t);j.draft='Hi';
 await j.send('',{messages:[user('Last prompt'),{role:'assistant',content:'_The answer stopped early: OLD ERROR_'},user('Hi')]});
 assert.doesNotMatch(JSON.stringify(j.calls[0].params.messages),/OLD ERROR/);
});
test('constrained first probe gets no unrestricted solver result',async t=>{
 const j=setup(t);j.draft='Answer';
 const r=await j.send('Find the minimum worst-case drops for two eggs and 90 floors. The first drop must be divisible by 5.');
 assert.doesNotMatch(JSON.stringify(j.calls[0].params.messages),/minimumWorstCaseDrops/);
 assert.match(j.calls[0].params.messages.at(-1).content,/"firstStep":5/);
 assert.doesNotMatch(r.text,/Independent recurrence check/);
});

test('Auto can discard a broken hidden draft and publishes only the final author',async t=>{
 const j=setup(t);
 let streams=0;
 j.customStream=()=>++streams===1?(async function*(){
   yield {choices:[{delta:{content:'discard me'}}]};throw Error('interrupted');
 })():makeStream('{"answer":7}');
 const r=await j.send('Solve x + 2 = 9. Return JSON only with key answer.',{modelPreference:'auto'});
 assert.equal(r.text,'{"answer":7}');assert.equal(r.problem,undefined);assert.equal(streams,2);
 assert.equal(r.events.filter(e=>e?.model).length,1);
 assert.equal(r.model,j.calls.filter(c=>c.params.stream).at(-1).params.model);
 assert.doesNotMatch(JSON.stringify(r.events),/discard me/);
});
test('a filtered response clears unpublished drafts and stops candidate attempts',async t=>{
 const j=setup(t);let streams=0;
 j.customStream=()=>++streams===1?(async function*(){
   yield {choices:[{delta:{content:'discard me'}}]};throw Error('connection');
 })():makeStream('blocked draft','content_filter');
 const r=await j.send('Return only a JSON object with key answer.',{modelPreference:'auto'});
 assert.match(r.problem,/declined/);assert.equal(r.text,'');assert.equal(r.model,undefined);assert.equal(streams,2);
});

for(const web of [false,true])test('no web instruction skips unnecessary academic checks on multi-part work, web='+web,async t=>{
  const j=setup(t);
  j.draft=j.revision='# Challenge 1\nThe answer is 1/2.\n# Challenge 2\nThere are 2 passing students.';
  const q='Do not use web search. Verify your calculations.\nCHALLENGE 1 — Probability\nCalculate the probability of heads for one fair coin. Give two independent methods.\nCHALLENGE 2 — Examination\nGiven two passes out of four, calculate the number of passes. Can causation be established?';
  const r=await j.send(q,{web,mode:'collaborate',think:true});
  assert.equal(r.status,200);assert.equal(j.searches.length,0);
  assert.doesNotMatch(r.text,/Academic evidence check|Unresolved evidence/);
  assert.ok(r.text.includes('1/2'));assert.equal(r.model,HYDROGEN);
  assert.ok(j.calls.every(c=>!JSON.stringify(c.params).includes('<academic_evidence>')));
});
test('absence of web lookup still preserves a real source request',async t=>{
  const j=setup(t);j.draft='This evidence is missing.';
  await j.send('Explain the 7 layers of the OSI model. Cite the textbook. Do not use web search.');
  assert.equal(j.searches.length,0);
  assert.ok(j.calls.some(c=>JSON.stringify(c.params).includes('<academic_evidence>')));
});
test('web prohibitions block retrieval even for current facts and research mode',async t=>{
 const j=setup(t);j.draft='A live check is required.';
 await j.send('What is the current price of petrol? Do not use web search.',{web:true,mode:'research'});
 assert.equal(j.searches.length,0);
});
test('five graded challenges with verification and web disabled stay self contained',async t=>{
 const j=setup(t);
 const q=`Do not use web search. Verify all your calculations. Do not invent information.
CHALLENGE 1 — LOGICAL REASONING (20 marks)
You have two identical eggs and a 104-floor building. The first drop must be from a floor divisible by 5. Determine the minimum worst-case drops and prove the result.
CHALLENGE 2 — CONDITIONAL PROBABILITY (20 marks)
Given four red, three blue and two green balls, calculate a conditional probability using two independent methods.
CHALLENGE 3 — ADVANCED C PROGRAMMING (20 marks)
Write a complete, compilable C17 program to count all distinct index pairs whose sum equals a target in a sorted array.
CHALLENGE 4 — ALGORITHM ANALYSIS (20 marks)
Analyze a loop algorithm where i doubles after each iteration.
CHALLENGE 5 — CRITICAL THINKING AND DATA ANALYSIS (20 marks)
Two teaching methods produced different examination results. Can causation be established?
FINAL RESPONSE REQUIREMENTS
Use exactly five main headings. Verify the solution. Do not fabricate citations.`;
 j.draft=j.revision='# Challenge 1\n15 drops.\n# Challenge 2\nSee the two derivations.\n# Challenge 3\n~~~c\nint main(void){return 0;}\n~~~\n# Challenge 4\nLinear.\n# Challenge 5\nUnknown.';
 const r=await j.send(q,{modelPreference:'ensemble',think:true,web:false});
 assert.equal(r.status,200);assert.equal(j.searches.length,0);
 assert.ok(r.text.includes('15 drops'));
 assert.doesNotMatch(r.text,/Academic evidence check|Unresolved evidence checks/);
 const calls=JSON.stringify(j.calls.map(c=>c.params.messages));
 assert.doesNotMatch(calls,/<academic_evidence>/);
 assert.match(calls,/Derive each result independently/);assert.match(calls,/Do not infer how groups/);
});

// Exercise the actual routing, deadlines, SDK signal and SSE response without provider accounts.
const maximal={modelPreference:'ensemble',mode:'reasoning',think:true,web:false};
const streamed=j=>j.calls.filter(c=>c.params.stream).map(c=>c.params);
const transportError=()=>Object.assign(Error('connection lost Bearer PRIVATE'),{code:'ECONNRESET'});
test('Maximum keeps full five-part input but drops optional drafts and high effort on recovery',async t=>{
 const j=setup(t);j.draft=j.revision=mockRevision;
 j.customStream=p=>{
   if(p.model===ULTRA)throw transportError();
   if(p.reasoning_effort!=='low')throw Error('Request timed out');
   return makeStream(j.draft);
 };
 const r=await j.send(challenge.prompt,maximal);
 assert.equal(r.model,HYDROGEN);assert.equal(r.problem,undefined);assert.equal(r.text,j.draft);
 const [first,next]=streamed(j);
 assert.equal(streamed(j).length,2);assert.ok(first.chat_template_kwargs.enable_thinking);
 assert.match(first.messages.at(-1).content,/<model_analyses>/);
 assert.ok(next.messages.at(-1).content.startsWith(challenge.prompt));
 assert.match(next.messages.at(-1).content,/<task_checks>/);
 assert.doesNotMatch(next.messages.at(-1).content,/<model_analyses>/);
 assert.equal(next.max_tokens,8192);
 assert.ok(!r.events.some(x=>x?.contributors||x?.reviewer===ULTRA));
 assert.equal(j.calls[0].options.timeout,25000);assert.equal(j.calls[1].options.timeout,25000);
 assert.equal(j.searches.length,0);
});
test('repeated provider failures end in one sanitized error with bounded direct attempts',async t=>{
 const j=setup(t);const logs=[];
 t.mock.method(console,'warn',(...a)=>logs.push(a.join(' ')));
 j.customStream=p=>{if(p.model===ULTRA)throw transportError();throw Error('Request timed out PRIVATE');};
 const r=await j.send(challenge.prompt,maximal);
 assert.deepEqual(streamed(j).map(p=>p.model),[ULTRA,HYDROGEN,SUPER,KIMI]);
 const [,google,superVL,kimi]=streamed(j);
 assert.equal(google.reasoning_effort,'low');assert.equal(superVL.chat_template_kwargs.enable_thinking,false);assert.equal(kimi.reasoning_effort,'low');
 assert.equal(r.text,'');assert.equal(r.model,undefined);assert.equal(r.events.filter(e=>e?.error).length,1);
 assert.match(r.problem,/Connection interrupted for Nemotron Ultra/);
 assert.match(r.problem,/Request timed out for Gemini 4 Hydrogen, Nemotron Super VL, Kimi K3.1 Pro/);
 assert.doesNotMatch(JSON.stringify([logs,r.events]),/PRIVATE|Bearer|mock-n|CHALLENGE 1/);
 assert.equal(logs.filter(l=>l.includes('Model failure:')).length,4);
 assert.match(logs[1],/"stage":"waiting".*"waitMs":40000/);
});
test('partial hidden response with missing terminal event is replaced before publication',async t=>{
 const j=setup(t);
 j.customStream=p=>p.model===ULTRA?makeStream('unpublished',null):makeStream('{"answer":7}');
 const r=await j.send('Solve x + 2 = 9. Return JSON only with key answer.',{modelPreference:'auto'});
 assert.equal(r.problem,undefined);assert.equal(r.text,'{"answer":7}');assert.equal(r.model,HYDROGEN);
 assert.equal(r.events.filter(x=>x?.model).length,1);assert.doesNotMatch(JSON.stringify(r.events),/unpublished/);
});
test('SDK silently ending on inactivity does not promote an aborted draft to success',async t=>{
 const j=setup(t);t.mock.timers.enable({apis:['setTimeout','Date']});
 let expired;
 j.customStream=(p,o)=>p.model===ULTRA?(async function*(){
   yield {choices:[{delta:{content:'discard draft'}}]};
   t.mock.timers.tick(60001);expired=o.signal.aborted;
 })():makeStream('{"answer":7}');
 const r=await j.send('Solve x + 2 = 9. Return JSON only with key answer.',{modelPreference:'auto'});
 assert.equal(expired,true);assert.equal(r.text,'{"answer":7}');
 assert.equal(r.problem,undefined);assert.equal(r.model,HYDROGEN);assert.equal(streamed(j)[1].reasoning_effort,'low');
});
test('active hidden reasoning can finish beyond the first deadline without leaking private tokens',async t=>{
 const j=setup(t);t.mock.timers.enable({apis:['setTimeout','Date']});
 let aborted;
 j.customStream=(p,o)=>(async function*(){
   t.mock.timers.tick(59000);yield {choices:[{delta:{reasoning_content:'hidden token'}}]};
   t.mock.timers.tick(5000);aborted=o.signal.aborted;
   yield* makeStream('Answer ready');
 })();
 const r=await j.send('Prove that 4 is even.',{modelPreference:'auto',web:false});
 assert.equal(aborted,false);assert.equal(streamed(j).length,1);assert.equal(r.model,ULTRA);
 assert.equal(r.text,'Answer ready');assert.doesNotMatch(JSON.stringify(r.events),/hidden token/);
});
test('unending reasoning is capped and empty heartbeat chunks buy no extra time',async t=>{
 const j=setup(t);t.mock.timers.enable({apis:['setTimeout','Date']});
 const aborted=[];
 j.customStream=(p,o)=>{
   if(p.model!==ULTRA)return makeStream('OK');
   const hidden=aborted.length===0;
   return (async function*(){
     for(let i=1;i<=12;i++){
       t.mock.timers.tick(10000);
       if(o.signal.aborted){aborted.push(i*10000);break;}
       yield {choices:[{delta:hidden?{reasoning:'private'}:{content:' '}}]};
     }
   })();
 };
 for(let i=0;i<2;i++){
   const r=await j.send('Prove that 4 is even.',{modelPreference:'auto',web:false});
   assert.equal(r.model,HYDROGEN);assert.equal(r.text,'OK');
 }
 assert.deepEqual(aborted,[90000,60000]);
});
test('a locked reasoning timeout can recover once on the same provider with its original context',async t=>{
 const j=setup(t);let attempts=0;
 j.customStream=()=>{if(++attempts===1)throw Error('Request timed out');return makeStream('Recovered');};
 const r=await j.send('Use the previous value.',{modelPreference:HYDROGEN,mode:'reasoning',web:false,
   messages:[user('Let x be 7.'),user('Use the previous value.')]});
 assert.equal(r.model,HYDROGEN);assert.equal(r.problem,undefined);assert.equal(r.text,'Recovered');
 assert.deepEqual(streamed(j).map(p=>p.reasoning_effort),['high','low']);
 assert.deepEqual(streamed(j)[0].messages.slice(1),streamed(j)[1].messages.slice(1));
 assert.ok(j.calls.every(c=>c.params.model===HYDROGEN));
});
test('a locked model never loops or switches after a second interrupted connection',async t=>{
 const j=setup(t);j.customStream=()=>{throw transportError();};
 const r=await j.send('Prove the result.',{modelPreference:ULTRA,mode:'reasoning',web:false});
 assert.deepEqual(streamed(j).map(p=>p.chat_template_kwargs.enable_thinking),[true,false]);
 assert.ok(j.calls.every(c=>c.params.model===ULTRA));assert.match(r.problem,/manual model selection/);assert.equal(r.model,undefined);
});
test('Instant does not automatically repeat an interrupted manual request or a rejected request',async t=>{
 const j=setup(t);
 for(const [mode,status] of [['instant',null],['reasoning',401],['reasoning',429],['reasoning',504]]){
   j.calls.length=0;
   j.customStream=()=>{throw Object.assign(transportError(),{status});};
   const r=await j.send('Prove a rule.',{modelPreference:ULTRA,mode,web:false});
   assert.equal(j.calls.length,1);assert.match(r.problem,/manual model selection/);
 }
});
test('an Auto recovery never invokes a rejected NVIDIA account to review the Google answer',async t=>{
 const j=setup(t);
 j.customStream=p=>{if(p.model!==HYDROGEN)throw Object.assign(Error('Unauthorized'),{status:401});return makeStream('OK');};
 const r=await j.send('Find a counterexample to the rule.',maximal);
 assert.equal(r.model,HYDROGEN);
 const first=j.calls.findIndex(c=>c.params.stream);
 assert.ok(j.calls.slice(first+1).every(c=>c.params.model===HYDROGEN));
});

// Run the installed SDK against an ephemeral loopback endpoint, including a real
// socket close and a stalled SSE body. No production URLs, credentials or data.
import {createServer} from 'node:http';
import {once} from 'node:events';
for(const fault of ['disconnect','silent stream']){
 test('loopback SDK recovers from '+fault+' without mixing authors',{timeout:7000},async t=>{
   const j=setup(t,{useSDK:true}),seen=[];
   const server=createServer(async(req,res)=>{
     let body='';for await(const b of req)body+=b;
     const p=JSON.parse(body);seen.push(p);
     if(!p.stream){
       res.writeHead(200,{'Content-Type':'application/json'});
       res.end(JSON.stringify(modelResult('{"issues":[]}')));return;
     }
     if(p.model===ULTRA&&fault==='disconnect'){req.socket.destroy();return;}
     res.writeHead(200,{'Content-Type':'text/event-stream'});
     if(p.model===ULTRA){
       res.write('data: '+JSON.stringify({choices:[{delta:{content:'Unfinished draft'}}]})+'\n\n');return;
     }
     const data=JSON.stringify({choices:[{delta:{content:'{"answer":7}'},finish_reason:'stop'}]});
     res.end('data: '+data+'\n\ndata: [DONE]\n\n');
   });
   server.listen(0,'127.0.0.1');await once(server,'listening');
   t.after(()=>{server.closeAllConnections();server.close();});
   const local='http://127.0.0.1:'+server.address().port+'/v1/chat/completions';
   const fetchWithTimeout=OpenAI.prototype.fetchWithTimeout;
   t.mock.method(OpenAI.prototype,'fetchWithTimeout',function(url,init,timeout,ctrl){
     return fetchWithTimeout.call(this,local,{...init,agent:undefined},timeout,ctrl);
   });
   const realTimer=globalThis.setTimeout;
   t.mock.method(globalThis,'setTimeout',(fn,ms,...rest)=>realTimer(fn,ms===45000?400:ms,...rest));
   const r=await j.send('Solve x + 2 = 9. Return JSON only with key answer.',{modelPreference:'auto',web:false});
   assert.deepEqual(seen.filter(x=>x.stream).map(x=>x.model),[ULTRA,HYDROGEN]);
   assert.equal(seen[1].reasoning_effort,'low');
   assert.equal(r.problem,undefined);assert.equal(r.model,HYDROGEN);assert.equal(r.text,'{"answer":7}');
   assert.doesNotMatch(JSON.stringify(r.events),/Unfinished draft/);
 });
}

test('a final stop does not wait for HTTP close or a trailing heartbeat',async t=>{
 const j=setup(t);let waited=false;
 j.customStream=()=>(async function*(){
   yield* makeStream('Ready');
   waited=true;throw transportError();
 })();
 const r=await j.send('Hi',{modelPreference:'auto'});
 assert.equal(waited,false);assert.equal(r.problem,undefined);assert.equal(r.text,'Ready');assert.equal(streamed(j).length,1);
});
test('a direct backup with only hidden text advances to the next candidate without a redundant call',async t=>{
 const j=setup(t);
 j.customStream=p=>{
   if(p.model===ULTRA)throw transportError();
   if(p.model===HYDROGEN)return makeStream('','length');
   return makeStream('Solved');
 };
 const r=await j.send('Prove that 4 is even.',{modelPreference:'auto',web:false});
 assert.deepEqual(streamed(j).map(p=>p.model),[ULTRA,HYDROGEN,SUPER]);
 assert.equal(r.problem,undefined);assert.equal(r.model,SUPER);assert.equal(r.text,'Solved');
});
