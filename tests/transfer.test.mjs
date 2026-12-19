import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/transfer.js';
import {diagnose,startBudget} from '../lib/recovery.mjs';
const {filesFrom,normalize,unpack,insert,encode,bytes,loadImage}=globalThis.DeskTransfer;
const photo=new File(['x'],'lake.jpg',{type:'image/jpeg'});
const item=file=>({kind:'file',getAsFile:()=>file});
test('clipboard FileList and DataTransferItem representations are not duplicated',()=>{
 const d=filesFrom({files:[photo],items:[item(photo),item(null),{kind:'string'},{kind:'file',getAsFile:()=>{throw Error();}}]});
 assert.deepEqual(d,[photo]);
});
test('a file offered only through the items list is kept with its text caption',()=>{
 const result=unpack({items:[item(photo)],getData:k=>k==='text/plain'?'My photo':''});
 assert.equal(result.text,'My photo');assert.deepEqual(result.files,[photo]);
});
test('preserves two separate files in a FileList even if their names are identical',()=>{
 const d=filesFrom({files:[photo,new File(['y'],'lake.jpg',{type:'image/jpeg'})]});
 assert.equal(d.length,2);
});
test('file paths and duplicate file names never become prompt captions',()=>{
 for(const text of ['lake.jpg','C:\\Users\\Name\\lake.jpg','file:///home/me/lake.jpg']){
  assert.equal(unpack({files:[photo],getData:t=>t==='text/plain'?text:''}).text,'');
 }
});
test('extensionless PDF and Word clipboard blobs get usable filenames',()=>{
 const types={'application/pdf':'pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx'};
 for(const [type,ext] of Object.entries(types)){
  const file=normalize(new Blob(['data'],{type}),1);
  assert.equal(file.name,'Clipboard 2.'+ext);assert.equal(file.size,4);
 }
});
test('extension normalization cannot disguise a secret file',()=>{
 for(const name of ['.env','id_rsa','id_ed25519','.env.production','project.key']){
  assert.equal(normalize(new File(['x'],name,{type:'text/plain'}),0).name,name);
 }
});
test('insertion replaces only the selected range and raises one input event',()=>{
 const calls=[];
 const input={selectionStart:4,selectionEnd:8,focus(){},setRangeText(...args){calls.push(args);},dispatchEvent(e){calls.push(e.type);}};
 insert(input,'🌏');assert.deepEqual(calls,[['🌏',4,8,'end'],'input']);
});
test('completed image loads are recognized immediately and listeners are released',async()=>{
 const img={complete:true,naturalWidth:2,naturalHeight:3};
 assert.equal(await loadImage(img,'blob:test'),img);assert.equal(img.onload,null);assert.equal(img.onerror,null);
 await assert.rejects(loadImage({complete:true,naturalWidth:0},'blob:bad'),/PNG/);
});
test('long UTF-8 history drops only old turns, preserving the latest files and save position',()=>{
 const latest={role:'user',content:'ಕನ್ನಡ',images:['data:image/jpeg;base64,'+'A'.repeat(600000)]};
 const req={messages:[{role:'user',content:'ವ'.repeat(1000000)},{role:'assistant',content:'old'},latest],save:{question:latest.content,position:16}};
 const result=encode(req);assert.equal(result.trimmed,true);assert.ok(bytes(result.text)<=3400000);
 const data=JSON.parse(result.text);assert.deepEqual(data.messages,[latest]);assert.deepEqual(data.save,req.save);
 assert.equal(req.messages.length,3);
});
test('four budgeted images and 200k letters fit together',()=>{
 const req={messages:[{role:'user',content:'ಮ'.repeat(200000),images:Array(4).fill('A'.repeat(655000))}]};
 assert.equal(encode(req).trimmed,false);
});
test('oversize single-turn input is declined before it can be cut in half',()=>{
 assert.throws(()=>encode({messages:[{role:'user',content:'🦜'.repeat(900000)}]}),/too large/);
});
test('per-model first answer budget leaves space for failover',()=>{
 assert.equal(startBudget(120000,270000,1),120000);
 assert.equal(startBudget(60000,42500,4),10000);
 assert.equal(startBudget(90000,1000,1),1);
});
test('error classification separates elapsed deadlines and refusals without reflecting prompt text',()=>{
 const e=Error('Authorization Bearer SECRET');
 assert.equal(diagnose(e,{timedOut:true}).kind,'request timed out');
 assert.equal(diagnose(e,{finish:'content_filter'}).kind,'filtered');
 assert.doesNotMatch(JSON.stringify(diagnose(e)),/SECRET/);
});

test('only recognized transport codes can leave the provider boundary',()=>{
 const issue=diagnose(Object.assign(Error('network failure SECRET'),{cause:{code:'ECONNRESET'}}));
 assert.equal(issue.transport,'ECONNRESET');assert.doesNotMatch(JSON.stringify(issue),/SECRET/);
 assert.equal(diagnose({cause:{code:'ETIMEDOUT'}}).kind,'request timed out');
 assert.equal(diagnose({cause:{code:'KEY_SECRET'}}).transport,undefined);
});
