import '../public/deck.js';
// Server-only Cloudflare image generation. Failure leaves the editable deck intact.
export async function deckVisuals(md, {account=process.env.CLOUDFLARE_ACCOUNT_ID, token=process.env.CLOUDFLARE_API_TOKEN, fetcher=fetch, limit=4}={}) {
 const images=new Map(); if(!account||!token)return images;
 const candidates=globalThis.NemotronParseDeck(md,'Presentation').filter(x=>x.visual);
 await Promise.all(candidates.slice(0,limit).map(async ({title,visual})=>{
  const prompt=visual.slice(0,700);
  try {
   const r=await fetcher(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/@cf/black-forest-labs/flux-1-schnell`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({prompt:`Professional editorial presentation illustration, no text or lettering. ${prompt}`,steps:4}),signal:AbortSignal.timeout(25000)});
   if(!r.ok)throw Error(`HTTP ${r.status}`);
   let b; const type=r.headers.get('content-type')||'';
   if(type.includes('json')){const j=await r.json();if(typeof j.result?.image!=='string')throw Error('No image');b=Buffer.from(j.result.image,'base64');}else b=Buffer.from(await r.arrayBuffer());
   if(b.length>5_000_000||b.length<8)throw Error('Invalid image size');
   const mime=b[0]===255&&b[1]===216?'jpeg':b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':null;
   if(!mime)throw Error('Unsupported image'); images.set(title,`image/${mime};base64,${b.toString('base64')}`);
  }catch(e){console.warn('Slide illustration unavailable:',e.message);}
 }));return images;
}
