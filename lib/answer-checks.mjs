// Deterministic final-answer checks. These never execute model output and
// deliberately abstain unless a numeric claim can be parsed completely.
import {splitBlocks,cTokens} from './verification.mjs';

const gcd=(a,b)=>{a=a<0n?-a:a;b=b<0n?-b:b;while(b){[a,b]=[b,a%b];}return a||1n;};
const rational=(n,d=1n)=>{
  if(d===0n)return null;
  if(d<0n){n=-n;d=-d;}
  const g=gcd(n,d);return {n:n/g,d:d/g};
};
const add=(a,b)=>rational(a.n*b.d+b.n*a.d,a.d*b.d);
const sub=(a,b)=>rational(a.n*b.d-b.n*a.d,a.d*b.d);
const mul=(a,b)=>rational(a.n*b.n,a.d*b.d);
const div=(a,b)=>b.n===0n?null:rational(a.n*b.d,a.d*b.n);
const neg=a=>({n:-a.n,d:a.d});

function parseNumber(token){
  const clean=token.replaceAll(',','');
  const match=/^(\d+)(?:\.(\d+))?$/.exec(clean);
  if(!match)return null;
  const decimals=match[2]||'';
  return rational(BigInt(match[1]+decimals),10n**BigInt(decimals.length));
}

// Recursive-descent parser for a complete numeric expression. Returning null
// is an abstention, not an accusation: variables and functions are ignored.
function parseExpression(source){
  const text=source.replace(/\s+/g,'');
  let pos=0;
  const primary=()=>{
    if(text[pos]==='('){
      pos++;const value=expression();
      if(!value||text[pos]!==')')return null;
      pos++;return percent(value);
    }
    const match=/^\d{1,3}(?:,\d{3})+(?:\.\d+)?|^\d+(?:\.\d+)?/.exec(text.slice(pos));
    if(!match)return null;
    pos+=match[0].length;
    return percent(parseNumber(match[0]));
  };
  const percent=value=>{
    if(!value)return null;
    if(text[pos]!=='%')return value;
    pos++;return div(value,rational(100n));
  };
  const unary=()=>{
    if(text[pos]==='+'){pos++;return unary();}
    if(text[pos]==='-'){pos++;const value=unary();return value&&neg(value);}
    return primary();
  };
  const term=()=>{
    let value=unary();
    while(value&&(text[pos]==='*'||text[pos]==='/')){
      const op=text[pos++],next=unary();
      if(!next)return null;
      value=op==='*'?mul(value,next):div(value,next);
    }
    return value;
  };
  const expression=()=>{
    let value=term();
    while(value&&(text[pos]==='+'||text[pos]==='-')){
      const op=text[pos++],next=term();
      if(!next)return null;
      value=op==='+'?add(value,next):sub(value,next);
    }
    return value;
  };
  const value=expression();
  return value&&pos===text.length?value:null;
}

