import OpenAI from 'openai';
import {MODELS} from './models.mjs';
export const HYDROGEN='gemini-4-hydrogen';
const googleKey=()=>process.env.GEMINI_API_KEY?.trim()||process.env.GOOGLE_API_KEY?.trim();
export const configuredModels=()=>[...(process.env.NVIDIA_API_KEY?.trim()?MODELS:[]),...(googleKey()?[HYDROGEN]:[])];
export function providerClient(nvidia,google){
  return {chat:{completions:{async create(params,opts){
    const isGoogle=params.model===HYDROGEN, client=isGoogle?google:nvidia;
    if(!client){const e=Error('Model provider not configured');e.status=503;throw e;}
    if(params.ndMinimal){
      const {model,messages,stream,max_tokens}=params;
      return client.chat.completions.create({model,messages,stream,max_tokens},opts);
    }
    if(!isGoogle)return client.chat.completions.create(params,opts);
    const {chat_template_kwargs,temperature,top_p,extra_body,...rest}=params;
    const effort=rest.reasoning_effort||(chat_template_kwargs?.enable_thinking?'high':'low');
    return client.chat.completions.create({...rest,reasoning_effort:effort},opts);
  }}}};
}
export function makeProviderClient(OpenAIConstructor=OpenAI){return providerClient(
  process.env.NVIDIA_API_KEY?.trim()?new OpenAIConstructor({apiKey:process.env.NVIDIA_API_KEY.trim(),baseURL:'https://integrate.api.nvidia.com/v1'}):null,
  googleKey()?new OpenAIConstructor({apiKey:googleKey(),baseURL:'https://generativelanguage.googleapis.com/v1beta/openai/'}):null);
}
