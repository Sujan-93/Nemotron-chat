// CPU-only routing benchmark. No provider requests, keys or database needed.
import {chooseModel} from '../api/chat.js';
import {syllabus} from './study-fixture.mjs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const scenarios=[
 ['short question','What is a variable?',300],
 ['four units',syllabus+'\nExplain Unit I and II in detail',10],
 ['long text','Explain in detail\n'+'C arrays and pointers. '.repeat(500),3]
];
console.log('CPU-only routing time in ms per call. Median of five batches after a warmup batch.');
for(const [name,content,n] of scenarios){
 const input=[{role:'user',content}],times=[];
 for(let batch=0;batch<6;batch++){
  const before=performance.now();
  for(let i=0;i<n;i++)assert.ok((await chooseModel(null,input)).model);
  if(batch)times.push((performance.now()-before)/n);
 }
 console.log(name+' ('+content.length+' chars, '+n+' calls/batch): '+times.sort((x,y)=>x-y)[2].toFixed(4));
}
