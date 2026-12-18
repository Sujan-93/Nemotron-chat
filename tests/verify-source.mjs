// Offline checks, also usable on Windows without Bash or Python.
import {readFileSync,readdirSync,existsSync} from 'node:fs';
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
const missing=[],different=[];
for(const [path,meta] of lock){
 const file=join(path,'package.json');
 if(!existsSync(join(root,file)))missing.push(path);
 else if(JSON.parse(source(file)).version!==meta.version)different.push(path);
}
if(missing.length||different.length){
 console.error('Dependency check failed. '+missing.length+' missing, '+different.length+' changed.');
 console.error([...missing,...different].slice(0,5).join(', '));
 console.error('Run npm ci --include=optional in the extracted project, then npm run verify.');
 process.exit(1);
}
const normal=file=>source(file).replace(/\r\n/g,'\n');
assert.ok(normal('public/vendor/jszip.min.js')===normal('node_modules/jszip/dist/jszip.min.js'),'JSZip browser copy differs from the locked version');
assert.equal(config[2].outputDirectory,'public');
console.log('Verified '+scripts+' JavaScript files, '+embedded+' inline scripts, '+config.length+' JSON files and '+lock.length+' installed package versions.');
