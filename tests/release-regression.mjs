import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../api/chat.js',import.meta.url),'utf8').replace(/\r\n?/g,'\n').replace(/^import .*;\n/gm,'');
import '../public/image-intent.js';
import * as study from '../lib/study.mjs';
import * as providers from '../lib/providers.mjs';
import {reviewAnswer as actualReview} from '../api/quality.mjs';
import * as verification from '../lib/verification.mjs';
import * as tasks from '../lib/tasks.mjs';
import * as recovery from '../lib/recovery.mjs';
globalThis.ndHarness={recovery,study,providers,actualReview,verification,tasks};
const stubs=`
const {diagnose,failureText,startBudget,fallbackPolicy}=globalThis.ndHarness.recovery;
const {numberedTasks,selfContained,externalRequest,sourceIntentText,webForbidden,workPlan,planHints}=globalThis.ndHarness.tasks;
const {taskType, taskGuide, reviewCandidates}=globalThis.ndHarness.verification;
const { HYDROGEN, providerClient, makeProviderClient }=globalThis.ndHarness.providers;
const { studyPlanFor, studyInstructions, accuracyPolicyFor, unitNumber }=globalThis.ndHarness.study;
const KIMI='moonshotai/kimi-k3.1-pro';const NVIDIA_MODELS=['nvidia/nemotron-3.5-super-vl-120b-a12b','nvidia/nemotron-3-ultra-550b-a55b',KIMI];
const nvidiaLabel=x=>x;const nvidiaImages=()=>true;const nvidiaOptions=()=>({});const preferredModel=({selection,routed})=>selection==='auto'?routed:selection;const modelCandidates=x=>[...new Set([x,...NVIDIA_MODELS])];
const OpenAI=globalThis.FakeOpenAI;const waitUntil=()=>{};const storeDecks=async()=>{};const instructionPolicy='';const needsQualityReview=()=>false;const reviewAnswer=globalThis.ndHarness.actualReview;
const ownerOf=()=> 'local-check';const readJSON=r=>r.json();const rateLimit=async()=>{};const workspaceContext=async()=>({memories:[],docs:[]});const metric=async()=>null;const modes={auto:'',study:'',research:'',agent:'',collaborate:''};const SYSTEM_EVIDENCE='';const validId=()=>false;const clip=(x,n)=>String(x).slice(0,n);const researchPlan=async()=>({steps:[],queries:[]});const searchMany=async()=>({sources:[],errors:[]});const complete=async()=>({text:''});const auditCitations=()=>({missing:false,unknown:[]});const evidenceBlock=JSON.stringify;const researchInstructions='';`;
// Artificial examples only: these do not establish the accuracy of a real academic framework.
const superModel='nvidia/nemotron-3.5-super-vl-120b-a12b';
const labels=['Collect sample observations','Check the recorded observations','Summarize the reviewed observations'];
const passage='A synthetic observation framework has three steps:\n'+labels.map((x,i)=>`${i+1}. ${x}`).join('\n');
const question='Explain the 3 steps of the synthetic observation framework.';
const baseSource={id:'S1',topicId:'T1',title:'Synthetic observation framework',url:'https://example.edu/example',content:passage};
const t={id:'T1',question,candidates:['Synthetic observation framework'],sources:[baseSource]};
const candidate={name:'Synthetic observation framework',sourceId:'S1',passage,items:labels};
const json=content=>({choices:[{message:{content:typeof content==='string'?content:JSON.stringify(content)},finish_reason:'stop'}]});
let calls=[],events=[],failOther=true;const failedStreams=new Set();
class FakeOpenAI{constructor(){this.chat={completions:{create:async req=>{
  calls.push(req);const system=req.messages[0].content;
  if(req.stream&&failedStreams.has(req.model)){const err=Error('Mock 503');err.status=503;throw err;}
  if(req.stream)return (async function*(){yield {choices:[{delta:{content:labels.map((x,i)=>`${i+1}. ${x}`).join('\n')},finish_reason:'stop'}]};})();
  if(system.startsWith('Academic framework discovery')){events.push('discovery');return json({topics:JSON.parse(req.messages[1].content).map(x=>({id:x.id,candidates:['Synthetic observation framework'],query:'synthetic observation framework original source'}))});}
  if(system.startsWith('Academic evidence-first extraction')){const x=JSON.parse(req.messages[1].content);return json({topics:[{id:x.id,frameworks:[{...candidate,sourceId:x.sources[0].id}]}]});}
  if(system.includes('conservative academic evidence auditor')){const x=JSON.parse(req.messages[1].content);if(failOther&&req.model!==superModel){const err=Error('503');err.status=503;throw err;}const topic=x.evidence[0],src=topic.sources[0];return json({topics:[{id:topic.id,status:'supported',frameworkSourceId:src.id,frameworkName:candidate.name,issues:[],citations:x.answer.filter(l=>labels.some(a=>l.text.includes(a))).map(l=>({line:l.line,id:src.id,claim:labels.find(a=>l.text.includes(a)),quote:labels.find(a=>l.text.includes(a))}))}],issues:[]});}
  return json({academic:false,search:false,topics:[]});
}}};}}
globalThis.FakeOpenAI=FakeOpenAI;process.env.NVIDIA_API_KEY='dummy';delete process.env.GEMINI_API_KEY;delete process.env.GOOGLE_API_KEY;
const m=await import('data:text/javascript;base64,'+Buffer.from(stubs+source+'\nexport {matchFramework,prepareFrameworks,generationEvidence,frameworkItemNumber,extractedSequenceMatches,auditResult,checkAcademic,stripUnapprovedOccurrences,sectionsFor,retrieveTopics,makeTopics,rankSources,idsIn,frameworkRows,numberRuns,referenceLead,discoverFrameworks,exactMath,plainContract,contractIssues,explicitTopics,extractNumberedPassages,retrieveReferenceLead,providerClient,collaborationModels,collectModelDrafts,imageIntent,cloudImage,imageSettings,imageDimensions,HYDROGEN,requestPolicy,routineRequest,firstResponseBudget,answeringModels,providerFailure};').toString('base64'));
const signal=new AbortController().signal;
const check=(name,fn)=>{fn();console.log('OK '+name);};
const extracted=m.matchFramework(candidate,t);const evidence={topics:[{...t,extractedFrameworks:[extracted]}],sources:[baseSource],omitted:0};
const draft=labels.map((x,i)=>`${i+1}. ${x}`).join('\n');
const claims=labels.map((x,i)=>({id:'S1',line:i+1,quote:x,claim:x}));
const raw={topics:[{id:'T1',status:'supported',issues:[],citations:claims,frameworkSourceId:'S1',frameworkName:candidate.name}]};
check('literal source passage and exact label order accepted; fabricated or reordered labels rejected',()=>{assert.ok(extracted);assert.equal(extracted.actualExtractedCount,3);assert.equal(m.matchFramework({...candidate,items:[labels[1],labels[0],labels[2]]},t),null);assert.equal(m.matchFramework({...candidate,passage:passage+' invented'},t),null);assert.equal(m.matchFramework({...candidate,sourceId:'S99'},t),null);});
check('audit can restore missing citations with literal evidence',()=>{const a=m.auditResult(raw,draft,evidence);assert.equal(a.complete,true);assert.equal(a.occurrences.length,3);assert.equal((m.stripUnapprovedOccurrences(draft,a).match(/\[S1\]/g)||[]).length,3);});
check('missing items and incorrect labels cannot receive a complete result',()=>{const d=labels.slice(0,2).map((x,i)=>`${i+1}. ${x}`).join('\n');assert.equal(m.auditResult(raw,d,evidence).complete,false);assert.match(m.auditResult(raw,d,evidence).issues.join(' '),/count|sequence/);});
check('an unsupported citation cannot be rescued by a fabricated quote',()=>{const r=structuredClone(raw);r.topics[0].citations[0].quote='Nonexistent invented supporting excerpt';assert.equal(m.auditResult(r,draft,evidence).complete,false);assert.equal(m.auditResult(r,draft,evidence).occurrences.length,2);});
check('mixed explicit marker and matched heading preserve separate topics',()=>{const e={topics:[t,{...t,id:'T2',question:'Explain the 7 layers of the OSI model.'}]};const a=m.sectionsFor('[topic: T1]\n## 1. Synthetic observation framework\nFirst topic\n## 2. The 7 layers of the OSI model\nSecond topic',e);assert.ok(a.get('T1').some(l=>l.text==='First topic'));assert.ok(a.get('T2').some(l=>l.text==='Second topic'));assert.ok(!a.get('T1').some(l=>l.text==='Second topic'));});
check('Codd-style rule numbers and Markdown table rows are counted; topic headings are not',()=>{assert.equal(m.frameworkItemNumber('- **Rule 0: Foundation** — Explanation'),0);assert.equal(m.frameworkItemNumber('| **2** | Example |'),2);assert.equal(m.frameworkItemNumber('## 3. A topic heading'),null);});
check('real output shape: long question qualifiers do not lose shorter matching heading or nested tables',()=>{
  const e={topics:[{id:'T1',question:'Explain the 11 steps of the research process.'},{id:'T2',question:'Explain the 5 stages of group development, including their historical development.'},{id:'T3',question:'Explain the 6 levels of Bloom’s taxonomy, distinguishing the original and revised versions.'}]};
  const a='## 1. The 11 Steps of the Research Process\n1. Example\n## 2. The 5 Stages of Group Development\n### Historical development\nSome background\n### The five stages\n| **1. Forming** | explanation |\n| **2. Storming** | explanation |\n## 3. The 6 Levels of Bloom’s Taxonomy\n### Original version\n| 1. Knowledge | recall |';
  const sec=m.sectionsFor(a,e);assert.ok(sec.get('T2').some(l=>l.text.includes('Forming')));assert.ok(!sec.get('T1').some(l=>l.text.includes('Forming')));assert.ok(sec.get('T3').some(l=>l.text.includes('Knowledge')));assert.equal(m.frameworkRows(sec.get('T2'),e.topics[1]).length,2);
});
check('grouped citations are parsed and removed independently; unverified and malformed references cannot leak',()=>{
  const line='Claim [S4, S5, S6] [S1 candidates]';assert.deepEqual(m.idsIn(line),['S4','S5','S6']);const result=m.stripUnapprovedOccurrences(line,{occurrences:['1:S5']});assert.match(result,/\[S5\]/);assert.doesNotMatch(result,/S1|S4|S6/);
});
check('multiple framework versions are counted separately, and label-based rows are recognized',()=>{
  const a=Array.from({length:3},(_,i)=>({line:i+1,text:`| ${i+1}. ${labels[i]} | details |`}));const b=a.map(l=>({...l,line:l.line+6}));const runs=m.numberRuns(m.frameworkRows([...a,...b],evidence.topics[0]));assert.deepEqual(runs.map(r=>r.length),[3,3]);const letterRows=labels.map((label,i)=>({line:i+1,text:`| **${'ABC'[i]}** | **${label} (X)** | explanation |`}));assert.equal(m.frameworkRows(letterRows,evidence.topics[0]).length,3);assert.ok(m.extractedSequenceMatches(extracted,letterRows));
});
const prepared=await m.prepareFrameworks(new FakeOpenAI(),{topics:[t],sources:[baseSource]},signal);assert.equal(prepared.topics[0].extractedFrameworks.length,1);console.log('OK evidence-first extraction invokes structured model and preserves validated labels');
const audited=await m.checkAcademic(new FakeOpenAI(),draft,evidence,question,'',signal,superModel);assert.equal(audited.complete,true);assert.deepEqual(audited.selfReviewed,['T1']);assert.ok(!calls.some(r=>r.model==='nvidia/nemotron-3-super-120b-a12b'));console.log('OK independent reviewer failures fall back to explicitly tracked self-review');
const fakeFetch=async(url,opts)=>{const b=JSON.parse(opts.body);if(url.endsWith('/search')){events.push('search');return Response.json({results:[{url:baseSource.url,title:baseSource.title,content:passage,score:0.99}]});}return Response.json({results:b.urls.map(url=>({url,raw_content:passage+'\nAdditional context about the synthetic observation framework.'}))});};
events=[];const retrieved=await m.retrieveTopics({academic:true,topics:m.makeTopics([question],true),omitted:0},signal,fakeFetch,'dummy',new FakeOpenAI());assert.equal(events[0],'search');assert.ok(events.includes('discovery'));assert.ok(retrieved.sources.length);console.log('OK broad retrieval starts before discovery, focused results remain scoped');
process.env.NVIDIA_API_KEY='dummy';process.env.TAVILY_API_KEY='dummy';globalThis.fetch=fakeFetch;
const response=await m.default.fetch(new Request('https://example.test/api/chat',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:question}],modelPreference:superModel,web:true,temporary:true}),headers:{'content-type':'application/json'}}));const text=(await response.text()).split('\n').filter(l=>l.startsWith('data: ')&&l!=='data: [DONE]').map(l=>JSON.parse(l.slice(6))).filter(x=>typeof x==='string').join('');assert.equal(response.status,200);assert.match(text,/Review method:.*self-review/);assert.match(text,/Cited sources/);assert.match(text,/model-assisted review found support/);console.log('OK full mocked streaming handler, citations, and honest self-review disclosure');
console.log('Local checks completed. Providers, database, and network were simulated; no live deployment or accuracy benchmark was performed.');

