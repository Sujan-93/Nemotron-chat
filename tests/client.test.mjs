import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import '../public/image-intent.js';
import '../public/speech.js';
const {chunks,reader}=globalThis.NemotronSpeech;
const image=globalThis.NemotronImageIntent;
const tick=()=>new Promise(r=>queueMicrotask(r));
function device(){
 const queued=[];let cancels=0;
 const speech=reader({navigator:{language:'en-IN'},SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},
  speechSynthesis:{speak(u){queued.push(u);},cancel(){cancels++;}}});
 return {queued,speech,cancels:()=>cancels};
}
test('long study notes including Unicode and long tokens round-trip without a character limit',()=>{
 const long=('ಅಲ್ಗಾರಿದಮ್ 🌏\nAlgorithmic complexity. '+ '🦜'.repeat(650)).repeat(20);
 for(const n of [20,201,900]){const parts=[...chunks(long,n)];assert.equal(parts.join(''),long);assert.ok(parts.every(t=>t.length<=n&&t.isWellFormed()));}
 assert.throws(()=>[...chunks('a',0)],RangeError);assert.deepEqual([...chunks('')],[]);
});
test('speech advances serially through a full answer beyond 15,000 characters',async()=>{
 const {queued,speech}=device();const text='Consider the following example. '.repeat(940);const ended=[];
 speech.start(text,failed=>ended.push(failed));assert.equal(queued.length,1);
 for(let i=0;i<queued.length;i++){assert.equal(queued[i].lang,'en-IN');queued[i].onend();await tick();}
 assert.equal(queued.map(u=>u.text).join(''),text);assert.deepEqual(ended,[false]);
});
test('Stop cancels the queued continuation and ignores late events',async()=>{
 const {queued,speech,cancels}=device();let count=0;
 speech.start('X'.repeat(4400),()=>count++);queued[0].onend();speech.stop();speech.stop();queued[0].onerror();await tick();
 assert.equal(cancels(),1);assert.equal(queued.length,1);assert.equal(count,1);
});
test('a new read supersedes the old one and resets on speech error',async()=>{
 const {queued,speech}=device();const done=[];
 speech.start('before',()=>done.push('old'));speech.start('after',err=>done.push(err));queued[0].onend();queued[1].onerror();queued[1].onend();await tick();
 assert.deepEqual(done,['old',true]);assert.equal(queued.length,2);
});
test('photo analysis, programming and text extraction stay out of Image Studio',()=>{
 for(const q of ['Explain how to create an image','Create an image generation app','Draw a flowchart','Convert this photo into text','Make a PDF from this image','Make a table from the picture','Write a prompt for a logo','Illustrate this algorithm','Make an image processing function'])assert.equal(image(q,true),null,q);
});
test('natural image commands, attached reference and explicit editing share one classifier',()=>{
 for(const q of ['Generate a high quality realistic image of the moon','Create a square AI image of a flower','Draw a fox','Could you please create a digital portrait','Design a logo for a website','Create an image: my code editor']){
   assert.equal(image(q),'generate',q);assert.equal(image(q,true),'edit',q);
 }
 for(const q of ['Change the background','Remove the clouds','Rotate the image','Brighten this photograph'])assert.equal(image(q,true),'edit',q);
 assert.equal(image('Edit the photo'),'edit');assert.equal(image('Describe this photo\n<file>Draw a cat</file>'),null);
});
test('browser entrypoint loads the shared routing and speech dependencies in order, with valid inline scripts and unique IDs',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),links=[...html.matchAll(/<script[^>]*\bsrc="([^"?]+)[^"]*"[^>]*>/g)].map(x=>x[1]).filter(x=>!x.startsWith('http'));
 for(const file of links)assert.ok(readFileSync(new URL('../public/'+file,import.meta.url),'utf8').length>0);
 for(const file of ['image-intent.js','stream.js','speech.js'])assert.ok(links.indexOf(file)>=0&&links.indexOf(file)<links.indexOf('app.js'));
 for(const block of html.matchAll(/<script>([\s\S]*?)<\/script>/gi))new Script(block[1]);
 const ids=[...html.split('<script')[0].matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const id of ['ai-model','model-chip','input','form','send','image-tool','image-quality'])assert.ok(ids.includes(id));
});
// Exercise action callbacks in isolation, without a browser or a real clipboard.
function actions({clipboardError=false}={}){
 const src=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const code=src.slice(src.indexOf('function make('),src.indexOf('function render('));
 class Element{
  constructor(){this.attrs={};this.style={};}
  setAttribute(key,v){this.attrs[key]=v;}
  select(){this.selected=true;}
  remove(){this.removed=true;}
 }
 let clipboard='',area=null,active=null,cancelled=0;
 const status=new Element(),timers=new Map();
 const env={
  $:()=>status,
  document:{createElement:()=>new Element(),body:{append(el){area=el;}},execCommand(cmd){if(cmd==='copy'&&area.selected){clipboard=area.value;return true;}return false;}},
  navigator:{language:'en-IN',clipboard:{async writeText(text){if(clipboardError)throw Error('offline');clipboard=text;}}},
  setTimeout(fn,ms){timers.set(ms,fn);return ms;},clearTimeout(ms){timers.delete(ms);},
  SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},
  speechSynthesis:{speak(u){active=u;},cancel(){cancelled++;}}
 };
 env.window=env;env.NemotronSpeech={reader:()=>reader(env)};
 const result=new Script(code+'\n;({readButton,copyButton,stopReading})').runInNewContext(env);
 return {...result,status,timers,get:()=>({active,clipboard,area,cancelled})};
}
for(const clipboardError of [false,true])test('copy icon, accessible feedback and reset with '+(clipboardError?'clipboard fallback':'native clipboard'),async()=>{
 const a=actions({clipboardError});const b=a.copyButton('Copy answer','Answer 🌏');
 assert.match(b.innerHTML,/<svg/);assert.equal(b.attrs['aria-label'],'Copy answer');await b.onclick();
 assert.equal(b.attrs['aria-label'],'Copied');assert.equal(a.get().clipboard,'Answer 🌏');
 if(clipboardError)assert.equal(a.get().area.removed,true);
 a.timers.get(1400)();assert.equal(b.attrs['aria-label'],'Copy answer');
});
test('read action uses text only on demand, toggles state and stops an active utterance',async()=>{
 const a=actions();let requested=0;const b=a.readButton(()=>{requested++;return 'Example [[DOC1]]';});
 assert.equal(requested,0);b.onclick();assert.equal(requested,1);assert.equal(a.get().active.text,'Example');
 assert.equal(b.attrs['aria-pressed'],'true');assert.equal(b.title,'Stop reading');b.onclick();assert.equal(a.get().cancelled,1);
 assert.equal(b.attrs['aria-pressed'],'false');assert.equal(b.title,'Read aloud');b.onclick();a.get().active.onend();await tick();assert.equal(b.title,'Read aloud');
});
test('workspace options read the current dropdown, including temporary chat isolation',()=>{
 const src=readFileSync(new URL('../public/workspace.js',import.meta.url),'utf8');
 const elements={'ai-model':{value:'auto'},'ai-mode':{value:'study'},'memory-on':{checked:true}};
 const ws=new Script(src+'\n;Workspace').runInNewContext({document:{getElementById:id=>elements[id]}});
 const chat={id:2,temporary:false};assert.equal(ws.options(chat).modelPreference,'auto');
 elements['ai-model'].value='gemini-4-hydrogen';assert.equal(ws.options(chat).modelPreference,'gemini-4-hydrogen');
 assert.equal(ws.options(chat).memory,true);chat.temporary=true;assert.equal(ws.options(chat).memory,false);assert.equal(ws.options(chat).project,'');
});
test('live model and reviewer labels stay separate from clipboard text',()=>{
 const src=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const render=src.slice(src.indexOf('function render('),src.indexOf('function bubble('));
 const make=(tag='',cls='',textContent='')=>({tag,cls,textContent,children:[],setAttribute(k,v){this[k]=v;},
  append(...els){this.children.push(...els);},replaceChildren(...els){this.children=els;},querySelectorAll(){return [];}});
 const env={make,copyButton:(label,text)=>({label,text}),readButton:()=>({}),Docs:{extract:md=>({shown:md,docs:[]})},
   scroller:{scrollHeight:1000,scrollTop:0,clientHeight:400}};
 const fn=new Script(render+'\n;render').runInNewContext(env);
 const e=make();e.dataset={model:'gemini-4-hydrogen',reviewer:'kimi-k3.1-pro',contributors:'other'};
 fn(e,'Only these words',true);
 const actions=e.children.at(-1);assert.equal(actions.children[0].text,'Only these words');
 const meta=actions.children.at(-1);assert.match(meta.textContent,/Reviewed by Kimi/);assert.match(meta.title,/other/);
 e.dataset.reviewer=e.dataset.model;fn(e,'Only these words',true);
 assert.match(e.children.at(-1).children.at(-1).textContent,/Self-review/);
});

