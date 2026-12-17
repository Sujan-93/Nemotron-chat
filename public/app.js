const KEY = 'nemotron-chats';
const $ = id => document.getElementById(id);
const input = $('input'), column = $('column'), scroller = $('scroll'), body = document.body;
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
  const res = await fetch('/api/chats' + (id ? `?id=${id}` : ''), {
    method, headers: Workspace.headers(owner),
    body: body && JSON.stringify(body, (k, v) => k === 'images' ? undefined : v)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
let queue = Promise.resolve(); // database writes run one at a time, in order
const later = task => queue = queue.then(task).catch(err => console.warn('Database:', err.message));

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
    await api('PUT', chat.id, { title: chat.title, messages: chat.messages, pinned:!!chat.pinned });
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
    for (const s of saved) {
      const local = chats.find(c => c.id === s.id);
      if (!local) chats.push({ ...s, messages: null, synced: true });
      else if (!local.pinDirty) local.pinned = s.pinned;
      else savePin(local); // a pin change that didn't reach the database earlier
    }
    chats.sort(order);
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
    if (current === chat) { current = null; show(chat); }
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
    for (const c of chats.filter(c=>!c.temporary)) c.messages ||= await api('GET', c.id); // load everything before switching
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
  const stick = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
  const { shown, docs } = Docs.extract(md);
  if(globalThis.marked&&globalThis.DOMPurify)el.innerHTML=DOMPurify.sanitize(marked.parse(shown,{breaks:true,gfm:true}));else el.replaceChildren(...shown.split(/\n\s*\n/).map(t=>make('p','',t)));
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
      const meta=make('span','nd-model-meta','Model: '+el.dataset.model);
      const details=[];
      if(el.dataset.contributors)details.push('Draft input from '+el.dataset.contributors+'.');
      if(el.dataset.reviewer)details.push(el.dataset.reviewer===el.dataset.model?'Self-review.':'Reviewed by '+el.dataset.reviewer+'.');
      if(details.length){
        meta.title=details.join(' ');
        meta.setAttribute('aria-label',meta.textContent+'. '+meta.title);
        if(el.dataset.reviewer){
          const names={'gemini-4-hydrogen':'Gemini','kimi-k3.1-pro':'Kimi','nemotron-3-ultra-550b-a55b':'Ultra','nemotron-3.5-super-vl-120b-a12b':'Super VL'};
          meta.textContent+=el.dataset.reviewer===el.dataset.model?' · Self-review':' · Reviewed by '+(names[el.dataset.reviewer]||el.dataset.reviewer);
        }
      }
      tools.append(meta);
    }
    el.append(tools);
  }
  if (stick) scroller.scrollTop = scroller.scrollHeight;
}
function bubble(m) {
  const el = make('div', 'user');
  for (const src of m.images || []) { const img = new Image(); img.src = src; img.alt = 'Attached photo'; el.append(img); }
  for (const name of m.names || []) el.append(make('span', 'file', '📎 ' + name));
  el.append(m.content);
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
}
function show(chat) {
  if (chat && chat === current) { if (narrow.matches) body.classList.remove('drawer'); return; }
  stopReading();
  current = chat; // an answer in another chat keeps going
  if(chat)$('private-chat').checked=!!chat.temporary;
  busy(!!running && running.chat === chat);
  body.classList.toggle('home', !chat);
  if (narrow.matches) body.classList.remove('drawer');
  $('greet').textContent = greeting();
  column.replaceChildren();
  for (const m of chat?.messages || []) {
    const el = m.role === 'user' ? bubble(m) : make('div', 'bot', m.content);
    column.append(el);
    if (m.role === 'assistant') {if(m.model)el.dataset.model=m.model.split('/').pop();render(el,m.content,true);}
  }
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
    if (current === chat) { current = null; show(chat); }
  } catch {
    if (current === chat) column.replaceChildren(make('p', 'note', 'Couldn’t load this chat. Check your connection and reload.'));
  }
}
function greeting() {
  const h = new Date().getHours();
  return `Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}. How can I help?`;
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
  return messages.map(m => ({
    role: m.role,
    content: [m.content, ...(m.files || []).map(f => `<file name="${f.name}">\n${f.text}\n</file>`),
      m.notes && `<photo_descriptions>\n${m.notes}\n</photo_descriptions>`].filter(Boolean).join('\n\n'),
    images: m.images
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
async function ask(text, items = []) {
  if (controller) return;
  const chat = current || { id: Date.now(), title: (text || items[0].name).slice(0, 48), messages: [],temporary:$('private-chat').checked };
  const assignment=!current&&!chat.temporary?Workspace.assign(chat.id).catch(e=>console.warn(e.message)):Promise.resolve();
  if (!current) { column.replaceChildren(); chats.unshift(chat); current = chat; body.classList.remove('home'); }
  const settings={...Workspace.options(chat),imageQuality:['fast','studio'].includes($('image-quality')?.value)?$('image-quality').value:'high',think:$('think').getAttribute('aria-pressed')==='true',web:$('web').getAttribute('aria-pressed')==='true'};
  const imageOnly=typeof window.NemotronIsImagePrompt==='function'&&window.NemotronIsImagePrompt(text,items.some(i=>i.image));
  const question = { role: 'user', content: text,
    names: items.map(i => i.name),
    files: items.filter(i => i.text).map(({ name, text }) => ({ name, text })),
    images: items.filter(i => i.image).map(i => i.image) };
  chat.messages.push(question);
  save(chat); list();
  stopReading();
  const bot = make('div', 'bot thinking', 'Thinking…');
  column.append(bubble(question), bot);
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
    // Temporary chat has no persistence dependency: avoid waiting on an unrelated sync.
    await assignment;if(!chat.temporary){bot.textContent="Saving chat…";await queue;}
    if (!chat.temporary&&(!chat.synced || chat.dirty)) throw new Error('Database save failed; background processing requires a saved chat.');
    const res = await fetch('/api/chat', {
      method: 'POST', signal: request.signal,
      headers: Workspace.headers(owner),
      body: JSON.stringify({ ...settings, older:!imageOnly&&chat.messages.length>19?chat.messages.slice(-39,-19).map(m=>m.role+': '+(/^\s*\[\[ND_(?:TEMP_)?IMAGE:/.test(m.content)?'[Generated image]':m.content.slice(0,900))).join('\n'):'', save: chat.temporary?undefined:{ id: chat.id, position: chat.messages.indexOf(question), question: question.content }, messages: payload(imageOnly?[question]:chat.messages.slice(-19)) })
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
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
      if(bot.isConnected&&!/^\s*\[\[ND_(?:TEMP_)?IMAGE:/.test(answer))frame ||= setTimeout(()=>{frame=0;repaint();},answer.length<300?16:answer.length<10000?75:160);
    });
    try{while(!finished){const {done,value}=await reader.read();if(done)break;parser.push(value);}parser.end();}
    finally{if(finished)await reader.cancel().catch(()=>{});reader.releaseLock();}
    if(!finished&&!problem)problem='Connection ended before the answer finished.';
    if (!answer) problem ||= 'No answer came back. Send your message again.';
  } catch (err) {
    stopped = err.name === 'AbortError';
    problem = err.name === 'AbortError' ? 'Stopped.' : `Couldn’t get an answer: ${err.message}`;
  }
  clearTimeout(frame);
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
  if (alive && !answer && !started) {
    chat.messages.splice(chat.messages.indexOf(question), 1);
    if (!chat.messages.length) {
      chats = chats.filter(c => c !== chat);
      if (current === chat) {current = null;body.classList.add('home');}
      if(!chat.temporary)later(() => api('DELETE', chat.id));
      cache();
    } else save(chat);
    list();
    if ((current === chat || !current) && body.contains(bot) && !input.value) { input.value = text; resize(); Attach.set(items); if(!current){column.replaceChildren();announce(problem||'Message not sent');} }
  }
  if (answer) render(bot, answer, true); else bot.textContent = '';
  if (problem) {note(bot,problem);if(!answer){const retry=actionButton('retry','Use prompt again');retry.onclick=()=>{if(controller||current!==chat)return;input.value=text;Attach.set(items);resize();input.focus();};bot.append(retry);}}
  if(warning){const w=make('p','note',warning);bot.append(w);}
}

$('form').onsubmit = e => {
  e.preventDefault();
  if (running && running.chat === current) return controller.abort();
  if (running) return alert('Another chat is still getting its answer. Wait for it to finish.');
  if (current && !current.messages) return; // still loading from the database
  const text = input.value.trim();
  const items = Attach.items;
  if (Attach.busy || (!text && !items.length)) return;
  input.value = ''; resize(); Attach.set([]);
  ask(text, items);
};
input.oninput = resize;
input.onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) {
    e.preventDefault();
    if (!controller) $('form').requestSubmit();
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
narrow.onchange = () => body.classList.toggle('drawer', !narrow.matches);

// keep the composer above the iPhone keyboard
const fit = () => {
  if (!window.visualViewport || visualViewport.scale > 1.01) return;
  document.documentElement.style.setProperty('--app', visualViewport.height + 'px');
  scrollTo(0, 0);
};
window.visualViewport?.addEventListener('resize', fit);

body.classList.toggle('drawer', !narrow.matches);
show(null);
sync();
$('sync').onclick = setPasscode;
$('voice-in').addEventListener('click',stopReading,true);
window.addEventListener('pagehide',stopReading);
document.addEventListener('visibilitychange', () => {
  if(document.hidden)stopReading();
  if (document.visibilityState === 'visible' && !controller) { sync(); refresh(current); }
});