// Regressions from the user's four-question live response (reduced to the relevant structure).
check('numbered ISTQB framework does not count repeated labels in an unnumbered comparison table',()=>{
  const items=['Testing shows defects','Exhaustive testing is impossible','Early testing','Defects cluster together','Tests wear out','Testing is context dependent','Absence-of-defects fallacy'];
  const topic={question:'Explain the 7 principles of software testing.',extractedFrameworks:[{items}]};
  const lines=[...items.map((x,i)=>({line:i+1,text:`${i+1}. **${x}** — Explanation.`})),{line:11,text:'| Pesticide paradox | Tests wear out | Explanation |'},{line:12,text:'| Absence-of-errors fallacy | Absence-of-defects fallacy | Explanation |'}];
  assert.equal(m.frameworkRows(lines,topic).length,7);
});
check('Tuckman alias in extracted source does not cause a false sequence mismatch',()=>{
  const items=['Forming','Storming','Norming','Performing','Adjourning or mourning'];
  const lines=items.map((x,i)=>({line:i+1,text:`| **${i+1}. ${i===4?'Adjourning':x}** | Explanation. |`}));
  assert.equal(m.extractedSequenceMatches({items},lines),true);
  assert.equal(m.extractedSequenceMatches({items},[...lines].reverse()),false);
});
check('an explicit count correction is distinguished from missing items; unreviewed content stays unverified',()=>{
  const t={id:'T1',question:'Explain the 9 layers of the OSI model.',sources:[baseSource]};
  const draft='**Correction:** The OSI model has **7 layers, not 9**.\n'+['Physical','Data Link','Network','Transport','Session','Presentation','Application'].map((l,i)=>`| ${i+1} | ${l} |`).join('\n');
  const audit=m.auditResult(null,draft,{topics:[t],sources:[baseSource]});
  assert.equal(audit.complete,false);assert.equal(audit.approved.length,0);
  assert.ok(audit.issues.some(x=>x.includes('explicitly corrects the requested count')));
});
check('an unrelated retrieved candidate does not become a mandatory framework without reviewer selection',()=>{
  const t={id:'T1',question:'Explain the 3 steps of the research process.',sources:[baseSource],extractedFrameworks:[{items:['First unrelated','Second unrelated','Third unrelated']}]};
  const audit=m.auditResult(null,'1. Topic\n2. Analysis\n3. Report',{topics:[t],sources:[baseSource]});
  assert.equal(audit.complete,false);assert.ok(!audit.issues.some(x=>x.includes('alternative framework')));
});
check('bibliography hints preserve explicit source requests and prioritize a matching textbook URL',()=>{
  assert.match(m.referenceLead('Explain the 11 steps of the research process.').name,/Kothari/);
  assert.equal(m.referenceLead('Explain the research process according to Kean University.'),null);
  const q={question:'Explain the 11 steps of the research process.',candidates:[]};
  const sources=m.rankSources([{url:'https://example.edu/research',title:'Research process',content:'Research process steps',score:1},{url:'https://www.tnteu.ac.in/pdf/library/research_methodology/kothari.pdf',title:'Research Methodology',content:'Research process steps',score:0.5}],q,true);
  assert.match(sources[0].url,/tnteu/);
});
check('citation removal cleans orphan spaces without approving the citations',()=>{
  assert.equal(m.stripUnapprovedOccurrences('Claim [S1].',{occurrences:[]}), 'Claim.');
});
console.log('Additional targeted regression checks completed; no live API calls.');

