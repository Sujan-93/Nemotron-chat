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
    const text = all => JSON.stringify(all.map(m => [m.role, m.content]));
    if (chat.dirty || running?.chat === chat || !messages.length || text(messages) === text(chat.messages)) return;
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
function copyButton(label, text) {
  const b = make('button', 'copy', label);
  b.type = 'button';
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
    catch { b.textContent = 'Copy failed'; }
    setTimeout(() => b.textContent = label, 1500);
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
    box.append(copyButton('Copy', pre.textContent), pre);
    if(pre.querySelector('code.language-python, code.language-py')){const run=make('button','copy','Open in Python');run.type='button';run.onclick=()=>Workspace.pythonCode(pre.textContent);box.prepend(run);}
  });
  el.querySelectorAll('table').forEach(t => {
    const box = make('div', 'table'); t.replaceWith(box); box.append(t);
  });
  el.querySelectorAll('p').forEach(p => {
    const m = p.textContent.trim().match(/^\[\[DOC(\d+)\]\]$/);
    if (m && docs[m[1]]) p.replaceWith(Docs.card(docs[m[1]]));
  });
  if (el.dataset.model) el.append(make('p', 'note', 'Model: ' + el.dataset.model));
  if (done){el.append(copyButton('Copy answer', shown.replace(/\[\[DOC\d+\]\]/g, '').trim() || md));const speak=make('button','copy','Read aloud');speak.type='button';speak.onclick=()=>Workspace.speak(shown);el.append(speak);if(el.dataset.metric){const rating=make('button','copy','Rate answer');rating.onclick=()=>Workspace.rate(el.dataset.metric);el.append(rating);}}
  if (stick) scroller.scrollTop = scroller.scrollHeight;
}
function bubble(m) {
  const el = make('div', 'user');
  for (const src of m.images || []) { const img = new Image(); img.src = src; img.alt = 'Attached photo'; el.append(img); }
  for (const name of m.names || []) el.append(make('span', 'file', '📎 ' + name));
  el.append(m.content);
  const edit=make('button','copy edit-prompt','Edit / branch');edit.type='button';edit.onclick=()=>{if(controller||!current)return;const old=current,index=old.messages.indexOf(m);if(index<0)return;const branch={id:Date.now(),title:old.title+' (branch)',messages:structuredClone(old.messages.slice(0,index)),temporary:!!old.temporary};chats.unshift(branch);show(branch);input.value=m.content;Attach.set([...(m.files||[]),...(m.images||[]).map((image,i)=>({name:'Image '+(i+1),image}))]);resize();input.focus();};el.append(edit);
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
    const del = make('button', 'del', '×');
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
    const pin = make('button', chat.pinned ? 'pin active' : 'pin', '📌');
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
  if (running && running.chat === chat) column.append(running.bot);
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
  input.style.height = Math.min(input.scrollHeight, 180) + 'px';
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
  const bot = make('div', 'bot thinking', 'Thinking');
  column.append(bubble(question), bot);
  scroller.scrollTop = scroller.scrollHeight;
  const request = controller = new AbortController();
  running = { chat, bot };
  busy(true);
  let answer = '', problem = '', warning = '', frame = 0;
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
    await assignment;await queue; // the question must be in the database before the server can add the answer
    if (!chat.temporary&&(!chat.synced || chat.dirty)) throw new Error('Database save failed; background processing requires a saved chat.');
    const res = await fetch('/api/chat', {
      method: 'POST', signal: request.signal,
      headers: Workspace.headers(owner),
      body: JSON.stringify({ ...settings, older:!imageOnly&&chat.messages.length>19?chat.messages.slice(-39,-19).map(m=>m.role+': '+m.content.slice(0,900)).join('\n'):'', save: chat.temporary?undefined:{ id: chat.id, position: chat.messages.indexOf(question), question: question.content }, messages: payload(imageOnly?[question]:chat.messages.slice(-19)) })
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
    started = true;
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop();
      for (const part of parts) {
        const data = part.slice(6);
        if (data === '[DONE]') finished = true;
        if (!part.startsWith('data: ') || data === '[DONE]') continue;
        const v = JSON.parse(data);
        if (typeof v !== 'string') {
          if (v.model) {reply.model=v.model;bot.dataset.model=v.model.split('/').pop();}
          if(v.metricId)bot.dataset.metric=v.metricId;
          if (v.notes) { question.notes = v.notes; cache(); }
          if (v.status && bot.classList.contains('thinking')) bot.textContent = v.status;
          if (v.error) problem = v.error;
          if(v.warning)warning=v.warning;
          continue;
        }
        answer += v;
        frame ||= setTimeout(() => { frame = 0; bot.classList.remove('thinking'); render(bot, answer); }, answer.length<300?16:65);
      }
    }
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
  if (alive && started && !finished && chat.synced) {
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
      if (current === chat) current = null;
      if(!chat.temporary)later(() => api('DELETE', chat.id));
      cache();
    } else save(chat);
    list();
    if ((current === chat || !current) && body.contains(bot) && !input.value) { input.value = text; resize(); Attach.set(items); }
  }
  if (answer) render(bot, answer, true); else bot.textContent = '';
  if (problem) note(bot, problem);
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
visualViewport?.addEventListener('resize', fit);

body.classList.toggle('drawer', !narrow.matches);
show(null);
sync();
$('sync').onclick = setPasscode;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !controller) { sync(); refresh(current); }
});
