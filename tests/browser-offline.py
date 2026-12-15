from playwright.sync_api import sync_playwright
from pathlib import Path
import json, re, base64, io, os, tempfile
from PIL import Image
root=Path(__file__).resolve().parents[1]/'public';out=Path(os.environ.get('ND_PREVIEW_DIR') or tempfile.mkdtemp(prefix='nd-preview-'));out.mkdir(parents=True,exist_ok=True)
b=io.BytesIO();Image.new('RGB',(32,32),'#c9ae67').save(b,format='PNG');png=base64.b64encode(b.getvalue()).decode()
html=(root/'index.html').read_text()
def link(m):
 tag=m.group(0);href=re.search(r'href="([^"]+)"',tag)
 if not href:return ''
 p=root/href[1].split('?')[0].lstrip('/')
 return '<style>'+p.read_text()+'</style>' if 'stylesheet' in tag and p.is_file() else ''
def script(m):
 src=m[1];p=root/src.split('?')[0].lstrip('/')
 return '<script>'+p.read_text().replace('</script>','<\\/script>')+'</script>' if p.is_file() else ''
html=re.sub(r'<link\b[^>]*>',link,html);html=re.sub(r'<script src="([^"]+)"></script>',script,html)
# Offline harness: simulated providers and isolated storage; no external network or secrets.
harness='''<script>
const ndStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}};
Object.defineProperty(window,'localStorage',{value:ndStorage()});Object.defineProperty(window,'sessionStorage',{value:ndStorage()});Object.defineProperty(window,'isSecureContext',{value:true});
window.ndRequests=[];window.ndSaved={};window.ndPng=PNG;
window.fetch=async (url,opts={})=>{url=String(url);if(url.startsWith('/api/chat?image='))return new Response(Uint8Array.from(atob(ndPng),c=>c.charCodeAt(0)),{headers:{'content-type':'image/png'}});
 if(url==='/api/chat') {const payload=JSON.parse(opts.body);ndRequests.push(payload);const prompt=payload.messages.at(-1).content;let model=payload.modelPreference; if(model==='auto'||model==='ensemble')model='nvidia/nemotron-3.5-super-vl-120b-a12b';const result= /^(?:Create an image|Edit this image)/.test(prompt)?'[[ND_TEMP_IMAGE:image/png;base64,'+ndPng+']]':'Mocked response to '+prompt;return new Response([{status:'Thinking…'},{model},result].map(x=>'data: '+JSON.stringify(x)+'\\n\\n').join('')+'data: [DONE]\\n\\n',{headers:{'content-type':'text/event-stream'}});}
 if(url.startsWith('/api/chats')){const id=url.split('=')[1];if(opts.method==='PUT')ndSaved[id]=JSON.parse(opts.body);if(opts.method==='GET'||!opts.method)return Response.json(id?(ndSaved[id]?.messages||[]):[]);return Response.json({ok:true});}
 if(url.startsWith('/api/workspace'))return Response.json(opts.method==='POST'?{ok:true}:[]);return Response.json({ok:true});};
</script>'''.replace('PNG',json.dumps(png),1)
html=html.replace('<head>','<head>'+harness,1)
errors=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(430,932),(390,390),(768,1024),(1024,768),(1440,900)]:
  page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,service_workers='block');page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html,wait_until='load');page.wait_for_selector('#form');page.wait_for_timeout(150)
  bounds=page.locator('#form').bounding_box();assert bounds['height']<=125,(w,bounds);assert bounds['x']>=0 and bounds['x']+bounds['width']<=w+1,(w,bounds)
  send=page.locator('#send').bounding_box();assert send['x']+send['width']<=w+1,(w,send)
  assert page.locator('#send').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(245, 245, 245)',w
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
   page.locator('#composer-settings summary').click();page.mouse.move(1,100);page.screenshot(path=str(out/'settings-preview.png'));page.keyboard.press('Escape')
  print(f'PASS layout {w}x{h}, composer {bounds["height"]:.0f}px, settings bounds, model and temporary-memory state',flush=True)
  if (w,h)!=(390,844):page.close();continue
  page.evaluate('''()=>{window.SpeechRecognition=class {start(){this.onstart?.();window.ndFakeMic=this;}stop(){this.onend?.();}abort(){this.onend?.();}};}''')
  page.locator('#voice-in').click();assert page.locator('#voice-in').get_attribute('aria-pressed')=='true';page.evaluate('window.ndFakeMic.onresult({results:[[{transcript:"hello voice"}]]})');assert 'hello voice' in page.locator('#input').input_value();page.locator('#voice-in').click();assert page.locator('#voice-in').get_attribute('aria-pressed')=='false';print('PASS simulated microphone start, transcript, stop',flush=True)
  page.locator('#input').fill('What is DBMS?');page.locator('#send').click();page.locator('#column').get_by_text('Mocked response to What is DBMS?',exact=False).wait_for();r=page.evaluate('ndRequests.at(-1)');assert r['modelPreference']=='gemini-4-hydrogen';assert r['temporary'] is True;assert not r['memory'];assert r['imageQuality']=='high';assert 'Model: gemini-4-hydrogen' in page.locator('#column').inner_text();print('PASS form submission, selected Gemini, temporary privacy, SSE, answer model label',flush=True)
  col=page.locator('#column').bounding_box();formbox=page.locator('#form').bounding_box();assert abs(col['x']-formbox['x'])<=1 and abs(col['width']-formbox['width'])<=1,(col,formbox);print('PASS chat content and composer use the same horizontal rail',flush=True)
  page.locator('#input').fill('Search the web for sample');page.locator('#send').click();page.locator('#column').get_by_text('Mocked response to Search the web for sample',exact=False).wait_for();assert page.evaluate('ndRequests.at(-1).web') is True;print('PASS web request routing from UI (mock endpoint)',flush=True)
  page.locator('#composer-settings summary').click();page.locator('#image-quality').select_option('studio');page.keyboard.press('Escape');page.locator('#image-tool').click();page.locator('#input').fill('Create an image: mountain');page.locator('#send').click();page.locator('.nd-image-card img').wait_for(state='visible');assert page.locator('.nd-image-card img').evaluate('(e)=>e.naturalWidth')==32;assert page.evaluate('ndRequests.at(-1).imageQuality')=='studio';assert page.evaluate('ndRequests.at(-1).messages.length')==1;assert '32 × 32' in page.locator('.nd-image-label').inner_text();print('PASS selected image quality transmitted and actual image dimensions shown',flush=True)
  page.locator('.nd-image-card').get_by_role('button',name='Edit image').click();page.wait_for_function('document.getElementById("input").value.startsWith("Edit this image")');assert page.locator('#chips img').count()==1;page.locator('#input').fill('Edit this image: change background');page.locator('#send').click();page.wait_for_function('document.querySelectorAll(".nd-image-card img:not([hidden])").length===2');assert page.evaluate('ndRequests.at(-1).messages.at(-1).images[0]').startswith('data:image/jpeg;base64,');assert page.evaluate('ndRequests.at(-1).messages.length')==1;print('PASS image generation display, edit attachment, second image (simulated provider)',flush=True)
  page.screenshot(path=str(out/'image-chat-preview.png'));page.close()
 assert not errors,errors
 browser.close()
print('Offline browser checks complete. API, storage and speech simulated; CDNs not loaded. No real provider calls.')
