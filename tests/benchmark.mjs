// Optional live exact-match benchmark. Costs NVIDIA API calls. Run with NVIDIA_API_KEY in environment.
import OpenAI from 'openai';
import {SUPER,ULTRA,KIMI,complete} from '../lib/research.mjs';
if(!process.env.NVIDIA_API_KEY)throw Error('Set NVIDIA_API_KEY in your shell (do not commit it).');
const client=new OpenAI({apiKey:process.env.NVIDIA_API_KEY,baseURL:'https://integrate.api.nvidia.com/v1'});
const cases=[['17*23','391'],['Number of edges of a complete graph with 8 vertices','28'],['Binary 110101 in decimal','53'],['2^12','4096'],['GCD of 84 and 126','42'],['Number of subsets of a set with 7 elements','128'],['Probability of two heads in two independent fair coin flips, as a reduced fraction','1/4'],['What is the Python expression len(set([1,1,2,3]))','3']];
const results=[];for(const model of [SUPER,ULTRA,KIMI])for(const [question,expected] of cases){const t=Date.now();try{const r=await complete(client,model,'Return exactly the answer, no explanation, no Markdown.',question,AbortSignal.timeout(60000),1000);results.push({model,question,expected,actual:r.text,exact:r.text.trim()===expected,ms:Date.now()-t});}catch(e){results.push({model,question,expected,error:e.message,exact:false,ms:Date.now()-t});}}
console.log(JSON.stringify(results,null,2));