check('mixed mathematical prompts retain every independently asked topic',()=>{
  assert.equal(m.explicitTopics('Answer all questions.\n1. Solve a recurrence.\n2. Prove a theorem.\n3. Calculate a probability.\n4. Explain the model.').length,4);
  assert.equal(m.explicitTopics('Create a PowerPoint presentation.\n1. Explain the model.\n2. Explain the architecture.').length,1);
});
check('exact binomial arithmetic supports previously unseen inputs and avoids biased tosses',()=>{
  assert.equal(m.exactMath('Probability of exactly three heads in seven fair coin tosses')[0].fraction,'35/128');
  assert.equal(m.exactMath('Probability of exactly two heads in five fair coin tosses')[0].fraction,'5/16');
  assert.equal(m.exactMath('Probability of exactly 0 heads in 4 fair coin flips')[0].fraction,'1/16');
  assert.equal(m.exactMath('Probability of exactly 2 heads in 4 fair but dependent coin tosses').length,0);
});
check('bounded egg-drop minimax computation generalizes beyond the benchmark',()=>{
  const v=m.exactMath('Solve the two-egg, 100-floor problem and prove optimal.')[0];assert.equal(v.minimumWorstCaseDrops,14);assert.equal(v.previousCapacity,91);assert.equal(v.capacity,105);
  assert.equal(m.exactMath('Solve the 3 egg 100 floor drop problem')[0].minimumWorstCaseDrops,9);
  assert.equal(m.exactMath('Solve the 1 egg 25 floor drop problem')[0].minimumWorstCaseDrops,25);
});
check('plain text word count and paragraph sentence constraints are computed rather than guessed',()=>{
  const c=m.plainContract('Explain the topic in exactly 5 words.');assert.deepEqual(m.contractIssues('One two three four five.',c),[]);assert.equal(m.contractIssues('One two.',c).length,1);
  const p=m.plainContract('Explain DBMS in exactly two paragraphs, each containing exactly three sentences.');assert.equal(p.paragraphs,2);assert.equal(p.each.n,3);assert.deepEqual(m.contractIssues('One. Two. Three.\n\nFour. Five. Six.',p),[]);
  assert.equal(m.plainContract('Explain the 7 principles of testing and cite the syllabus.'),null);
  assert.equal(m.plainContract('Explain it in exactly 100 words and search the web.'),null);
  assert.ok(m.contractIssues('# Heading\n- Item',m.plainContract('Explain it without using headings or tables.')).length);
});
check('an inline enumeration in local course material is retained without an LLM; unrelated lists are rejected',()=>{
  const question='Explain the 3 steps of the synthetic observation framework.';
  const local={...baseSource,kind:'attachment',title:'Course notes',content:'The synthetic observation framework has these stages: (1) Gather records; (2) Examine the entries; and (3) Report the observations.'};
  const found=m.extractNumberedPassages({question,sources:[local]});assert.equal(found.length,1);assert.equal(found[0].name,'Course notes');assert.deepEqual(found[0].items,['Gather records','Examine the entries','Report the observations']);
  assert.equal(m.extractNumberedPassages({question,sources:[{...local,content:'A cooking recipe: (1) Stir flour; (2) Add water; (3) Bake bread.'}]}).length,0);
  assert.equal(m.extractNumberedPassages({question,sources:[{...local,kind:'web'}]}).length,0);
});
check('source hints respect explicitly requested alternative textbooks and editions',()=>{
  assert.equal(m.referenceLead('Explain research process according to Kean University.'),null);
  assert.match(m.referenceLead('Explain research process according to C.R. Kothari.').name,/Kothari/);
  assert.equal(m.referenceLead('Explain software testing principles according to ISTQB v3.1.'),null);
  assert.ok(m.referenceLead('Explain the 12 principles of Agile software development.').urls.includes('https://agilemanifesto.org/principles.html'));
});
let directCalls=0;
const seedTopic={id:'T1',question:'Explain the 11 steps of the research process.'};
const mockPrimary=async(url,opts)=>{directCalls++;assert.ok(url.endsWith('/extract'));const {urls}=JSON.parse(opts.body);return Response.json({results:urls.map(url=>({url,raw_content:'The research process uses several activities. The following order concerning various steps provides a useful research process example. '+Array.from({length:11},(_,i)=>`(${i+1}) Synthetic label ${i+1}`).join('; ')+'.'}))});};
const seeded=await m.retrieveReferenceLead(seedTopic,signal,mockPrimary,'dummy');assert.equal(seeded.length,1);assert.match(seeded[0].url,/tnteu/);assert.equal(seeded[0].directReference,true);
await m.retrieveReferenceLead(seedTopic,signal,mockPrimary,'dummy');assert.equal(directCalls,1);console.log('OK direct bibliography extraction and warm-cache reuse (mock public source)');
check('a citation on one claim cannot approve a second unsupported substantive line',()=>{
  const unsupported=draft+'\nThis additional sweeping factual assertion is unsupported by any of the sources.';
  const result=m.auditResult(raw,unsupported,evidence);assert.equal(result.complete,false);assert.match(result.issues.join(' '),/substantive line/);
});
console.log('V5.4 targeted checks completed. All external providers are simulated.');
check('a missed preferred source sequence is reported even when no reviewer returns',()=>{
  const local={...baseSource,kind:'attachment',title:'Course notes',content:'The synthetic observation framework has these stages: (1) Gather records; (2) Examine the entries; and (3) Report the observations.'};
  const t2={...t,sources:[local]};t2.extractedFrameworks=m.extractNumberedPassages(t2);
  assert.equal(t2.extractedFrameworks.length,1);
  const result=m.auditResult(null,'1. Collect samples\n2. Process values\n3. Draw graphs',{topics:[t2],sources:[local]});
  assert.equal(result.complete,false);assert.match(result.issues.join(' '),/preferred reference contains a literal ordered sequence/);
});
const deadClient={chat:{completions:{create:async()=>{const e=Error('503 Service unavailable');e.status=503;throw e;}}}};
const noReviewer=await m.checkAcademic(deadClient,draft,evidence,question,'',signal,superModel,5000);assert.equal(noReviewer.complete,false);assert.equal(noReviewer.approved.length,0);assert.equal(noReviewer.reviewUnavailable,true);console.log('OK total reviewer outage stays unverified (no false citations)');
console.log('V5.4 outage and source-sequence regression checks completed.');
// Regression fixture reproduces the heading, list and table formatting in the latest live output.
const liveQuestions=['Explain the 11 steps of the research process.','Explain the 7 principles of software testing.','Explain the 9 layers of the OSI model.','Solve the two-egg, 100-floor problem and prove that your solution is optimal.','Calculate the probability of getting exactly three heads in seven fair coin tosses.'];
const kLabels=['formulating the research problem','extensive literature survey','developing the hypothesis','preparing the research design','determining sample design','collecting the data','execution of the project','analysis of data','hypothesis testing','generalisations and interpretation','preparation of the report or presentation of the results'];
const testLabels=['Testing shows the presence, not the absence of defects','Exhaustive testing is impossible','Early testing saves time and money','Defects cluster together','Tests wear out','Testing is context dependent','Absence-of-defects fallacy'];
const osiLabels=['Physical','Data Link','Network','Transport','Session','Presentation','Application'];
const kFramework={name:'Research process',sourceId:'S1',items:kLabels,method:'literal inline enumeration',actualExtractedCount:11};
const latestEvidence={topics:liveQuestions.map((question,i)=>({id:'T'+(i+1),question,sources:i===0?[{...baseSource,url:'https://www.tnteu.ac.in/pdf/library/research_methodology/kothari.pdf',content:kLabels.join('; ')}]:[],extractedFrameworks:i===0?[kFramework]:[]})),sources:[baseSource]};
const latestDraft=['# Answers to Your Five Questions','---','## 1. The 11 Steps of the Research Process (per C. R. Kothari)','The following sequence is from Kothari.',...kLabels.map((x,i)=>`${i+1}. **${x.replace('generalisations','generalizations')}** – Explanation.`),'---','## 2. The 7 Principles of Software Testing (ISTQB Foundation Level v4.0.1)','| # | Principle | Core Idea |','|---|---|---|',...testLabels.map((x,i)=>`| ${i+1} | **${x}** | Explanation |`),'---','## 3. The OSI Model Has 7 Layers, Not 9','| Layer | Name | Primary Responsibility |','|---|---|---|',...osiLabels.map((x,i)=>`| ${i+1} | **${x}** | Explanation |`),'---','## 4. Two-Egg, 100-Floor Problem: Optimal Solution and Proof','### Problem Restatement','### Optimal Strategy','Minimum worst-case drops = 14.','### Proof of Optimality','F(13,2) = 91; F(14,2) = 105.','---','## 5. Probability of Exactly 3 Heads in 7 Fair Coin Tosses','### Assumptions','Fair, independent tosses.','### Calculation (Binomial Distribution)','Result: 35/128 [computed result; confirmed by S13, S14].','---','### Summary Table','| 1 | unrelated repeated content |'].join('\n');
check('latest live five-question heading layout is partitioned without false zero counts',()=>{
  const sections=m.sectionsFor(latestDraft,latestEvidence);
  assert.deepEqual(latestEvidence.topics.slice(0,3).map(t=>m.frameworkRows(sections.get(t.id),t).length),[11,7,7]);
  assert.ok(m.extractedSequenceMatches(kFramework,sections.get('T1')));
  assert.ok(sections.get('T4').some(l=>l.text.includes('drops = 14')));
  assert.ok(sections.get('T5').some(l=>l.text.includes('35/128')));
  assert.ok(!sections.get('T5').some(l=>l.text.includes('unrelated repeated content')));
  const audit=m.auditResult(null,latestDraft,latestEvidence);
  assert.doesNotMatch(audit.issues.join('\n'),/0 numbered items found|preferred reference contains a literal ordered sequence/);
  assert.match(audit.issues.join('\n'),/explicitly corrects the requested count/);
  assert.equal(audit.complete,false);
});
check('missing sections are disclosed as parser failure rather than zero framework items',()=>{
  const r=m.auditResult(null,'# General discussion\nSome text without identifiable headings.',latestEvidence);
  assert.match(r.issues.join('\n'),/section could not be reliably located/);
  assert.doesNotMatch(r.issues.join('\n'),/0 numbered items found/);
});
check('nonstandard embedded citation notes cannot leak unapproved IDs',()=>{
  const out=m.stripUnapprovedOccurrences('35/128 [computed result; confirmed by S13, S14].',{occurrences:[]});
  assert.doesNotMatch(out,/S13|S14/);
});
check('only simple source-free calculations bypass documentary review; full-request source requirements override',()=>{
  const topics=m.makeTopics(liveQuestions,true,liveQuestions.join('\n'));
  assert.deepEqual(topics.map(t=>t.calculationOnly),[false,false,false,true,true]);
  assert.ok(m.makeTopics(liveQuestions,true,'Cite authoritative sources for every answer.\n'+liveQuestions.join('\n')).every(t=>!t.calculationOnly));
  assert.equal(m.makeTopics([liveQuestions[4]+' and compare other probability models.'],true)[0].calculationOnly,false);
  assert.equal(m.makeTopics([liveQuestions[4]],true,'Use the attached textbook.')[0].calculationOnly,false);
  const e={...latestEvidence,topics:latestEvidence.topics.map((t,i)=>({...t,calculationOnly:topics[i].calculationOnly}))};
  const audit=m.auditResult(null,latestDraft,e);
  assert.ok(!audit.issues.some(x=>/^T[45]:/.test(x)));
  assert.equal(audit.complete,false); // three factual topics have not been verified
});
const mathOnlyPlan={academic:true,topics:m.makeTopics(liveQuestions,true,liveQuestions.join('\n')).filter(t=>t.calculationOnly),omitted:0};
let mathNetworkCalls=0;
const mathRetrieved=await m.retrieveTopics(mathOnlyPlan,signal,async()=>{mathNetworkCalls++;throw Error('Unexpected external lookup');},'dummy');
assert.equal(mathNetworkCalls,0);assert.deepEqual(mathRetrieved.topics.map(t=>t.id),['T4','T5']);assert.equal(mathRetrieved.sources.length,0);console.log('OK source-free computation topics preserve IDs and consume no documentary retrieval calls');
console.log('V5.4.1 regression checks completed. Local/mock checks only; no live provider or deployment validation.');

