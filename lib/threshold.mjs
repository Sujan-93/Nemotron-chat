// Classic minimax threshold search with two reusable-until-broken devices.
// With d trials left, a break permits d-1 linear tests, a survival permits
// capacity(d-1) further floors. The threshold is the highest safe floor.
const capacity=d=>d*(d+1)/2;
export function twoDevicePlan(floors,step=1){
  if(!Number.isSafeInteger(floors)||floors<1||floors>100000)return null;
  if(!Number.isSafeInteger(step)||step<1||step>floors)return null;
  // Only the first probe is constrained. A first break at x costs at most x
  // drops. A survival leaves an ordinary two-device problem above x.
  const reach=d=>d<step?0:Math.floor(d/step)*step+capacity(d-1);
  let drops=step;
  while(reach(drops)<floors)drops++;
  const previous=reach(drops-1);
  const low=Math.max(1,floors-capacity(drops-1));
  return {floors,drops,previous,capacity:reach(drops),
    firstMin:Math.ceil(low/step)*step,firstMax:Math.floor(Math.min(floors,drops)/step)*step,
    ...(step>1?{firstStep:step}:{})};
}

export function thresholdProblem(text){
  const q=text.toLowerCase().replace(/\s+/g,' ');
  const counts=[...q.matchAll(/\b(\d{1,6}|one|two|three|four|five)[ -]+(?:(?:identical|fragile|testing|glass|breakable) ){0,4}(eggs?|devices?|floors?)\b/g)];
  const devices=counts.filter(m=>!m[2].startsWith('floor'));
  const floors=counts.filter(m=>m[2].startsWith('floor'));
  if(devices.length!==1||!['2','two'].includes(devices[0][1])||floors.length!==1)return null;
  if(!/\b(?:drops?|dropping|dropped)\b/.test(q)||!/\b(?:minim\w*|fewest|optimal|worst.case|guarantee\w*)\b/.test(q))return null;
  if(!devices[0][2].startsWith('egg')&&(!/\b(?:breaks?|shatters?)\b/.test(q)||!/\b(?:threshold|safe|survives?)\b/.test(q)))return null;
  const first=q.match(/\b(?:first|initial) (?:drop|probe|test)(?: floor)? (?:must|has to|can only) (?:be|occur|take place)(?: (?:from|on|at))?(?: (?:a|the))?(?: floor)?(?: (?:that is|which is))? (?:divisible by|(?:a )?multiple of) (\d{1,6})\b/);
  const rest=first?q.replace(first[0],''):q;
  if(/\b(?:multiples?|divisible|even floors?|odd floors?|only allowed|restricted|must (?:be|start|drop)|different thresholds?|non.?identical|expected|random|probabil\w*|average|costs?|repairs?|replaceable|first (?:unsafe|breaking)|only once|not reusable|fixed first|forbidden|every drop|all drops|each probe)\b/.test(rest))return null;
  const n=Number(floors[0][1]);
  const range=q.match(/\b(?:between|from) (\d+) (?:and|to) (\d+)\b/);
  if(range&&(Number(range[1])!==0||Number(range[2])!==n))return null;
  return twoDevicePlan(n,first?Number(first[1]):1);
}

// Simulate outcomes and the remaining interval, independently of the prose.
export function replayDrops(floors,t,sequence){
  let low=0,high=floors,devices=2;
  for(const floor of sequence){
    if(!devices||!Number.isInteger(floor)||floor<1||floor>floors)return null;
    if(floor>t){high=Math.min(high,floor-1);devices--;}
    else low=Math.max(low,floor);
  }
  return {low,high,devices,identified:low===high};
}
export function probeSequence(plan,t,first=plan.firstMax){
  let safe=0,remaining=plan.drops;
  if(!Number.isInteger(t)||t<0||t>plan.floors||!Number.isInteger(first)||first<plan.firstMin||first>plan.firstMax||first%(plan.firstStep||1))return null;
  const sequence=[];
  while(safe<plan.floors&&remaining>0){
    const x=sequence.length?Math.min(plan.floors,safe+remaining):first;
    sequence.push(x);
    remaining--;
    if(x>t){
      for(let y=safe+1;y<x;y++){
        sequence.push(y);
        if(y>t)break;
      }
      break;
    }
    safe=x;
  }
  return sequence;
}
export function thresholdChecks(plan){
  const {floors,drops,previous,capacity,firstMin,firstMax}=plan;
  const t=floors-1,steps=probeSequence(plan,t);
  const trace=steps.length<=36?{threshold:t,probes:steps,firstBreak:floors,count:steps.length}:undefined;
  return {assumption:'Two devices, threshold in [0,N] is the last safe floor. Ignore this check if rules differ.',
    floors,drops,previous,capacity,firstMin,firstMax,
    ...(plan.firstStep?{firstStep:plan.firstStep,restriction:'Only the first drop must be a multiple of firstStep. List only those multiples in [firstMin,firstMax]. With d drops, capacity is zero if d<firstStep, otherwise floor(d/firstStep)*firstStep+d(d-1)/2.'}:{}),
    rule:'Derive both branches. Choose any optimal first probe. After survival, with d trials left probe min(N,lastSafe+d). On a break at x, scan lastSafe+1 through x-1, stopping at a break. Include the breaking probe in the count. Distinguish at most from exactly.',
    exampleUsingFirstMax:trace};
}

