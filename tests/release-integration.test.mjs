import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {providerClient,makeProviderClient,configuredModels,HYDROGEN} from '../lib/providers.mjs';
import {SUPER} from '../lib/models.mjs';
import {storeDecks,default as artifacts} from '../api/artifacts.js';
const require=createRequire(import.meta.url);
const JSZip=require('jszip');
test('shared provider uses separate credentials and strips NVIDIA options for Gemini',async()=>{
 const calls=[];const saved=Object.fromEntries(['NVIDIA_API_KEY','GEMINI_API_KEY','GOOGLE_API_KEY'].map(k=>[k,process.env[k]]));
 try {process.env.NVIDIA_API_KEY='test-n';process.env.GEMINI_API_KEY='test-g';delete process.env.GOOGLE_API_KEY;
 class Fake {constructor(opts){this.chat={completions:{create:async params=>{calls.push({opts,params});return {choices:[]};}}};}}
 const ai=makeProviderClient(Fake);await ai.chat.completions.create({model:SUPER,chat_template_kwargs:{enable_thinking:true},temperature:0.2});await ai.chat.completions.create({model:HYDROGEN,chat_template_kwargs:{enable_thinking:true},temperature:0.2,top_p:0.9});
 assert.equal(calls[0].opts.apiKey,'test-n');assert.equal(calls[1].opts.apiKey,'test-g');assert.equal(calls[1].params.reasoning_effort,'high');assert.equal(calls[1].params.temperature,undefined);assert.equal(calls[1].params.chat_template_kwargs,undefined);assert.ok(configuredModels().includes(HYDROGEN));
 await assert.rejects(providerClient(null,null).chat.completions.create({model:SUPER}),/not configured/);
 } finally {for(const [k,v] of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
test('actual server PPTX writer emits a three-slide editable OOXML file and owner-scoped retrieval',async()=>{
 const saved=Object.fromEntries(['DATABASE_URL','POSTGRES_URL','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN','NEMOTRON_ACCESS_SECRET'].map(k=>[k,process.env[k]]));
 const rows=new Map(); const key='a'.repeat(64);let writes=0;
 try {process.env.DATABASE_URL='postgres://mock:mock@localhost/mock';delete process.env.CLOUDFLARE_ACCOUNT_ID;delete process.env.CLOUDFLARE_API_TOKEN;delete process.env.NEMOTRON_ACCESS_SECRET;
 globalThis.__artifactPool={query:async(sql,args=[])=>{const k=args.slice(0,2).join(':');if(sql.startsWith('INSERT INTO generated_decks')){rows.set(k,args[2]);writes++;return {rowCount:1};}if(sql.startsWith('SELECT 1'))return {rowCount:rows.has(k)?1:0};if(sql.startsWith('SELECT data'))return {rows:rows.has(k)?[{data:rows.get(k)}]:[]};return {rows:[]};}};
 const body='# Release validation\nA local export fixture\n## Overview\n[layout: list]\n- Test one\n- Test two\n## Conclusion\n[layout: conclusion]\n- Complete output';
 await storeDecks(key,`<create_document name="release-check" format="pptx">${body}</create_document>`);assert.equal(writes,1);
 await storeDecks(key,`<create_document name="release-check" format="pptx">${body}</create_document>`);assert.equal(writes,1);
 const req=k=>new Request('https://example.test/api/artifacts',{method:'POST',headers:{'x-owner-key':k},body:JSON.stringify({name:'release-check',body})});
 const response=await artifacts.fetch(req(key));assert.equal(response.status,200);const zip=await JSZip.loadAsync(await response.arrayBuffer());const slides=Object.keys(zip.files).filter(x=>/^ppt\/slides\/slide\d+\.xml$/.test(x));assert.equal(slides.length,3);assert.match(await zip.file('ppt/slides/slide1.xml').async('string'),/Release validation/);assert.equal((await artifacts.fetch(req('b'.repeat(64)))).status,404);
 }finally{delete globalThis.__artifactPool;for(const [k,v] of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
