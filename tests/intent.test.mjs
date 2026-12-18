import test from 'node:test';
import assert from 'node:assert/strict';
import {webForbidden,externalRequest,selfContained,workPlan,planHints,planIssues} from '../lib/tasks.mjs';

for(const rule of ['Do not use web search.', 'DON’T SEARCH THE WEB!', "Don't browse online.",'Never use the internet.', 'Without searching the web', 'No live web search', 'Web search is off.', 'Avoid using any online searches.']){
 test('local instruction retained — '+rule,()=>{
  const q=rule+' Calculate this probability. Verify your calculations.';
  assert.equal(webForbidden(q),true);
  assert.equal(externalRequest(q),false);
  assert.ok(selfContained(q,null,'reasoning'));
  assert.ok(externalRequest(q+' Cite the supplied textbook.'));
 });
}
test('positive source requests survive unrelated prohibitions',()=>{
 for(const q of ['Do not guess. Search the web.','No web design. Cite references.', 'Verify this report online.', 'Do not invent sources. Use official documentation.']){
   assert.equal(webForbidden(q),false);assert.ok(externalRequest(q));
 }
});
test('the verifier separates derivations, assignment uncertainty and real test results',()=>{
 const p=workPlan('Task 1. Calculate the probability using two independent methods.\nTask 2. Write a C17 program to count index pairs.\nTask 3. Can causation be established?');
 const t=JSON.parse(planHints(p)).tasks;
 assert.ok(t[0].methods&&!t[0].causal);assert.ok(t[2].causal&&!t[2].methods);assert.match(t[1].program,/inttypes/);
});
test('flag a demonstration that prints expected twice, accept a real call',()=>{
 const p=workPlan('Write a complete C17 program for counting pairs of integers.');
 const draft=val=>'~~~c\nint main(void){ printf("result %lld (expected %lld)", '+val+', expected); }\n~~~';
 assert.match(planIssues(p,draft('expected')).join(),/expected value twice/);
 for(const input of ['count(a,n)','actual','expected2'])assert.deepEqual(planIssues(p,draft(input)),[]);
});