// Check only explicit complete example claims. An unrecognized trace stays
// with the reviewer. Other optimal first choices and strategies are allowed.
export function thresholdIssues(plan,prose,demo=null){
  const issues=new Set();
  const plain=prose.replace(/[\\{}$*_\x60]/g,'').replace(/[−–]/g,'-');
  for(const match of plain.matchAll(/\bworst[- ]case\b[^\n.]{0,60}?\b(\d{1,6})\s+(?:drops?|probes?)\b/gi)){
    if(Number(match[1])!==plan.drops)
      issues.add(`The stated worst case is ${match[1]} drops, but the optimum for this problem is ${plan.drops}. Recount the boundary branches.`);
  }
  if(demo?.smallestFirst){
    const expected=probeSequence(plan,demo.t,plan.firstMin);
    const at=plain.search(new RegExp('\\bT\\s*=\\s*'+demo.t+'\\b'));
    const scoped=at>=0?plain.slice(at):plain;
    const sequence=[];
    for(const line of scoped.split('\n')){
      const row=line.match(/^\s*\|\s*\d+\s*\|\s*(\d{1,6})\s*\|/);
      const bullet=line.match(/\b(?:drop\s+\d+|floor)\s*:?\s*(?:floor\s+)?(\d{1,6})\b/i);
      const value=row?Number(row[1]):bullet?Number(bullet[1]):null;
      if(value!==null&&sequence.at(-1)!==value)sequence.push(value);
      if(sequence.length>expected.length+4)break;
    }
    if(sequence.length>=3&&sequence.join(',')!==expected.join(','))
      issues.add(`The T=${demo.t} demonstration does not follow the stated decreasing-gap strategy from the smallest optimal first floor. Use probes ${expected.join(', ')} (${expected.length} drops), or explicitly prove an equivalent optimal trace.`);
  }
  if(/\blo\s*=\s*f\b/i.test(plain)&&/\bf\s*=\s*lo\s*\+\s*\(?\s*d\s*-\s*1\b/i.test(plain)&&
    !/\b(?:incorrect|wrong|counterexample|mistake|avoid)\b[^\n]{0,80}\blo\s*\+/i.test(plain)){
    issues.add('Check the offset. If lo is known safe and d trials remain, use min(hi, lo+d) for the maximum feasible probe. A one-device scan starts at lo+1.');
  }
  for(const line of plain.split('\n')){
    if(!/\b(?:example|trace|for T|when T|if T)\b/i.test(line)||/\b(?:partial|incomplete|incorrect|wrong|counterexample|fails|prefix)\b/i.test(line))continue;
    const t=Number(line.match(/\bT\s*=\s*(\d+)\b/i)?.[1]);
    if(!Number.isInteger(t)||t<0||t>plan.floors)continue;
    const trace=line.match(/\b(?:drops? at|probes? at|sequence[: ]|floors?:)\s*((?:\d{1,6}\s*,\s*)+\d{1,6})(.*)/i);
    if(!trace||trace[0].length>1200)continue;
    const rest=trace[2].replace(/\(\d+ (?:drops? )?(?:survive|break)s?\)/gi,'');
    const scan=rest.match(/^\s*,?\s*then (?:linear(?:ly)?|scan|test)(?: scan)?\s+((?:\d{1,6}\s*,\s*)*\d{1,6})/i);
    const end=rest.slice(scan?.[0].length||0);
    const count=end.match(/^\s*(?:\(\d+ more\))?\s*(?:=|for a total of|total:)\s*(\d+) drops?\b/i);
    if(!count)continue;
    const sequence=[trace[1],scan?.[1]].filter(Boolean).join(',').split(',').map(Number);
    if(plan.firstStep&&sequence[0]%plan.firstStep)issues.add('The first probe violates the required floor multiple.');
    const result=replayDrops(plan.floors,t,sequence);
    if(!result)issues.add('The trace uses an unavailable device or an out-of-range floor.');
    else if(!result.identified)issues.add(`At T=${t} these probes leave T in [${result.low},${result.high}]. Include the missing boundary test and recount all probes.`);
    if(sequence.length!==Number(count[1])||sequence.length>plan.drops)issues.add(`The trace lists ${sequence.length} drops. Check the stated total and worst-case bound of ${plan.drops}.`);
  }
  return [...issues];
}
