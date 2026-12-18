import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {planIssues,planHints,workPlan,numberedTasks,wantsCProgram,hasMain,pairCheck,selfContained} from '../lib/tasks.mjs';
import {twoDevicePlan,thresholdProblem,thresholdIssues,probeSequence,replayDrops} from '../lib/threshold.mjs';
import {challenge,deskReply,score} from './compare.mjs';
import {reviewAnswer} from '../api/quality.mjs';

const plan=workPlan(challenge.prompt);
const code=text=>'~~~c\n'+text+'\n~~~';
const program=code('int main(void){return 0;}');
test('one challenge preview, no reported live score and no grading notes sent to the model',async()=>{
 const out=execFileSync(process.execPath,[fileURLToPath(new URL('./compare.mjs',import.meta.url)),'--challenge'],{env:{},encoding:'utf8'});
 assert.equal((out.match(/Check against/g)||[]).length,1);assert.match(out,/Preview only/);
 assert.equal(challenge.criteria.reduce((sum,s)=>sum+Number.parseInt(s,10),0),100);
 assert.equal(score(challenge,'anything'),null);
 let body;
 await deskReply(challenge,{origin:'https://example.test',maximum:true},async(_,options)=>{
   body=JSON.parse(options.body);
   return new Response('data: {"model":"test"}\n\ndata: "example"\n\ndata: [DONE]\n\n');
 });
 assert.equal(body.messages[0].content,challenge.prompt);assert.equal(body.web,false);
 assert.doesNotMatch(JSON.stringify(body),/20 points|50\/123|4,999,950,000/);
});
test('task grouping preserves constraints and data instead of treating subparts as topics',()=>{
 const group=numberedTasks(challenge.prompt);
 assert.equal(group.parts.length,5);assert.match(group.parts[0],/EVERY possible/);
 assert.match(group.parts[2],/100,000 zeros/);assert.doesNotMatch(group.parts[4],/FINAL RESPONSE/);
 assert.equal(selfContained(challenge.prompt,group,'code'),true);
 assert.equal(plan.maxWords,1799);assert.ok(plan.excludeCode&&plan.noIntro);assert.equal(plan.count,5);
 const tasks=JSON.parse(planHints(plan)).tasks;
 assert.deepEqual(tasks.map(t=>t.type),['reasoning','reasoning','code','reasoning','data']);
 assert.deepEqual(tasks[2].arithmetic,{sampleLength:9,sampleTarget:'0',indexPairs:7,allZeroLength:'100000',allZeroPairs:'4999950000'});
 assert.deepEqual(tasks[0].threshold.exampleUsingFirstMax.probes,[13,25,36,46,55,63,70,76,81,85,82,83,84]);
});
test('grouping ignores nested code and quoted questions and declines ambiguous numbering',()=>{
 const q='## Task 1. Review\n~~~~md\nTask 2\n~~~\n~~~~\n> Task 2\n## Task 2. Solve an equation';
 assert.equal(numberedTasks(q.replaceAll('\n','\r\n')).parts.length,2);
 for(const text of ['Part 1\nPart 3','Part 1\nPart 2\nPart 2','~~~\nQuestion 1\nQuestion 2\n~~~','Question 1 only','Challenge 1\nTask 2','> Task 1\n> Task 2'])assert.equal(numberedTasks(text),null);
});
test('explicit external requests take precedence over local calculation cues',()=>{
 for(const suffix of ['Cite sources.','Search the web.','According to the textbook.','Check official documentation.','Use peer-reviewed evidence.']){
   assert.equal(selfContained('Calculate the probability. '+suffix,null,'reasoning'),false);
 }
 assert.equal(selfContained('Verify your calculations. Do not fabricate citations, evidence or test results.',null,'reasoning'),true);
});
test('all 602 trials for the original building identify a unique threshold within budget',()=>{
 const p=twoDevicePlan(85);
 assert.deepEqual(p,{floors:85,drops:13,firstMin:7,firstMax:13,capacity:91,previous:78});
 let trials=0,max=0;
 for(let first=7;first<=13;first++)for(let t=0;t<=85;t++){
   const path=probeSequence(p,t,first),result=replayDrops(85,t,path);
   assert.ok(result.identified);assert.equal(result.low,t);assert.equal(path[0],first);
   max=Math.max(max,path.length);trials++;
 }
 assert.equal(max,13);assert.equal(trials,602);
 assert.equal(probeSequence(p,0).length,2);assert.equal(probeSequence(p,85).length,10);
 assert.equal(probeSequence(p,84).length,13);
 assert.equal(probeSequence(p,84,6),null);assert.equal(probeSequence(p,84,14),null);
});
test('independent minimax DP and all first choices for buildings from 1 through 120 floors',()=>{
 const best=[0];
 for(let n=1;n<=120;n++){
   const costs=Array.from({length:n},(_,j)=>1+Math.max(j,best[n-1-j]));
   best.push(Math.min(...costs));
   const p=twoDevicePlan(n);
   assert.equal(best[n],p.drops);
   for(let first=1;first<=n;first++){
     const optimal=costs[first-1]===best[n];
     assert.equal(first>=p.firstMin&&first<=p.firstMax,optimal);
     if(!optimal)continue;
     for(let t=0;t<=n;t++){
       const sequence=probeSequence(p,t,first);
       assert.ok(sequence.length<=best[n]);
       const outcome=replayDrops(n,t,sequence);
       assert.equal(outcome.low,t);assert.equal(outcome.high,t);
     }
   }
 }
});
test('classic detector varies with the problem and abstains on other rules',()=>{
 assert.equal(thresholdProblem('Optimal drop strategy with two eggs and 100 floors').drops,14);
 assert.equal(thresholdProblem('Two fragile devices, 28 floors. They break above a threshold. Find minimum drops.').drops,7);
 for(const extra of ['expected cost','non-identical','different thresholds','another building of 20 floors','threshold between 1 and 85','random breakage','a first unsafe floor'])assert.equal(thresholdProblem('Find the minimum drops with 2 eggs, 85 floors and '+extra),null,extra);
 for(const n of [0,100001,1.4,-2,Infinity])assert.equal(twoDevicePlan(n),null);
 assert.equal(replayDrops(10,0,[1,2,3]),null);assert.equal(replayDrops(10,1,[11]),null);
});
test('trace verification accepts alternate solutions and checks the actual probes given',()=>{
 const p=twoDevicePlan(85);
 const bad='Example worst case \\(T=84\\) with \\(x=13\\): drops at 13, 25, 36, 46, 55, 63, 70, 76, 81 (9 drops survive), then linear 82, 83, 84 (3 more) = 12 drops.';
 assert.match(thresholdIssues(p,bad)[0],/\[84,85\]/);
 assert.equal(thresholdIssues(p,'Partial '+bad).length,0);
 for(const start of [7,10,13])for(const t of [0,18,53,84,85]){
   const path=probeSequence(p,t,start);
   assert.deepEqual(thresholdIssues(p,'Example T='+t+', drops at '+path.join(', ')+' = '+path.length+' drops.'),[]);
 }
 assert.match(thresholdIssues(p,'Example T=0, drops at 13, 1 = 13 drops.')[0],/lists 2/);
});
test('C program entry point requires a definition, skips strings, comments, prototypes and labelled C++',()=>{
 for(const sample of ['int main(void){ if (1) { return 0; }','int main(void);','void main(){}','// int main(){}','/* int main(){} */','char *s="int main(){}";',"#define ENTRY int main(){}",'int helper(){return 0;}','// x\\\nint main(){}']){
   assert.equal(hasMain(code(sample)),false,sample);
 }
 assert.equal(hasMain('~~~cpp\nint main(){}\n~~~'),false);
 for(const sample of ['int main(void) {return 0;}','int main(int argc, char **argv)\r\n{ return !argc; }','int (main)(){}']){
   assert.ok(hasMain(code(sample)));assert.ok(hasMain(sample));
 }
});
test('function-only, reviews, freestanding code and transformations do not acquire a main requirement',()=>{
 for(const q of ['Write a complete ISO C17 program','Write a program in C','Please provide a C program'])assert.ok(wantsCProgram(q),q);
 for(const q of ['Write a program in C++','Write a freestanding C program','Write a C function','Create a C program without main','Review this prompt: write a C program','Write a Python program','Explain a C program'])assert.equal(wantsCProgram(q),false,q);
});
test('pair checks agree with exhaustive distinct indices on varied inputs and abstain on malformed data',()=>{
 let trials=0;
 for(let n=0;n<8;n++)for(let mask=0;mask<2**n;mask++){
   const values=Array.from({length:n},(_,i)=>mask>>i&1?2:-2);
   for(const t of [-4,-1,0,4]){
     let count=0;
     for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(values[i]+values[j]===t)count++;
     const q='Count index pairs whose sum is the target. A = ['+values+'] target = '+t;
     assert.equal(pairCheck(q).indexPairs,count);trials++;
   }
 }
 assert.equal(trials,1020);
 for(const x of ['1,2,','--1','3 4','0.5','1,,2','12345678901234567']){
   assert.equal(pairCheck('Count index pairs by sum. A=['+x+'] target=1'),null);
 }
});
test('main headings and words ignore fenced code under explicit exclusions',()=>{
 const p=workPlan('Task 1. Solve\nTask 2. Solve\nOUTPUT FORMAT\nExactly two main headings. No introduction. Under 5 words excluding code.');
 const text='## One\nHello\n~~~md\n# Task 42\n'+('word '.repeat(50))+'\n~~~\n## Two\nGoodbye';
 assert.deepEqual(planIssues(p,text),[]);
 assert.match(planIssues(p,text+' again').join(),/at most 4 words/);
 assert.match(planIssues(p,'Hi\n'+text).join(),/introduction/);
 assert.match(planIssues(p,text+'\n## Conclusions').join(),/exactly 2/);
 assert.match(planIssues(p,'# One\n# Two\nGoodbye').join(),/missing answer/);
});
test('a program for the wrong task does not satisfy the requirement',()=>{
 const p=workPlan('Problem 1. Solve\nProblem 2. Write a C17 program\nFINAL RESPONSE REQUIREMENTS\nExactly two main headings.');
 assert.match(planIssues(p,'# 1. A\n'+program+'\n# 2. B\nSee above').join(),/Task 2.*main/);
 assert.match(planIssues(p,'# 2. B\nB\n# 1. A\n'+program).join(),/numbering/);
 assert.deepEqual(planIssues(p,'# 1. A\nB\n# 2. B\n'+program),[]);
});
test('partial repair gets at most one more attempt and cannot bypass a final review',async()=>{
 const q='Task 1. Write a C program\nTask 2. Summarize\nOUTPUT FORMAT\nExactly two main headings.';
 const original='Incomplete',partial='# 1. A\nIncomplete\n# 2. B\nHere',fixed=partial.replace('Incomplete',program);
 for(const [second,final,expect,calls] of [[fixed,[],fixed,4],[fixed,['bad revision'],original,4],[partial,[],original,3],['# New gap',[],original,3]]){
   const results=['{"issues":[]}',partial,second,JSON.stringify({issues:final})],used=[];
   const client={lockedModel:'author',chat:{completions:{create:async p=>{
     used.push(p);return {choices:[{finish_reason:'stop',message:{content:results.shift()}}]};
   }}}};
   const result=await reviewAnswer({model:'author',reviewers:['peer'],plan:workPlan(q),client,answer:original,signal:new AbortController().signal,prepared:[{role:'user',content:q}]});
   assert.equal(result.answer,expect);assert.equal(used.length,calls);assert.ok(used.every(p=>p.model==='author'));
 }
});

