import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cases,compare,score,deskReply,sonnetReply,deployment} from './compare.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const item=id=>cases.find(c=>c.id===id);
const settings={origin:'https://desk.example.test',key:'fake-api',secret:'fake-gate',workspace:'ws-fake',maximum:true};
test('comparison prompts have unique IDs and explicit manual criteria',()=>{
 assert.equal(new Set(cases.map(c=>c.id)).size,12);
 assert.equal(cases.filter(c=>c.expected).length,8);
 assert.ok(cases.filter(c=>c.criteria).every(c=>c.criteria.length===5));
 assert.equal(score(item('code'),'prose'),null);
});
test('reference calculations for conversions, recurrence, probability, paths, logic and C trace',()=>{
 assert.equal(score(item('conversion'),Number.parseInt('2D7',16).toString(2)),true);
 const cost=n=>n===1?3:2*cost(n/2)+n;
 assert.equal(score(item('recurrence'),String(cost(64))),true);
 let total=0,hits=0;
 for(let a=0;a<9;a++)for(let b=a+1;b<9;b++)for(let c=b+1;c<9;c++){
   total++;if([a,b,c].filter(n=>n<5).length===2)hits++;
 }
 assert.equal(hits/total,10/21);assert.equal(score(item('probability'),'10/21'),true);
 const d={A:0,B:Infinity,C:Infinity,D:Infinity,E:Infinity};
 for(let i=0;i<4;i++)for(const [edge,w] of Object.entries({AB:8,AC:3,CB:2,BD:2,CD:9,BE:8,DE:4})){
   d[edge[1]]=Math.min(d[edge[1]],d[edge[0]]+w);
 }
 assert.equal(score(item('path'),String(d.E)),true);
 const a=[2,5,9,12];let p=1;const x=a[p++];a[p]-=x;
 assert.equal(score(item('ctrace'),String(a[p]+a[p-1])),true);
 const solutions=['A','B','C'].filter(truth=>{
   const [a,b,c]=['A','B','C'].map(l=>l===truth);return a===!b&&b===(!a&&!c)&&c===a;
 });
 assert.equal(solutions.length,1);assert.equal(score(item('logic'),solutions[0]),true);
});
test('scorer rejects extra prose, invalid JSON and different values, accepts object key order',()=>{
 assert.equal(score(item('path'),'11.'),false);assert.equal(score(item('path'),' 11\n'),true);
 assert.equal(score(item('aggregate'),'{"sum":17,"count":2}'),true);
 assert.equal(score(item('aggregate'),'{"sum":17,"count":"2"}'),false);
 assert.equal(score(item('aggregate'),'~~~json\n{}\n~~~'),false);
 assert.equal(score(item('intervals'),'[[1,6],[8,12],[15,15]]'),true);
 assert.equal(score(item('intervals'),'[[1,6],[8,12]]'),false);
});
test('comparison preview works with no configuration and does not start a paid run',()=>{
 const out=execFileSync(process.execPath,[fileURLToPath(new URL('./compare.mjs',import.meta.url))],{encoding:'utf8',env:{}});
 assert.match(out,/Preview only/);assert.equal((out.match(/Check against/g)||[]).length,12);
});
test('both requests use identical prompts, distinct credentials, temporary sessions and no redirects',async()=>{
 const calls=[];const mock=async(url,opts)=>{
  calls.push({url,opts});
  if(url.includes('anthropic.com'))return Response.json({model:'claude-sonnet-5-5',content:[{type:'thinking',thinking:'unused'},{type:'text',text:'11'}],stop_reason:'end_turn'});
  return new Response('data: {"model":"author"}\n\ndata: {"reviewer":"reviewer"}\n\ndata: "11"\n\ndata: [DONE]\n\n');
 };
 const question=item('path');
 assert.equal((await deskReply(question,settings,mock)).reviewer,'reviewer');
 assert.equal((await sonnetReply(question,settings,mock)).text,'11');
 const [a,b]=calls;assert.equal(a.url,settings.origin+'/api/chat');assert.equal(b.url,'https://api.anthropic.com/v1/messages');
 const desk=JSON.parse(a.opts.body),claude=JSON.parse(b.opts.body);
 assert.deepEqual(desk.messages,claude.messages);assert.equal(desk.messages[0].content,question.prompt);
 assert.equal(desk.temporary,true);assert.equal(desk.memory,false);assert.equal(desk.web,false);assert.equal(desk.modelPreference,'ensemble');
 assert.equal(a.opts.headers['x-access-secret'],settings.secret);assert.equal(b.opts.headers['x-api-key'],settings.key);
 assert.doesNotMatch(JSON.stringify(a),/fake-api|ws-fake/);assert.doesNotMatch(JSON.stringify(b),/fake-gate/);
 assert.ok(calls.every(c=>c.opts.redirect==='error'));
 for(const url of ['http://example.org','https://u:p@example.org','https://example.org/path','https://example.org/?foo'])assert.throws(()=>deployment(url));
});
test('an incomplete stream, a different benchmark model or truncation cannot count as a success',async()=>{
 for(const stream of ['data: "11"\n\n','data: {"error":"error"}\n\ndata: [DONE]\n\n','data: {"model":"m","warning":"The provider stopped before normal completion."}\n\ndata: "11"\n\ndata: [DONE]\n\n'])
   await assert.rejects(deskReply(item('path'),settings,async()=>new Response(stream)));
 for(const [model,stop_reason] of [['other','end_turn'],['claude-sonnet-5-5','max_tokens']])
   await assert.rejects(sonnetReply(item('path'),settings,async()=>Response.json({model,stop_reason,content:[{type:'text',text:'11'}]})));
});
test('mock paired report preserves failed cases, keeps identity in the answer key and omits secrets',async()=>{
 const a=async c=>({text:c.expected?String(c.expected):'first'}),b=async c=>{if(c.expected)throw Error('fake-api');return {text:'second'};};
 const report=await compare(settings,{desk:a,sonnet:b},[item('path'),item('code')]);
 assert.equal(report.summaries.desk.exactPassed,1);assert.equal(report.summaries.sonnet.errors,1);
 assert.equal(report.summaries.sonnet.exactTotal,1);assert.equal(report.summaries.sonnet.exactPassed,0);
 assert.equal(report.blind[0].answers[report.key.code.indexOf('desk')],'first');
 assert.doesNotMatch(JSON.stringify(report),/fake-api|fake-gate/);
});