// V6 provider isolation, partial failure recovery, image routing and model selection checks.
const hydrogen=m.HYDROGEN, providerCalls=[];
const spy=provider=>({chat:{completions:{create:async (params)=>{providerCalls.push({provider,params});return json('analysis');}}}});
const routed=m.providerClient(spy('NVIDIA'),spy('Google'));
await routed.chat.completions.create({model:hydrogen,chat_template_kwargs:{enable_thinking:true},temperature:0.2,top_p:0.95,messages:[],max_tokens:100});
await routed.chat.completions.create({model:superModel,chat_template_kwargs:{enable_thinking:false},messages:[]});
assert.equal(providerCalls[0].provider,'Google');assert.equal(providerCalls[0].params.reasoning_effort,'high');assert.equal('chat_template_kwargs' in providerCalls[0].params,false);assert.equal(providerCalls[1].provider,'NVIDIA');assert.ok(providerCalls[1].params.chat_template_kwargs);console.log('OK V6 provider isolation and Google-specific parameters');
await assert.rejects(m.providerClient(spy('NVIDIA'),null).chat.completions.create({model:hydrogen}),/not configured/);console.log('OK missing Google credentials fail without routing to NVIDIA');
process.env.GEMINI_API_KEY='mock-google';
const team=m.collaborationModels(superModel,'collaborate',true,false,null);assert.equal(team.length,3);assert.ok(team.includes(hydrogen));assert.ok(!team.includes(superModel));assert.equal(m.collaborationModels(superModel,'instant',true,false,null).length,0);assert.equal(m.collaborationModels(superModel,'auto',false,false,null).length,0);assert.equal(m.collaborationModels(superModel,'auto',true,false,null).length,1);assert.equal(m.collaborationModels(superModel,'collaborate',true,false,{}).length,0);console.log('OK maximum intelligence uses three distinct contributors; instant and strict format skip ensemble');
const parallel={chat:{completions:{create:async req=>{if(req.model===hydrogen){const e=Error('503');e.status=503;throw e;}return json('independent analysis');}}}};
const drafts=await m.collectModelDrafts(parallel,team,[{role:'user',content:'question'}],signal,5000);assert.equal(drafts.length,2);assert.ok(drafts.every(x=>x.model!==hydrogen));console.log('OK collaboration retains successful drafts when a provider fails');
check('image generation/editing bypass text routing',()=>{assert.equal(m.imageIntent('Create an image of a mountain'), 'generate');assert.equal(m.imageIntent('Edit this image: change background',true),'edit');assert.equal(m.imageIntent('Explain how to generate an image'),null);});
const fakePng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nO3NMQEAAAjDMMDp/JvABHypgKaT1GfzegcAAAAAAAAAAACHLVcbAWOWhMKXAAAAAElFTkSuQmCC','base64');
const img=await m.cloudImage('Create an image of mountains',[],{account:'dummy',token:'dummy',signal,fetcher:async(url,opt)=>{assert.match(url,/flux-2-klein-9b/);assert.ok(opt.body instanceof FormData);assert.equal(opt.body.get('width'),'1536');return new Response(fakePng,{headers:{'Content-Type':'image/png'}});}});assert.equal(img.mime,'image/png');assert.equal(img.width,32);assert.match(img.warning,/provider returned 32 × 32/);console.log('OK mocked FLUX image request, valid PNG header and output-size warning (not actual image rendering)');
console.log('V6 checks complete; no live credentials or live API calls used.');

