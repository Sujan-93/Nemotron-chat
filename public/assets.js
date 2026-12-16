// Single-flight loader for the existing pinned browser export/reader libraries.
// Concurrent consumers wait for the same load; failed loads can be retried.
(function(root){
  'use strict';
  const pending=new Map();
  function load(src){
    const url=new URL(src,document.baseURI);
    if(url.protocol!=='https:'||url.hostname!=='cdn.jsdelivr.net'||!url.pathname.startsWith('/npm/'))return Promise.reject(Error('Unsupported library source.'));
    const key=url.href;
    if(pending.has(key))return pending.get(key);
    let begin;
    const promise=new Promise((resolve,reject)=>{begin=()=>{
      const el=document.createElement('script');el.src=key;el.async=true;
      let settled=false;
      const finish=(ok)=>{if(settled)return;settled=true;clearTimeout(timer);el.onload=el.onerror=null;if(ok){resolve();}else{pending.delete(key);el.remove();reject(Error('Could not load the required library. Check your connection and retry.'));}};
      const timer=setTimeout(()=>finish(false),30000);
      el.onload=()=>finish(true);el.onerror=()=>finish(false);
      try{document.head.append(el);}catch{finish(false);}
    };});
    pending.set(key,promise);begin();return promise;
  }
  root.NemotronAssets=Object.freeze({load});
})(globalThis);