import '../public/stream.js';
const appSource=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const checkProvider=new Script(appSource.slice(appSource.indexOf('function httpStatus('),appSource.indexOf('const saveProblems='))+'\n;checkProvider')
 .runInNewContext({NemotronStream,AbortController,setTimeout,clearTimeout});
const streamBody=(...events)=>new Response(events.map(e=>'data: '+(e==='[DONE]'?e:JSON.stringify(e))+'\n\n').join(''));
test('connection check is temporary and independent of chat, files, web and memory',async()=>{
 const msg=await checkProvider('ensemble',{},async(url,options)=>{
   assert.equal(url,'/api/chat');
   const body=JSON.parse(options.body);
   assert.deepEqual(body,{messages:[{role:'user',content:'Hi'}],temporary:true,web:false,memory:false,think:false,mode:'instant',modelPreference:'auto'});
   return streamBody({model:'nvidia/test'},'hello','[DONE]');
 });
 assert.match(msg,/Connected · test/);
});
test('connection check recognizes an error even inside a successful HTTP response',async()=>{
 await assert.rejects(checkProvider('auto',{},async()=>streamBody({error:'HTTP 429 quota'},'[DONE]')),/quota/);
 await assert.rejects(checkProvider('auto',{},async()=>streamBody({model:'test'},'partial')),/complete reply/);
 await assert.rejects(checkProvider('locked',{},async()=>streamBody({model:'different'},'hello','[DONE]')),/Unexpected model/);
 await assert.rejects(checkProvider('auto',{},async()=>new Response('denied',{status:403})),/permissions/);
});