// Release: exercise actual deterministic policy and full streamed handler with mocked providers.
check('routine definitions and greetings use direct generation',()=>{
 for(const q of ['Hi','What is DBMS?','Which model are you running on?','What is a variable?','Explain binary search'])assert.equal(m.requestPolicy(q,'auto',false).fast,true,q);
});
check('source requests, fresh facts, files, strict output and deep questions retain dedicated paths',()=>{
 for(const q of ['Explain the 11 steps of the research process','What is the latest Gemini model?','Explain SQL with references','Prove a theorem','What is a primary key? Cite the source.','Explain in exactly 100 words.','Summarize this <file name="test">sample</file>'])assert.equal(m.requestPolicy(q,'auto',false).fast,false,q);
 assert.equal(m.requestPolicy('What is DBMS?','auto',true).fast,false);
 assert.equal(m.requestPolicy('What is DBMS?','research',false).research,true);
 assert.equal(m.requestPolicy('What is DBMS?','study',false).academic,true);
 assert.equal(m.requestPolicy('What is DBMS?','auto',false,true).fast,false);
 assert.equal(m.requestPolicy('Latest model','auto',false,false,false).research,false);
 assert.equal(m.requestPolicy('Solve the two-egg, 100-floor problem and prove that your solution is optimal.','auto',false).research,false);
});
check('manual model lock, independent provider timeout budget, no accidental substitution',()=>{
 assert.deepEqual(m.answeringModels(hydrogen,superModel,false,{}),[hydrogen]);
 assert.equal(m.firstResponseBudget(hydrogen,true,false),120000);
 assert.equal(m.firstResponseBudget(hydrogen,true,true),35000);
 assert.equal(m.firstResponseBudget(hydrogen,true,false,true),35000);
 assert.equal(m.firstResponseBudget(hydrogen,false,true),35000);
 assert.match(m.providerFailure(hydrogen,Error('Request timed out')),/manual model selection was respected/);
});
check('strict exclusions are not broadened: no headings can still allow a table',()=>{
 const c=m.plainContract('Explain the concept without using headings.');assert.equal(m.contractIssues('| A | B |',c).length,0);assert.equal(m.contractIssues('# Heading',c).length,1);
});
let lookupCount=0;globalThis.fetch=async()=>{lookupCount++;throw Error('unexpected web lookup');};
calls=[];process.env.TAVILY_API_KEY='mock-tavily';
const sendRequest=async (data)=>{const response=await m.default.fetch(new Request('https://example.test/api/chat',{method:'POST',body:JSON.stringify(data),headers:{'content-type':'application/json'}}));const text=await response.text();return {status:response.status,events:response.status===200?text.split('\n').filter(l=>l.startsWith('data: ')&&l!=='data: [DONE]').map(l=>JSON.parse(l.slice(6))):[],text};};
const baseRequest={messages:[{role:'user',content:'What is DBMS?'}],modelPreference:hydrogen,mode:'auto',web:true,temporary:true,older:'old conversation text'};
const quickResponse=await sendRequest(baseRequest);
assert.equal(quickResponse.status,200);assert.equal(calls.length,1);assert.equal(calls[0].model,hydrogen);assert.equal(calls[0].reasoning_effort,'low');assert.equal(calls[0].stream,true);assert.equal(lookupCount,0);assert.ok(quickResponse.events.some(x=>x?.model===hydrogen));assert.ok(quickResponse.events.some(x=>typeof x==='string'));assert.match(quickResponse.text,/data: \[DONE\]/);console.log('OK full mocked manual Gemini quick request uses one streamed Gemini call and zero searches');
calls=[];const autoResponse=await sendRequest({...baseRequest,modelPreference:'auto'});assert.equal(autoResponse.status,200);assert.equal(calls.length,1);assert.equal(calls[0].model,superModel);assert.equal(lookupCount,0);console.log('OK full mocked Auto quick request uses one NVIDIA call and no classifier/search');
const bad=await sendRequest({...baseRequest,modelPreference:'unknown-model'});assert.equal(bad.status,400);console.log('OK unknown model is rejected explicitly');
failedStreams.add(hydrogen);calls=[];const lockedFailure=await sendRequest(baseRequest);
assert.equal(calls.length,1);assert.equal(calls[0].model,hydrogen);assert.ok(lockedFailure.events.some(e=>e?.error&&/manual model selection was respected/.test(e.error)));assert.match(lockedFailure.text,/data: \[DONE\]/);failedStreams.clear();console.log('OK full handler manual Gemini failure never substitutes NVIDIA');
failedStreams.add(superModel);calls=[];const fallbackResponse=await sendRequest({...baseRequest,modelPreference:'auto'});assert.equal(calls.length,2);assert.equal(calls[1].model,hydrogen);assert.ok(fallbackResponse.events.some(e=>e?.model===hydrogen));failedStreams.clear();console.log('OK full handler Auto falls back to Gemini on NVIDIA failure');
console.log('Release checks completed. Providers and database mocked; no live calls or real timeout intervals tested.');

