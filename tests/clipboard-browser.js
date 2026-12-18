// Runs against the isolated page created by browser-offline.py. Never contacts a provider.
async function checkClipboard(){
  const el=id=>document.getElementById(id);
  const input=el('input');
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const wait=async fn=>{
    for(let i=0;i<150;i++){
      if(fn())return;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    throw Error('Timed out while waiting for '+fn);
  };
  function paste(data){
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:data});
    input.dispatchEvent(event);
    return event.defaultPrevented;
  }
  const photo=new File([Uint8Array.from(atob(ndPng),c=>c.charCodeAt(0))],'photo.png',{type:'image/png'});
  const archive=new JSZip();
  archive.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Unit </w:t></w:r><w:r><w:t>II</w:t></w:r></w:p></w:body></w:document>');
  const doc=new File([await archive.generateAsync({type:'blob'})],'notes.docx');
  const table='<table><tr><td>Item</td><td>Score</td></tr><tr><td>C</td><td>91</td></tr></table>';
  assert(paste({files:[],getData:k=>k==='text/html'?table:''}),'table paste');
  assert(input.value==='Item\tScore\nC\t91','table layout');
  assert(!paste({files:[],getData:k=>k==='text/plain'?'A':''}),'native text paste');
  input.value='Review this';input.setSelectionRange(7,11);
  assert(paste({files:[photo,doc],items:[{kind:'file',getAsFile:()=>photo}],getData:k=>k==='text/plain'?'these notes':''}),'file paste');
  await wait(()=>!Attach.busy);
  assert(input.value==='Review these notes'&&Attach.items.length===2,'mixed paste');
  assert(Attach.items[0].image.startsWith('data:image/jpeg;base64,')&&Attach.items[1].text.includes('Unit II'),'read photo and Word file');
  const mock=window.fetch;
  let failed;
  window.fetch=async (url,options)=>{
    if(url==='/api/chat'&&!failed){
      failed=options.body;
      return new Response('data: {"error":"HTTP 503 test error"}\n\ndata: [DONE]\n\n');
    }
    return mock(url,options);
  };
  try{
    el('private-chat').checked=true;
    el('form').requestSubmit();
    await wait(()=>document.querySelector('.retry-turn'));
    document.querySelector('.retry-turn').click();
    await wait(()=>document.querySelector('.nd-response-actions'));
    assert(document.querySelectorAll('.user').length===1&&document.querySelectorAll('.bot').length===1,'duplicate messages');
    assert(JSON.stringify(JSON.parse(failed).messages)===JSON.stringify(ndRequests.at(-1).messages),'attachments lost');
    const saved=ndRequests.length;
    el('composer-settings').open=true;
    el('test-provider').click();
    await wait(()=>!el('test-provider').disabled);
    assert(el('check-report').textContent.startsWith('Connected'),'connection test');
    const test=ndRequests.at(-1);
    assert(ndRequests.length===saved+1&&test.messages.length===1&&test.messages[0].content==='Hi'&&test.temporary&&!test.memory&&!test.web,'test isolation');
    el('settings-close').click();
    return true;
  }finally{window.fetch=mock;}
}