test('first-drop multiple is restricted only on the first probe',()=>{
 const plan=thresholdProblem('Two eggs and 90 floors. Find the minimum worst-case drops. The first drop must be divisible by 5.');
 assert.deepEqual(plan,{floors:90,drops:14,previous:88,capacity:101,firstMin:5,firstMax:10,firstStep:5});
 assert.equal(probeSequence(plan,32,8),null);
 assert.equal(thresholdProblem('Find minimum drops with two eggs on 80 floors. Every drop must be a multiple of 4.'),null);
 assert.equal(twoDevicePlan(55,70),null);
});
test('independent minimax and exhaustive threshold replay for first-drop multiples',()=>{
 const minimum=[0];
 for(let n=1;n<=55;n++){
   const costs=Array.from({length:n},(_,i)=>Math.max(i+1,1+minimum[n-i-1]));
   minimum.push(Math.min(...costs));
   for(let step=2;step<=n;step++){
     const p=twoDevicePlan(n,step);
     const best=Math.min(...costs.filter((_,i)=>(i+1)%step===0));
     assert.equal(p.drops,best);
     for(let i=step;i<=n;i+=step){
       const optimal=costs[i-1]===best;
       assert.equal(i>=p.firstMin&&i<=p.firstMax,optimal);
       if(!optimal)continue;
       for(let t=0;t<=n;t++){
         const probes=probeSequence(p,t,i);
         const observed=replayDrops(n,t,probes);
         assert.ok(observed.identified&&observed.low===t&&probes.length<=best);
       }
     }
   }
 }
});
