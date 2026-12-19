// NVIDIA-hosted model identifiers and provider-specific request parameters.
//
// Keep the roster role-based and small. Every extra candidate multiplies
// fallback, review and prompt-tuning combinations:
//   SUPER  fast general chat and native vision
//   ULTRA  deep text reasoning
//   KIMI   knowledge work, code and native vision
// Gemini (lib/providers.mjs) is the independent cross-provider reviewer.
// The legacy Nemotron Super (non-VL) returned HTTP 410 in production and the
// separate Nano vision helper duplicated SUPER's vision role, so both were
// removed in V7.7.2 rather than kept as dead or overlapping candidates.
export const SUPER='nvidia/nemotron-3.5-super-vl-120b-a12b';
export const ULTRA='nvidia/nemotron-3-ultra-550b-a55b';
export const KIMI='moonshotai/kimi-k3.1-pro';
export const MODELS=[SUPER,ULTRA,KIMI];
export const label=model=>({[SUPER]:'Nemotron Super VL',[ULTRA]:'Nemotron Ultra',[KIMI]:'Kimi K3.1 Pro'}[model]||model);
export const supportsImages=model=>model===SUPER||model===KIMI;
export function modelOptions(model,{think=false,temperature=0.3}={}){
  // Do not send Nemotron-specific chat_template_kwargs or sampling values to Kimi.
  return model===KIMI?{reasoning_effort:think?'high':'low'}:{chat_template_kwargs:{enable_thinking:think},temperature,top_p:0.95};
}
export function preferredModel({selection='auto',mode='auto',ask='',hasImages=false,routed=SUPER}){
  if(MODELS.includes(selection))return selection;
  if(mode==='instant')return SUPER;
  if(mode==='collaborate')return hasImages?KIMI:ULTRA;
  if(['developer','research','agent','artifact'].includes(mode))return KIMI;
  if(/\b(refactor|codebase|repository|debug|implement|research report|literature review|powerpoint|presentation|docx|xlsx|pdf)\b/i.test(ask)||ask.length>12000)return KIMI;
  if(hasImages)return SUPER;
  return routed;
}
export function modelCandidates(preferred,hasImages=false){
  const order=hasImages?[SUPER,KIMI,ULTRA]:[SUPER,ULTRA,KIMI];
  return [...new Set([preferred,...order])].filter(model=>MODELS.includes(model));
}
