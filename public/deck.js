// Shared, editable PowerPoint renderer. No generated code is executed.
globalThis.NemotronDeck = function(PptxGenJS, md, name) {
 const P = new PptxGenJS(); P.layout='LAYOUT_WIDE'; P.title=name; P.author='Nemotron Desk';
 const C={dark:'2D1B5E',purple:'3D1A6E',mid:'6A3093',pink:'E91E8C',pale:'F5F0FF',white:'FFFFFF',ink:'261B39'};
 const slides=[]; let s;
 const clean=t=>t.replace(/\*\*|`/g,'').trim();
 for(const line of md.split(/\r?\n/)) {
  const h=line.match(/^(#{1,2})\s+(.+)/); if(h){slides.push(s={title:clean(h[2]),cover:h[1]==='#'&&!slides.length,items:[],layout:''});continue;}
  if(!line.trim())continue; if(!s)slides.push(s={title:name,cover:false,items:[],layout:''});
  const l=line.match(/^\s*\[layout:\s*(cards|agenda|metrics|process|columns|conclusion|list|table)\s*\]\s*$/i); if(l){s.layout=l[1].toLowerCase();continue;}
  if(/^\s*\|/.test(line)){if(!/^\s*\|[\s:|\-]+$/.test(line))(s.table??=[]).push(line.trim().replace(/^\||\|$/g,'').split('|').map(clean));continue;}
  s.items.push(clean(line.replace(/^\s*(?:[-*+]\s+|\d+\.\s+|#{3,6}\s+)/,'')));
 }
 const rect=(sl,x,y,w,h,color)=>sl.addShape(P.ShapeType.rect,{x,y,w,h,line:{color,transparency:100},fill:{color}});
 const text=(sl,t,x,y,w,h,size,color=C.ink,bold=false,align='left')=>sl.addText(String(t),{x,y,w,h,fontFace:'Aptos',fontSize:size,color,bold,align,margin:0,breakLine:false,fit:'shrink',valign:'mid'});
 const footer=(sl,n)=>{rect(sl,.45,7.13,12.43,.025,C.pink);text(sl,name,.45,7.19,10,.2,9,C.mid);text(sl,String(n).padStart(2,'0'),12,7.17,.85,.24,10,C.mid,true,'right');};
 const header=(sl,title,n)=>{sl.background={color:C.pale};rect(sl,0,0,13.333,1.22,C.purple);text(sl,title,.55,.18,12.2,.84,30,C.white,true);footer(sl,n);};
 const split=t=>{const m=t.match(/^(.{1,70}?)(?:\s+—\s+|:\s+)(.+)$/);return m?[m[1],m[2]]:[t,''];};
 let n=0;
 for(const a of slides){
  if(a.cover){const sl=P.addSlide();n++;sl.background={color:C.dark};rect(sl,0,0,.23,7.5,C.pink);text(sl,'PRESENTATION',.7,.7,11,.4,15,C.pink,true);text(sl,a.title,.7,1.35,11.8,2.25,44,C.white,true);rect(sl,.7,3.8,5,.07,C.pink);text(sl,a.items.join('\n'),.7,4.1,11.6,2.4,20,C.white);continue;}
  const mode=a.layout||(/agenda|contents/i.test(a.title)?'agenda':/conclusion|summary|takeaways/i.test(a.title)?'conclusion':a.items.length>=3?'cards':'list');
  const cap=mode==='columns'?3:mode==='metrics'?4:mode==='process'?5:6;
  const groups=[];for(let i=0;i<Math.max(a.items.length,1);i+=cap)groups.push(a.items.slice(i,i+cap));
  for(const [k,items] of groups.entries()){
   if(!items.length&&a.table?.length)continue;
   const sl=P.addSlide();header(sl,a.title+(k?' (continued)':''),++n);
   if(mode==='conclusion'){rect(sl,.5,1.55,12.3,5.2,C.dark);text(sl,'KEY TAKEAWAYS',.85,1.8,11.6,.5,17,C.pink,true);text(sl,items.map(t=>'•  '+t).join('\n\n'),.85,2.45,11.5,4,21,C.white);continue;}
   if(mode==='list'){items.forEach((t,i)=>{const y=1.5+i*.88;rect(sl,.5,y,12.3,.76,i%2?C.white:C.pale);rect(sl,.5,y,.64,.76,C.purple);text(sl,String(i+1+k*cap).padStart(2,'0'),.55,y,.54,.76,17,C.white,true,'center');text(sl,t,1.35,y,11.1,.76,19);});continue;}
   const cols=mode==='columns'?Math.max(1,items.length):mode==='metrics'||mode==='process'?Math.max(1,items.length):2;
   const rows=Math.max(1,Math.ceil(items.length/cols)),w=(12.3-(cols-1)*.22)/cols,h=(5.35-(rows-1)*.2)/rows;
   items.forEach((t,i)=>{const x=.5+(i%cols)*(w+.22),y=1.48+Math.floor(i/cols)*(h+.2);const [head,desc]=split(t);const dark=mode==='metrics'||mode==='process';rect(sl,x,y,w,h,dark?C.mid:C.white);rect(sl,x,y,.075,h,C.pink);text(sl,String(i+1+k*cap).padStart(2,'0'),x+.18,y+.12,w-.36,.3,13,dark?C.white:C.pink,true);text(sl,head,x+.18,y+.48,w-.36,desc?Math.min(.75,h*.35):h-.65,mode==='metrics'?28:20,dark?C.white:C.purple,true);if(desc)text(sl,desc,x+.18,y+Math.min(1.3,h*.55),w-.36,Math.max(.3,h-Math.min(1.3,h*.55)-.12),16,dark?C.white:C.ink);});
  }
  if(a.table?.length){const [head,...rows]=a.table;for(let i=0;i<Math.max(rows.length,1);i+=8){const sl=P.addSlide();header(sl,a.title+(a.items.length||i?' — data':''),++n);const data=[head,...rows.slice(i,i+8)].map((r,j)=>r.map(t=>({text:t,options:{bold:j===0,color:j===0?C.white:C.ink,fill:{color:j===0?C.purple:j%2?C.white:C.pale}}})));sl.addTable(data,{x:.5,y:1.55,w:12.3,h:5.2,fontFace:'Aptos',fontSize:15,margin:.1,border:{color:'DDD3EA',pt:.5},autoPage:false});}}
 }
 return P;
};
