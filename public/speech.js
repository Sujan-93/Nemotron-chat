// One utterance at a time. Retain the active utterance and ignore late callbacks after Stop.
(function(root){
  function* chunks(text,limit=900){
    if(!Number.isInteger(limit)||limit<4)throw RangeError('Invalid chunk size');
    for(let i=0;i<text.length;){
      let end=Math.min(i+limit,text.length);
      if(end<text.length){
        const start=i+Math.floor(limit/2);
        const tail=text.slice(start,end);
        const breaks=tail.match(/[\n.!?。！？]\s*(?=[^.!?。！？\n]*$)/u);
        const space=Math.max(tail.lastIndexOf(' '),tail.lastIndexOf('\t'));
        if(breaks)end=start+breaks.index+breaks[0].length;
        else if(space>=0)end=start+space+1;
        if(/[\uD800-\uDBFF]/.test(text[end-1]))end--;
      }
      yield text.slice(i,end);i=end;
    }
  }
  function reader(env=root){
    let current=null;
    function stop(){
      if(!current)return;
      const prior=current;current=null;
      try{env.speechSynthesis.cancel();}catch{}
      prior.finish();
    }
    function start(text,finish){
      stop();
      const session={finish,parts:chunks(text)};
      current=session;
      const end=failed=>{
        if(current!==session)return;
        current=null;
        finish(failed);
      };
      function next(){
        if(current!==session)return;
        const part=session.parts.next();
        if(part.done)return end(false);
        try{
          const utterance=session.active=new env.SpeechSynthesisUtterance(part.value);
          utterance.lang=env.navigator.language;
          utterance.onend=()=>{if(session.active===utterance&&current===session){session.active=null;queueMicrotask(next);}};
          utterance.onerror=()=>{if(session.active===utterance)end(true);};
          env.speechSynthesis.speak(utterance);
        }catch{end(true);}
      }
      next();
    }
    return {start,stop};
  }
  root.NemotronSpeech=Object.freeze({chunks,reader});
})(globalThis);