const numberPattern=String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)%?`;
const factorPattern=String.raw`(?:[+-]?\s*(?:${numberPattern}|\([^()\n]{1,80}\))\s*(?:[*/]\s*[+-]?\s*(?:${numberPattern}|\([^()\n]{1,80}\))\s*)*)`;
const expressionPattern=String.raw`${factorPattern}(?:[+-]\s*${factorPattern})*`;
const chainPattern=new RegExp(String.raw`(?<![\p{L}\p{N}_.,)\]}])(${expressionPattern}(?:\s*(?:=|≈)\s*${expressionPattern})+)(?![\p{L}\p{N}_(])`,'gu');

function decimalPlaces(source){
  const values=[...source.matchAll(/\d+\.(\d+)%?/g)].map(m=>m[1].length);
  return values.length?Math.max(...values):0;
}
function closeEnough(left,right,source,approx){
  const difference=sub(left,right);
  if(difference.n===0n)return true;
  const places=decimalPlaces(source);
  if(!approx&&places===0)return false;
  // A displayed decimal may be rounded. Percent values are stored as
  // fractions, so one displayed percentage point is 1/100 before scaling.
  const percent=source.includes('%');
  const tolerance=rational(1n,2n*(10n**BigInt(places))*(percent?100n:1n));
  const abs=difference.n<0n?-difference.n:difference.n;
  return abs*tolerance.d<=tolerance.n*difference.d;
}
function reducedFraction(source){
  const match=/^\s*(\d{1,15})\s*\/\s*(\d{1,15})\s*$/.exec(source);
  if(!match)return '';
  const value=rational(BigInt(match[1]),BigInt(match[2]));
  return value?` ${match[1]}/${match[2]} reduces to ${value.n}/${value.d}.`:'';
}

export function arithmeticIssues(answer){
  const issues=new Set();
  const prose=splitBlocks(answer).prose
    .filter(line=>!/^\s*>/.test(line))
    .join('\n')
    .replace(/\\d?frac\{(\d+)\}\{(\d+)\}/g,'$1/$2')
    .replace(/\\%/g,'%')
    .replace(/[−–]/g,'-')
    .replace(/[×·]/g,'*')
    .replace(/÷/g,'/')
    .replace(/\\approx/g,'≈')
    .replace(/[$`]/g,'');
  for(const match of prose.matchAll(chainPattern)){
    const chain=match[1].trim();
    // In a trace such as "drops at 13, 25, 84 = 13 drops", the final
    // equality reports the length of the preceding list, not 84 = 13.
    if(/^\d+\s*=\s*\d+$/.test(chain)&&
       /,\s*$/.test(prose.slice(Math.max(0,match.index-80),match.index))&&
       /^\s+(?:drops?|probes?|items?|floors?)\b/i.test(prose.slice(match.index+match[0].length)))continue;
    // A lone date-like subtraction or a version number is not an equality
    // claim worth checking. Every candidate here contains = or ≈.
    const parts=chain.split(/\s*(=|≈)\s*/);
    const expressions=parts.filter((_,i)=>i%2===0);
    const operators=parts.filter((_,i)=>i%2===1);
    const values=expressions.map(parseExpression);
    if(values.some(v=>!v))continue;
    for(let i=0;i<operators.length;i++){
      const leftSource=expressions[i].trim(),rightSource=expressions[i+1].trim();
      if(closeEnough(values[i],values[i+1],rightSource,operators[i]==='≈'))continue;
      issues.add(`Arithmetic equality is false: ${leftSource} ${operators[i]} ${rightSource}.${reducedFraction(leftSource)} Recompute and correct every dependent result.`);
      break;
    }
    if(issues.size>=6)break;
  }
  return [...issues];
}

export function draftLeakageIssues(answer){
  const issues=new Set();
  const prose=splitBlocks(answer).prose.filter(line=>!/^\s*>/.test(line)).join('\n');
  if(/(?:^|\n)\s*(?:wait|hmm|hold on)\b[^\n]{0,100}(?:expected|recount|recheck|missed|wrong|actually)/i.test(prose)||
     /\blet me (?:recount|re-?check|verify|think|recalculate|just check)\b/i.test(prose)||
     /\bmy (?:dry run|trace|calculation|count) above (?:missed|was wrong|is wrong)\b/i.test(prose)||
     /\bactually,? more precisely\b[^\n]{0,80}\?/i.test(prose))
    issues.add('Remove visible draft reconsideration and self-correction. Present only the checked final reasoning and result.');
  const theta=[...prose.matchAll(/(?:Θ|\\Theta|Theta)\s*\(\s*([^)]{1,30})\)/gi)]
    .map(m=>m[1].toLowerCase().replace(/\s+/g,'').replace(/[{}]/g,''));
  if(new Set(theta).size>1&&/\b(?:tight|exact|complexity)\b/i.test(prose))
    issues.add('Reconcile the conflicting tight-complexity claims and state only the proved bound.');
  return [...issues];
}

export function cPortabilityIssues(answer){
  const issues=new Set();
  for(const {language,text} of splitBlocks(answer).blocks){
    if(!/^(?:c|c99|c11|c17|c23)$/i.test(language))continue;
    const code=cTokens(text);
    if(/(?<![\w.])-2147483648(?![\w.])/.test(code))
      issues.add('Use INT32_MIN from stdint.h instead of the bare -2147483648 literal for portable signed 32-bit code.');
    if(/\bPASS\b/.test(text)&&/\bFAIL\b/.test(text)&&
       /\bint\s+main\s*\([^)]*\)\s*\{[\s\S]*\breturn\s+0\s*;[\s\S]*\}\s*$/.test(code)&&
       !/\b(?:EXIT_FAILURE|return\s+(?:1|ok|status|result|failures?|failed))\b/.test(code))
      issues.add('The C test driver prints PASS/FAIL but main always returns success. Return a failure status when any comparison fails.');
  }
  return [...issues];
}
