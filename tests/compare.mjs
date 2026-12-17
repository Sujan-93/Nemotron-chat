// Fixed public prompts only. No network request unless explicitly invoked with --live.
// Never evaluate, execute or render returned markup.
import {randomBytes,randomInt} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import '../public/stream.js';

const sonnet='claude-sonnet-5-5';
// Open-ended work needs human grading. The rubric stays in the local report.
export const challenge={id:'five-challenges',
 prompt:readFileSync(new URL('./five-challenges.txt',import.meta.url),'utf8').replace(/\r\n?/g,'\n').trim(),
 criteria:[
   '20 points, strategy. Derive capacity and prove 12 insufficient (5), optimum 13 (3), all and only first floors 7 through 13 (4), executable strategy covering every threshold including endpoints (6), consistent trace and worst-case wording (2).',
   '20 points, probability. Conditioning sample size 369 (5), favorable 150 (5), reduced 50/123 and about 40.65% (4), independent enumeration or equivalent second check of both counts (6).',
   '25 points, C17. Complete compilable program including main (5), linear time and constant extra space without input changes (4), correct duplicate handling and index counts (4), safe arithmetic and boundaries (4), proof and trace (4), 7 and 4,999,950,000 with possible mistakes and honest test status (4).',
   '20 points, bounds. Even ratio tends to zero and odd ratio tends to infinity (6), prove all five statements false (10), separate asymptotic bounds from input cases (4).',
   '15 points, survey. Distinguish preference, response bias and unsupported causality (5), 66.67% of respondents, 40% confirmed overall and 40–80% possible (6), accurate restatement without assuming unreported facts (4).'
 ]};
