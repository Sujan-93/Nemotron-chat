// Shared, data-only design grammar. Used by the browser and Node renderer.
(function(){
 const themes={professional:['17233C','007E83','F5F7FA','1E293B'],purple:['34205C','A22D92','F8F5FC','272033'],minimal:['232323','555555','FFFFFF','222222'],academic:['17365D','315D87','FFFFFF','202B38'],dark:['111827','60A5FA','182235','F1F5F9'],warm:['563728','B85D35','FFF8F0','382A24'],light:['253550','2761A8','FFFFFF','253550']};
 const hex=(v,f)=>typeof v==='string'&&/^#?[0-9a-f]{6}$/i.test(v)?v.replace('#','').toUpperCase():f;
 const num=(v,min,max,f)=>Number.isFinite(Number(v))&&v!==null&&v!==''?Math.max(min,Math.min(max,Number(v))):f;
 const font=(v,f)=>typeof v==='string'&&/^[\w .-]{1,60}$/.test(v)?v:f;
 const color=(v)=>'#'+v;
 const luminance=h=>{const a=h.match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2];};
 const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
 const readable=(fg,bg)=>contrast(fg,bg)>=4.5?fg:contrast('FFFFFF',bg)>contrast('111827',bg)?'FFFFFF':'111827';
 function normalize(raw={}){
  const theme=Object.hasOwn(themes,raw.theme)?raw.theme:'professional',p=themes[theme];
  const primary=hex(raw.primary,p[0]),accent=hex(raw.accent,p[1]),background=hex(raw.background,p[2]),text=hex(raw.text,p[3]);
  return {theme,primary,accent,background,text,headingFont:font(raw.headingFont,'Aptos'),bodyFont:font(raw.bodyFont,'Aptos'),bodySize:num(raw.bodySize,9,18,11),headingSize:num(raw.headingSize,16,36,24),slideTitleSize:num(raw.slideTitleSize,24,48,32),slideBodySize:num(raw.slideBodySize,12,28,19),margin:num(raw.margin,32,90,54),pageSize:['A4','LETTER','A5','LEGAL'].includes(raw.pageSize)?raw.pageSize:'A4',orientation:raw.orientation==='landscape'?'landscape':'portrait',pages:Number.isInteger(raw.pages)&&raw.pages>=1&&raw.pages<=60?raw.pages:0,slides:Number.isInteger(raw.slides)&&raw.slides>=1&&raw.slides<=100?raw.slides:0,pageNumbers:raw.pageNumbers!==false,header:typeof raw.header==='string'?raw.header.slice(0,100):'',reference:raw.reference===true};
 }
 function parse(md){let raw={},body=String(md);const m=body.match(/^\s*\[design:\s*(\{[^\r\n]{1,2500}\})\s*\]\s*(?:\r?\n|$)/i);if(m){try{raw=JSON.parse(m[1]);}catch{}body=body.slice(m[0].length);}return {body,design:normalize(raw),raw};}
 function explicitCount(ask,unit){const s=String(ask).split(/<file\b|<web_results\b/i)[0];const m=s.match(new RegExp('\\b(\\d{1,3})\\s*[- ]?\\s*'+unit+'s?\\b','i'));if(!m||/\b(at least|minimum|maximum|up to|around|about|approximately|between|no more than|no less than|\d\s*[-–]\s*\d|excluding|not including|plus (?:a |the )?cover)\b/i.test(s.slice(Math.max(0,m.index-25),m.index+m[0].length+45)))return 0;return +m[1];}
 const explicitPages=ask=>explicitCount(ask,'page');
 const explicitSlides=ask=>explicitCount(ask,'slide');
 function applyRequirements(answer,ask){return answer.replace(/(<create_document\s+[^>]*\bformat\s*=\s*["“](pdf|pptx)["”][^>]*>)([\s\S]*?)(<\/create_document>)/gi,(_,a,f,b,c)=>{const key=f.toLowerCase()==='pdf'?'pages':'slides',n=key==='pages'?explicitPages(ask):explicitSlides(ask);if(!n)return a+b+c;const {body,raw}=parse(b);return a+'\n[design: '+JSON.stringify({...raw,[key]:n})+']\n'+body.trim()+'\n'+c;});}
 function pageGroups(body){return String(body).split(/^\s*\[pagebreak\]\s*$/mi).map(s=>s.trim()).filter(Boolean);}
 globalThis.NemotronDesign={parse,normalize,explicitPages,explicitSlides,applyRequirements,pageGroups,color,readable,contrast};
})();
