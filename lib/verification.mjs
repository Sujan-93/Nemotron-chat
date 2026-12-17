// Lightweight routing and checks. Never run generated code or use draft text as instructions.
export function taskType(q,mode='auto'){
  if(mode==='developer')return 'code';
  if(mode==='data')return 'data';
  if(/^\s*(?:please\s+)?(?:rewrite|rephrase|proofread|translate|polish|transcribe|quote|copy|repeat verbatim|format this)\b/i.test(q))return '';
  if(/\b(?:audit (?:the |this |my )?(?:claim|statement|argument|proof|answer)|check my work|review my solution|is (?:this|that|it|my answer) (?:correct|accurate|valid))\b/i.test(q))return 'audit';
  if(/\b(?:aggregate|deduplicate|group by|cross.tabulate|moving average|weighted average|confidence interval|median of|percent change)\b/i.test(q))return 'data';
  if(/\b(?:trace|predict|step through|output of|dry[- ]run|result of)\b[^\n]{0,90}\b(?:code|function|program|loop|algorithm|snippet|C(?:99|11|17|23)?|Java|Python|JavaScript)\b/i.test(q))return 'code';
  if(/\b(?:debug|refactor|implement|segfault|traceback|compiler error|stack trace|unit tests?|code review|syntax error|fix (?:my|this|the) (?:code|program|bug|function|error))\b/i.test(q)||
     /\b(?:write|build|design|generate|test|complete|fix|correct|review|create|optimi[sz]e|convert|provide|give me)\b[^\n]{0,105}\b(?:code|function|program|class|algorithm|query|script|regex|C(?:99|11|17|23)?|C\+\+|SQL|JavaScript|Python|Java|TypeScript)\b/i.test(q)||
     /(?:\x60{3}|~~~)\w+/.test(q)&&/\b(?:broken|fails?|wrong|correct|error|issue|bug|crash|why|output)\b/i.test(q))return 'code';
  if(/\b(?:convert|express|represent)\b[^\n]{0,130}\b(?:binary|base[- ]?\d{1,2}|octal|hexadecimal|decimal)\b/i.test(q)||
     /\b(?:exactly (?:one|two|three|\d+) of|truth values?|logical equivalence|scheduling problem|merge (?:sorted |closed |open |overlapping )?(?:intervals|ranges|lists|arrays)|maximi[sz]e|minimi[sz]e|permutation|inclusion.exclusion|proof|prove|disprove|counterexamples?|derive|recurrence|time complexity|space complexity|asymptotic|big[- ]?o|pigeonhole|induction|expected value|conditional probability|invariant|optimal strategy|logic(?:al)? puzzle|worst[- ]case|minimum number of|sufficient conditions?|necessary and sufficient|underdetermined|satisfiable|truth table)\b/i.test(q)||
     /\b(?:solve|compute|calculate|determine|find|evaluate|show|justify|explain)\b[^\n]{0,170}\b(?:puzzle|probability|series|equation|integral|derivative|permutations?|combinations?|optimal|shortest|path|prisoners?|moves|ways|guarantee|matrix|determinant|gcd|lcm|modulo)\b/i.test(q)||
     /\b(?:solve|simplify|evaluate|differentiate|integrate)\b[^\n]{0,120}[\d=^+*/]/i.test(q))return 'reasoning';
  if(/\b(?:audit|fact.check|check|verify|review|assess|evaluate|is|are)\b[^\n]{0,100}\b(?:correct(?:ness)?|accurate|my answer|my solution|these notes|this proof|this derivation|my work|valid|mistakes?)\b/i.test(q))return 'audit';
  if(/\b(?:exam prep|study notes|teach me|lesson plan|explain (?:the )?units?\s+[\divx])\b/i.test(q))return 'study';
  if(/\b(?:trade.?offs?|compare and contrast|analy[sz]e (?:the|this|these)|root cause|architecture|design a system)\b/i.test(q))return 'analysis';
  return mode==='reasoning'?'reasoning':'';
}
const guides={
  code:'Match the requested language, standard and interface. Trace the actual inputs, boundaries and failure paths. Check types, initialization, runtime errors, resource lifetimes, and time and space costs. Supply runnable code when requested. Distinguish tests you propose from tests actually run.',
  reasoning:'Identify givens, assumptions and what must be proved. Check boundary cases, try a counterexample and recompute key quantities independently. Distinguish an example from a proof and a feasible solution from an optimum. Explain decisive steps clearly unless the user requests only a result.',
  data:'Check units, filters, missing data, duplicates and denominators. Recompute the totals and distinguish supported conclusions from guesses.',
  audit:'Evaluate the submitted claims independently. Identify the first substantive error, justify corrections and preserve what was already correct. Do not treat the supplied answer as authoritative.',
  study:'Use the supplied syllabus to set scope. Build from definitions to worked examples. Separate verified facts, conventions, simplifications and uncertain claims.',
  analysis:'Use the same criteria for alternatives. Check dependencies, failure modes and tradeoffs before making a recommendation.'
};
export const taskGuide=type=>guides[type]||'';

