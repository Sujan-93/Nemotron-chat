// NVIDIA hosted model identifiers and provider-specific request parameters.
export const SUPER='nvidia/nemotron-3.5-super-vl-120b-a12b';
export const ULTRA='nvidia/nemotron-3-ultra-550b-a55b';
export const BACKUP='nvidia/nemotron-3-super-120b-a12b';
export const KIMI='moonshotai/kimi-k3.1-pro';
export const MODELS=[SUPER,ULTRA,KIMI];
export const label=model=>({[SUPER]:'Nemotron Super VL',[ULTRA]:'Nemotron Ultra',[KIMI]:'Kimi K3.1 Pro',[BACKUP]:'Nemotron Super'}[model]||model);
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
  const order=hasImages?[SUPER,KIMI,ULTRA,BACKUP]:[SUPER,ULTRA,BACKUP];
  return [...new Set([preferred,...order])];
}
