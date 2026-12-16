import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/stream.js';
const enc=new TextEncoder();
function parse(text,chunk=1){const events=[];const p=NemotronStream.parser(v=>events.push(v));const bytes=enc.encode(text);for(let i=0;i<bytes.length;i+=chunk)p.push(bytes.subarray(i,i+chunk));return {events,...p.end()};}
test('SSE handles split UTF-8, CRLF, comments and multiple events',()=>{const text=': ping\r\n\r\ndata: "Hello 🌏 ಕನ್ನಡ"\r\n\r\ndata: [DONE]\n\n';for(const n of [1,2,7,100])assert.deepEqual(parse(text,n),{events:['"Hello 🌏 ಕನ್ನಡ"','[DONE]'],incomplete:false});});
test('SSE handles bare CR, multiline data, ignored fields and empty data',()=>assert.deepEqual(parse('id: 1\rdata: first\rdata: second\r\rdata:\n\n',3),{events:['first\nsecond',''],incomplete:false}));
test('SSE never treats a partial event as a completed response',()=>{assert.deepEqual(parse('data: "partial"\n'),{events:[],incomplete:true});assert.deepEqual(parse('data: [DONE]'),{events:[],incomplete:true});});
test('SSE safely parses a large image marker fragmented across chunks',()=>{const marker='"[[ND_TEMP_IMAGE:image/png;base64,'+'A'.repeat(4000000)+']]"';assert.deepEqual(parse('data: '+marker+'\n\ndata: [DONE]\n\n',1024),{events:[marker,'[DONE]'],incomplete:false});});
test('SSE rejects oversize events and writes after close',()=>{const p=NemotronStream.parser(()=>{},32);assert.throws(()=>p.push(enc.encode('data: '+'x'.repeat(50))),/too large/);const q=NemotronStream.parser(()=>{});q.end();assert.throws(()=>q.push(enc.encode('x')),/closed/);});