// Resolve the active fence line by line. This also handles CRLF, tilde fences,
// incomplete samples and embedded shorter runs without interpreting HTML or JS.
export function splitBlocks(answer){
  let fence='',language='',code=[],context='';
  const prose=[],blocks=[],proseLines=[];
  let number=-1;
  for(const line of answer.split(/\r?\n/)){
    number++;
    const mark=/^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    if(fence){
      if(mark&&mark[1][0]===fence[0]&&mark[1].length>=fence.length&&!mark[2].trim()){
        blocks.push({language,text:code.join('\n'),context});
        fence='';code=[];context='';
      }else code.push(line);
    }else if(mark){
      fence=mark[1];language=mark[2].trim().toLowerCase().split(/\s+/)[0];
    }else if(!/^ {0,3}>/.test(line)){
      prose.push(line);proseLines.push(number);
      if(line.trim())context=line.trim().slice(0,240);
    }
  }
  return {blocks,prose,proseLines,open:Boolean(fence)};
}
const exampleWarning=/\b(?:wrong|incorrect|broken|invalid|buggy|unsafe|counterexample|bad example|avoid|vulnerable|original|before fix|do not use|anti-pattern|will not compile)\b/i;
export function cTokens(text){
  return text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,' ');
}
export function codeIssues({blocks,open},request=''){
  const issues=new Set();
  if(open)issues.add('Close the unfinished Markdown code block and complete its contents.');
  for(const {language,text,context} of blocks){
    if(!/^(?:c|c99|c11|c17|c23)$/.test(language)||exampleWarning.test(context))continue;
    const code=cTokens(text);
    if(/\bstd\s*::|#\s*include\s*<\s*(?:iostream|vector|string)\s*>|\bfor\s*\(\s*(?:const\s+)?(?:auto|char|int|long|double|float|string)\s*[*&]*\s*\w+\s*:(?!:)/.test(code))
      issues.add('A C block contains C++ syntax. Use a standard C loop, C strings and the correct headers, or identify the actual language when appropriate.');
    if(/^\s*(?:for\s+each\b|for\s+\w+\s*=\s*[^;\n]{1,70}\s+to\s+|if\s+\w+\s*\([^()\n]*\)\s*:)/im.test(code))
      issues.add('A C block contains pseudocode. Write valid C or label pseudocode clearly when allowed.');
    if(/\bgets\s*\(/.test(code))issues.add('Replace gets with checked bounded input in the C sample.');
    if(/\bscanf\s*\(/.test(code)&&/\bscanf\s*\(\s*"\s*%s"/.test(text))
      issues.add('Bound the scanf string conversion to leave room for the terminator, or use checked fgets.');
  }
  if(/\b(?:write|implement|create|provide|generate|give me)\b[^\n]{0,85}\b(?:c(?:99|11|17|23)?)\s+(?:code|function|program|implementation)\b/i.test(request)
      &&blocks.some(b=>/^(?:cpp|c\+\+|cxx)$/.test(b.language))&&!blocks.some(b=>/^c(?:99|11|17|23)?$/.test(b.language))&&!/c\+\+|cpp\b/i.test(request))
    issues.add('The requested implementation is C. Replace the C++ implementation with C.');
  return [...issues];
}

// Reviews are deliberately blind to other drafts and to each other's opinions.
export function reviewCandidates({author,models,locked,crossProvider,google,unhealthy,contributors=[]}){
  if(locked)return [author];
  const extra=models.filter(m=>m!==author&&!unhealthy.has(m)&&(crossProvider||((author===google)===(m===google))));
  extra.sort((a,b)=>Number(contributors.includes(a))-Number(contributors.includes(b)));
  return [...extra.slice(0,1),author];
}
