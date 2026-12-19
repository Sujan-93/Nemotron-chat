// Run on a clean page with the network isolated by browser-offline.py.
async function interactionChecks(scenario){
 const $=id=>document.getElementById(id);
 const next=(time=20)=>new Promise(r=>setTimeout(r,time));
 const ok=(value,why)=>{if(!value)throw Error(why);};
 const wait=async fn=>{for(let i=0;i<100&&!fn();i++)await next();ok(fn(),'Wait failed '+fn);};
 const type=value=>{const e=$('input');e.focus();e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));};
 const key=(target,name,rest={})=>target.dispatchEvent(new KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...rest}));
 const select=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));};
 const send=async value=>{
   const n=ndRequests.length;type(value);$('form').requestSubmit();
   await wait(()=>ndRequests.length===n+1&&$('send').getAttribute('aria-label')==='Send');
 };
 const bounds=node=>{
   const r=node.getBoundingClientRect();
   ok(r.width>1&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,'Out of view '+node.id+' '+JSON.stringify(r));
 };
 bounds($('form'));bounds($('send'));
 if(scenario==='keys'){
   type('/');ok(!$('commands').hidden,'slash menu missing');
   key($('input'),'ArrowDown');key($('input'),'Enter');
   ok($('input').value.startsWith('Help me write')&&!ndRequests.length,'keyboard inserted without sending');
   type('/image');key($('input'),'Tab');ok($('input').value.startsWith('Create an image'),'image shortcut');
   type('/tmp/folder');ok($('commands').hidden,'a file path opened commands');
   type('/s');key($('input'),'Escape');ok($('input').value==='/s'&&$('commands').hidden,'Escape changed draft');
   type('/settings');key($('input'),'Enter');await next(50);
   ok($('composer-settings').open,'no model panel');bounds($('preferences'));
   key($('settings-close'),'Tab',{shiftKey:true});ok($('test-provider')===document.activeElement,'reverse tab escaped dialog');
   key($('test-provider'),'Tab');ok($('settings-close')===document.activeElement,'tab escaped dialog');
   key($('settings-close'),'Escape');await next();ok(!$('composer-settings').open,'settings escaped');
   type('/');bounds($('commands'));
 }else if(scenario==='layout'){
   if(innerHeight>=520){bounds($('quick-actions'));bounds($('greet'));bounds($('signal'));}
   select('ai-model','ensemble');ok($('model-chip').textContent==='Maximum','model selection');
   type('A long title and draft '.repeat(300));await next(80);
   ok($('input').getBoundingClientRect().height<=141,'input too tall');bounds($('form'));bounds($('send'));
   ok($('model-chip').scrollWidth<=$('model-chip').clientWidth+1,'truncated model label');
   const toolbar=[...document.querySelectorAll('.release-toolbar>button, #composer-settings summary')].map(e=>e.getBoundingClientRect());
   ok(toolbar.every((r,i)=>r.left>=0&&r.right<=innerWidth+1&&(!i||r.left>=toolbar[i-1].right-0.5)),'overlapping toolbar');
   $('composer-settings').open=true;await next(60);bounds($('preferences'));
   $('settings-shade').click();await next();ok(!$('composer-settings').open,'backdrop');
   type('');$('temp-toggle').click();ok($('memory-on').disabled&&$('temp-toggle').getAttribute('aria-pressed')==='true','temporary memory');
   $('temp-toggle').click();ok(!$('memory-on').disabled,'memory stays disabled');
   $('menu').click();await wait(()=>$('side').getBoundingClientRect().left>=-0.5);bounds($('side'));bounds($('chat-filter'));
   $('close-side').click();await next(245);ok(!$('stage').inert,'sidebar leaves inert stage');
 }else if(scenario==='rescue'){
   $('temp-toggle').click();select('ai-mode','reasoning');
   $('think').setAttribute('aria-pressed','true');
   $('web').setAttribute('aria-pressed','false');
   const original=window.fetch;
   let fail='';
   window.fetch=async(url,opts)=>{
     if(url!=='/api/chat'||!fail)return original(url,opts);
     ndRequests.push(JSON.parse(opts.body));
     const error=fail;fail='';
     return new Response('data: '+JSON.stringify({error})+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
   };
   for(const model of ['ensemble','gemini-4-hydrogen']){
     select('ai-model',model);
     fail='Connection interrupted for Nemotron Ultra. Request timed out for Gemini 4 Hydrogen.';
     const n=ndRequests.length;
     const photo=new File([Uint8Array.from(atob(ndPng),c=>c.charCodeAt(0))],'pond.png',{type:'image/png'});
     await Attach.add([photo,new File(['int x = 1;'],'lab.c',{type:'text/plain'})]);
     await send('Explain the attachment '+model);
     const retry=document.querySelector('.retry-instant');
     ok(retry,'Instant retry missing');bounds(retry);
     type('Unsent words');retry.click();await next();
     ok($('input').value==='Unsent words'&&ndRequests.length===n+1,'draft overwritten');
     type('');retry.click();retry.click();
     await wait(()=>ndRequests.length===n+2&&$('send').getAttribute('aria-label')==='Send');
     const [before,after]=ndRequests.slice(n);
     ok(before.think&&before.mode==='reasoning'&&before.modelPreference===model,'wrong original settings');
     ok(after.mode==='instant'&&!after.think&&after.modelPreference===(model==='ensemble'?'auto':model),'retry routing');
     ok(!after.web&&after.temporary&&!after.memory&&!after.save,'retry privacy');
     ok(JSON.stringify(before.messages)===JSON.stringify(after.messages)&&after.messages.at(-1).images.length===1&&after.messages.at(-1).content.includes('int x = 1;'),'lost upload or history');
     ok($('ai-model').value===model&&$('ai-mode').value==='reasoning'&&$('think').getAttribute('aria-pressed')==='true','changed preferences');
     ok(document.querySelectorAll('.bot').length===n/2+1&&!document.querySelector('.retry-instant'),'duplicate turn');
   }
   fail='The provider declined this request.';await send('Policy fixture');
   ok(!document.querySelector('.retry-instant'),'offered instant mode after a refusal');
   window.fetch=original;
 }else if(scenario==='flow'){
   $('temp-toggle').click();select('ai-model','gemini-4-hydrogen');
   await send('Fragmented fixture');
   ok($('column').textContent.includes('Fragmented response 🌏 ಕನ್ನಡ'),'UTF-8 split');
   ok(ndRequests[0].temporary&&!ndRequests[0].memory&&ndRequests[0].modelPreference==='gemini-4-hydrogen','model/privacy mismatch');
   ok(!Object.keys(ndSaved).length&&!String(localStorage.getItem('nemotron-chats')).includes('Fragmented'),'temporary chat saved');
   const meta=document.querySelector('.nd-model-meta');meta.click();ok(meta.getAttribute('aria-expanded')==='true'&&meta.title.includes('gemini-4-hydrogen'),'model detail');
   let copied;
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{copied=value;}}});
   document.querySelector('[aria-label="Copy answer"]').click();await next();
   ok(copied==='Fragmented response 🌏 ಕನ್ನಡ','copied extra metadata');
   type('Original draft');$('top-new').click();type('Home draft');
   key($('input'),'k',{ctrlKey:true});await next(275);
   ok(document.activeElement===$('chat-filter'),'search focus '+document.activeElement.id);
   $('chat-filter').value='zzz';$('chat-filter').dispatchEvent(new Event('input'));ok(document.querySelector('.empty-filter'),'no results');
   key($('chat-filter'),'Escape');ok(!$('chat-filter').value,'clear search');
   key($('chat-filter'),'Enter');ok($('input').value==='Original draft','conversation draft lost');
   $('top-new').click();ok($('input').value==='Home draft','new draft lost');
   await send('Interrupted fixture');ok($('column').textContent.includes('Connection ended before the answer finished.'),'disconnect hidden');
   ok(document.querySelectorAll('.bot').length===1,'duplicate response');
 }else if(scenario==='read'){
   $('temp-toggle').click();
   await send('Can you explain this C expression?');
   const bot=document.querySelector('.bot');
   render(bot,'## Counting pairs\n\nUse **two pointers** on the sorted array.\n\n~~~c\nint answer = 8;\n~~~\n\n| Input | Count |\n| --- | --- |\n| Sample | 8 |\n\n<img src=x onerror="window.bad=true">',true);
   ok(bot.querySelector('pre code')?.textContent.includes('answer = 8;')&&bot.querySelector('h2')&&bot.querySelector('strong')&&bot.querySelector('table'),'offline formatting');
   ok(!bot.querySelector('img')&&!window.bad&&bot.querySelector('[aria-label="Copy code"]'),'raw HTML executed or copy absent');
   const a=$('column').getBoundingClientRect(),b=$('form').getBoundingClientRect();
   ok(Math.abs(a.left-b.left)<1&&Math.abs(a.width-b.width)<1,'alignment');
 }else if(scenario==='workspace'){
   $('workspace-open').click();await wait(()=>document.querySelector('dialog[open] .nd-area h3'));
   const buttons=[...document.querySelectorAll('.nd-tabs button')];
   ok(buttons.length>=10,'workspace tools');
   for(const name of ['Memory','Prompts','Knowledge','GitHub','Python','Compare','Settings','Projects']){
     const b=buttons.find(b=>b.textContent===name);b.click();await next();
     ok(b.getAttribute('aria-pressed')==='true'&&document.querySelector('.nd-area h3'),name+' tab');
   }
   const dialog=document.querySelector('dialog');bounds(dialog);ok(dialog.scrollWidth<=dialog.clientWidth+1,'workspace spills');
 }else if(scenario==='history'){
   const messages=Array.from({length:240},(_,i)=>({role:i%2?'assistant':'user',content:'Question '+i,model:'gemini-4-hydrogen'}));
   const chat={id:Date.now(),messages,temporary:true,title:'Full thread'};
   const start=performance.now();
   show(chat);
   const size=$('column').offsetHeight;
   const ms=performance.now()-start;
   ok(size>innerHeight&&$('column').children.length===240,'history lost');
   ok(Math.abs($('scroll').scrollHeight-$('scroll').clientHeight-$('scroll').scrollTop)<3,'history scroll position');
   ok($('column').querySelectorAll('.nd-response-actions').length===120,'action count');
   return {scenario,ms:Math.round(ms)};
 }else if(scenario==='tools'){
   $('temp-toggle').click();
   document.querySelector('[data-action="image"]').click();ok($('input').value.startsWith('Create an image'),'image quick action');
   document.querySelector('[data-action="write"]').click();ok($('input').value.startsWith('Help me write'),'write quick action');
   if($('web').getAttribute('aria-pressed')==='true')$('web').click();
   document.querySelector('[data-action="web"]').click();
   ok($('web').getAttribute('aria-pressed')==='true'&&$('input').value.startsWith('Search the web'),'web quick action');
   type('Do not lose these notes');
   document.querySelector('[data-action="write"]').click();ok($('input').value==='Do not lose these notes','overwrote original draft');
   select('ai-model','ensemble');select('ai-mode','reasoning');select('image-quality','studio');
   $('think').click();$('web').click();
   await send('Calculate 8 + 19');
   const payload=ndRequests.at(-1);
   ok(payload.modelPreference==='ensemble'&&payload.mode==='reasoning'&&payload.think&&!payload.web&&payload.imageQuality==='studio','settings changed on submit');
   key($('input'),'o',{ctrlKey:true,shiftKey:true});ok(document.body.classList.contains('home')&&document.activeElement===$('input'),'new chat shortcut');
   type('');$('chat-menu').click();ok(!$('chat-menu-panel').hidden,'chat menu failed');
   key($('chat-menu'),'Escape');ok($('chat-menu-panel').hidden,'chat menu did not close');
 }else if(scenario==='voice'){
   window.SpeechRecognition=class{start(){this.onstart();window.testMic=this;}stop(){this.onend();}abort(){this.onend();}};
   $('voice-in').click();ok($('voice-in').getAttribute('aria-pressed')==='true','dictation');
   testMic.onresult({results:[[{transcript:'dictated'}]]});ok($('input').value==='dictated','transcript');
   type('user edit');testMic.onresult({results:[[{transcript:'late result'}]]});
   ok($('input').value==='user edit'&&$('voice-in').getAttribute('aria-pressed')==='false','late transcript overwrote edits');
 }else throw Error('Unknown browser test '+scenario);
 ok(document.documentElement.scrollWidth<=innerWidth+1,'page overflow');
 return {scenario};
}
