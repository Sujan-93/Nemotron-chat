const KEY = 'nemotron-chats';
const $ = id => document.getElementById(id);
const input = $('input'), column = $('column'), scroller = $('scroll'), body = document.body;
const drafts=new WeakMap(), homeDraft={};
const failedTurn=/^_The answer stopped early: ([^\n]+)_$/;
const narrow = matchMedia('(max-width: 800px)');
let chats = [], current = null, controller = null, running = null; // running: the answer being written
try { chats = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}

// A random private key tells the database which chats belong to this browser
let owner = '';
try {
  owner = localStorage.getItem('nemotron-owner') || '';
  if (!owner) localStorage.setItem('nemotron-owner', owner = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join(''));
} catch {}

async function api(method, id, body) {
  const encoded=body && JSON.stringify(body, (k, v) => k === 'images' ? undefined : v);
  if(encoded&&DeskTransfer.bytes(encoded)>3450000)throw Error('This saved chat is full. Start a new chat for this message.');
  const res = await fetch('/api/chats' + (id ? `?id=${id}` : ''), {
    method, headers: Workspace.headers(owner),
    body: encoded
  });
  if (!res.ok) throw Error(httpStatus(res.status,'chat storage'));
  return res.json();
}
let queue = Promise.resolve(); // database writes run one at a time, in order
const later = task => queue = queue.then(task).catch(err => console.warn('Database:', err.message));

function httpStatus(status,where='chat service'){
  const advice={
    401:'Check the workspace key and access controls.',
    403:'Check workspace permissions.',413:'Start a new chat or send fewer attachments.',
    429:'Wait a minute before sending another message.',
    500:'Check Vercel logs and database configuration.',
    502:'Try again shortly.',503:'Check the database and service availability.',
    504:'Try a shorter request or Instant mode.'
  };
  return 'HTTP '+status+' from '+where+'. '+(advice[status]||'Check your connection and try again.');
}
// Isolated deployment check. No messages, files, history or memory from the active chat.
async function checkProvider(modelPreference,headers,fetcher=fetch){
  const request={messages:[{role:'user',content:'Hi'}],temporary:true,web:false,memory:false,think:false,mode:'instant',
    modelPreference:modelPreference==='ensemble'?'auto':modelPreference};
  const started=Date.now(),controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),60000);
  try{
    const response=await fetcher('/api/chat',{method:'POST',headers,body:JSON.stringify(request),signal:controller.signal});
    if(!response.ok)throw Error((await response.json().catch(()=>({}))).error||httpStatus(response.status));
    if(!response.body)throw Error('The server returned no data.');
    let model='',visible=false,done=false,problem='';
    const parser=NemotronStream.parser(raw=>{
      if(done)return;
      if(raw==='[DONE]'){done=true;return;}
      const value=JSON.parse(raw);
      if(typeof value==='string'){if(value.trim())visible=true;return;}
      if(value?.model)model=value.model;
      if(value?.error)problem=value.error;
    });
    const reader=response.body.getReader();
    try{
      while(!done){const part=await reader.read();if(part.done)break;parser.push(part.value);}
      parser.end();
    }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    if(problem)throw Error(problem);
    if(!done||!model||!visible)throw Error('The test stream ended without a complete reply.');
    if(request.modelPreference!=='auto'&&model!==request.modelPreference)throw Error('Unexpected model in the test reply.');
    return 'Connected · '+model.split('/').pop()+' · '+((Date.now()-started)/1000).toFixed(1)+' s';
  }catch(e){
    if(controller.signal.aborted)throw Error('Connection check timed out. Try another model.');
    throw e;
  }finally{clearTimeout(timer);}
}

