import pg from 'pg';
import {createHash} from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pptxgen = require('pptxgenjs');
import '../public/deck.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
function pool(){return globalThis.__artifactPool ||= new pg.Pool({connectionString:process.env.DATABASE_URL||process.env.POSTGRES_URL,max:1,idleTimeoutMillis:10000});}
async function ready(){await pool().query(`CREATE TABLE IF NOT EXISTS generated_decks (owner text NOT NULL, digest text NOT NULL, data bytea NOT NULL, created_at timestamptz DEFAULT now(), PRIMARY KEY(owner,digest))`);}
const digest=(name,body)=>hash(name+'\0'+body.trim());
export async function storeDecks(key,answer){
 if(key.length<32||!(process.env.DATABASE_URL||process.env.POSTGRES_URL))return;
 for(const m of answer.matchAll(/<create_document\s+([^>]*)>([\s\S]*?)<\/create_document>/g)){
  const attr=k=>(m[1].match(new RegExp(k+'\\s*=\\s*["“]([^"”]*)["”]'))||[])[1];
  if((attr('format')||'').toLowerCase()!=='pptx')continue;
  const name=(attr('name')||'document').replace(/\.[a-z]{2,4}$/i,'').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').slice(0,60)||'document';
  const body=m[2].trim(); await ready();
  const data=await globalThis.NemotronDeck(PptxGenJS,body,name).write({outputType:'nodebuffer'});
  await pool().query('INSERT INTO generated_decks(owner,digest,data) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[hash(key),digest(name,body),Buffer.from(data)]);
 }
}
export default {fetch:async request=>{
 if(request.method!=='POST')return new Response(null,{status:405});
 const key=request.headers.get('x-owner-key')||'';if(key.length<32)return new Response(null,{status:401});
 try{const {name,body}=await request.json();if(typeof name!=='string'||typeof body!=='string')return new Response(null,{status:400});await ready();const {rows}=await pool().query('SELECT data FROM generated_decks WHERE owner=$1 AND digest=$2',[hash(key),digest(name,body)]);if(!rows.length)return new Response(null,{status:404});return new Response(rows[0].data,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.presentationml.presentation','Cache-Control':'private, no-store'}});}catch(e){console.error('Deck retrieval',e.message);return new Response(null,{status:500});}
}};
