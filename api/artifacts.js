import pg from 'pg';
import {createHash} from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pptxgen = require('pptxgenjs');
import '../public/design.js';
import '../public/deck.js';
import {deckVisuals} from './visuals.js';
import {ownerOf,readJSON,fail} from '../lib/workspace.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
function pool(){return globalThis.__artifactPool ||= new pg.Pool({connectionString:process.env.DATABASE_URL||process.env.POSTGRES_URL,max:1,idleTimeoutMillis:10000,connectionTimeoutMillis:5000,query_timeout:12000});}
async function ready(){await pool().query(`CREATE TABLE IF NOT EXISTS generated_decks (owner text NOT NULL, digest text NOT NULL, data bytea NOT NULL, created_at timestamptz DEFAULT now(), PRIMARY KEY(owner,digest))`);}
const digest=(name,body)=>hash('deck-v3\0'+name+'\0'+body.trim());
export async function storeDecks(key,answer){
 if(key.length<32||!(process.env.DATABASE_URL||process.env.POSTGRES_URL))return;
 for(const m of answer.matchAll(/<create_document\s+([^>]*)>([\s\S]*?)<\/create_document>/g)){
  const attr=k=>(m[1].match(new RegExp(k+'\\s*=\\s*["“]([^"”]*)["”]'))||[])[1];
  if((attr('format')||'').toLowerCase()!=='pptx')continue;
  const name=(attr('name')||'document').replace(/\.[a-z]{2,4}$/i,'').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').slice(0,60)||'document';
  const body=m[2].trim(); await ready();
  const existing=await pool().query('SELECT 1 FROM generated_decks WHERE owner=$1 AND digest=$2',[hash(key),digest(name,body)]); if(existing.rowCount)continue;
  const visuals=await deckVisuals(body);
  const deck=globalThis.NemotronDeck(pptxgen,body,name,visuals); if(deck.nemotronWarnings?.length)console.warn('PPTX layout preflight:',deck.nemotronWarnings);const data=await deck.write({outputType:'nodebuffer'});
  await pool().query('INSERT INTO generated_decks(owner,digest,data) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[hash(key),digest(name,body),Buffer.from(data)]);
 }
}
export default {fetch:async request=>{
 if(request.method!=='POST')return new Response(null,{status:405});
 let owner;try{owner=ownerOf(request);}catch(e){return fail(e);}
 try{const {name,body}=await readJSON(request,500000);if(typeof name!=='string'||typeof body!=='string')return new Response(null,{status:400});await ready();const {rows}=await pool().query('SELECT data FROM generated_decks WHERE owner=$1 AND digest=$2',[owner,digest(name,body)]);if(!rows.length)return new Response(null,{status:404});return new Response(rows[0].data,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.presentationml.presentation','Cache-Control':'private, no-store'}});}catch(e){console.error('Deck retrieval',e.message);return new Response(null,{status:500});}
}};
