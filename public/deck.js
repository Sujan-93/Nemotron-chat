// Shared renderer, v2. Editable PowerPoint objects, deterministic layout.
(function(){
 const modes='agenda|cards|metrics|process|columns|conclusion|list|table|visual|equation|chart';
 const marker=new RegExp('\\[layout:\\s*('+modes+')\\s*\\]','i');
 const clean=t=>String(t).replace(/\*\*|`/g,'').trim();
 const split=t=>{const m=t.match(/^(.{1,85}?)(?:\s+—\s+|:\s+)(.+)$/);return m?[m[1],m[2]]:[t,''];};
 const defaultTitles={agenda:'Presentation roadmap',cards:'Key concepts',metrics:'Results at a glance',process:'System workflow',columns:'Key components',conclusion:'Conclusion',list:'Key points',table:'Data and comparison',visual:'Concept overview',equation:'Model and interpretation',chart:'Results comparison'};
 function parse(md,name){
  const slides=[];let s;
  const start=(title,cover=false)=>{s={title:clean(title),cover,items:[],layout:'',visual:'',table:[]};slides.push(s);return s;};
  for(let raw of (globalThis.NemotronDesign?.parse(md).body ?? String(md)).split(/\r?\n/)){
   let line=raw.trim();if(!line||/^```/.test(line)||/^---+$/.test(line))continue;
   const h=line.match(/^(#{1,2})\s+(.+)$/);const value=h?clean(h[2]):clean(line);
   const lm=value.match(marker),vm=value.match(/^\[visual:\s*(.+)\]$/i);
   if(vm){if(s)s.visual=vm[1];continue;}
   if(lm){const title=value.replace(marker,'').trim().replace(/^[:\-–—\s]+|[:\-–—\s]+$/g,'');
    if(h){if(!title){if(s&&!s.cover&&!s.items.length&&!s.table.length&&!s.layout){s.layout=lm[1].toLowerCase();continue;}s=start('',false);}else s=start(title,false);}
    else if(!s)s=start(title,false);else if(title&&!s.title)s.title=title;
    s.layout=lm[1].toLowerCase();continue;
   }
   if(h){if(s&&!s.cover&&!s.title&&!s.items.length&&!s.table.length){s.title=value;continue;}s=start(value,h[1]==='#'&&!slides.length);continue;}
   if(!s)s=start(name,true);
   if(/^\[/.test(value)&&/^\[(?:layout|visual)\s*:/i.test(value))continue;
   if(/^\|/.test(line)){if(!/^\|[\s:|\-]+$/.test(line))s.table.push(line.replace(/^\||\|$/g,'').split('|').map(clean));continue;}
   s.items.push(clean(line.replace(/^\s*(?:[-*+•]\s+|\d+[.)]\s+|#{3,6}\s+)/,'')));
  }
  if(!slides.length)start(name,true);
  return slides.filter(x=>x.cover||x.title||x.items.length||x.table.length).map(x=>{
   if(!x.layout)x.layout=x.table.length?'table':/agenda|contents|roadmap/i.test(x.title)?'agenda':/conclusion|takeaways|summary/i.test(x.title)?'conclusion':x.visual?'visual':x.items.length<=3?'columns':'cards';
   if(!x.title)x.title=defaultTitles[x.layout]||'Overview';return x;
  });
 }
 globalThis.NemotronParseDeck=parse;
 globalThis.NemotronDeck=function(PptxGenJS,md,name,visuals=new Map()){
  const P=new PptxGenJS();P.layout='LAYOUT_WIDE';P.title=name;P.author='Nemotron Desk';
  const D=globalThis.NemotronDesign, cfg=D?.parse(md).design;
  const base={navy:'17233C',dark:'101B30',ink:'1E293B',muted:'51627A',accent:'007E83',bright:'55D6C7',pale:'E7F4F2',paper:'F5F7FA',white:'FFFFFF',line:'DCE4EB'};
  const C=cfg?{...base,navy:cfg.primary,dark:cfg.primary,accent:cfg.accent,paper:cfg.background,ink:cfg.text,muted:cfg.text,white:cfg.theme==='dark'?'263449':'FFFFFF',pale:cfg.theme==='dark'?'34445A':'E7F4F2'}:base;
  const warnings=[]; P.nemotronWarnings=warnings; const backgrounds=new WeakMap();
  const W=13.333,H=7.5;let n=0;
  const box=(s,x,y,w,h,fill=C.white,line=fill)=>{const b=backgrounds.get(s)||[];b.push({x,y,w,h,fill});backgrounds.set(s,b);return s.addShape(P.ShapeType.rect,{x,y,w,h,line:{color:line,width:0.7},fill:{color:fill}});};
  const txt=(s,t,x,y,w,h,size=20,color=C.ink,bold=false,align='left')=>{t=String(t);if(cfg){if(size===32)size=cfg.slideTitleSize;else if(size>=15&&size<=21)size=Math.max(12,Math.min(28,size+cfg.slideBodySize-19));}const original=size;const lines=pt=>t.split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil([...l].reduce((a,c)=>a+(/[MW@%]/.test(c)?.85:/[ilI., ]/.test(c)?.29:.56),0)*pt/(Math.max(.1,w)*72))),0);while(size>10&&lines(size)*size*1.15>h*72)size--;if(t&&lines(size)*size*1.15>h*72)warnings.push('Slide '+n+': possible text overflow: '+t.slice(0,60));if(t&&size<12&&original>=15)warnings.push('Slide '+n+': text may be too small: '+t.slice(0,60));if(x<-.01||y<-.01||x+w>W+.02||y+h>H+.02)warnings.push('Slide '+n+': text outside slide bounds.');if(D){const bg=(backgrounds.get(s)||[]).findLast(b=>x>=b.x-.01&&y>=b.y-.01&&x+w<=b.x+b.w+.01&&y+h<=b.y+b.h+.01)?.fill||s.background?.color||C.paper;color=D.readable(color,bg);}return s.addText(t,{x,y,w,h,fontFace:cfg?(bold?cfg.headingFont:cfg.bodyFont):'Aptos',fontSize:size,color,bold,align,margin:0,fit:'shrink',valign:'mid',breakLine:false});};
  const line=(s,x,y,w,h=0,color=C.line,arrow=false)=>s.addShape(P.ShapeType.line,{x,y,w,h,line:{color,width:arrow?2:1,...(arrow?{endArrowType:'triangle'}:{})}});
  const slide=(title,layout)=>{const s=P.addSlide();n++;s.background={color:C.paper};box(s,0,0,W,.12,C.accent);txt(s,layout==='conclusion'?'SYNTHESIS':layout==='metrics'?'EVIDENCE':layout==='process'?'HOW IT WORKS':'',.65,.26,11,.27,11,C.accent,true);txt(s,title,.65,.58,12.05,.84,32,C.navy,true);line(s,.65,1.5,12.03);line(s,.65,7.03,12.03);txt(s,name.replace(/[_-]/g,' '),.65,7.12,10,.19,9,C.muted);txt(s,String(n).padStart(2,'0'),12,7.1,.65,.23,11,C.accent,true,'right');return s;};
  const imageFor=(s,data,x,y,w,h)=>{if(!data)return false;try{s.addImage({data,...P.imageSizingCrop(data,x,y,w,h)});return true;}catch(e){return false;}};
  function card(s,t,x,y,w,h,i){const [a,b]=split(t);box(s,x,y,w,h,C.white,C.line);box(s,x,y,.07,h,C.accent);txt(s,String(i+1).padStart(2,'0'),x+.22,y+.13,w-.44,.25,12,C.accent,true);txt(s,a,x+.22,y+.47,w-.44,b?Math.min(.65,h*.38):h-.64,21,C.navy,true);if(b)txt(s,b,x+.22,y+Math.min(1.15,h*.55),w-.44,Math.max(.23,h-Math.min(1.15,h*.55)-.13),16,C.muted);}
  function rows(s,items,x=.65,y=1.78,w=12.03,h=4.98){const dy=h/Math.max(items.length,1);items.forEach((t,i)=>{const [a,b]=split(t),yy=y+i*dy;box(s,x,yy+.15,.43,.43,C.pale);txt(s,String(i+1).padStart(2,'0'),x,yy+.15,.43,.43,12,C.accent,true,'center');txt(s,a,x+.66,yy+.05,w-.76,b?dy*.43:dy-.1,19,C.navy,!!b);if(b)txt(s,b,x+.66,yy+dy*.44,w-.76,dy*.48,15,C.muted);if(i<items.length-1)line(s,x+.65,yy+dy,w-.65);});}
  const groups=(arr,max)=>{const g=[];for(let i=0;i<arr.length;i+=max)g.push(arr.slice(i,i+max));return g;};
  for(const a of parse(md,name)){
   const image=visuals.get(a.title);
   if(a.cover){const s=P.addSlide();n++;s.background={color:C.dark};box(s,0,0,.15,H,C.bright);const has=imageFor(s,image,7.65,0,5.683,H);if(!has){box(s,10.25,0,3.083,H,C.navy);box(s,11.5,1.0,1.83,.1,C.bright);box(s,10.85,5.9,2.48,.1,C.bright);}txt(s,a.title,.75,1.1,has?6.5:9,2.85,42,C.white,true);box(s,.75,4.13,1.2,.07,C.bright);txt(s,a.items.join('\n'),.75,4.45,has?6.5:9,2.25,19,'CFDCE8');continue;}
   let mode=a.layout;
   if(mode==='chart'&&a.table.length>1){
    const [head,...body]=a.table;const labels=body.map(r=>r[0]);const values=body.map(r=>Number(String(r[1]||'').replace(/,/g,'')));
    if(head.length===2&&body.length<=8&&body.every(r=>r[1]&&/^-?\d[\d,.]*$/.test(r[1]))&&values.every(Number.isFinite)){
     const s=slide(a.title,'metrics');s.addChart(P.ChartType.bar,[{name:head[1],labels,values}],{x:.8,y:1.9,w:11.8,h:4.65,barDir:'col',showLegend:false,showTitle:false,showValue:true,showCatName:false,chartColors:[C.accent],catAxisLabelFontSize:15,valAxisLabelFontSize:13,dataLabelFormatCode:'0.##',dataLabelPosition:'outEnd',showValAxisTitle:false,showCatAxisTitle:false,valGridLine:{color:C.line,size:1}});if(a.items.length)txt(s,a.items.join(' · '),.8,6.58,11.8,.32,13,C.muted);continue;
    }mode='table';
   }
   if(a.table.length&&mode==='table'){
    const [head,...body]=a.table;for(const [k,rr] of (groups(body,7).length?groups(body,7):[[]]).entries()){
     const s=slide(a.title+(k?' · continued':''),'table');if(k===0&&a.items.length)txt(s,a.items.join(' · '),.7,1.65,11.9,.5,16,C.muted);
     const data=[head,...rr].map((r,j)=>head.map((_,i)=>({text:r[i]||'',options:{bold:j===0,color:D?D.readable(j===0?"FFFFFF":C.ink,j===0?C.navy:j%2?C.white:C.pale):j===0?C.white:C.ink,fill:{color:j===0?C.navy:j%2?C.white:C.pale}}})));s.addTable(data,{x:.65,y:a.items.length?2.2:1.8,w:12.03,h:a.items.length?4.5:4.9,fontFace:cfg?.bodyFont||'Aptos',fontSize:head.length>5?12:16,margin:.12,border:{color:C.line,pt:.5},autoPage:false});
    }continue;
   }
   const cap=mode==='process'?5:mode==='columns'?3:mode==='agenda'?8:mode==='equation'?5:6;
   for(const [k,items] of groups(a.items.length?a.items:[''],cap).entries()){
    const s=slide(a.title+(k?' · continued':''),mode);
    if(image&&k===0&&['visual','cards','columns','list'].includes(mode)&&imageFor(s,image,7.45,1.78,5.23,4.98)){rows(s,items,.65,1.78,6.35,4.98);continue;}
    if(mode==='agenda'){const cols=items.length>4?2:1,r=Math.ceil(items.length/cols);items.forEach((t,i)=>{const x=.7+Math.floor(i/r)*6.06,y=1.8+(i%r)*(4.95/r);txt(s,String(i+1).padStart(2,'0'),x,y,.75,.6,24,C.accent,true);txt(s,t,x+.9,y,cols===2?4.95:10.9,.6,21,C.navy,true);line(s,x,y+.75,cols===2?5.75:11.9);});continue;}
    if(mode==='process'){const w=(12.03-(items.length-1)*.42)/items.length;items.forEach((t,i)=>{const x=.65+i*(w+.42),[head,desc]=split(t);box(s,x,2.05,w,3.9,C.white,C.line);box(s,x,2.05,w,.9,C.navy);txt(s,String(i+1).padStart(2,'0'),x+.15,2.16,w-.3,.25,13,C.bright,true);txt(s,head,x+.15,2.48,w-.3,.39,19,C.white,true);txt(s,desc,x+.15,3.17,w-.3,2.45,16,C.muted);if(i<items.length-1)line(s,x+w+.035,3.92,.35,0,C.accent,true);});continue;}
    if(mode==='metrics'){const cols=items.length>4?3:2,r=Math.ceil(items.length/cols),w=(12.03-(cols-1)*.22)/cols,h=(4.95-(r-1)*.22)/r;items.forEach((t,i)=>{const [label,value]=split(t),x=.65+(i%cols)*(w+.22),y=1.78+Math.floor(i/cols)*(h+.22);box(s,x,y,w,h,C.white,C.line);box(s,x,y,w,.08,C.accent);txt(s,value||label,x+.23,y+.23,w-.46,h*.53,value&&value.length>30?25:36,C.accent,true);if(value)txt(s,label,x+.23,y+h*.68,w-.46,h*.23,17,C.navy,true);});continue;}
    if(mode==='equation'){box(s,.65,1.8,12.03,1.45,C.navy);txt(s,items[0],.9,1.98,11.53,1.05,25,C.white,true,'center');rows(s,items.slice(1),.65,3.5,12.03,3.24);continue;}
    if(mode==='conclusion'){box(s,.65,1.8,4.0,4.95,C.navy);txt(s,'KEY\nTAKEAWAYS',.95,2.2,3.4,2.7,33,C.white,true);box(s,.95,5.65,1.2,.08,C.bright);rows(s,items,4.95,1.85,7.73,4.85);continue;}
    if(mode==='list'||mode==='visual'){rows(s,items);continue;}
    const cols=mode==='columns'?Math.max(1,items.length):2,r=Math.ceil(items.length/cols),w=(12.03-(cols-1)*.22)/cols,h=(4.98-(r-1)*.22)/r;items.forEach((t,i)=>card(s,t,.65+i%cols*(w+.22),1.78+Math.floor(i/cols)*(h+.22),w,h,i));
   }
   if(a.table.length&&mode!=='table'){const [head,...body]=a.table;for(const rr of groups(body,7)){const s=slide(a.title+' · data','table');s.addTable([head,...rr],{x:.65,y:1.8,w:12.03,fontSize:15,autoPage:false});}}
  }
  return P;
 };
})();
