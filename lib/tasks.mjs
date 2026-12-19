// Local checks are hints for the author and reviewer. No model output is run.
import {cTokens,splitBlocks,taskType} from './verification.mjs';
import {thresholdProblem,thresholdChecks,thresholdIssues} from './threshold.mjs';
import {arithmeticIssues,draftLeakageIssues,cPortabilityIssues} from './answer-checks.mjs';

const countNames='zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const numberOf=s=>/^\d/.test(s)?Number(s.replaceAll(',','')):countNames.indexOf(s.toLowerCase());
const marker=/^\s*(?:#{1,6}\s+)?(?:\*\*)?(challenge|question|task|problem|part|exercise)\s*#?(\d{1,2})(?=\s|[.):*—–-]|$)/i;
const finalRules=/^\s*(?:#{1,6}\s+)?(?:\*\*)?(?:final |overall |global )?(?:response|answer|output|formatting) (?:requirements|rules|format|instructions)\b/i;

// Split at numbered task boundaries only. Nested lists remain with their question.
export function numberedTasks(q){
  if(!/\b(?:challenge|question|task|problem|part|exercise)\s*#?1\b/i.test(q))return null;
  const {prose,proseLines}=splitBlocks(q),lines=q.split(/\r?\n/);
  const starts=[];
  let end=lines.length;
  for(const [i,line] of prose.entries()){
    if(starts.length&&finalRules.test(line)){end=proseLines[i];break;}
    const match=line.match(marker);
    if(!match)continue;
    const label=match[1].toLowerCase();
    if(starts.length&&label!==starts[0].label)continue;
    if(Number(match[2])!==starts.length+1||starts.length>=20)return null;
    starts.push({label,line:proseLines[i]});
  }
  if(starts.length<2)return null;
  return {
    parts:starts.map(({line},i)=>lines.slice(line,starts[i+1]?.line??end).join('\n').trim()),
    global:[...lines.slice(0,starts[0].line),...lines.slice(end)].join('\n')
  };
}

// Remove only the negative phrase when looking for positive source intent.
// Keep a separate veto for network calls, even when the web switch is enabled.
const offlinePhrase=/\b(?:(?:do\s+not|don['’]t|never|avoid|without|no)\s+(?:(?:using|use|perform|run|do|conduct|allow|enable)\s+)?(?:(?:the|a|an|any|live|external)\s+){0,3}(?:(?:web|online|internet)[- ]search(?:es|ing)?|(?:web|internet)(?=\s*(?:[.!?,;:]|$))|brows(?:e|ing)(?:\s+(?:the )?(?:internet|web|online))?|search(?:ing)?(?:\s+(?:the )?(?:internet|web|online))?)|(?:web search|browsing)\s+(?:(?:is|must be)\s+)?(?:off|disabled))\b/gi;
export function webForbidden(q){
  return Boolean(q.match(offlinePhrase))||/\b(?:do not|don['’]t|never|without|avoid)\s+(?:use|using|access|accessing)\s+(?:the\s+)?(?:web|internet)\b/i.test(q);
}
export function sourceIntentText(q){
  return q.replace(offlinePhrase,' ')
    .replace(/\bverify\s+(?:(?:my|your|the|our|these|all|each|own|intermediate)\s+){0,4}(?:calculations?|answers?|solutions?|arithmetic|math|work|proofs?|results?|code|steps?)\b/gi,' ')
    .replace(/\b(?:no|without|do not use|don['’]t use)\s+(?:any\s+)?external\s+(?:references?|sources?|evidence)\b/gi,' ')
    .replace(/\b(?:do not|don't|never|avoid|without|no)\s+(?:(?:make up|invent|hallucinate|fabricate|fabricated|fake|made.up|use|include|add|provide)\s+)?(?:any\s+)?(?:citations?|references?|sources?|evidence|external sources?)(?:[ ,]+(?:or |and )?(?:citations?|references?|sources?|evidence))*/gi,'');
}
export function externalRequest(q){
  const positive=sourceIntentText(q);
  return /\b(?:cite|citations?|references?|sources?|according to|search (?:the web|online|for)|look up|web search|browse|fact.check|official|published|research|peer.reviewed|textbook|external evidence|verify (?:the |this )?(?:news|claim|source|report|quote))\b/i.test(positive);
}
export function selfContained(q,group,type){
  if(externalRequest(q))return false;
  const solve=/\b(?:prove|proof|derive|solve|calculate|compute|implement|debug|algorithm|equation|probability|dry run|given|input|supplied information|test cases?)\b/i;
  if(group)return group.parts.every(p=>solve.test(p)||['reasoning','data','code','audit'].includes(taskType(p)));
  return ['reasoning','code','data'].includes(type)&&
    (solve.test(q)||/\bverify (?:my|your|the|our) (?:calculations?|answer|solution|code|work|proof)\b/i.test(q));
}

export function wantsCProgram(q){
  const s=q.replace(/\s+/g,' ');
  if(/^\s*(?:please\s+)?(?:review|debug|trace|explain|translate|rewrite|quote|audit|critique|proofread|evaluate|check|grade)\b/i.test(s)&&!/\b(?:then|also|and)\s+(?:write|implement|provide|return)\b/i.test(s))return false;
  if(/\b(?:freestanding|snippet only|function only|no main|without (?:a )?main|omit (?:the )?main|do not (?:write|include) (?:a )?main|pseudocode only|intentionally (?:wrong|invalid|broken))\b/i.test(s))return false;
  return /\b(?:write|implement|create|build|provide|generate|give me|produce|return|develop|supply|output)\b.{0,85}?\b(?:c(?:89|90|99|11|17|18|23)? (?:console )?program|program (?:written )?in (?:iso )?c(?:89|90|99|11|17|18|23)?(?!\+))\b/i.test(s);
}
export function hasMain(answer){
  const {blocks}=splitBlocks(answer);
  const sources=blocks.length?blocks.filter(b=>/^(?:c(?:89|90|99|11|17|18|23)?|h|ansi-c|text)?$/.test(b.language)).map(b=>b.text):[answer];
  return sources.some(text=>{
    const code=cTokens(text.replace(/\\\r?\n/g,'')).replace(/^[ \t]*#.*$/gm,'');
    const m=/\b(?:int|signed)\s+(?:\(\s*)?main\b\s*\)?\s*\([^;{}]*\)\s*\{/.exec(code);
    if(!m)return false;
    let depth=1;
    for(let i=m.index+m[0].length;i<code.length;i++){
      if(code[i]==='{')depth++;
      if(code[i]==='}'&&--depth===0)return true;
    }
    return false;
  });
}

// For small explicit integer samples use a different counting algorithm from
// the two-pointer solution. The checker's memory is separate from the answer.
export function pairCheck(q){
  if(!/\bindex pairs?\b/i.test(q)||!/\bsum\b/i.test(q)||/\b(?:modulo|absolute|subarray|unique value|ordered pairs?)\b/i.test(q))return null;
  if((q.match(/=\s*\[/g)||[]).length!==1||(q.match(/\btarget\s*=/gi)||[]).length!==1)return null;
  const array=q.match(/=\s*\[([ \r\n\t,\d+-]{0,4096})\]/);
  const goal=q.match(/\btarget\s*=\s*(-?\d+)\b(?![.,]\d)/i);
  if(!array||!goal)return null;
  const items=array[1].trim()?array[1].split(',').map(v=>v.trim()):[];
  if(items.some(v=>!/^[-+]?\d{1,15}$/.test(v))||goal[1].length>16)return null;
  const t=BigInt(goal[1]),seen=new Map();
  let pairs=0;
  for(const s of items){
    const value=BigInt(s);
    pairs+=seen.get(t-value)||0;
    seen.set(value,(seen.get(value)||0)+1);
  }
  const sample={sampleLength:items.length,sampleTarget:goal[1],indexPairs:pairs};
  const zeros=q.match(/\b([\d,]{1,14}) zeros?\s+with\s+target\s*=?\s*0\b/i);
  if(zeros&&/^\d+(?:,\d{3})*$/.test(zeros[1])){
    const n=BigInt(zeros[1].replaceAll(',',''));
    sample.allZeroLength=String(n);sample.allZeroPairs=String(n*(n-1n)/2n);
  }
  return sample;
}

export function workPlan(q,group=numberedTasks(q)){
  const global=group?.global||q;
  const headings=global.match(/\bexactly\s+(\d{1,2}|[a-z]+)\s+(?:main |top[- ]level )?headings?\b/i);
  const limit=global.match(/\b(under|less than|fewer than|at most|up to|no more than|maximum(?: of)?|max(?:imum)?)\s+(\d{1,6}(?:,\d{3})?)\s+words?\b/i);
  const maxWords=limit?numberOf(limit[2])-Number(/under|less|fewer/i.test(limit[1])):null;
  const count=headings?numberOf(headings[1]):0;
  const sections=(group?.parts||[q]).map((part,i)=>{
    const text=splitBlocks(part).prose.join('\n');
    const program=wantsCProgram(text);
    const survey=!/\b(?:had|included|used|there was|there is|with)\s+no (?:control group|baseline)\b/i.test(text)&&/\b(?:survey|respondents?|responded)\b/i.test(text)&&/\b(?:unsupported|claim|conclude|assumptions?|causation|established)\b/i.test(text);
    const threshold=thresholdProblem(text);
    const pairs=program?pairCheck(text):null;
    const independent=/\b(?:independent|distinct|different|alternate|alternative)\b/i.test(text)&&/\b(?:method|approach|solution|derivation|calculation|counting|argument)s?\b/i.test(text);
    const cause=/\b(?:causal(?:ity)?|causation|caus(?:e|ed)|confounding)\b/i.test(text);
    const demoMatch=threshold&&text.match(/\b(?:demonstrate|example|trace)\b[^\n]{0,160}\bT\s*=\s*(\d{1,6})\b/i);
    const demo=demoMatch?{t:Number(demoMatch[1]),smallestFirst:/\bsmallest\b[^\n]{0,80}\bfirst\b/i.test(text)}:null;
    return {id:i+1,independent,cause,type:program?'code':survey?'data':taskType(text)||'analysis',program,survey,threshold,demo,pairs,
      sums:program&&/\b(?:signed 32[- ]bit|int32_t)\b/i.test(text)&&/\bsum\b/i.test(text)};
  });
  if(!group&&!sections[0].program&&!sections[0].threshold&&!sections[0].survey&&!sections[0].independent&&!sections[0].cause&&!(count>0)&&maxWords===null)return null;
  return {sections,count:count>0?count:null,maxWords,excludeCode:/\b(?:excluding|exclude|not counting|apart from)\s+(?:the )?code\b/i.test(global),
    noConclusion:/\b(?:no|without|do not include|omit)\s+(?:(?:an? |any )?intro(?:duction)?\s+(?:or|and)\s+)?(?:a |any )?conclusion\b/i.test(global),
    noIntro:/\b(?:no|without|do not include|omit)\s+(?:an? |any )?(?:intro(?:duction)?|preamble)\b/i.test(global)};
}

const guidance={
  data:'Check denominators, possible ranges, assumptions and what is actually observed.',
  reasoning:'Check both bounds and construction, exceptional cases, and each requested proof or independent method.',
  code:'Check the requested interface, safety, duplicates, empty and extreme inputs, and trace examples independently.',
  audit:'Check claims against only the permitted evidence. State any missing facts precisely.'
};
export function planHints(plan){
  const {sections,...constraints}=plan;
  const tasks=sections.map(({id,type,program,survey,threshold,pairs,sums,independent,cause})=>({
    id,type,check:guidance[type],
    ...(independent&&{methods:'Derive each result independently from the inputs. Change the argument or partition and recompute intermediate quantities. Rewriting the first result as a ratio is insufficient.'}),
    ...(cause&&{causal:'Do not infer how groups were assigned when unspecified. Separate measured association from causation and state what the data cannot establish.'}),
    ...(program&&{program:'Include a complete hosted C program with headers, int main and a working demonstration or requested I/O. Call the implementation for every test you print. Compute expected values separately. Use inttypes.h format macros for fixed-width printf arguments. Justify complexity by progress. Do not claim execution.'}),
    ...(sums&&{range:'Two signed 32-bit values sum in [-2^32, 2^32-2]. Widen before addition. Check intermediate products too.'}),
    ...(survey&&{evidence:'If a baseline or control is unreported, do not assert it never existed. Separate association, preferences and causal outcomes.'}),
    ...(threshold&&{threshold:thresholdChecks(threshold)}),...(pairs&&{arithmetic:pairs}),
    finalGate:'Silently verify every displayed equality, fraction reduction, percentage, trace and worst-case claim before answering. Do not narrate recounting, reconsideration or self-correction in the final answer.'
  }));
  return JSON.stringify({tasks,...constraints});
}

function topHeadings(parsed){
  const all=[];
  for(const [i,line] of parsed.prose.entries()){
    const m=line.match(/^ {0,3}(#{1,6})\s+(.+)$/);
    if(m)all.push({level:m[1].length,title:m[2],line:parsed.proseLines[i]});
  }
  // Unnumbered Markdown headings are also valid, including ## as the top level.
  const level=all.reduce((min,h)=>Math.min(min,h.level),7);
  if(all.length)return all.filter(h=>h.level===level);
  return parsed.prose.flatMap((line,i)=>marker.test(line)||/^\s*(?:\*\*)?\d{1,2}[.)]\s+\S/.test(line)?
    [{title:line,line:parsed.proseLines[i]}]:[]);
}

export function planIssues(plan,answer){
  if(!plan)return [];
  const faults=new Set(),lines=answer.split(/\r?\n/),parsed=splitBlocks(answer);
  const headings=topHeadings(parsed);
  if(plan.count&&headings.length!==plan.count)faults.add(`Expected exactly ${plan.count} main headings, found ${headings.length}.`);
  if(plan.noIntro&&headings.length&&lines.slice(0,headings[0].line).join('').trim())faults.add('Remove the introduction before the first heading.');
  if(plan.noConclusion&&parsed.prose.some(line=>/^\s*(?:#{1,6}\s+|\*\*)(?:overall |final )?conclusion\s*[:*# ]*$/i.test(line)))
    faults.add('Remove the separate conclusion as requested.');
  if(plan.maxWords!==null){
    const prose=plan.excludeCode?parsed.prose.join('\n'):answer;
    const n=prose.trim().split(/\s+/).filter(x=>/[\p{L}\p{N}]/u.test(x)).length;
    if(n>plan.maxWords)faults.add(`Reduce the response to at most ${plan.maxWords} words${plan.excludeCode?' excluding code':''}. Current estimate is ${n}.`);
  }
  arithmeticIssues(answer).forEach(issue=>faults.add(issue));
  if(plan.sections.length>1||plan.count||plan.maxWords!==null)
    draftLeakageIssues(answer).forEach(issue=>faults.add(issue));
  const scoped=plan.sections.length>1&&headings.length===plan.sections.length;
  for(const [i,section] of plan.sections.entries()){
    const add=message=>faults.add((plan.sections.length>1?'Task '+section.id+'. ':'')+message);
    let text=answer;
    if(scoped){
      const title=headings[i].title.replaceAll('*','');
      const label=title.match(marker)?.[2]||title.match(/^(\d+)[.)]\s/)?.[1];
      if(label&&Number(label)!==section.id)add('Check task numbering and the requested order.');
      text=lines.slice(headings[i].line+1,headings[i+1]?.line).join('\n');
      if(!/[\p{L}\p{N}]/u.test(text))add('Provide the missing answer to this task.');
    }
    if(section.program&&!hasMain(text))add('A complete hosted C program needs an int main definition. Include the driver in this task, not just a helper or prototype.');
    if(section.program){
      cPortabilityIssues(text).forEach(add);
      // A narrow check for a demonstration printing the same expected
      // variable as both "actual" and "expected". Never execute user code.
      const {blocks}=splitBlocks(text);
      if(blocks.some(b=>/^(?:c(?:17|11|99|23)?|ansi-c|h)?$/i.test(b.language)&&
        /\bprintf\s*\(\s*"[^"\n]{0,240}\bexpected\b[^"\n]{0,240}"\s*,\s*(expected\w*)\s*,\s*\1\s*\)/i.test(b.text)))
        add('The demonstration prints the expected value twice. Call the implementation and compare its actual return value with the independently calculated result.');
    }
    if(section.threshold||section.survey||section.sums){
      const prose=(scoped?splitBlocks(text):parsed).prose.join('\n');
      if(section.threshold)thresholdIssues(section.threshold,prose,section.demo).forEach(add);
      if(section.sums){
        const range=prose.replace(/[\\{}$*\x60]/g,'').replace(/pm\s*2\^/g,'±2^');
        if(/(?:±\s*2\^\d+)[^\n]{0,40}\bmax(?:imum)?(?: possible)? sum of two (?:signed 32.bit|int32_t)/i.test(range))
          add('The exact signed 32-bit pair sum range is [-2^32, 2^32-2]. Distinguish the extrema from a loose bound.');
      }
      if(section.survey&&/\b(?:no (?:baseline|control group)(?: or (?:baseline|control group))?(?: performance)?(?: data)? exists?|there (?:is|was) no (?:baseline or control group|control group or baseline))\s*[.;]/i.test(prose))
        add('Distinguish missing information from proof of absence. Say a comparison or baseline was not reported unless its absence was stated.');
    }
  }
  return [...faults];
}