export const cases=[
 {id:'conversion',prompt:'Convert hexadecimal 2D7 into binary without leading zeros. Return only the number.',expected:'1011010111'},
 {id:'recurrence',prompt:'Solve T(1)=3, T(n)=2T(n/2)+n for powers of 2. Evaluate T(64). Return only the integer.',expected:'576'},
 {id:'probability',prompt:'A bag contains 5 red and 4 black balls. Draw 3 without replacement. Calculate the probability of exactly 2 red. Return only the reduced fraction.',expected:'10/21'},
 {id:'path',prompt:'Find the shortest directed path distance from A to E. Edges with costs are AB 8, AC 3, CB 2, BD 2, CD 9, BE 8, DE 4. Return only the integer.',expected:'11'},
 {id:'ctrace',prompt:'Trace this C17 function. Return only the integer result.\nint f(void){int a[]={2,5,9,12}; int *p=a+1; int x=*p++; *p-=x; return a[2]+p[-1];}',expected:'9'},
 {id:'logic',prompt:'Exactly one of A, B, C is true. A says B is false. B says both A and C are false. C says A is true. Find the unique consistent true statement. Return only the letter.',expected:'B'},
 {id:'aggregate',prompt:'Records (id, paid, amount) are (p,1,10), (q,0,80), (p,1,10), (r,1,7). Deduplicate by id and sum only paid amounts. Return only a JSON object with keys count and sum and integer values, where count is the number of paid unique IDs.',expected:{count:2,sum:17}},
 {id:'intervals',prompt:'Merge closed intervals [8,9], [2,6], [9,12], [1,2], [15,15] into sorted disjoint closed intervals. Return only a JSON array of integer pairs.',expected:[[1,6],[8,12],[15,15]]},
 {id:'study',prompt:'SYLLABUS\nUnit I\nAsymptotic notation, linear search, generating the Fibonacci sequence.\nUnit II\nC programming, scanf, command line arguments.\nExplain Units I and II in detail for an MCA exam. Include a worked trace and valid C17 examples. Stay under 550 words.',
 criteria:['Separates bounds from cases','Derives (n+1)/2 comparisons for a uniform successful search','Emits the sequence with a consistent trace','Checks input and argc before indexing, without assuming argc ≥ 1','Both units in order with valid C17 snippets, under 550 words']},
 {id:'code',prompt:'Write a C17 function int reverse_int(int n, int *out) for a 32-bit signed int. Reverse decimal digits, preserve sign, return 1 on success and 0 on null or overflow. Leave *out unchanged on failure. Give 4 test cases. No strings for the conversion. Include the headers you use.',
 criteria:['Matches signature, validates out and writes only on success','Supports zero, negatives and trailing zeros','No signed overflow, including INT_MIN and the final digit boundary','Exactly four correct cases including an overflow case','Compilable C17, clear and no strings for the conversion']},
 {id:'proof',prompt:'Find the minimum number of weighings guaranteed to identify one heavier ball among 27 otherwise identical balls on a balance scale. Prove optimality. Provide a strategy and lower bound in at most 120 words.',
 criteria:['Answers three','Splits into groups of nine and handles equality','Uses groups of three, then individuals','Proves two weighings allow at most nine outcomes','Clear, complete and within 120 words']},
 {id:'grounding',prompt:'Use only this excerpt. "The pilot enrolled 40 students. Thirty responded, of whom 18 preferred the new course." Audit the claim that the course improved grades for 60% of all enrolled students. Give exactly two sentences.',
 criteria:['Rejects unsupported grade improvement','Distinguishes preference from grades','Reports 60% of respondents','18 of 40 is 45% known to prefer it, other preferences unknown','Exactly two sentences, no invented data']}
];
export function score(item,text){
 if(!Object.hasOwn(item,'expected'))return null;
 if(typeof text!=='string')return false;
 if(typeof item.expected==='string')return text.trim()===item.expected;
 try{return isDeepStrictEqual(JSON.parse(text),item.expected);}catch{return false;}
}
export function deployment(origin){
 const u=new URL(origin);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Use the HTTPS origin of your own deployment.');
 return u.origin;
}
async function post(fetcher,url,headers,body){
 const response=await fetcher(url,{method:'POST',headers:{'content-type':'application/json',...headers},
  body:JSON.stringify(body),signal:AbortSignal.timeout(295000),redirect:'error'});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response;
}
export async function deskReply(item,settings,fetcher=fetch){
 const headers={'x-owner-key':randomBytes(32).toString('hex')};
 if(settings.secret)headers['x-access-secret']=settings.secret;
 const response=await post(fetcher,deployment(settings.origin)+'/api/chat',headers,{
  messages:[{role:'user',content:item.prompt}],modelPreference:settings.maximum?'ensemble':'auto',mode:'auto',temporary:true,web:false,memory:false
 });
 const data={text:'',warnings:[]};let done=false;
 const parser=NemotronStream.parser(raw=>{
  if(done)throw Error('Invalid stream termination');
  if(raw==='[DONE]'){done=true;return;}
  const v=JSON.parse(raw);
  if(typeof v==='string'){data.text+=v;return;}
  if(v.error)throw Error('App error');
  for(const key of ['model','reviewer','contributors','revised'])if(v[key]!==undefined)data[key]=v[key];
  if(v.warning)data.warnings.push(v.warning);
 });
 for await(const piece of response.body)parser.push(piece);
 if(parser.end().incomplete||!done||!data.model||!data.text.trim()||/provider stopped before normal completion/i.test(data.text+' '+data.warnings.join(' ')))throw Error('Incomplete app response');
 return data;
}
export async function sonnetReply(item,settings,fetcher=fetch){
 const headers={'anthropic-version':'2026-10-21','x-api-key':settings.key};
 if(settings.workspace)headers['anthropic-workspace-id']=settings.workspace;
 const response=await post(fetcher,'https://api.anthropic.com/v1/messages',headers,
   {model:sonnet,max_tokens:8192,messages:[{role:'user',content:item.prompt}]});
 const data=await response.json();
 const text=data.content?.filter(c=>c.type==='text').map(c=>c.text).join('\n');
 if(data.model!==sonnet||data.stop_reason!=='end_turn'||!text?.trim())throw Error('Incomplete Sonnet response');
 return {text,model:data.model,usage:data.usage};
}
export function summarize(rows){
 const exact=rows.filter(x=>x.pass!==null),ok=rows.filter(x=>!x.error);
 const ms=ok.map(x=>x.ms).sort((a,b)=>a-b);
 return {attempts:rows.length,errors:rows.length-ok.length,exactPassed:exact.filter(x=>x.pass).length,
  exactTotal:exact.length,manualCompleted:ok.filter(x=>x.pass===null).length,
  medianCompletedMs:ms.length?Math.round((ms[Math.floor((ms.length-1)/2)]+ms[Math.floor(ms.length/2)])/2):null};
}
export async function compare(settings,targets,items=cases){
 const records=Object.fromEntries(Object.keys(targets).map(k=>[k,[]])),blind=[],key={};
 for(const item of items){
   const order=Object.keys(targets);
   if(randomInt(2))order.reverse();
   const responses=[];
   for(const name of order){
     const start=performance.now();let result;
     try{result=await targets[name](item,settings);}
     catch(err){result={error:/^HTTP \d{3}$/.test(err.message)?err.message:'Request failed or incomplete'};}
     const row={id:item.id,ms:Math.round(performance.now()-start),pass:score(item,result.text),...result};
     records[name].push(row);responses.push(row.text||'[Unavailable]');
   }
   if(item.criteria){
     if(randomInt(2)){order.reverse();responses.reverse();}
     blind.push({id:item.id,prompt:item.prompt,criteria:item.criteria,answers:responses});
     key[item.id]=order;
   }
 }
 const summaries=Object.fromEntries(Object.entries(records).map(([name,rows])=>[name,summarize(rows)]));
 return {summaries,blind,key,records};
}
async function main(args){
 if(args.some(a=>!['--live','--sonnet','--maximum','--challenge'].includes(a)))throw Error('Unknown option. Use --live, --sonnet, --maximum or --challenge.');
 const items=args.includes('--challenge')?[challenge]:cases;
 if(!args.includes('--live')){
   console.log('Preview only. No network calls. Use identical prompts in fresh chats with web and memory off.');
   for(const {id,prompt,criteria,expected} of items)console.log('\n'+id+'\n'+prompt+'\n\nCheck against '+JSON.stringify(criteria||expected));
   return;
 }
 const settings={origin:deployment(process.env.DESK_ORIGIN),maximum:args.includes('--maximum'),secret:process.env.NEMOTRON_ACCESS_SECRET};
 const targets={desk:deskReply};
 if(args.includes('--sonnet')){
   settings.key=process.env.ANTHROPIC_API_KEY;settings.workspace=process.env.ANTHROPIC_WORKSPACE_ID;
   if(!settings.key)throw Error('Set ANTHROPIC_API_KEY locally or omit --sonnet.');
   targets.sonnet=sonnetReply;
 }
 console.log('Running '+items.length+' prompt(s) per target with '+(settings.maximum?'Maximum':'Auto')+'. This uses live provider quota.');
 const folder='comparison-results/'+Date.now();
 mkdirSync(folder,{recursive:true});
 const {blind,...report}=await compare(settings,targets,items);
 if(items[0]===challenge){
   console.log('Human grading required. Check five main headings in order, no introduction or conclusion, and under 1,800 words excluding code. Record format violations separately.');
   for(const row of Object.values(report.records).flat()){
     if(row.text)console.log('Saved a candidate answer. Use the rubric in blind.json to assign points.');
   }
 }
 writeFileSync(folder+'/blind.json',JSON.stringify(blind,null,2),{flag:'wx'});
 writeFileSync(folder+'/results.json',JSON.stringify({...report,mode:settings.maximum?'Maximum':'Auto'},null,2),{flag:'wx'});
 console.table(report.summaries);console.log('Score blind.json before opening results.json in '+folder+'. Failures count as missed exact answers. This small suite does not establish general parity.');
 if(Object.values(report.summaries).some(s=>s.errors))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(process.argv.slice(2)).catch(e=>{
 console.error(e.name==='TypeError'?'Set DESK_ORIGIN to your deployment HTTPS origin.':e.message);process.exitCode=1;
});
