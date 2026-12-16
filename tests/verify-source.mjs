// Offline checks, also usable on Windows without Bash or Python.
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const source=file=>readFileSync(join(root,file),'utf8');
let scripts=0,embedded=0;
for(const dir of ['api','lib','public','tests']){
 for(const file of readdirSync(join(root,dir))){
   if(!/\.(?:mjs|js)$/.test(file))continue;
   execFileSync(process.execPath,['--check',join(root,dir,file)],{stdio:'inherit'});scripts++;
 }
}
const page=source('public/index.html');
for(const block of page.matchAll(/<script>([\s\S]*?)<\/script>/gi)){new Script(block[1]);embedded++;}
const config=['package.json','package-lock.json','vercel.json','public/manifest.webmanifest'].map(f=>JSON.parse(source(f)));
assert.deepEqual(config[0].dependencies,config[1].packages[''].dependencies);
const lock=Object.entries(config[1].packages).filter(([k])=>k);
for(const [path,meta] of lock)assert.equal(JSON.parse(source(join(path,'package.json'))).version,meta.version,path);
assert.equal(config[2].outputDirectory,'public');
console.log('Verified '+scripts+' JavaScript files, '+embedded+' inline scripts, '+config.length+' JSON files and '+lock.length+' installed package versions.');