const saveProblems=new WeakMap();
function cache() {
  const write = trim => localStorage.setItem(KEY, JSON.stringify(chats.filter(c=>!c.temporary), function (k, v) {
    if (k === 'images') return undefined;
    // when the browser is full, chats already in the database keep only their title
    if (trim && k === 'messages' && this.synced && !this.dirty && this !== current) return null;
    return v;
  }));
  try { write(false); }
  catch {
    try { write(true); }
    catch { note(column, 'This browser couldn’t save the chat. Delete old chats to free space.'); }
  }
}
function save(chat) {
  if(chat?.temporary)return;
  if (chat) { chat.dirty = true; chat.rev = (chat.rev || 0) + 1; upload(chat); }
  cache();
}
function upload(chat) {
  later(async () => {
    if (!owner || !chats.includes(chat) || !chat.messages || chat.temporary) return;
    const rev = chat.rev;
    try{
      await api('PUT', chat.id, { title: chat.title, messages: chat.messages, pinned:!!chat.pinned });
      saveProblems.delete(chat);
    }catch(e){saveProblems.set(chat,e.message);throw e;}
    chat.pinDirty = false;
    chat.synced = true;
    if (chat.rev === rev) chat.dirty = false;
    cache();
  });
}
function sync() {
  if (!owner) return;
  chats.filter(c => !c.temporary && c.messages && (c.dirty || !c.synced)).forEach(upload); // includes your old chats
  later(async () => {
    const saved = await api('GET'), ids = new Set(saved.map(s => s.id));
    // drop chats that were deleted on another device
    if (saved.length < 200) chats = chats.filter(c => c === current || c.dirty || !c.synced || ids.has(c.id));
    const byChatId = new Map(chats.map(chat=>[chat.id,chat]));
    for (const s of saved) {
      const local = byChatId.get(s.id);
      if (!local) chats.push({ ...s, messages: null, synced: true });
      else if (!local.pinDirty) local.pinned = s.pinned;
      else savePin(local); // a pin change that didn't reach the database earlier
    }
    cache(); list();
  });
}
// pick up messages added on another device
function refresh(chat) {
  if (!chat?.messages || !chat.synced || chat.dirty) return;
  later(async () => {
    const messages = await api('GET', chat.id);
    if (chat.dirty || running?.chat === chat || !messages.length || !chat.messages || messages.length < chat.messages.length) return;
    if (messages.length===chat.messages.length && messages.every((m,i)=>{
      const local=chat.messages[i];
      return local.role===m.role && local.content===m.content && (local.model||null)===(m.model||null);
    })) return;
    chat.messages = messages;
    cache();
    if (current === chat) show(chat,true);
  });
}
// the same passcode on every device gives the same key
async function setPasscode() {
  if (controller) return alert('Wait for the answer to finish first.');
  const code = prompt('Enter your sync passcode. Use the same one on every device.')?.trim();
  if (!code) return;
  try {
    const bytes = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', bytes.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes.encode('nemotron-desk'), iterations: 300000 }, base, 256);
    const key = Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
    if (key === owner) return alert('This device already uses that passcode.');
    await queue;
    for (const c of chats.filter(c=>!c.temporary)) c.messages = c.messages || await api('GET', c.id); // load everything before switching
    localStorage.setItem('nemotron-owner', owner = key);
    for (const c of chats) { c.synced = false; c.dirty = true; }
    cache(); sync();Workspace.reload().catch(()=>{});
    alert('Sync is on for this device.');
  } catch (err) {
    alert('Couldn’t turn on sync: ' + err.message);
  }
}
function make(tag, cls, text = '') {
  const el = document.createElement(tag);
  el.className = cls; el.textContent = text;
  return el;
}
function note(parent, text) {
  if (!parent.querySelector(':scope > .note')) parent.append(make('p', 'note', text));
}
// Small, consistent SVG controls. Labels remain available to assistive technology.
const actionPaths = {
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check:'<path d="m5 12 4 4L19 6"/>', error:'<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/>',
  speak:'<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>',
  edit:'<path d="m15 5 4 4M4 20l4-1L20 7a2 2 0 0 0-3-3L5 16z"/>',
  star:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3L2.8 9.7l6.4-.9z"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  retry:'<path d="M20 7v5h-5M20 12a8 8 0 1 0-2 5"/>',
  pin:'<path d="m9 3 6 0-1 5 4 4v2H6v-2l4-4zM12 14v7"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>',
  eye:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff:'<path d="m3 3 18 18M10 6a12 12 0 0 1 2 0c6.5 0 10 6 10 6a15 15 0 0 1-3 3M6 7.5C3.5 9.2 2 12 2 12s3.5 6 10 6a11 11 0 0 0 4-1"/>',
  shield:'<path d="m12 3 8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6z"/><path d="m8 12 3 3 5-6"/>',
  share:'<path d="M12 15V3m-4 4 4-4 4 4M5 11H3v10h18V11h-2"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/>'
};
function setAction(b,icon,label){
  b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+actionPaths[icon]+'</svg>';
  b.setAttribute('aria-label',label);b.title=label;
}
function actionButton(icon,label){const b=make('button','nd-action');b.type='button';setAction(b,icon,label);return b;}
let announcementTimer;
function announce(message){const el=$('action-status');if(!el)return;clearTimeout(announcementTimer);el.textContent=message;el.hidden=false;announcementTimer=setTimeout(()=>{el.textContent='';el.hidden=true;},1800);}
async function copyText(text){
  if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(text);return;}catch{}}
  const old=document.activeElement, area=document.createElement('textarea');area.value=text;area.setAttribute('readonly','');area.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';document.body.append(area);
  try{area.select();if(!document.execCommand('copy'))throw Error('Copy unavailable');}finally{area.remove();old?.focus?.({preventScroll:true});}
}
function copyButton(label,text){
  const b=actionButton('copy',label);let timer;
  b.onclick=async()=>{clearTimeout(timer);try{await copyText(text);setAction(b,'check','Copied');announce('Copied to clipboard');}catch{setAction(b,'error','Copy failed');announce('Could not copy');}timer=setTimeout(()=>setAction(b,'copy',label),1400);};
  return b;
}
const readerControl=NemotronSpeech.reader();
let reading=null;
function stopReading(){readerControl.stop();}
function readButton(getText){
  const b=actionButton('speak','Read aloud');b.setAttribute('aria-pressed','false');
  b.onclick=()=>{
    if(reading===b){stopReading();return;}
    stopReading();
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){announce('Read aloud is unavailable in this browser');return;}
    const spoken=getText().replace(/\[\[DOC\d+\]\]/g,'').trim();if(!spoken)return;
    reading=b;setAction(b,'stop','Stop reading');b.setAttribute('aria-pressed','true');
    readerControl.start(spoken,failed=>{
      reading=null;setAction(b,'speak','Read aloud');b.setAttribute('aria-pressed','false');
      if(failed)announce('Read aloud stopped');
    });
  };
  return b;
}
function render(el, md, done) {
  const stick = el.isConnected!==false && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
  const { shown, docs } = Docs.extract(md);
  if(!/[<>*_\x60~#|\[\\\n&:@]/.test(shown)&&!/(?:^ {4}|^\s*(?:\d+[.)]|[+-])\s|^-{3,}$|\bwww\.)/i.test(shown)){
    el.replaceChildren(make('p','plain',shown));
  }else if(globalThis.marked&&globalThis.DOMPurify){
    try{el.innerHTML=DOMPurify.sanitize(marked.parse(shown,{breaks:true,gfm:true}));
      el.querySelectorAll('img').forEach(img=>{const src=img.getAttribute('src')||'';if(!/^(?:data:image\/|blob:)/i.test(src))img.replaceWith(document.createTextNode(img.alt?`[Image: ${img.alt}]`:'[Remote image not loaded]'));});
      el.querySelectorAll('a[href]').forEach(a=>{a.rel='noopener noreferrer';});}
    catch{el.replaceChildren(make('p','plain',shown));}
  }else el.replaceChildren(...simpleBlocks(shown));
  el.querySelectorAll('pre').forEach(pre => {
    const box = make('div', 'code');
    pre.replaceWith(box);
    const tools=make('div','nd-code-actions');tools.append(copyButton('Copy code', pre.textContent));box.append(tools,pre);
    if(pre.querySelector('code.language-python, code.language-py')){const run=make('button','copy','Open in Python');run.type='button';run.onclick=()=>Workspace.pythonCode(pre.textContent);tools.prepend(run);}
  });
  el.querySelectorAll('table').forEach(t => {
    const box = make('div', 'table'); t.replaceWith(box); box.append(t);
  });
  el.querySelectorAll('p').forEach(p => {
    const m = p.textContent.trim().match(/^\[\[DOC(\d+)\]\]$/);
    if (m && docs[m[1]]) p.replaceWith(Docs.card(docs[m[1]]));
  });
  if (done){
    const tools=make('div','nd-response-actions');tools.setAttribute('role','group');tools.setAttribute('aria-label','Answer actions');
    tools.append(copyButton('Copy answer',shown.replace(/\[\[DOC\d+\]\]/g,'').trim()||md),readButton(()=>{const copy=el.cloneNode(true);copy.querySelectorAll('button,.nd-response-actions,.note,.nd-doc-actions').forEach(node=>node.remove());return [...copy.children].map(node=>node.textContent).join('\n')||shown;}));
    if(el.dataset.metric){const rating=actionButton('star','Rate answer');rating.onclick=async()=>{try{await Workspace.rate(el.dataset.metric);}catch{announce('Could not save rating');}};tools.append(rating);}
    if(el.dataset.model){
      const meta=make('button','nd-model-meta','Model: '+el.dataset.model);
      meta.type='button';
      const names={'gemini-4-hydrogen':'Gemini','kimi-k3.1-pro':'Kimi','nemotron-3-ultra-550b-a55b':'Ultra','nemotron-3.5-super-vl-120b-a12b':'Super VL'};
      const {model,reviewer,contributors}=el.dataset;
      if(reviewer)meta.textContent+=reviewer===model?' · Self-review':' · Reviewed by '+(names[reviewer]||reviewer);
      if(contributors)meta.textContent+=' · Draft input from '+contributors;
      meta.title=meta.textContent;
      meta.setAttribute('aria-label',meta.title);
      meta.setAttribute('data-brief',names[model]||model);
      meta.setAttribute('aria-expanded','false');
      meta.onclick=()=>meta.setAttribute('aria-expanded',String(meta.getAttribute('aria-expanded')!=='true'));
      tools.append(meta);
    }
    el.append(tools);
  }
  if (stick) scroller.scrollTop = scroller.scrollHeight;
}
// Basic local fallback for a blocked or delayed formatting CDN. All content is
// assigned as text, even raw HTML. Keep code and tables usable while offline.
function simpleBlocks(text) {
  const lines=text.split(/\r?\n/), blocks=[];
  const inline=(node,value)=>{
    let cursor=0;
    for(const m of value.matchAll(/\*\*([^*\n]+)\*\*|`([^`\n]+)`/g)){
      node.append(value.slice(cursor,m.index),make(m[1]?'strong':'code','',m[1]||m[2]));
      cursor=m.index+m[0].length;
    }
    node.append(value.slice(cursor));
    return node;
  };
  const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
  let i=0;
  while(i<lines.length){
    const line=lines[i++], fence=line.match(/^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/);
    if(!line.trim())continue;
    if(fence){
      const stop=new RegExp('^ {0,3}'+fence[1][0]+'{'+fence[1].length+',}\\s*$');
      const start=i;
      while(i<lines.length&&!stop.test(lines[i]))i++;
      const pre=make('pre','');
      pre.append(make('code',fence[2]?'language-'+fence[2]:'',lines.slice(start,i).join('\n')));
      blocks.push(pre);i++;continue;
    }
    const heading=line.match(/^(#{1,6})\s+(.+)/);
    if(heading){blocks.push(inline(make('h'+heading[1].length,''),heading[2]));continue;}
    if(line.includes('|')&&lines[i]?.includes('|')&&cells(lines[i]).every(c=>/^:?-{3,}:?$/.test(c))){
      const table=make('table','');
      const row=(values,tag)=>{
        const tr=make('tr','');
        for(const val of cells(values))tr.append(inline(make(tag,''),val));
        table.append(tr);
      };
      row(line,'th');i++;
      while(i<lines.length&&lines[i].includes('|'))row(lines[i++],'td');
      blocks.push(table);continue;
    }
    if(/^[-*+]\s+/.test(line)){
      const list=make('ul','');i--;
      while(i<lines.length&&/^[-*+]\s+/.test(lines[i]))list.append(inline(make('li',''),lines[i++].slice(2)));
      blocks.push(list);continue;
    }
    const start=i-1;
    while(i<lines.length&&lines[i].trim()&&!/^ {0,3}(?:`{3}|~{3}|#{1,6}\s|[-*+]\s)/.test(lines[i])&&!lines[i].includes('|'))i++;
    blocks.push(inline(make('p','plain'),lines.slice(start,i).join('\n')));
  }
  return blocks;
}

function photoCopy(img){
  const b=actionButton('copy','Copy image');
  b.onclick=async()=>{
    try{await DeskTransfer.copyImage(img);setAction(b,'check','Copied');announce('Image copied');}
    catch{announce('Use Download or long-press the image to save it.');}
    finally{setTimeout(()=>setAction(b,'copy','Copy image'),1400);}
  };
  return b;
}
function bubble(m) {
  const el = make('div', 'user');
  for (const src of m.images || []) { const img = new Image(); img.src = src; img.alt = 'Attached photo'; const photo=make('div','sent-photo');photo.append(img,photoCopy(img));el.append(photo); }
  for (const name of m.names || []){
    const tag=make('span','file',name);
    const file=m.files?.find(f=>f.name===name);
    if(file)tag.append(copyButton('Copy text from '+name,file.text.replace(/^\s*<reference_design\b[^>]*>[\s\S]*?<\/reference_design>\s*/i,'')));
    el.append(tag);
  }
  el.append(make('span','user-message',m.content));
  const edit=actionButton('edit','Edit / branch');edit.classList.add('edit-prompt');edit.onclick=()=>{if(controller||!current)return;const old=current,index=old.messages.indexOf(m);if(index<0)return;const branch={id:Date.now(),title:old.title+' (branch)',messages:structuredClone(old.messages.slice(0,index)),temporary:!!old.temporary};chats.unshift(branch);show(branch);input.value=m.content;Attach.set([...(m.files||[]),...(m.images||[]).map((image,i)=>({name:'Image '+(i+1),image}))]);resize();input.focus();};el.append(edit);
  return el;
}
const order = (a, b) => !!b.pinned - !!a.pinned || b.id - a.id; // pinned first, then newest
function savePin(chat) {
  if(chat.temporary)return;
  later(async () => {
    if (!chat.synced) return; // upload() sends it instead
    const pinned = !!chat.pinned;
    await api('PATCH', chat.id, { pinned });
    if (!!chat.pinned === pinned) chat.pinDirty = false;
    cache();
  });
}
function list() {
  chats.sort(order);
  $('title').textContent = current?.title || '';
  let group = '';
  const filter=$('chat-filter')?.value.toLowerCase()||'';
  $('list').replaceChildren(...chats.filter(chat=>chat.title.toLowerCase().includes(filter)&&Workspace.matches(chat.id)).flatMap(chat => {
    const row = make('div', chat === current ? 'row on' : 'row');
    const open = make('button', 'open', (chat.temporary?'[Temporary] ':'')+chat.title);
    open.onclick = () => show(chat);
    open.title=chat.title;
    if(chat===current)open.setAttribute('aria-current','page');
    const del=actionButton('trash','Delete chat');del.classList.add('del');
    del.setAttribute('aria-label', 'Delete chat');
    del.onclick = () => {
      if (!confirm('Delete this chat?')) return;
      chats = chats.filter(c => c !== chat);
      cache();
      if (running?.chat === chat) controller.abort();
      current === chat ? show(null) : list();
      if(chat.temporary)return;
      later(() => api('DELETE', chat.id).catch(err => {
        if (!chat.synced) return;
        chats.push(chat); chats.sort(order); cache(); list();
        alert('Couldn’t delete the chat from the database. Try again.');
        throw err;
      }));
    };
    const pin=actionButton('pin',chat.pinned?'Unpin chat':'Pin chat');pin.classList.add('pin');pin.classList.toggle('active',!!chat.pinned);
    pin.setAttribute('aria-label', chat.pinned ? 'Unpin chat' : 'Pin chat');
    pin.title = chat.pinned ? 'Unpin' : 'Pin';
    pin.onclick = () => {
      chat.pinned = !chat.pinned;
      chat.pinDirty = true;
      cache(); list(); savePin(chat);
    };
    row.append(open, pin, del);
    const label = chat.pinned ? 'Pinned' : new Date(chat.id).toDateString() === new Date().toDateString() ? 'Today' : 'Earlier';
    if (label === group) return [row];
    group = label;
    return [make('p', 'group', label), row];
  }));
  if(filter&&!$('list').childElementCount)$('list').append(make('p','empty-filter','No matching chats'));
}
function show(chat,refreshing=false) {
  if(!refreshing&&chat!==current){
    drafts.set(current||homeDraft,{text:input.value,files:Attach.items.slice()});
    const draft=drafts.get(chat||homeDraft);
    input.value=draft?.text||'';
    Attach.set(draft?.files||[]);
    resize();
  }
  if (!refreshing&&chat && chat === current) { if (narrow.matches) body.classList.remove('drawer'); return; }
  stopReading();
  current = chat; // an answer in another chat keeps going
  if(chat)$('private-chat').checked=!!chat.temporary;
  busy(!!running && running.chat === chat);
  body.classList.toggle('home', !chat);
  if(!refreshing)$('transfer-notice').hidden=true;
  if (narrow.matches) body.classList.remove('drawer');
  $('action-status').hidden=true;
  document.dispatchEvent(new Event('nd:chat'));
  const thread=document.createDocumentFragment();
  for (const [i,m] of (chat?.messages||[]).entries()) {
    const el = m.role === 'user' ? bubble(m) : make('div', 'bot', m.content);
    thread.append(el);
    if(m.role==='assistant'&&failedTurn.test(m.content)){
      const previous=chat.messages[i-1];
      el.textContent='';note(el,m.content.match(failedTurn)[1]);
      if(previous?.role==='user'&&i===chat.messages.length-1)offerRetry(el,chat,previous,m);
      continue;
    }
    if (m.role === 'assistant') {if(m.model)el.dataset.model=m.model.split('/').pop();render(el,m.content,true);}
  }
  column.replaceChildren(thread);
  if (running && running.chat === chat) {column.append(running.bot);running.repaint?.();}
  scroller.scrollTop = scroller.scrollHeight;
  list();
  if (chat && !chat.messages) open(chat);
  else { refresh(chat); if (chat?.synced && running?.chat !== chat && chat.messages.at(-1)?.role === 'user') waitForAnswer(chat); }
}
async function open(chat) {
  note(column, 'Loading chat…');
  try {
    chat.messages = await api('GET', chat.id);
    cache();
    if (current === chat) show(chat,true);
  } catch {
    if (current === chat) column.replaceChildren(make('p', 'note', 'Couldn’t load this chat. Check your connection and reload.'));
  }
}
function resize() {
  input.style.height = 'auto';
  const max=Math.max(42,Math.min(140,Math.floor((window.visualViewport?.height||innerHeight)*0.30)));
  input.style.height = Math.min(input.scrollHeight, max) + 'px';
}
function busy(on) {
  $('send').innerHTML = on ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>' : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>';
  $('send').setAttribute('aria-label', on ? 'Stop' : 'Send');$('send').title=on?'Stop live view (saved chats may finish on the server)':'Send';
}

// File text and photo descriptions travel with their message.
// Photos are sent only until a description has been saved for them.
function payload(messages) {
  return messages.filter(m=>m.role!=='assistant'||!failedTurn.test(m.content)).map(m => ({
    role: m.role,
    content: [m.content, ...(m.files || []).map(f => `<file name="${String(f.name).replace(/["<>\r\n]/g,'_')}">\n${f.text}\n</file>`),
      m.notes && `<photo_descriptions>\n${m.notes}\n</photo_descriptions>`].filter(Boolean).join('\n\n'),
    images: m.notes?undefined:m.images
  }));
}

function waitForAnswer(chat) {
  clearInterval(chat.timer);
  let tries = 0;
  Object.defineProperty(chat, 'timer', { writable: true, configurable: true, value: setInterval(() => {
    if (++tries > 60 || !chats.includes(chat) || chat.messages?.at(-1)?.role !== 'user') return clearInterval(chat.timer);
    if (current === chat && running?.chat !== chat) refresh(chat);
  }, 5000) }); // not enumerable, so it is never saved
}
function offerRetry(bot,chat,question,failure,attachments){
  const items=attachments||[...(question.files||[]),...(question.images||[]).map((image,i)=>({image,name:'Photo '+(i+1)}))];
  if(!attachments&&items.length<(question.names?.length||0)){
    bot.append(make('p','note','Reattach the original photos using Edit before resending.'));
    return;
  }
  const retry=actionButton('retry','Retry with current model');
  retry.classList.add('retry-turn');retry.append('Retry');
  const resend=instant=>{
    if(controller||current!==chat||Attach.busy||chat.messages.at(-1)!==failure||chat.messages.at(-2)!==question)return;
    if(input.value||Attach.items.length){announce('Send or clear your current draft before retrying.');return;}
    // Replace only this failed turn. Keep the question at the same database position.
    chat.messages.splice(-2);bot.previousElementSibling?.remove();bot.remove();
    clearInterval(chat.timer);
    ask(question.content,items,{instant});
  };
  retry.onclick=()=>resend(false);
  bot.append(retry);
  const transient=/connection interrupted|request timed out|no visible tokens|server time limit|connection ended|service unavailable/i;
  if(transient.test(failure.content)&&!window.NemotronIsImagePrompt?.(question.content,items.some(i=>i.image))){
    const instant=actionButton('retry','Retry in Instant mode for this message. Maximum uses Auto. Named models stay selected.');
    instant.classList.add('retry-turn','retry-instant');
    instant.append('Retry in Instant');
    instant.onclick=()=>resend(true);
    bot.append(instant);
  }
}
async function ask(text, items = [], {instant=false} = {}) {
  if (controller) return;
  const chat = current || { id: Date.now(), title: (text || items[0].name).slice(0, 48), messages: [],temporary:$('private-chat').checked };
  const assignment=!current&&!chat.temporary?Workspace.assign(chat.id).catch(e=>console.warn(e.message)):Promise.resolve();
  if (!current) { drafts.delete(homeDraft);column.replaceChildren(); chats.unshift(chat); current = chat; body.classList.remove('home'); }
  const settings={...Workspace.options(chat),imageQuality:['fast','studio'].includes($('image-quality')?.value)?$('image-quality').value:'high',think:$('think').getAttribute('aria-pressed')==='true',web:$('web').getAttribute('aria-pressed')==='true'};
  if(instant){
    // One send only. On the server the ensemble selector forces collaboration.
    if(settings.modelPreference==='ensemble')settings.modelPreference='auto';
    settings.mode='instant';
    settings.think=false;
  }
  const imageOnly=typeof window.NemotronIsImagePrompt==='function'&&window.NemotronIsImagePrompt(text,items.some(i=>i.image));
  const question = { role: 'user', content: text,
    names: items.map(i => i.name),
    files: items.filter(i => i.text).map(({ name, text }) => ({ name, text })),
    images: items.filter(i => i.image).map(i => i.image) };
  chat.messages.push(question);
  save(chat); list();
  stopReading();
  const bot = make('div', 'bot thinking', 'Thinking…');
  const userBubble=bubble(question);
  column.append(userBubble,bot);
  const since=Date.now();
  const elapsed=setInterval(()=>{
    if(!bot.classList.contains('thinking'))return clearInterval(elapsed);
    bot.dataset.elapsed=Math.round((Date.now()-since)/1000)+'s';
  },1000);
  scroller.scrollTop = scroller.scrollHeight;
  const request = controller = new AbortController();
  running = { chat, bot };
  busy(true);
  let answer = '', problem = '', warning = '', frame = 0, lastPaint = '';
  const repaint=()=>{if(!bot.isConnected||answer===lastPaint||!answer)return;lastPaint=answer;bot.classList.remove('thinking');render(bot,answer,false);};
  running.repaint=repaint;
  const reply = { role: 'assistant', content: '' };
  const keep = () => {
    if (!answer || !chats.includes(chat)) return;
    reply.content = answer;
    if (!chat.messages.includes(reply)) chat.messages.splice(chat.messages.indexOf(question) + 1, 0, reply);
    save(chat);
  };
  const leave = () => { if (!chat.synced) keep(); }; // synced chats get the answer from the server
  addEventListener('pagehide', leave, { once: true });
  let started = false, finished = false, stopped = false;
  try {
    const wire=DeskTransfer.encode({
      ...settings,
      older:!imageOnly&&chat.messages.length>19?chat.messages.slice(-39,-19)
        .filter(m=>!failedTurn.test(m.content)).map(m=>m.role+': '+(/^\s*\[\[ND_(?:TEMP_)?IMAGE:/.test(m.content)?'[Generated image]':m.content.slice(0,900))).join('\n'):'',
      save:chat.temporary?undefined:{id:chat.id,position:chat.messages.indexOf(question),question:question.content},
      messages:payload(imageOnly?[question]:chat.messages.slice(-19))
    });
    if(wire.trimmed)warning='Some earlier messages were omitted to fit the attachments.';
    await assignment;
    if(!chat.temporary){bot.textContent='Saving chat…';await queue;}
    if (!chat.temporary&&(!chat.synced || chat.dirty))throw Error(saveProblems.get(chat)||'Chat storage could not sync. Check the workspace and database.');
    const res = await fetch('/api/chat', {
      method:'POST',signal:request.signal,headers:Workspace.headers(owner),body:wire.text
    });
    if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||httpStatus(res.status));
    started = true;
    if(!res.body)throw Error('Empty response stream');
    const reader=res.body.getReader();
    const parser=NemotronStream.parser(data=>{
      if(finished)return;
      if(data==='[DONE]'){finished=true;return;}
      const v=JSON.parse(data);
      if(typeof v!=='string'){
        if(!v||typeof v!=='object')return;
        if(v.model){reply.model=v.model;bot.dataset.model=v.model.split('/').pop();}
        if(v.reviewer)bot.dataset.reviewer=v.reviewer.split('/').pop();
        if(Array.isArray(v.contributors))bot.dataset.contributors=v.contributors.map(name=>name.split('/').pop()).join(', ');
        if(v.metricId)bot.dataset.metric=v.metricId;
        if(v.notes){question.notes=v.notes;cache();}
        if(v.status&&bot.classList.contains('thinking')&&bot.textContent!==v.status)bot.textContent=v.status;
        if(v.error)problem=v.error;
        if(v.warning)warning=[warning,v.warning].filter(Boolean).join(' ');
        return;
      }
      answer+=v;
      // Draw at a bounded rate; never repeatedly parse a detached message or base64 image.
      if(bot.isConnected&&!/^\s*\[\[ND_(?:TEMP_)?IMAGE:/.test(answer))frame = frame || setTimeout(()=>{frame=0;repaint();},answer.length<300?16:answer.length<10000?75:160);
    });
    try{while(!finished){const {done,value}=await reader.read();if(done)break;parser.push(value);}parser.end();}
    finally{if(finished)await reader.cancel().catch(()=>{});reader.releaseLock();}
    if(!finished&&!problem)problem='Connection ended before the answer finished.';
    if (!answer) problem = problem || 'No answer came back. Send your message again.';
  } catch (err) {
    stopped = err.name === 'AbortError';
    problem = err.name === 'AbortError' ? 'Stopped.' : `Couldn’t get an answer: ${err.message}`;
  }
  clearTimeout(frame);clearInterval(elapsed);
  removeEventListener('pagehide', leave);
  if (controller === request) { controller = null; running = null; busy(false); }
  bot.classList.remove('thinking');
  const alive = chats.includes(chat);
  if (alive && started && !finished && chat.synced && !chat.temporary) {
    // connection lost: leave the question in place and collect the answer later
    if (answer) render(bot, answer, true); else bot.textContent = '';
    note(bot, 'Live view disconnected. The server may still be working; reopen this chat to recover the answer.');
    return waitForAnswer(chat);
  }
  if (alive && answer && finished && chat.synced) { reply.content = answer; if (!chat.messages.includes(reply)) chat.messages.push(reply); cache(); }
  else if (alive && answer && !chat.synced) keep();
  if(alive&&!answer&&!started&&current===chat&&body.contains(bot)&&!input.value&&!Attach.items.length&&!Attach.busy){
    chat.messages.splice(chat.messages.indexOf(question), 1);
    if (!chat.messages.length) {
      chats = chats.filter(c => c !== chat);
      if (current === chat) {current = null;body.classList.add('home');}
      if(!chat.temporary&&chat.synced)later(() => api('DELETE', chat.id));
      cache();
    } else save(chat);
    list();
    input.value=text;resize();Attach.set(items);
    userBubble.remove();bot.remove();
    $('transfer-notice').textContent=problem||'Message not sent';
    $('transfer-notice').hidden=false;
    return;
  }
  if (answer) render(bot, answer, true); else bot.textContent = '';
  if(problem){
    note(bot,problem);
    if(alive&&!answer&&chat.messages.at(-1)===question){
      const failure={role:'assistant',content:'_The answer stopped early: '+problem+'_'};
      chat.messages.push(failure);if(started)cache();else save(chat);
      offerRetry(bot,chat,question,failure,items);
    }
  }
  if(warning){const w=make('p','note',warning);bot.append(w);}
}

$('form').onsubmit = e => {
  e.preventDefault();
  if (running && running.chat === current) return controller.abort();
  if (running) return announce('An answer is still running in another chat.');
  if (current && !current.messages) return; // still loading from the database
  const text = input.value.trim();
  const items = Attach.items;
  if (Attach.busy || (!text && !items.length)) return;
  input.value = ''; resize(); Attach.set([]);
  ask(text, items);
};
input.oninput = resize;
input.onkeydown = e => {
  if(e.defaultPrevented)return;
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) {
    e.preventDefault();
    if (!controller) $('form').requestSubmit();
    else if(running?.chat!==current)announce('An answer is still running in another chat.');
  }
};
$('new').onclick = $('top-new').onclick = () => show(null);
$('chat-filter').oninput=list;
$('private-chat').onchange=()=>{if(current){const want=$('private-chat').checked;show(null);$('private-chat').checked=want;}};
Workspace.init({owner:()=>owner, current:()=>current, refresh:list, fill:text=>{input.value=text;resize();input.focus();}, open:id=>{const c=chats.find(c=>c.id===Number(id));if(c)show(c);}, newChat:()=>show(null)});
const track = () => $('down').hidden = body.classList.contains('home') || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
scroller.onscroll = track;
new ResizeObserver(track).observe(column);
$('down').onclick = () => scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
for (const id of ['think', 'web']) $(id).onclick = () => $(id).setAttribute('aria-pressed', $(id).getAttribute('aria-pressed') !== 'true');
$('menu').onclick = () => body.classList.toggle('drawer');
$('shade').onclick = () => body.classList.remove('drawer');
function desktopSidebar(){
  if(narrow.matches)return false;
  try{
    const saved=localStorage.getItem('nd-sidebar');
    if(saved!==null)return saved==='open';
  }catch{}
  return chats.length>0;
}
narrow.onchange = () => body.classList.toggle('drawer',desktopSidebar());

// keep the composer above the iPhone keyboard
const fit = () => {
  if (!window.visualViewport || visualViewport.scale > 1.01) return;
  document.documentElement.style.setProperty('--app', visualViewport.height + 'px');
  scrollTo(0, 0);
};
window.visualViewport?.addEventListener('resize', fit);

body.classList.toggle('drawer',desktopSidebar());
show(null);
sync();
$('sync').onclick = setPasscode;
$('voice-in').addEventListener('click',stopReading,true);
window.addEventListener('pagehide',stopReading);
document.addEventListener('visibilitychange', () => {
  if(document.hidden)stopReading();
  if (document.visibilityState === 'visible' && !controller) { sync(); refresh(current); }
});
