from playwright.sync_api import sync_playwright
from pathlib import Path
import json, re, base64, io, os, tempfile
from PIL import Image
root=Path(__file__).resolve().parents[1]/'public';out=Path(os.environ.get('ND_PREVIEW_DIR') or tempfile.mkdtemp(prefix='nd-preview-'));out.mkdir(parents=True,exist_ok=True)
b=io.BytesIO();Image.new('RGB',(32,32),'#c9ae67').save(b,format='PNG');png=base64.b64encode(b.getvalue()).decode()
html=(root/'index.html').read_text(encoding='utf8')
def link(m):
 tag=m.group(0);href=re.search(r'href="([^"]+)"',tag)
 if not href:return ''
 p=root/href[1].split('?')[0].lstrip('/')
 return '<style>'+p.read_text(encoding='utf8')+'</style>' if 'stylesheet' in tag and p.is_file() else ''
def script(m):
 src=m[1];p=root/src.split('?')[0].lstrip('/')
 return '<script>'+p.read_text(encoding='utf8').replace('</script>','<\\/script>')+'</script>' if p.is_file() else ''
html=re.sub(r'<link\b[^>]*>',link,html);html=re.sub(r'<script(?: defer)? src="([^"]+)"></script>',script,html)
# Offline harness: simulated providers and isolated storage; no external network or secrets.
harness='''<script>
const ndStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}};
Object.defineProperty(window,'localStorage',{value:ndStorage()});Object.defineProperty(window,'sessionStorage',{value:ndStorage()});Object.defineProperty(window,'isSecureContext',{value:true});
window.ndRequests=[];window.ndSaved={};window.ndPng=PNG;
window.fetch=async (url,opts={})=>{url=String(url);if(url.startsWith('/api/chat?image='))return new Response(Uint8Array.from(atob(ndPng),c=>c.charCodeAt(0)),{headers:{'content-type':'image/png'}});
 if(url==='/api/chat?config=1')return Response.json({ready:true,nvidia:true,gemini:true,databaseConfigured:true});
 if(url==='/api/chat') {const payload=JSON.parse(opts.body);ndRequests.push(payload);const prompt=payload.messages.at(-1).content;if(prompt==='Failure fixture')return Response.json({error:'Mock provider failure'},{status:503});
 if(prompt==='Fragmented fixture'||prompt==='Interrupted fixture'){
   const interrupted=prompt.startsWith('Interrupted');const wire=[': ping', '', 'data: '+JSON.stringify({status:'Researching…'}),'','data: '+JSON.stringify({model:'gemini-4-hydrogen'}),'','data: '+JSON.stringify(interrupted?'Partial response':'Fragmented response 🌏 ಕನ್ನಡ'),''].join('\\r\\n')+'\\r\\n'+(interrupted?'':'data: [DONE]\\r\\n\\r\\n');
   const bytes=new TextEncoder().encode(wire);let offset=0;return new Response(new ReadableStream({pull(c){if(offset>=bytes.length){c.close();return;}c.enqueue(bytes.slice(offset,offset+=7));}}),{headers:{'content-type':'text/event-stream'}});
 }
 let model=payload.modelPreference; if(model==='auto'||model==='ensemble')model='nvidia/nemotron-3.5-super-vl-120b-a12b';const result= /^(?:Create an image|Edit this image)/.test(prompt)?'[[ND_TEMP_IMAGE:image/png;base64,'+ndPng+']]':'Mocked response to '+prompt;return new Response([{status:'Thinking…'},{model},result].map(x=>'data: '+JSON.stringify(x)+'\\n\\n').join('')+'data: [DONE]\\n\\n',{headers:{'content-type':'text/event-stream'}});}
 if(url.startsWith('/api/chats')){const id=url.split('=')[1];if(opts.method==='PUT')ndSaved[id]=JSON.parse(opts.body);if(opts.method==='GET'||!opts.method)return Response.json(id?(ndSaved[id]?.messages||[]):[]);return Response.json({ok:true});}
 if(url.startsWith('/api/workspace'))return Response.json(opts.method==='POST'?{ok:true}:[]);return Response.json({ok:true});};
</script>'''.replace('PNG',json.dumps(png),1)
html=html.replace('/nd-icon.svg?v=7.7','data:image/svg+xml;base64,'+base64.b64encode((root/'nd-icon.svg').read_bytes()).decode())
html=html.replace('<head>','<head>'+harness,1)
errors=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for w,h in [(320,568),(360,740),(390,844),(430,932),(390,390),(768,1024),(820,360),(1024,768),(1440,900)]:
  page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,service_workers='block');page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html,wait_until='load');page.wait_for_selector('#form');page.wait_for_timeout(150)
  bounds=page.locator('#form').bounding_box();assert bounds['height']<=125,(w,bounds);assert bounds['x']>=0 and bounds['x']+bounds['width']<=w+1,(w,bounds)
  send=page.locator('#send').bounding_box();assert send['x']+send['width']<=w+1,(w,send)
  assert page.locator('#send').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(156, 239, 214)',w
  controls=page.locator('.release-toolbar>button, #composer-settings summary').evaluate_all('(es)=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,id:e.id}})')
  centers=[r['y']+r['h']/2 for r in controls];assert max(centers)-min(centers)<=1,(w,controls)
  assert all(r['x']>=bounds['x'] and r['x']+r['w']<=bounds['x']+bounds['width'] for r in controls),(w,controls)
  ordered=sorted(controls,key=lambda r:r['x']);assert all(x['x']+x['w']<=y['x']+0.5 for x,y in zip(ordered,ordered[1:])),(w,controls)
  if w==390 and h==844:
   page.mouse.move(1,100);page.screenshot(path=str(out/'mobile-preview.png'))
  if w==1440:page.mouse.move(1,100);page.screenshot(path=str(out/'desktop-preview.png'))
  assert page.evaluate('document.documentElement.scrollWidth')<=w
  page.locator('#composer-settings summary').click();assert page.locator('#ai-model').is_visible();panel=page.locator('.settings-panel').bounding_box();assert panel['x']>=0 and panel['x']+panel['width']<=w+1 and panel['y']>=0,(w,panel)
  assert page.locator('#image-quality').input_value()=='high';page.locator('#ai-model').select_option('gemini-4-hydrogen');assert page.locator('#model-chip').inner_text()=='Gemini';page.locator('#private-chat').check();assert page.locator('#memory-on').is_disabled();page.keyboard.press('Escape');assert not page.locator('#ai-model').is_visible()
  if w==390 and h==844:
   page.locator('#composer-settings summary').click();page.wait_for_timeout(250);page.mouse.move(1,100);page.screenshot(path=str(out/'settings-preview.png'));page.keyboard.press('Escape')
  # Stress the longest model label and a growing input at each viewport.
  page.locator('#composer-settings summary').click();page.locator('#ai-model').select_option('ensemble');page.keyboard.press('Escape');assert page.locator('#model-chip').inner_text()=='Maximum';
  controls=page.locator('.release-toolbar>button, #composer-settings summary').evaluate_all('(es)=>es.map(e=>{const r=e.getBoundingClientRect();return [r.left,r.right]})');ordered=sorted(controls);assert all(a[1]<=b[0]+0.5 for a,b in zip(ordered,ordered[1:])),(w,controls)
  page.locator('#input').fill('Long draft text '+('content '*150));box=page.locator('#input').bounding_box();assert box['height']<=141,(w,h,box);assert page.evaluate('document.documentElement.scrollWidth')<=w;page.locator('#input').fill('')
  page.locator('#composer-settings summary').click();page.locator('#ai-model').select_option('gemini-4-hydrogen');page.keyboard.press('Escape')
  print(f'PASS layout {w}x{h}, composer {bounds["height"]:.0f}px, long model label, growing input, settings bounds, model and temporary-memory state',flush=True)
  if (w,h)!=(390,844):page.close();continue
  page.evaluate('''()=>{window.SpeechRecognition=class {start(){this.onstart?.();window.ndFakeMic=this;}stop(){this.onend?.();}abort(){this.onend?.();}};}''')
  page.locator('#voice-in').click();assert page.locator('#voice-in').get_attribute('aria-pressed')=='true';page.evaluate('window.ndFakeMic.onresult({results:[[{transcript:"hello voice"}]]})');assert 'hello voice' in page.locator('#input').input_value();page.locator('#voice-in').click();assert page.locator('#voice-in').get_attribute('aria-pressed')=='false';print('PASS simulated microphone start, transcript, stop',flush=True)
  page.locator('#input').fill('What is DBMS?');page.locator('#send').click();page.locator('#column').get_by_text('Mocked response to What is DBMS?',exact=False).wait_for();r=page.evaluate('ndRequests.at(-1)');assert r['modelPreference']=='gemini-4-hydrogen';assert r['temporary'] is True;assert not r['memory'];assert r['imageQuality']=='high';assert 'Model: gemini-4-hydrogen' in page.locator('#column').inner_text();print('PASS form submission, selected Gemini, temporary privacy, SSE, answer model label',flush=True)
  page.evaluate('''()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.ndCopied=t}}});Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak(u){window.ndSpoken=u;},cancel(){window.ndCancelled=true;}}});}''')
  actions=page.locator('.nd-response-actions').last;copy=actions.get_by_role('button',name='Copy answer');assert copy.locator('svg').count()==1;assert copy.inner_text()=='';copy.click();assert actions.get_by_role('button',name='Copied').is_visible();assert 'Mocked response to What is DBMS?' in page.evaluate('ndCopied');assert page.locator('#transfer-notice').inner_text()=='Copied to clipboard';
  actions.get_by_role('button',name='Read aloud').click();assert actions.get_by_role('button',name='Stop reading').get_attribute('aria-pressed')=='true';assert 'Mocked response to What is DBMS?' in page.evaluate('ndSpoken.text');actions.get_by_role('button',name='Stop reading').click();assert page.evaluate('ndCancelled') is True;assert actions.get_by_role('button',name='Read aloud').get_attribute('aria-pressed')=='false';print('PASS icon-only copy feedback, accessible labels and read-aloud start/stop (simulated clipboard and speech)',flush=True)
  assert page.locator('.user .edit-prompt svg').count()==1
  page.wait_for_timeout(1850);page.mouse.move(1,100);page.screenshot(path=str(out/'conversation-preview.png'))
  col=page.locator('#column').bounding_box();formbox=page.locator('#form').bounding_box();assert abs(col['x']-formbox['x'])<=1 and abs(col['width']-formbox['width'])<=1,(col,formbox);print('PASS chat content and composer use the same horizontal rail',flush=True)
  page.locator('#input').fill('Search the web for sample');page.locator('#send').click();page.locator('#column').get_by_text('Mocked response to Search the web for sample',exact=False).wait_for();assert page.evaluate('ndRequests.at(-1).web') is True;print('PASS web request routing from UI (mock endpoint)',flush=True)
  page.locator('#composer-settings summary').click();page.locator('#image-quality').select_option('studio');page.keyboard.press('Escape');page.locator('#image-tool').click();page.locator('#input').fill('Create an image: mountain');page.locator('#send').click();page.locator('.nd-image-card img').wait_for(state='visible');assert page.locator('.nd-image-card img').evaluate('(e)=>e.naturalWidth')==32;assert page.evaluate('ndRequests.at(-1).imageQuality')=='studio';assert page.evaluate('ndRequests.at(-1).messages.length')==1;assert '32 × 32' in page.locator('.nd-image-label').inner_text();print('PASS selected image quality transmitted and actual image dimensions shown',flush=True)
  page.locator('.nd-image-card').get_by_role('button',name='Edit image').click();page.wait_for_function('document.getElementById("input").value.startsWith("Edit this image")');assert page.locator('#chips img').count()==1;page.locator('#input').fill('Edit this image: change background');page.locator('#send').click();page.wait_for_function('document.querySelectorAll(".nd-image-card img:not([hidden])").length===2');assert page.evaluate('ndRequests.at(-1).messages.at(-1).images[0]').startswith('data:image/jpeg;base64,');assert page.evaluate('ndRequests.at(-1).messages.length')==1;print('PASS image generation display, edit attachment, second image (simulated provider)',flush=True)
  page.screenshot(path=str(out/'image-chat-preview.png'))
  card=page.locator('.nd-image-card').last;assert card.get_by_role('button',name='Download').locator('svg').count()==1;assert card.get_by_role('button',name='Edit image').inner_text()==''
  with page.expect_download() as dl:card.get_by_role('button',name='Download').click()
  assert dl.value.suggested_filename=='nemotron-image.png';assert Path(dl.value.path()).read_bytes()==base64.b64decode(png);print('PASS icon-only image controls and byte-exact PNG download',flush=True)
  # Actual document card and Markdown Blob export; no CDN-dependent Office/PDF renderer.
  page.evaluate("md=>{const e=document.createElement('div');e.className='bot';e.id='document-fixture';document.getElementById('column').append(e);render(e,md,true);}", '<create_document name="release-note" format="md"># Release note\n\nLocal export fixture.</create_document>')
  doc=page.locator('#document-fixture .docCard');assert doc.is_visible();assert doc.get_by_role('button',name='Preview document').locator('svg').count()==1;doc.get_by_role('button',name='Preview document').click();assert doc.get_by_role('button',name='Hide preview').is_visible();assert 'Local export fixture.' in doc.locator('.docPreview').first.inner_text();doc.get_by_role('button',name='Hide preview').click();assert not doc.locator('.docPreview').first.is_visible();
  with page.expect_download() as dl:doc.get_by_role('button',name='Download document').click()
  assert dl.value.suggested_filename=='release-note.md';assert 'Local export fixture.' in Path(dl.value.path()).read_text();print('PASS compact document controls, preview and actual Markdown download',flush=True)
  page.evaluate('document.getElementById("document-fixture").remove()')
  result=page.evaluate('''async()=>{const orig=document.head.append;let count=0,fail=false;document.head.append=function(el){count++;queueMicrotask(()=>el.dispatchEvent(new Event(fail?'error':'load')));};try{const url='https://cdn.jsdelivr.net/npm/test-fixture@1.0.0/a.js';const a=NemotronAssets.load(url),b=NemotronAssets.load(url);const shared=a===b;await Promise.all([a,b]);await NemotronAssets.load(url);const first=count;fail=true;const retry='https://cdn.jsdelivr.net/npm/test-fixture@1.0.0/b.js';let rejected=false;try{await NemotronAssets.load(retry);}catch{rejected=true;}fail=false;await NemotronAssets.load(retry);return {shared,first,count,rejected};}finally{document.head.append=orig;}}''');assert result=={'shared':True,'first':1,'count':3,'rejected':True},result;print('PASS concurrent lazy library loading shares one request and retries after failure (simulated script events)',flush=True)
  page.locator('#input').fill('Fragmented fixture');page.locator('#send').click();page.get_by_text('Fragmented response 🌏 ಕನ್ನಡ',exact=True).wait_for();assert page.locator('#send').get_attribute('aria-label')=='Send';print('PASS CRLF SSE split across byte chunks with Unicode and completion',flush=True)
  page.locator('#input').fill('Interrupted fixture');page.locator('#send').click();page.get_by_text('Partial response',exact=True).wait_for();page.get_by_text('Connection ended before the answer finished.',exact=True).wait_for();assert page.locator('#send').get_attribute('aria-label')=='Send';print('PASS interrupted temporary chat reports incomplete stream without silently losing partial text',flush=True)
  page.locator('#top-new').click();page.locator('#input').fill('Failure fixture');page.locator('#send').click();page.wait_for_function('document.body.classList.contains("home") && document.getElementById("input").value === "Failure fixture"');assert 'Mock provider failure' in page.locator('#transfer-notice').inner_text();assert page.locator('#send').get_attribute('aria-label')=='Send';print('PASS initial HTTP failure restores composer and draft',flush=True)
  page.close()
 page=browser.new_page(viewport={'width':390,'height':844},service_workers='block')
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html,wait_until='load')
 page.add_script_tag(content=(root.parent/'tests/clipboard-browser.js').read_text(encoding='utf8'))
 assert page.evaluate('checkClipboard()')
 print('PASS clipboard, Word text, image, table, retry and connection test isolation',flush=True)
 page.close()
 for scenario in ['layout','keys','voice','workspace','read','flow','rescue','history','tools']:
  for w,h in ([(320,568),(390,844),(390,390),(768,1024),(1024,768),(1440,900)] if scenario in ['layout','flow','keys'] else [(390,844)]):
   page=browser.new_page(viewport={'width':w,'height':h},service_workers='block')
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.set_content(html,wait_until='load')
   page.add_script_tag(content=(root.parent/'tests/interaction-browser.js').read_text(encoding='utf8'))
   print('PASS',w,h,page.evaluate('(s)=>interactionChecks(s)',scenario),flush=True)
   page.close()
 assert not errors,errors
 browser.close()
print('Offline browser checks complete. API, storage and speech simulated; CDNs not loaded. No real provider calls.')