// V7.1: dimensions, quality tiers, exact prompt preservation, provider failure and image validation.
check('quality settings preserve explicit dimensions, seed and orientation',()=>{
 assert.deepEqual(m.imageDimensions('Create an image 16:9',[]),[1536,864]);
 assert.deepEqual(m.imageDimensions('Create an image 9:16',[]),[864,1536]);
 assert.deepEqual(m.imageDimensions('Create an image 1920x1080',[]),[1920,1080]);
 assert.deepEqual(m.imageDimensions('Create an image of a square',[],'fast'),[1024,1024]);
 assert.deepEqual(m.imageDimensions('Edit this image: change color',[{width:480,height:240}]),[1536,768]);
 assert.equal(m.imageSettings('Create an image, seed 42','studio').seed,42);
 assert.equal(m.imageSettings('Create an image','studio').steps,25);
 assert.equal(m.imageSettings('Create an image 4K','high').resolutionLimited,true);
 assert.throws(()=>m.imageSettings('Create an image 3840x2160'),/unsupported dimensions/);
 assert.throws(()=>m.imageSettings('Create an image','bogus'),/unknown quality/);
});
check('direct visual prompts and explanatory tasks are separated',()=>{
 assert.equal(m.imageIntent('Draw a fox in a forest'),'generate');
 assert.equal(m.imageIntent('Create a concept art of a robot'),'generate');
 assert.equal(m.imageIntent('Draw a flowchart for this algorithm'),null);
 assert.equal(m.imageIntent('Explain how to draw a fox'),null);
});
for(const quality of ['fast','high','studio']){
 const prompt='Edit this image: change only the background to blue. Keep the text “EXACT”. 1024x768 seed 42';
 const result=await m.cloudImage(prompt,[{bytes:Buffer.from('reference'),width:300,height:400}],{quality,account:'dummy',token:'dummy',signal,fetcher:async(url,opt)=>{
  assert.match(url,quality==='studio'?/flux-2-dev$/:quality==='high'?/flux-2-klein-9b$/:/flux-2-klein-4b$/);
  assert.equal(opt.body.get('width'),'1024');assert.equal(opt.body.get('height'),'768');assert.equal(opt.body.get('seed'),'42');assert.equal(opt.body.get('steps'),quality==='studio'?'25':null);
  assert.ok(opt.body.get('prompt').startsWith(prompt));assert.match(opt.body.get('prompt'),/Preserve details/);assert.equal(await opt.body.get('input_image_0').text(),'reference');
  return Response.json({success:true,result:{image:fakePng.toString('base64')}});
 }});assert.equal(result.width,32);assert.equal(result.height,32);console.log('OK '+quality+' multipart routing, seed, exact prompt, reference, and JSON image decoding');
}
await assert.rejects(m.cloudImage('Create an image',[],{account:'dummy',token:'dummy',signal,fetcher:async()=>new Response(Buffer.from([137,80,78,71,13,10,26,10]),{headers:{'content-type':'image/png'}})}),/invalid image header/);console.log('OK reject truncated image header');
let attempted=0;await assert.rejects(m.cloudImage('Create an image',[],{quality:'high',account:'dummy',token:'dummy',signal,fetcher:async()=>{attempted++;return new Response('',{status:429});}}),/quota/);assert.equal(attempted,1);console.log('OK quota failure is explicit and does not silently downgrade or bill retries');

