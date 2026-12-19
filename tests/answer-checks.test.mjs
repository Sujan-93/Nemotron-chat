import test from 'node:test';
import assert from 'node:assert/strict';
import {arithmeticIssues,draftLeakageIssues,cPortabilityIssues} from '../lib/answer-checks.mjs';
import {workPlan,planIssues} from '../lib/tasks.mjs';

test('arithmetic gate catches false fraction reduction but accepts rounded percentages',()=>{
  assert.match(arithmeticIssues('Probability = 90/219 = 5/14 ≈ 35.714%.')[0],/30\/73/);
  assert.deepEqual(arithmeticIssues('Probability = 90/219 = 30/73 ≈ 41.10%.'),[]);
  assert.deepEqual(arithmeticIssues('54/60 = 90%; 19 + 9 + 5 + 2 + 1 + 1 = 37.'),[]);
  assert.deepEqual(arithmeticIssues('C(5,2)C(4,2) = 60 and drops at 13, 25, 84 = 13 drops.'),[]);
  assert.match(arithmeticIssues('120 + 65 + 34 = 220.')[0],/false/);
});

test('draft leakage and conflicting tight bounds are rejected in strict answers',()=>{
  const issues=draftLeakageIssues('Wait — expected is 11. Let me recount.\nTight complexity is Θ(log n), actually Θ(n).');
  assert.equal(issues.length,2);
  assert.deepEqual(draftLeakageIssues('The tight complexity is Θ(n).'),[]);
});

test('C portability gate catches bare INT32_MIN and always-success test drivers',()=>{
  const bad='```c\n#include <stdint.h>\n#include <stdio.h>\nint main(void){int32_t a[]={-2147483648}; printf("PASS FAIL"); return 0;}\n```';
  assert.equal(cPortabilityIssues(bad).length,2);
  const good='```c\n#include <stdint.h>\n#include <stdlib.h>\nint main(void){int32_t a[]={INT32_MIN}; int ok=1; return ok?EXIT_SUCCESS:EXIT_FAILURE;}\n```';
  assert.deepEqual(cPortabilityIssues(good),[]);
});

test('multipart plan catches the observed egg, probability and format failures',()=>{
  const prompt=[
    'CHALLENGE 1','Two eggs and a 131-floor building. Determine the minimum worst-case drops. The first drop must be divisible by 4. Demonstrate your strategy for T = 43 using the smallest valid optimal first floor.',
    'CHALLENGE 2','Calculate the conditional probability.',
    'CHALLENGE 3','Write a complete ISO C17 program.',
    'FINAL RESPONSE REQUIREMENTS','Exactly five main headings. Maximum 1,800 words, excluding code. No introduction or conclusion.'
  ].join('\n');
  const plan=workPlan(prompt);
  assert.equal(plan.maxWords,1800);
  assert.deepEqual(plan.sections[0].demo,{t:43,smallestFirst:true});
  const answer=[
    '# Challenge 1','Worst case: 14 drops.','## Demonstration for T = 43',
    '| Drop | Floor |','| 1 | 12 |','| 2 | 27 |','| 3 | 39 |','| 4 | 50 |',
    '- Drop 5: floor 40 survives','- floor 41 survives','- floor 42 survives','- floor 43 survives','- floor 44 breaks',
    '# Challenge 2','90/219 = 5/14 ≈ 35.714%. Wait — let me recount.',
    '# Challenge 3','```c','int main(void){return 0;}','```'
  ].join('\n');
  const issues=planIssues(plan,answer).join('\n');
  assert.match(issues,/worst case is 14.*optimum.*16/);
  assert.match(issues,/12, 27, 41, 54, 42, 43, 44/);
  assert.match(issues,/90\/219.*30\/73/);
  assert.match(issues,/visible draft reconsideration/);
  assert.match(issues,/exactly 5 main headings, found 3/);
});
