import test from 'node:test';
import assert from 'node:assert/strict';
import {technicalIssues,correctBoundTable,studyCoverage,studyPlanFor} from '../lib/study.mjs';
import {reviewCandidates,splitBlocks,taskType} from '../lib/verification.mjs';
import {reviewAnswer} from '../api/quality.mjs';

const table=['| Notation | Name | Meaning | Formal Definition |','|---|---|---|---|',
 '| **O(g(n))** | Big-O | **Upper bound** (worst-case) | f(n) ≤ c·g(n) |',
 '| **Ω(g(n))** | Omega | **Lower bound** (best-case) | c·g(n) ≤ f(n) |',
 '| **Θ(g(n))** | Theta | **Tight bound** (average-case) | c₁g(n) ≤ f(n) ≤ c₂g(n) |'].join('\n');
const c=text=>'~~~c\n'+text+'\n~~~';
const lesson=table+'\n'+c('for each element x in dataset:\n if condition(x): count++;')+
 '\n'+c('for (char c : s) { update(c); }')+'\n- **\x60argc\x60**: Argument count (≥ 1).';
const draft=async(answer,opt={})=>reviewAnswer({model:'author',client:{},signal:AbortSignal.abort(),answer,
 prepared:[{role:'user',content:'Explain algorithms in detail.'}],educational:true,...opt});
