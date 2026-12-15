// Live test using the existing NVIDIA key. Never print the credential.
import {KIMI,modelOptions} from '../lib/models.mjs';
const key=process.env.NVIDIA_API_KEY;
if(!key){console.error('NVIDIA_API_KEY is not set. Use node --env-file=.env tests/kimi-smoke.mjs if the key is in your local .env.');process.exit(1);}
try{
 const r=await fetch('https://integrate.api.nvidia.com/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model:KIMI,messages:[{role:'user',content:'Reply with the word READY only.'}],...modelOptions(KIMI),max_tokens:4096,stream:false}),signal:AbortSignal.timeout(90000)});
 console.log('HTTP',r.status);
 const d=await r.json();if(!r.ok||!d.choices?.[0]?.message?.content){console.error('Kimi unavailable or empty response. Check endpoint access, quota and provider status.');process.exitCode=1;}else console.log('Kimi replied:',d.choices[0].message.content);
}catch(e){console.error('Kimi request failed or timed out:',e.name);process.exitCode=1;}
