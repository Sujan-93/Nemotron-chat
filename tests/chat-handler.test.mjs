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
const setup=t=>{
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
  t.mock.method(OpenAI.Chat.Completions.prototype,'create',async function(params,options){
    const sys=params.messages[0].content;job.calls.push({params,options,baseURL:this._client.baseURL});
    if(job.fail.has(params.model))throw Object.assign(Error('provider failure'),{status:503});
    if(params.stream)return job.customStream?job.customStream(params):makeStream(job.draft,job.finish||'stop');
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