test('the pasted teaching example exposes three independent error types after normalizing the bound table',async()=>{
 const checked=await draft(lesson);
 assert.ok(checked.normalized);assert.equal(checked.reviewed,false);
 assert.equal(checked.technical.length,3);assert.match(checked.technical.join('\n'),/C\+\+/);
 assert.match(checked.technical.join('\n'),/pseudocode/);assert.match(checked.technical.join('\n'),/argc/);
 assert.doesNotMatch(checked.answer,/-case/);assert.match(checked.answer,/c₁g\(n\) ≤ f\(n\)/);
});
test('automatic table correction is idempotent and leaves quoted, formatted and audit material intact',async()=>{
 const clean=correctBoundTable(table);
 assert.notEqual(clean,table);assert.equal(correctBoundTable(clean),clean);
 for(const text of ['Original table\n'+table,'~~~md\n'+table+'\n~~~','\x60\x60\x60\x60\n'+table+'\n\x60\x60\x60\x60',table.replace('Meaning','Worst case example'),table.replace(/^/gm,'> ')]){
   assert.equal(correctBoundTable(text),text);
 }
 for(const opts of [{type:'audit'},{originalAsk:'Quote this table verbatim'},{validateFormat:()=>[]},{allowTableFix:false}]){
   assert.equal((await draft(table,opts)).answer,table);
 }
});
test('valid C, intentionally invalid examples, C++ and explicitly marked pseudocode stay out of the C checks',()=>{
 for(const text of [c('for (int i=0;i<n;++i) sum += a[i];'),c('puts("for each"); // std::vector<int>'),
   'Invalid example\n'+c('for (char c : s) {}'),'~~~cpp\nfor (char c : s) {}\n~~~',
   '~~~pseudocode\nfor i = 1 to n:\n~~~',c('if (scanf("%19s",name)!=1) return 1;'),
   'If argc >= 1, inspect argv[0].','In hosted C, argc can be zero.','Big-O is an upper bound. A worst-case function can have a lower bound.']){
    assert.deepEqual(technicalIssues(text),[],text);
 }
});
test('C labels, input handling and incomplete snippets are checked without executing anything',()=>{
 for(const text of [c('for i = 0 to n-1:\n sum += A[i];'),c('std::string a;'),c('gets(s);'),c('scanf("%s", s);'),'~~~c\nint main(void) {']){
   assert.ok(technicalIssues(text).length>0,text);
 }
 assert.match(technicalIssues('~~~cpp\nint main(){}\n~~~','Write a C17 program')[0],/C\+\+/);
 assert.equal(splitBlocks('~~~~c\r\n~~~\r\n~~~~').blocks[0].text,'~~~');
});
test('separate coverage checks for pointer arrays, command line arguments and digit reversal',()=>{
 const plan=studyPlanFor([{role:'user',content:'SYLLABUS\nUnit I\nReversing the digits of an integer.\nUnit II\nInitialization of pointer arrays, command line arguments.\nExplain both units.'}]);
 const partial='## Unit I\nDigits are integers.\n## Unit II\nPointers and arrays are useful. Pass arguments by value.';
 assert.equal(studyCoverage(partial,plan).length,3);
 assert.deepEqual(studyCoverage(partial.replace('Digits','Reverse digits')+'\nDiscuss arrays of pointers and argc and argv.',plan),[]);
});
test('small talk, transformations and hard reasoning are routed separately',()=>{
 for(const q of ['Hello!','What is DBMS?','Explain binary search','Translate this: prove a result.','Proofread this C function.'])assert.equal(taskType(q),'',q);
 for(const q of ['Find a counterexample','Solve the 100 prisoners puzzle','Prove the invariant','Calculate the expected value'])assert.equal(taskType(q),'reasoning',q);
 for(const q of ['Write a C function','Debug my app','Implement binary search'])assert.equal(taskType(q),'code',q);
});
test('reviewer preference accounts for authorship, health, provider boundaries and prior participation',()=>{
 const choices={models:['a','b','g','c'],author:'a',google:'g',unhealthy:new Map(),contributors:['b']};
 assert.deepEqual(reviewCandidates(choices),['c','a']);
 assert.deepEqual(reviewCandidates({...choices,crossProvider:true}),['g','a']);
 assert.deepEqual(reviewCandidates({...choices,locked:true}),['a']);
 assert.deepEqual(reviewCandidates({...choices,author:'g'}),['g']);
 assert.deepEqual(reviewCandidates({...choices,unhealthy:new Map([['c',true]])}),['b','a']);
});
test('local failures can be corrected after review outages only with a successful fresh recheck',async()=>{
 for(const ok of [false,true]){
   const calls=[];
   const client={chat:{completions:{create:async({model})=>{
     calls.push(model);
     if(calls.length===1||calls.length===2||(!ok&&calls.length===4))throw Error('unavailable');
     return {choices:[{finish_reason:'stop',message:{content:calls.length===3?c('int x = 0;'):'{"issues":[]}'}}]};
   }}}};
   const got=await draft(c('std::string x;'),{client,signal:new AbortController().signal,reviewers:['peer','author']});
   assert.deepEqual(calls,['peer','author','author','author']);assert.equal(got.repaired,ok);
   assert.equal(got.answer,ok?c('int x = 0;'):c('std::string x;'));
 }
});
test('filtered reviews never trigger a second model or a rewrite',async()=>{
 let calls=0;
 const client={chat:{completions:{create:async()=>{calls++;return {choices:[{finish_reason:'content_filter'}]};}}}};
 const got=await draft(c('std::string x;'),{client,signal:new AbortController().signal,reviewers:['peer','author']});
 assert.equal(calls,1);assert.equal(got.repaired,false);assert.equal(got.reviewed,false);
});
test('generating a Fibonacci sequence is distinguished from returning only an nth term',()=>{
 const plan=studyPlanFor([{role:'user',content:'SYLLABUS\nUnit I\nGenerating of the Fibonacci sequence.\nExplain Unit I in detail.'}]);
 const one='## Unit I\nFibonacci adds the last two terms. This recursive function returns the nth number.\n'+c('int fib(int n){return n<2?n:fib(n-1)+fib(n-2);}');
 assert.match(studyCoverage(one,plan).join(' '),/generate each term/);
 for(const more of ['\nThe sequence starts 0, 1, 1, 2, 3, 5.', '\nOutput each term as you go.', '\n'+c('for(int i=0;i<6;i++)printf("%d ",fib(i));')]){
  assert.deepEqual(studyCoverage(one+more,plan),[]);
 }
});
