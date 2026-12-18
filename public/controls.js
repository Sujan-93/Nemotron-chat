// Client-only interactions. No preference or draft text is sent by this file.
(() => {
  const byId=id=>document.getElementById(id);
  const field=byId('input'), form=byId('form'), shell=document.body;
  const settings=byId('composer-settings'), summary=settings.querySelector('summary');
  const filter=byId('chat-filter'), drawer=byId('side'), menu=byId('menu');
  const mobile=matchMedia('(max-width: 800px)');
  const temp=byId('private-chat'), tempSwitch=byId('temp-toggle');

  // A small static vector bundle. Animate only its container, never a frame loop.
  const lines=document.createDocumentFragment();
  for(let i=0;i<=34;i++){
    const t=i/34, bend=Math.sin(Math.PI*t);
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    const d=[
      'M 0 64',
      'C 69 64 85 '+(18+67*t)+' '+(125+21*t)+' '+(68-19*t),
      'C '+(164+40*t)+' '+(122-116*t)+' '+(167+62*t)+' '+(9+125*t)+' '+(222+15*t)+' '+(20+69*t),
      'C '+(264+18*t)+' '+(29+43*t)+' '+(275+27*t)+' '+(112-101*t)+' '+(326+7*t)+' '+(76-22*t),
      'S 390 65 430 65'
    ].join(' ');
    path.setAttribute('d',d.replace(/\d+\.\d+/g,m=>Number(m).toFixed(1)));
    path.setAttribute('stroke-width',i===0||i===34?'1.45':'0.87');
    path.setAttribute('opacity',(0.94-0.45*bend).toFixed(2));
    lines.append(path);
  }
  byId('threads').append(lines);
  if(/Mac|iPhone|iPad/i.test(navigator.platform))byId('find-key').textContent='⌘ K';

  function focusWithin(box,e){
    const stops=Array.from(box.querySelectorAll('button,input,select,textarea,[tabindex="0"]'))
      .filter(el=>!el.disabled&&el.getClientRects().length);
    if(!stops.length)return;
    const first=stops[0],last=stops[stops.length-1],now=document.activeElement;
    if(!box.contains(now)||(e.shiftKey?now===first:now===last)){
      e.preventDefault();(e.shiftKey?last:first).focus();
    }
  }
  const shade=document.createElement('div');
  shade.id='settings-shade';shade.setAttribute('aria-hidden','true');
  settings.insertBefore(shade,byId('preferences'));
  function dismissSettings(){
    settings.open=false;summary.focus({preventScroll:true});
  }
  shade.addEventListener('click',dismissSettings);
  settings.addEventListener('toggle',()=>{
    if(settings.open){
      hideCommands();
      byId('preferences').scrollTop=0;
      byId('settings-close').focus({preventScroll:true});
    }
  });

  function sidebarState(){
    const visible=shell.classList.contains('drawer');
    menu.setAttribute('aria-expanded',String(visible));
    if('inert' in HTMLElement.prototype){
      byId('stage').inert=mobile.matches&&visible;
      drawer.inert=!visible;
    }
  }
  new MutationObserver(sidebarState).observe(shell,{attributes:true,attributeFilter:['class']});
  sidebarState();
  function rememberSidebar(){
    if(!mobile.matches)try{localStorage.setItem('nd-sidebar',shell.classList.contains('drawer')?'open':'closed');}catch{}
  }
  menu.addEventListener('click',()=>{
    rememberSidebar();
    sidebarState();
    if(shell.classList.contains('drawer'))byId('close-side').focus({preventScroll:true});
  });
  function hideSide(){
    shell.classList.remove('drawer');rememberSidebar();sidebarState();menu.focus({preventScroll:true});
  }
  byId('close-side').onclick=hideSide;
  byId('shade').onclick=hideSide;
  tempSwitch.onclick=()=>{
    temp.checked=!temp.checked;
    temp.dispatchEvent(new Event('change',{bubbles:true}));
    announce(temp.checked?'Temporary chat · memory off':'Temporary chat off');
  };
  const privacy=()=>{
    shell.classList.toggle('temporary',temp.checked);
    tempSwitch.setAttribute('aria-pressed',String(temp.checked));
    tempSwitch.title=temp.checked?'Leave temporary chat':'Temporary chat';
  };
  temp.addEventListener('change',privacy);
  document.addEventListener('nd:chat',privacy);
  privacy();

  const commands=byId('commands');
  const choices=[
    ['image','Create or edit an image',()=>byId('image-tool').click()],
    ['write','Draft or revise text',()=>insert('Help me write ')],
    ['search','Search the web',()=>byId('quick-actions').querySelector('[data-action="web"]').click()],
    ['slides','Make a presentation',()=>insert('Create a PowerPoint presentation about ')],
    ['file','Attach photos or files',()=>byId('plus').click()],
    ['settings','Model and mode',()=>{settings.open=true;}]
  ];
  let options=[],index=-1;
  function hideCommands(){
    commands.hidden=true;index=-1;field.removeAttribute('aria-activedescendant');
  }
  function insert(text){
    field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();
  }
  function pick(i){
    const option=options[i];if(!option)return;
    hideCommands();insert('');option[2]();
  }
  function highlight(i){
    index=(i+options.length)%options.length;
    Array.from(commands.children).forEach((b,j)=>b.setAttribute('aria-selected',String(index===j)));
    const el=commands.children[index];
    field.setAttribute('aria-activedescendant',el.id);
    if(el.offsetTop<commands.scrollTop)commands.scrollTop=el.offsetTop;
    else if(el.offsetTop+el.offsetHeight>commands.scrollTop+commands.clientHeight)
      commands.scrollTop=el.offsetTop+el.offsetHeight-commands.clientHeight;
  }
  function suggest(){
    hideCommands();
    if(!/^\/[a-z]{0,10}$/i.test(field.value)||settings.open||field!==document.activeElement)return;
    options=choices.filter(([name])=>name.startsWith(field.value.slice(1).toLowerCase()));
    if(!options.length)return;
    // On the centered landing screen there may be more room below than above.
    const box=form.getBoundingClientRect(), below=(window.visualViewport?.height||innerHeight)-box.bottom;
    const down=box.top<225&&below>box.top;
    const room=Math.floor((down?below:box.top)-18);
    if(room<58)return;
    commands.style.setProperty('--commands-height',room+'px');
    commands.classList.toggle('below',down);
    commands.replaceChildren(...options.map(([key,label],i)=>{
      const button=document.createElement('button'),detail=document.createElement('span');
      button.type='button';button.tabIndex=-1;button.id='cmd-'+key;
      button.setAttribute('role','option');button.textContent='/'+key;
      detail.textContent=label;button.append(detail);button.onclick=()=>pick(i);
      return button;
    }));
    commands.hidden=false;highlight(0);
  }
  field.addEventListener('input',suggest);
  field.addEventListener('focus',()=>{shell.classList.add('composing');suggest();});
  field.addEventListener('blur',()=>shell.classList.remove('composing'));
  document.addEventListener('focusin',e=>{
    if(e.target!==field&&!commands.contains(e.target))hideCommands();
  });
  document.addEventListener('pointerdown',e=>{
    if(e.target!==field&&!commands.contains(e.target))hideCommands();
  });
  form.addEventListener('submit',hideCommands,true);
  document.addEventListener('nd:chat',hideCommands);
  window.addEventListener('resize',hideCommands);
  window.visualViewport?.addEventListener('resize',hideCommands);
  document.addEventListener('keydown',e=>{
    if(e.isComposing||e.defaultPrevented||document.querySelector('dialog[open]'))return;
    if(settings.open){
      if(e.key==='Escape'){e.preventDefault();dismissSettings();}
      if(e.key==='Tab')focusWithin(byId('preferences'),e);
      return;
    }
    if(!commands.hidden&&e.target===field&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      if(['Escape','ArrowUp','ArrowDown','Enter','Tab'].includes(e.key)&&!e.shiftKey){
        e.preventDefault();e.stopPropagation();
        if(e.key==='Escape')hideCommands();
        else if(e.key==='Enter'||e.key==='Tab')pick(index);
        else highlight(index+(e.key==='ArrowUp'?-1:1));
        return;
      }
      hideCommands();
    }
    if((e.ctrlKey||e.metaKey)&&!e.altKey){
      if(!e.shiftKey&&e.key.toLowerCase()==='k'){
        e.preventDefault();shell.classList.add('drawer');sidebarState();filter.focus();filter.select();
      }
      if(e.shiftKey&&e.key.toLowerCase()==='o'){
        e.preventDefault();byId('new').click();sidebarState();field.focus();
      }
      return;
    }
    if(e.key==='Escape'&&e.target===filter&&filter.value){
      e.preventDefault();filter.value='';filter.dispatchEvent(new Event('input'));return;
    }
    if(shell.classList.contains('drawer')&&mobile.matches){
      if(e.key==='Escape')hideSide();
      if(e.key==='Tab')focusWithin(drawer,e);
    }else if(e.target===filter&&e.key==='Escape')field.focus();
  },true);
  filter.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing)byId('list').querySelector('.open')?.click();
  });
  // Keep attached material and send visible on small screens as a draft grows.
  const fit=()=>{
    const height=window.visualViewport?.height||innerHeight;
    shell.classList.toggle('expanded-draft',form.offsetHeight+235>height);
  };
  new ResizeObserver(fit).observe(form);window.addEventListener('resize',fit);
})();