// Full image handler with isolated temporary storage and a real reference JPEG. Never call live APIs.
process.env.CLOUDFLARE_ACCOUNT_ID='test-account';process.env.CLOUDFLARE_API_TOKEN='test-token';
let imageCalls=0;calls=[];
globalThis.fetch=async(url,opt)=>{imageCalls++;assert.match(String(url),/flux-2-dev$/);assert.equal(opt.body.get('steps'),'25');assert.equal(opt.body.get('width'),'1536');assert.equal(opt.body.get('height'),'1024');assert.ok(opt.body.get('input_image_0').size>100);return new Response(fakePng,{headers:{'content-type':'image/png'}});};
const imageResponse=await sendRequest({...baseRequest,imageQuality:'studio',messages:[{role:'user',content:'Edit this image: change only the background.',images:['data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAFAAeADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD7Aooor+fD9oCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//Z']}]});
assert.equal(imageResponse.status,200);assert.equal(imageCalls,1);assert.equal(calls.length,0);assert.ok(imageResponse.events.some(e=>e?.model==='@cf/black-forest-labs/flux-2-dev'));assert.ok(imageResponse.events.some(e=>typeof e==='string'&&e.startsWith('[[ND_TEMP_IMAGE:image/png;base64,')));assert.match(imageResponse.text,/data: \[DONE\]/);console.log('OK full temporary image handler: validated reference, selected Studio, output event, no LLM or web calls');
imageCalls=0;const noRef=await sendRequest({...baseRequest,imageQuality:'studio',messages:[{role:'user',content:'Edit this image: change the background.'}]});assert.equal(imageCalls,0);assert.ok(noRef.events.some(e=>typeof e==='string'&&e.includes('Attach a photo')));console.log('OK full image handler rejects missing edit reference without provider call');
const invalidResolution=await sendRequest({...baseRequest,imageQuality:'high',messages:[{role:'user',content:'Create an image 3840x2160'}]});assert.equal(imageCalls,0);assert.ok(invalidResolution.events.some(e=>typeof e==='string'&&e.includes('unsupported dimensions')));console.log('OK full image handler rejects unavailable resolution before charging quota');

