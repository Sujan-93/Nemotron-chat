const Attach = (() => {
  const $ = id => document.getElementById(id);
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const MAX_TEXT = 200000;
  let items = [], loading = 0, generation = 0, pending = Promise.resolve();

  const script = src => NemotronAssets.load(src);

  function jpeg(img){
    const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
    if(!w||!h)throw Error('This image could not be decoded.');
    const canvas=document.createElement('canvas');
    let scale=Math.min(1,2048/Math.max(w,h));
    // Four high-detail photos still leave room for a document and the prompt.
    for(let attempt=0;attempt<6;attempt++){
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const url=canvas.toDataURL('image/jpeg',attempt===0?0.9:0.82);
      if(url.startsWith('data:image/jpeg;base64,')&&url.length<=655000)return url;
      scale*=0.78;
    }
    throw Error('Try a smaller photo.');
  }
  async function photo(file){
    const url=URL.createObjectURL(file);
    try{
      const img=await DeskTransfer.loadImage(new Image(),url);
      return jpeg(img);
    }finally{URL.revokeObjectURL(url);}
  }

  async function pdf(file) {
    await script(CDN + 'pdfjs-dist@3.11.174/build/pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    try {
    let text = '';
    const scan = async () => { // no text layer: send the first pages as photos
      const out = [];
      const slots=4-items.filter(i=>i.image).length;
      if(!slots)throw Error('A scanned PDF needs space for at least one photo.');
      if(doc.numPages>slots)announce('Scanned PDF. Attaching the first '+slots+' page(s).');
      for (let n = 1; n <= Math.min(doc.numPages,slots); n++) {
        const page = await doc.getPage(n), original=page.getViewport({scale:1}), vp = page.getViewport({ scale: Math.min(2,2048/Math.max(original.width,original.height)) });
        const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        out.push({ name: `${file.name} p.${n}`, image: jpeg(c) });
      }
      return out;
    };
    for (let n = 1; n <= doc.numPages && text.length < MAX_TEXT; n++) {
      const page = await (await doc.getPage(n)).getTextContent();
      text += page.items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('') + '\n';
    }
    return text.trim() ? text : await scan();
    } finally { await doc.destroy?.(); }
  }

  async function read(file) {
    const name = file.name||'Clipboard file';
    if(!file.size)throw Error(name+' is empty.');
    if(/\.(doc|ppt)$/i.test(name))throw Error('Save '+name+' as DOCX, PPTX or PDF first, or paste the selected text.');
    if (/^(?:\.env(?:\..*)?|id_rsa|id_ed25519)$/i.test(name)||/\.(?:pem|key|p12|pfx)$/i.test(name))throw new Error('Credential files cannot be attached. Remove secrets before uploading.');
    if (file.size > 20e6) throw new Error(`${name} is over the 20 MB upload limit.`);
    if (/^image\/(?!svg)/i.test(file.type)||/\.(?:png|jpe?g|gif|bmp|avif|webp|heic)$/i.test(name)) {
      if (items.filter(i => i.image).length >= 4) throw new Error('You can add up to 4 photos at a time.');
      return { name, image: await photo(file) };
    }
    let text, label;
    if (/\.pdf$/i.test(name)) { const got = await pdf(file); if (typeof got !== 'string') return got; text = got; try{text=(await NemotronReference.pdf(file))+'\n\n'+text;}catch(e){console.warn('Reference profile:',e.message);} }
    else if (/\.pptx$/i.test(name)) { text=await NemotronReference.pptx(file); }
    else if (/\.docx$/i.test(name)) {
      // Parse the body locally. Never run macros, follow document links or mount the XML.
      const zip=await NemotronBrowserQA.zipOf(file);
      const main=zip.file('word/document.xml');
      if(!main)throw Error('The Word document is invalid or encrypted. Export an unprotected DOCX or PDF.');
      if(!(main._data?.uncompressedSize<=12000000))throw Error('Split the Word document into smaller sections.');
      const raw=await main.async('string');
      if(/<!DOCTYPE/i.test(raw))throw Error('Unsupported document markup.');
      const xml=NemotronBrowserQA.xml(raw);
      if(xml.querySelector('parsererror'))throw Error('Word could not be read. Save it again as DOCX or PDF.');
      const paragraphs=[];
      let length=0;
      for(const p of xml.getElementsByTagNameNS('*','p')){
        if(length>MAX_TEXT)break;
        let words='';
        for(const el of p.getElementsByTagNameNS('*','*')){
          if(el.localName==='t')words+=el.textContent;
          else if(el.localName==='tab')words+='\t';
          else if(el.localName==='br'||el.localName==='cr')words+='\n';
        }
        if(words.trim()){length+=words.length;paragraphs.push(words);}
      }
      text=paragraphs.join('\n');
      const styles=zip.file('word/styles.xml');
      if(text&&(!styles||styles._data?.uncompressedSize<=2000000)){
        try{text=(await NemotronReference.docx(file,zip,xml))+'\n\n'+text;}catch{console.warn('Word styles unavailable');}
      }
    } else if (/\.(?:odt|ods|odp)$/i.test(name)) {
      if(!globalThis.JSZip)await script(CDN + 'jszip@3.10.1/dist/jszip.min.js');
      const archive=await JSZip.loadAsync(file);
      const entry=archive.file('content.xml');
      if(!entry||!(entry._data?.uncompressedSize<=5000000))throw Error('OpenDocument text is too large or missing.');
      const xml=await entry.async('string');
      if(/<!DOCTYPE/i.test(xml))throw Error('Unsupported XML in document.');
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      const paragraphs=[...doc.getElementsByTagNameNS('*','p'),...doc.getElementsByTagNameNS('*','h')];
      text=paragraphs.sort((a,b)=>a.compareDocumentPosition(b)&2?1:-1).map(n=>n.textContent).join('\n');
    } else if (/\.zip$/i.test(name)) {
      if(!globalThis.JSZip)await script(CDN + 'jszip@3.10.1/dist/jszip.min.js');
      const zip = await JSZip.loadAsync(file);
      // leave out secrets, installed packages and generated files
      const skip = /(^|\/)(node_modules|\.git|\.netlify|\.vercel|__MACOSX)\/|(^|\/)(\.env[^\/]*|id_rsa|id_ed25519|package-lock\.json)$|\.(pem|key|p12|pfx)$/i;
      text = '';
      for (const entry of Object.values(zip.files).slice(0,500)) {
        if (text.length > MAX_TEXT) break;
        if (entry.dir || skip.test(entry.name)) continue;
        if(!/\.(js|mjs|cjs|ts|tsx|jsx|py|java|c|cpp|h|md|json|sql|html|css|yml|yaml|go|rs|txt)$/i.test(entry.name))continue;
        const declared=entry._data?.uncompressedSize;if(!Number.isFinite(declared)||declared>500000)continue;
        const body = await entry.async('string');
        if (!body.includes('\u0000')) text += `## ${entry.name}\n${body}\n\n`; // skips pictures and other binary files
      }
    } else if (/\.xlsx?$/i.test(name)) {
      await script(CDN + 'xlsx@0.18.5/dist/xlsx.full.min.js');
      const book = XLSX.read(await file.arrayBuffer());
      text = book.SheetNames.map(n => `## ${n}\n${XLSX.utils.sheet_to_csv(book.Sheets[n])}`).join('\n\n');
    } else {
      if(!file.type.startsWith('text/')&&!/\.(?:txt|md|markdown|log|csv|tsv|jsonl?|xml|html?|svg|css|scss|js|ts|mjs|cjs|jsx|tsx|py|sql|java|c|cpp|h|hpp|cs|go|rs|swift|kt|php|rb|r|sh|ps1|ini|toml|ya?ml|tex|ipynb)$/i.test(name))throw Error('Unsupported file. Choose an image, PDF, Office document or text file.');
      text = await file.slice(0, 1e6).text(); // only the start of a big file is needed
      if (text.includes('\u0000')) throw new Error(`${name} isn’t a supported file type.`);
    }
    text=text.replace(/\0/g,'');
    if (!text.trim()) throw new Error(`No text found in ${name}. For a scanned file, add a clear photo of the page.`);
    const room = MAX_TEXT - items.reduce((n, i) => n + (i.text?.length || 0), 0);
    if (room <= 0) throw new Error('Too much text. Remove a file first.');
    if (text.length > room) alert(`${name} is long, so only the first part will be sent.`);
    return { name, text: text.slice(0, room), label };
  }

  function draw() {
    $('chips').replaceChildren(...items.map(item => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      if (item.image) { const img = new Image(); img.src = item.image; img.alt = ''; chip.append(img); }
      const label = document.createElement('span'); label.textContent = item.name;
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + item.name);
      x.onclick = () => { items = items.filter(i => i !== item); draw(); };
      chip.append(label, x);
      return chip;
    }));
    if (loading) $('chips').append(Object.assign(document.createElement('span'), { className: 'chip', textContent: 'Reading…' }));
  }

  const input=$('input'), form=$('form');
  function warn(message){
    const notice=$('transfer-notice');
    notice.textContent=message;
    notice.hidden=!message;
  }
  function add(files){
    const id=generation;
    const batch=Array.from(files);
    if(!batch.length)return pending;
    if(items.length+loading+batch.length>12){warn('Attach up to 12 files at a time.');return pending;}
    loading+=batch.length;
    draw();
    pending=pending.then(async()=>{
      for(const file of batch){
        if(id!==generation)return;
        try{
          const additions=[].concat(await read(file));
          if(id!==generation)return;
          if(items.length+additions.length>12)throw Error('Attach up to 12 files at a time.');
          if([...items,...additions].filter(i=>i.image).length>4)throw Error('Attach up to 4 images, including scanned pages.');
          items.push(...additions);
        }catch(e){
          if(id===generation)warn(e.name==='EncodingError'?'This browser cannot read the image. Use a PNG or JPEG.':
            e instanceof RangeError?'File too large for this device. Try a smaller extract.':(e.message||'Could not read '+file.name));
        }finally{
          if(id===generation){loading--;draw();}
        }
      }
    });
    return pending;
  }
  function accept({text,files}){
    warn('');
    DeskTransfer.insert(input,text);
    if(files.length)add(files);
  }
  function elsewhere(target){
    return target!==input && (target?.isContentEditable||target?.closest?.('input,textarea,select,dialog,[role="dialog"],[contenteditable]')||
      document.querySelector('dialog[open],[role="dialog"]:not([hidden])'));
  }
  $('plus').onclick=()=>$('file').click();
  $('file').onchange=e=>{warn('');add(DeskTransfer.filesFrom(e.target));e.target.value='';};
  $('paste-files').onclick=async()=>{
    const id=generation;
    try{
      const data=await DeskTransfer.read();
      if(id!==generation)return;
      if(!data.files.length&&!data.text)throw Error('No data');
      accept(data);
    }catch{
      if(id!==generation)return;
      input.focus();
      warn('Use Ctrl+V, ⌘V or long-press Paste. For a document, use + if your browser only shares text.');
    }
  };
  document.addEventListener('paste',e=>{
    if(e.defaultPrevented||!e.clipboardData||elsewhere(e.target))return;
    const data=DeskTransfer.unpack(e.clipboardData);
    if(!data.files.length&&(!data.text||(e.target===input&&!data.table&&e.clipboardData.getData('text/plain'))))return;
    e.preventDefault();
    accept(data);
  });
  function leave(){form.classList.remove('drop-ready');}
  addEventListener('dragover',e=>{
    if(!Array.from(e.dataTransfer?.types||[]).includes('Files'))return;
    e.preventDefault();if(!elsewhere(e.target))form.classList.add('drop-ready');
  });
  addEventListener('dragleave',e=>{if(!e.relatedTarget)leave();});
  addEventListener('dragend',leave);
  addEventListener('drop',e=>{
    leave();
    const files=DeskTransfer.filesFrom(e.dataTransfer);
    if(!files.length)return;
    e.preventDefault();
    if(!elsewhere(e.target))accept({files,text:''});
  });
  return {
    get items(){return items;},
    get busy(){return loading>0;},
    add,
    set(list){generation++;loading=0;pending=Promise.resolve();items=[...list];warn('');draw();}
  };
})();
