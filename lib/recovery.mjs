// Only values defined here may cross the boundary to the UI or server logs.
// Raw exceptions can contain Authorization headers and pieces of the prompt.
const codes=new Set(['ECONNRESET','ECONNREFUSED','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','EPIPE','UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT']);
export function diagnose(error, { timedOut=false, finish, reasoning=false }={}) {
  const status=Number(error?.status);
  const http=Number.isInteger(status)&&status>=400&&status<=599?status:null;
  const detail=String(error?.message??'').slice(0,3000);
  const code=String(error?.code||error?.error?.code||'');
  function result(kind,advice,retry){
    const response={kind,advice,status:http,retry};
    const transport=error?.cause?.code||code;
    if(codes.has(transport))response.transport=transport;
    return response;
  }
  if(finish==='content_filter'||/^(?:content_filter|safety|blocked_prompt|content_policy_violation)$/i.test(code)
    ||/content policy violation|blocked (?:by|for) (?:safety|content)|safety filter/i.test(detail))
    return result('filtered','The provider declined this request.');
  if(http===401||http===403)return result('access','Check the API key and model permissions in Vercel, then redeploy after changes.');
  if(http===429)return result('quota','Wait for the rate limit to reset or check the provider quota.');
  if(http===404||http===410)return result('model unavailable','Check the model ID and account access, or select another model.');
  if(http===413||([400,422].includes(http)&&/context|input.{0,10}(?:too (?:long|large)|length)|maximum.{0,10}(?:tokens|length)|tokens? exceed/i.test(detail)))
    return result('input too large','Try a new chat with a shorter prompt or fewer attachments.');
  if([400,422].includes(http)){
    if(/reasoning[_ ]effort|chat[_ ]template|enable[_ ]thinking|top_p|temperature|extra inputs are not permitted|unsupported (?:field|parameter|argument)/i.test(detail))
      return result('unsupported options','The model rejected request settings. Check its API configuration.','minimal');
    return result('input rejected','Check the model’s supported inputs and attachment type.');
  }
  if(timedOut||[code,error?.cause?.code].some(c=>c==='ETIMEDOUT'||c==='UND_ERR_CONNECT_TIMEOUT')||http===408||http===504||/abort|timed?[ -]?out|timeout/i.test((error?.name||'')+' '+detail))
    return result('request timed out','Try Instant mode or a smaller request.');
  if(http>=500)return result('service unavailable','The provider is unavailable. Try again shortly.');
  if(error?.empty){
    if(finish==='length'||reasoning)return result('no visible tokens','Try Instant mode or split the question into smaller parts.','direct');
    return result('empty reply','The provider returned no answer. Retry or select another model.');
  }
  return result('connection interrupted','The server lost the provider response. Try Instant mode or test the model connection.');
}

export function failureText(failures, manual=false) {
  if(failures.some(f=>f.kind==='filtered'))return 'The provider declined this request.';
  if(!manual&&failures.length>1&&failures.every(f=>!f.status&&['connection interrupted','request timed out'].includes(f.kind))){
    const grouped=kind=>[...new Set(failures.filter(f=>f.kind===kind).map(f=>f.name))].join(', ');
    const disconnected=grouped('connection interrupted'),timedOut=grouped('request timed out');
    return [disconnected&&'Connection interrupted for '+disconnected+'.',timedOut&&'Request timed out for '+timedOut+'.','Retry in Instant mode or send one part at a time.'].filter(Boolean).join(' ');
  }
  const groups=new Map();
  for(const failure of failures){
    const id=[failure.status,failure.kind].join('/');
    if(!groups.has(id))groups.set(id,{...failure,names:new Set()});
    groups.get(id).names.add(failure.name);
  }
  const lines=Array.from(groups.values(),f=>{
    const reason=(f.status?'HTTP '+f.status+', ':'')+f.kind;
    return [...f.names].join(', ')+' could not finish ('+reason+'). '+f.advice;
  });
  if(manual)lines.push('Your manual model selection was respected. No other model was substituted.');
  return lines.join(' ');
}

export function startBudget(normal,remaining,count){
  // Leave enough time for the other candidates and for saving the result.
  return Math.min(normal,Math.max(1,Math.floor((remaining-2500)/Math.max(1,count))));
}

// Fallback policy for Auto mode. Recovery is for failures another model can
// plausibly fix, not for replaying the same prompt after a deterministic
// rejection. Access and quota failures are treated as provider/account
// scoped: only a different provider may be tried next.
export function fallbackPolicy(issue={}) {
  switch (issue.kind) {
    case 'filtered':
    case 'input too large':
    case 'input rejected':
      return { fallback:false, crossProviderOnly:false };
    case 'access':
    case 'quota':
      return { fallback:true, crossProviderOnly:true };
    default:
      return { fallback:true, crossProviderOnly:false };
  }
}