// V7.1.1: reproduce the reported HTTP 400 and preserve the selected quality.
const opts712={account:'test-account',token:'test-token',signal};
const reject712=(code,message,status=400)=>Response.json({success:false,errors:[{code,message}]},{status,headers:{'cf-ray':'1234567890abc-TEST'}});
const sizes712=[];const statuses712=[];
const recovered712=await m.cloudImage('Create an image: BMW S1000RR',[],{...opts712,onStatus:s=>statuses712.push(s),fetcher:async(url,req)=>{
 assert.match(url,/flux-2-klein-9b$/);assert.equal(req.body.get('prompt'),'Create an image: BMW S1000RR');sizes712.push([req.body.get('width'),req.body.get('height')]);
 return sizes712.length===1?reject712(5006,'Invalid dimensions: maximum width and height 1024'):new Response(fakePng,{headers:{'content-type':'image/png'}});
}});
assert.deepEqual(sizes712,[['1536','1536'],['1024','1024']]);assert.match(recovered712.warning,/same selected model/);assert.equal(statuses712.length,1);console.log('OK reported motorcycle prompt, explicit dimensions rejection retries once using same high-quality model');
let attempts712=0;
await assert.rejects(m.cloudImage('Create an image: BMW S1000RR 1536x1536',[],{...opts712,fetcher:async()=>{attempts712++;return reject712(5006,'Invalid width and height');}}),/requested image dimensions/);assert.equal(attempts712,1);console.log('OK explicitly requested resolution never silently reduced');
for(const [code,message,status,expected] of [[5007,'No such model',400,/model available/],[3003,'Missing multipart boundary',400,/multipart request format/],[3036,'Allocation exceeded',429,/daily image quota/],[3040,'No capacity',429,/at capacity/],[5035,'Paid plan required',403,/paid Workers plan/],[5006,'Safety policy rejected request',400,/content checks/],[5006,'Unexpected error: PRIVATE-PROMPT-DO-NOT-ECHO',400,/rejected the image request/]]){
 attempts712=0;await assert.rejects(m.cloudImage('Create an image: BMW S1000RR',[],{...opts712,fetcher:async()=>{attempts712++;return reject712(code,message,status);}}),e=>{assert.match(e.message,expected);assert.match(e.message,new RegExp('Cloudflare code '+code));assert.doesNotMatch(e.message,/PRIVATE-PROMPT-DO-NOT-ECHO|test-token/);return true;});assert.equal(attempts712,1);console.log('OK structured provider error '+code+' / '+status+' classified without blind retry or raw details');
}
attempts712=0;await assert.rejects(m.cloudImage('Create an image: BMW S1000RR',[],{...opts712,fetcher:async()=>{attempts712++;return new Response('Bad request',{status:400});}}),/rejected the image request/);assert.equal(attempts712,1);console.log('OK non-JSON HTTP 400 remains actionable');
await assert.rejects(m.cloudImage('Create an image: BMW S1000RR',[],{...opts712,fetcher:async()=>Response.json({success:false,errors:[{code:3036,message:'Allocation exceeded'}]})}),/daily image quota/);console.log('OK HTTP 200 with success:false is classified correctly');
imageCalls=0;calls=[];globalThis.fetch=async()=>{imageCalls++;return reject712(5007,'Model unavailable');};
const cfFailure712=await sendRequest({...baseRequest,imageQuality:'high',messages:[{role:'user',content:'Create an image: BMW S1000RR'}]});assert.equal(imageCalls,1);assert.equal(calls.length,0);assert.ok(cfFailure712.events.some(e=>typeof e==='string'&&e.includes('Cloudflare code 5007')));assert.match(cfFailure712.text,/data: \[DONE\]/);console.log('OK full request returns actionable error code and closes stream without calling text models');
attempts712=0;await assert.rejects(m.cloudImage('Create an image of a landscape 6:1',[],{...opts712,fetcher:async()=>{attempts712++;return reject712(5006,'Invalid width and height');}}),/requested image dimensions/);assert.equal(attempts712,1);console.log('OK automatic resize does not distort extreme aspect ratios');
check('rewrite and translation tasks do not trigger web calls because of words in supplied text',()=>{
  for(const q of ['Rewrite this: our latest research report is ready.','Translate this into Kannada: the current price is ten rupees.','Proofread: explain the 7 layers of the OSI model.']){const p=m.requestPolicy(q,'auto',false);assert.equal(p.research,false,q);assert.equal(p.academic,false,q);}
  assert.equal(m.requestPolicy('Rewrite this and verify the latest price using official sources.','auto',false).research,true);
});
check('image scene clock times and explicit aspect ratios are distinct; seed bounds are enforced',()=>{
 assert.deepEqual(m.imageDimensions('Create an image of a clock showing 12:30',[]),[1536,1536]);
 assert.deepEqual(m.imageDimensions('Create an image of a train at 9:16 AM',[]),[1536,1536]);
 assert.deepEqual(m.imageDimensions('Create an image of a clock showing 12:30, aspect ratio 16:9',[]),[1536,864]);
 assert.throws(()=>m.imageSettings('Create an image seed -1'),/unsupported seed/);
 assert.throws(()=>m.imageSettings('Create an image seed 999999999999'),/unsupported seed/);
});
check('explicit list, sentence and table-row counts are validated without counting headers or code',()=>{
 const b=m.plainContract('Explain the concept in exactly 3 bullet points.');assert.equal(b.bullets,3);assert.deepEqual(m.contractIssues('- A\n- B\n- C',b),[]);assert.equal(m.contractIssues('- A\n- B',b).length,1);
 const c=m.plainContract('Explain it in exactly two sentences.');assert.equal(c.sentences,2);assert.deepEqual(m.contractIssues('First. Second.',c),[]);
 const d=m.plainContract('Compare Java and C in a table with exactly 2 comparison parameters.');assert.equal(d.tableRows,2);assert.deepEqual(m.contractIssues('| Parameter | Java | C |\n|---|---|---|\n| A | B | C |\n| D | E | F |',d),[]);assert.equal(m.contractIssues('| Parameter | Java | C |\n|---|---|---|\n| A | B | C |',d).length,1);
});
check('long statements and trailing question marks preserve topic boundaries',()=>{
 const long='Arrays and pointers. '.repeat(12000);
 assert.deepEqual(m.explicitTopics(long),[long]);
 assert.deepEqual(m.explicitTopics('What is C? '+long),['What is C? '+long]);
 assert.deepEqual(m.explicitTopics('What is C? What is an array?'),['What is C?','What is an array?']);
});
check('scope-aware evidence headings match the requested unit rather than their ordinal position',()=>{
 const e={topics:[{id:'T1',studyUnit:2,question:'Pointers and C'},{id:'T2',studyUnit:4,question:'Searching'}]};
 const sec=m.sectionsFor('## Unit II\nC topic\n## Unit 4\nLookup',e);
 assert.ok(sec.get('T1').some(l=>l.text==='C topic'));assert.ok(sec.get('T2').some(l=>l.text==='Lookup'));
});
for(const tier of ['high','fast','studio']){
 check(tier+' composition at the aspect ratio limits in both orientations',()=>{
  for(const [a,b] of [[7,1],[1,7],[15,2],[2,15],[9,16],[16,9],[4,5],[4,3],[21,9]]){
   const [w,h]=m.imageDimensions('Create an image with aspect ratio '+a+':'+b,[],tier);
   assert.ok(Math.abs(w/h/(a/b)-1)<=0.03);assert.ok(Math.min(w,h)>=256&&Math.max(w,h)<=1920);
  }
 });
}
for(const end of [33,fakePng.length-1]){
 await assert.rejects(m.cloudImage('Create an image',[],{account:'dummy',token:'dummy',signal,fetcher:async()=>new Response(fakePng.subarray(0,end))}),/incomplete image/);
 console.log('OK truncated PNG rejected at byte '+end);
}
