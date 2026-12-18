// Isolate browser clipboard representations from the attachment readers.
globalThis.DeskTransfer = (() => {
  const maxBytes = 3400000;
  const bytes = text => new TextEncoder().encode(text).byteLength;
  const types = {
    'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx',
    'application/msword':'doc','application/vnd.ms-excel':'xls',
    'text/csv':'csv','text/plain':'txt','application/zip':'zip'
  };
  function normalize(file,index){
    const ext=types[file.type];
    if(!ext||/^\./.test(file.name||'')||/^(?:id_rsa|id_ed25519)$/i.test(file.name||'')||/\.[a-z0-9]{1,10}$/i.test(file.name||''))return file;
    return new File([file],(file.name||'Clipboard '+(index+1))+'.'+ext,{type:file.type});
  }
  function filesFrom(data){
    const list=Array.from(data?.files||[]);
    // A DataTransferItem and a File usually represent exactly the same object.
    for(const item of Array.from(data?.items||[])){
      if(item.kind!=='file')continue;
      let f;
      try{f=item.getAsFile();}catch{continue;}
      if(f&&!list.some(a=>a===f||(a.name===f.name&&a.size===f.size&&a.type===f.type)))list.push(f);
    }
    return list.map(normalize);
  }
  function rich(html){
    if(!html||html.length>5000000)return {};
    // Template contents stay inert and are never mounted in the page.
    const element=document.createElement('template');
    element.innerHTML=html;
    const root=element.content;
    root.querySelectorAll('script,style,iframe,object,link,svg,form').forEach(node=>node.remove());
    const rows=Array.from(root.querySelectorAll('tr'));
    if(rows.length)return {text:rows.map(row=>Array.from(row.cells,c=>c.textContent.trim()).join('\t')).join('\n'),table:true};
    const files=[];
    for(const img of root.querySelectorAll('img')){
      if(files.length===4)break;
      const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(img.getAttribute('src')||'');
      if(!match)continue;
      try{files.push(new File([Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0))],'Pasted '+(files.length+1)+'.'+match[1],{type:'image/'+match[1]}));}catch{}
    }
    root.querySelectorAll('br,p,li,div').forEach(node=>node.after('\n'));
    return {text:root.textContent.trim(),files};
  }
  function unpack(data){
    let files=filesFrom(data);
    const get=type=>{try{return data.getData(type)||'';}catch{return '';}};
    let text=get('text/plain');
    const html=get('text/html');
    let table=false;
    if(html&&(!text||/<table\b/i.test(html)||(!files.length&&/data:image\//i.test(html)))){
      const extra=rich(html);
      if(!files.length&&extra.files?.length)files=extra.files;
      if(extra.table&&(!text||!text.includes('\t'))){text=extra.text;table=true;}
      else if(!text)text=extra.text||'';
    }
    if(files.length&&text.trim().split(/\r?\n/).every(line=>/^(?:file:\/\/|[a-z]:\\|\\\\)/i.test(line)||files.some(f=>f.name===line.trim())))text='';
    return {text,files,table};
  }
  async function read(){
    const clipboard=navigator.clipboard;
    if(!clipboard?.read)return {text:await clipboard.readText(),files:[]};
    const entries=await clipboard.read();
    const files=[],plain=[],html=[];
    for(const entry of entries){
      const kind=entry.types.find(t=>types[t]&&!t.startsWith('text/'));
      if(kind)files.push(normalize(await entry.getType(kind),files.length));
      for(const t of ['text/plain','text/html'])if(entry.types.includes(t)){
        const value=await entry.getType(t);
        (t==='text/plain'?plain:html).push(await value.text());
      }
    }
    return unpack({files,getData:type=>(type==='text/plain'?plain:html).join('\n')});
  }
  function insert(input,text){
    input.focus({preventScroll:true});
    if(!text)return;
    input.setRangeText(text,input.selectionStart,input.selectionEnd,'end');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function loadImage(img,src){
    // decode() alone can wait indefinitely in a background or occluded tab.
    return new Promise((resolve,reject)=>{
      const done=ok=>{
        clearTimeout(timer);
        img.onload=img.onerror=null;
        if(ok&&img.naturalWidth&&img.naturalHeight)resolve(img);
        else reject(Error('Could not load the image. Try a PNG or JPEG.'));
      };
      const timer=setTimeout(()=>done(false),18000);
      img.onload=()=>done(true);
      img.onerror=()=>done(false);
      img.src=src;
      if(img.complete)done(img.naturalWidth>0);
    });
  }
  async function copyImage(img){
    if(!globalThis.ClipboardItem||!navigator.clipboard?.write)throw Error('Use Download or long-press the photo to copy.');
    if(!img.naturalWidth)throw Error('Wait for the photo to load.');
    const canvas=document.createElement('canvas');
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    canvas.getContext('2d').drawImage(img,0,0);
    const png=new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG unavailable')),'image/png'));
    await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
  }
  function encode(request){
    let text=JSON.stringify(request);
    if(bytes(text)<=maxBytes)return {text,trimmed:false};
    const messages=request.messages.slice();
    const compact={...request,older:'',messages};
    // Preserve the newest user turn exactly, including every new attachment.
    // Drop old complete turns, never slice a base64 string, file or Unicode code point.
    while(true){
      text=JSON.stringify(compact);
      if(bytes(text)<=maxBytes)return {text,trimmed:true};
      if(messages.length<=1)throw Error('This message is too large. Remove a file or split the text, then send again.');
      messages.shift();
      while(messages.length>1&&messages[0].role==='assistant')messages.shift();
    }
  }
  return {filesFrom,unpack,read,insert,loadImage,copyImage,encode,bytes,normalize};
})();
