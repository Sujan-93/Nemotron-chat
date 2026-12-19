// Turns <create_document> blocks written by the model into downloadable files, in the browser.
const Docs = (() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const FORMATS = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint', md: 'Markdown', txt: 'Text', csv: 'CSV', html: 'Web page' };
  const MIME = {
    pdf: 'application/pdf', md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', html: 'text/html',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  };
  const script = src => NemotronAssets.load(src);
  const dec = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]));
  const plain = toks => (toks || []).map(t => t.tokens ? plain(t.tokens) : dec(t.text ?? t.raw ?? '')).join('');
  const lex = md => {if(!globalThis.marked)throw Error('Markdown renderer unavailable. Check your connection and reload; Markdown download remains available.');return marked.lexer(md);};

  // Inline Markdown -> flat styled runs
  function runs(tokens, st = {}) {
    const out = [];
    for (const t of tokens || []) {
      if (t.type === 'strong') out.push(...runs(t.tokens, { ...st, bold: true }));
      else if (t.type === 'em') out.push(...runs(t.tokens, { ...st, italics: true }));
      else if (t.type === 'del') out.push(...runs(t.tokens, { ...st, strike: true }));
      else if (t.type === 'link') out.push(...runs(t.tokens, { ...st, link: t.href }));
      else if (t.type === 'codespan') out.push({ ...st, text: dec(t.text), code: true });
      else if (t.type === 'br') out.push({ ...st, text: '\n' });
      else if (t.tokens) out.push(...runs(t.tokens, st));
      else out.push({ ...st, text: dec(t.text ?? t.raw ?? '') });
    }
    return out;
  }
  const inlineOf = t => t.tokens || [{ type: 'text', text: t.text || '' }];

  // ---------- PDF ----------
  async function toPdf(md, name) {
    const parsed=NemotronDesign.parse(md),cfg=parsed.design; md=parsed.body; if(parsed.raw.pages&&!cfg.pages)throw Error('Exact PDF count must be between 1 and 60.'); const col=NemotronDesign.color;
    await script(CDN + 'pdfmake@0.2.20/build/pdfmake.min.js');
    await script(CDN + 'pdfmake@0.2.20/build/vfs_fonts.js');
    const pr = toks => runs(toks).map(r => ({
      text: r.text, bold: r.bold, italics: r.italics, link: r.link,
      decoration: r.strike ? 'lineThrough' : r.link ? 'underline' : undefined,
      background: r.code ? '#eeeeee' : undefined, fontSize: r.code ? 9.5 : undefined }));
    const block = t => {
      switch (t.type) {
        case 'heading': return { text: pr(t.tokens), style: 'h' + Math.min(t.depth, 4) };
        case 'paragraph': case 'text': return { text: pr(inlineOf(t)), margin: [0, 0, 0, 8] };
        case 'list': return { [t.ordered ? 'ol' : 'ul']: t.items.map(i => ({ stack: i.tokens.map(block).filter(Boolean), margin: [0, 0, 0, 2] })),
          start: t.ordered ? (t.start || 1) : undefined, margin: [0, 0, 0, 8] };
        case 'table': {
          const cell = (c, head) => ({ text: pr(c.tokens), bold: head, fillColor: head ? col(cfg.primary) : undefined, color: head ? col(NemotronDesign.readable('FFFFFF',cfg.primary)) : col(NemotronDesign.readable(cfg.text,cfg.background)), margin: [2, 3, 2, 3] });
          return { table: { headerRows: 1, dontBreakRows: true, widths: t.header.map(() => '*'),
            body: [t.header.map(c => cell(c, true)), ...t.rows.map(r => r.map(c => cell(c, false)))] },
            layout: { hLineColor: () => '#cccccc', vLineColor: () => '#cccccc', hLineWidth: () => .5, vLineWidth: () => .5 }, margin: [0, 0, 0, 10] };
        }
        case 'code': return { table: { widths: ['*'], body: [[{ text: t.text, fontSize: 8.5, preserveLeadingSpaces: true, margin: [6, 4, 6, 4] }]] },
          layout: { fillColor: () => '#f5f5f5', hLineWidth: () => 0, vLineWidth: () => 0 }, margin: [0, 0, 0, 10] };
        case 'blockquote': return { stack: t.tokens.map(block).filter(Boolean), margin: [14, 0, 0, 8], color:col(NemotronDesign.readable(cfg.text,cfg.background)), italics: true };
        case 'hr': return { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 483, y2: 0, lineWidth: .5, lineColor: '#999999' }], margin: [0, 6, 0, 10] };
        default: return null;
      }
    };
    const groups=NemotronDesign.pageGroups(md); if(cfg.pages&&groups.length!==cfg.pages)throw Error('Requested '+cfg.pages+' pages, but the AI supplied '+groups.length+' page groups. Ask it to regenerate using one group per page.');
    const content=groups.flatMap((g,i)=>{const nodes=lex(g).map(block).filter(Boolean);if(i&&nodes.length)nodes[0].pageBreak='before';return nodes;});
    const def = {
      content, pageSize:cfg.pageSize,pageOrientation:cfg.orientation,background:cfg.background==='FFFFFF'?undefined:(page,size)=>({canvas:[{type:'rect',x:0,y:0,w:size.width,h:size.height,color:col(cfg.background)}]}),
      pageMargins: [cfg.margin,cfg.margin,cfg.margin,cfg.margin+4], info: { title: name },
      defaultStyle: { fontSize: cfg.bodySize, lineHeight: 1.25,color:col(NemotronDesign.readable(cfg.text,cfg.background)) },
      styles: { h1: { fontSize: cfg.headingSize, color:col(NemotronDesign.readable(cfg.primary,cfg.background)), bold: true, margin: [0, 0, 0, 10] }, h2: { fontSize: Math.max(13,cfg.headingSize-6),color:col(NemotronDesign.readable(cfg.accent,cfg.background)), bold: true, margin: [0, 14, 0, 6] },
        h3: { fontSize: 13, bold: true, margin: [0, 10, 0, 4] }, h4: { fontSize: 11.5, bold: true, margin: [0, 8, 0, 4] } },
      header:cfg.header?{text:cfg.header,alignment:'right',margin:[cfg.margin,18,cfg.margin,0],fontSize:9,color:col(NemotronDesign.readable(cfg.accent,cfg.background))}:undefined,
      footer: cfg.pageNumbers?(cur, count) => ({ text: `${cur} / ${count}`, alignment: 'center', fontSize: 8, color: col(NemotronDesign.readable(cfg.text,cfg.background)) }):undefined
    };
    const make=()=>new Promise((ok, fail) => { try { pdfMake.createPdf(def).getBlob(ok); } catch (e) { fail(e); } });
    let blob=await make();if(cfg.pages){let r=await NemotronBrowserQA.inspectPDF(blob,cfg.pages,false);for(let attempt=0;r.count!==cfg.pages&&attempt<4;attempt++){def.defaultStyle.fontSize=Math.max(9,cfg.bodySize-(attempt+1)*.5);def.defaultStyle.lineHeight=Math.max(1.08,1.25-(attempt+1)*.04);def.pageMargins=def.pageMargins.map(v=>Math.max(32,v-4));blob=await make();r=await NemotronBrowserQA.inspectPDF(blob,cfg.pages,false);}if(r.count!==cfg.pages)throw Error('Cannot fit the full content into '+cfg.pages+' pages at readable settings (actual '+r.count+'). Regenerate with shorter page groups. No incorrect PDF was downloaded.');}return blob;
  }

  // ---------- Word ----------
  async function toDocx(md, name) {
    await script(CDN + 'docx@9.5.1/dist/index.iife.js');
    const {body,design:cfg}=NemotronDesign.parse(md);md=body;
    const D = docx, numberings = [];
    const HEAD = [null, D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3, D.HeadingLevel.HEADING_4, D.HeadingLevel.HEADING_5, D.HeadingLevel.HEADING_6];
    const tr = toks => runs(toks).map(r => {
      if (r.text === '\n') return new D.TextRun({ break: 1 });
      const run = new D.TextRun({ text: r.text, bold: r.bold, italics: r.italics, strike: r.strike,
        font: r.code ? 'Consolas' : cfg.bodyFont, shading: r.code ? { type: D.ShadingType.CLEAR, fill: 'EEEEEE' } : undefined,
        color: r.link ? '0000EE' : NemotronDesign.readable(cfg.text,'FFFFFF'), underline: r.link ? {} : undefined });
      return r.link ? new D.ExternalHyperlink({ link: r.link, children: [run] }) : run;
    });
    const line = { type: D.BorderStyle.SINGLE, size: 6, color: '999999', space: 1 };
    function blocks(tokens, o = {}) {
      const out = [];
      const quote = o.quote ? { indent: { left: 400 }, border: { left: { ...line, size: 12, space: 8 } } } : {};
      for (const t of tokens) {
        if (t.type === 'heading') out.push(new D.Paragraph({ heading: HEAD[t.depth], children: runs(t.tokens).map(r=>new D.TextRun({text:r.text,bold:true,font:cfg.headingFont,size:Math.round((t.depth===1?cfg.headingSize:Math.max(13,cfg.headingSize-6))*2),color:NemotronDesign.readable(cfg.primary,'FFFFFF')})), spacing: { before: 240, after: 100 } }));
        else if (t.type === 'paragraph' || t.type === 'text') out.push(new D.Paragraph({ children: tr(inlineOf(t)), spacing: { after: 120 }, ...quote, ...(o.list || {}) }));
        else if (t.type === 'list') {
          let ref;
          if (t.ordered) {
            ref = 'n' + numberings.length;
            numberings.push({ reference: ref, levels: [0, 1, 2, 3].map(l => ({ level: l, format: D.LevelFormat.DECIMAL, text: `%${l + 1}.`,
              alignment: D.AlignmentType.START, style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } } })) });
          }
          const level = o.level || 0;
          for (const item of t.items) {
            let first = true;
            for (const sub of item.tokens) {
              if (sub.type === 'list') out.push(...blocks([sub], { level: level + 1 }));
              else if (sub.type === 'text' || sub.type === 'paragraph') {
                out.push(new D.Paragraph({ children: tr(inlineOf(sub)), spacing: { after: 60 },
                  ...(first ? (t.ordered ? { numbering: { reference: ref, level: Math.min(level, 3) } } : { bullet: { level: Math.min(level, 3) } }) : { indent: { left: 720 * (level + 1) } }) }));
                first = false;
              } else out.push(...blocks([sub], { level }));
            }
          }
        } else if (t.type === 'table') {
          const cell = (c, head) => new D.TableCell({ shading: head ? { type: D.ShadingType.CLEAR, fill: cfg.primary } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: [new D.Paragraph({ children: runs(c.tokens).map(r => new D.TextRun({ text: r.text, bold: head || r.bold, italics: r.italics,color:head?NemotronDesign.readable('FFFFFF',cfg.primary):NemotronDesign.readable(cfg.text,'FFFFFF') })) })] });
          out.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE },
            rows: [new D.TableRow({ tableHeader: true, children: t.header.map(c => cell(c, true)) }), ...t.rows.map(r => new D.TableRow({ children: r.map(c => cell(c, false)) }))] }));
          out.push(new D.Paragraph({ text: '', spacing: { after: 120 } }));
        } else if (t.type === 'code') {
          t.text.split('\n').forEach(l => out.push(new D.Paragraph({ children: [new D.TextRun({ text: l || ' ', font: 'Consolas', size: 18 })],
            shading: { type: D.ShadingType.CLEAR, fill: 'F4F4F4' }, spacing: { after: 0 } })));
          out.push(new D.Paragraph({ text: '', spacing: { after: 120 } }));
        } else if (t.type === 'blockquote') out.push(...blocks(t.tokens, { ...o, quote: true }));
        else if (t.type === 'hr') out.push(new D.Paragraph({ border: { bottom: line }, spacing: { after: 160 } }));
      }
      return out;
    }
    const children=NemotronDesign.pageGroups(md).flatMap((g,i)=>[...(i?[new D.Paragraph({children:[new D.PageBreak()]})]:[]),...blocks(lex(g))]);
    const dims={A4:[11906,16838],LETTER:[12240,15840],A5:[8391,11906],LEGAL:[12240,20160]}[cfg.pageSize];const margins=Math.round(cfg.margin*20);
    const doc = new D.Document({ creator: 'Nemotron Desk', title: name, numbering: { config: numberings },
      styles: { default: { document: { run: { font: cfg.bodyFont, size: Math.round(cfg.bodySize*2),color:NemotronDesign.readable(cfg.text,'FFFFFF') } } } },
      sections: [{ properties:{page:{size:{width:cfg.orientation==='landscape'?dims[1]:dims[0],height:cfg.orientation==='landscape'?dims[0]:dims[1],orientation:cfg.orientation==='landscape'?D.PageOrientation.LANDSCAPE:D.PageOrientation.PORTRAIT},margin:{top:margins,bottom:margins,left:margins,right:margins}}}, headers:cfg.header?{default:new D.Header({children:[new D.Paragraph({text:cfg.header})]})}:undefined, footers: cfg.pageNumbers?{ default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER,
        children: [new D.TextRun({ children: [D.PageNumber.CURRENT], size: 16, color: '777777' })] })] }) }:undefined, children }] });
    return D.Packer.toBlob(doc);
  }

  // ---------- Excel ----------
  function sheetsOf(md) {
    const sheets = []; let heading = 'Sheet';
    for (const t of lex(md)) {
      if (t.type === 'heading') heading = plain(t.tokens);
      else if (t.type === 'table') sheets.push({ name: heading, rows: [t.header, ...t.rows].map(r => r.map(c => plain(c.tokens))) });
    }
    return sheets;
  }
  async function toXlsx(md) {
    await script(CDN + 'xlsx@0.18.5/dist/xlsx.full.min.js');
    const sheets = sheetsOf(md);
    if (!sheets.length) throw new Error('This document has no table, so there is nothing to put in a spreadsheet.');
    const wb = XLSX.utils.book_new(), used = new Set();
    // Model output is untrusted. Only a small aggregate whitelist may become
    // a live formula; HYPERLINK/WEBSERVICE/external refs etc. stay as text.
    const safeFormula = x => /^=(?:SUM|AVERAGE|MIN|MAX|COUNT|PRODUCT)\(\s*[A-Z]{1,3}[0-9]+(?::[A-Z]{1,3}[0-9]+)?(?:\s*,\s*[A-Z]{1,3}[0-9]+(?::[A-Z]{1,3}[0-9]+)?)*\s*\)$/i.test(x);
    for (const s of sheets) {
      const ws = XLSX.utils.aoa_to_sheet(s.rows.map((r, i) => r.map(v => {
        const x = v.trim();
        if (i && /^-?\d+(\.\d+)?$/.test(x)) return Number(x);
        if (i && safeFormula(x)) return { t: 'n', f: x.slice(1) };
        return v;
      })));
      ws['!cols'] = s.rows[0].map((_, c) => ({ wch: Math.min(60, Math.max(8, ...s.rows.map(r => (r[c] || '').length)) + 2) }));
      let n = (s.name.replace(/[\\/?*[\]:]/g, ' ').trim() || 'Sheet').slice(0, 31), k = 2;
      while (used.has(n.toLowerCase())) n = n.slice(0, 28) + ' ' + k++;
      used.add(n.toLowerCase());
      XLSX.utils.book_append_sheet(wb, ws, n);
    }
    wb.Workbook = { CalcPr: { fullCalcOnLoad: true } };
    return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: MIME.xlsx });
  }

  // Splits Markdown into slides: # = title slide, ## = new slide
  function slidesOf(md) {
    const slides = []; let cur = null, titled = false;
    for (const t of lex(md)) {
      if (t.type === 'heading' && (t.depth === 1 && !titled)) { titled = true; slides.push(cur = { title: plain(t.tokens), cover: true, items: [] }); }
      else if (t.type === 'heading' && t.depth <= 2) slides.push(cur = { title: plain(t.tokens), items: [] });
      else if (t.type === 'heading') (cur = cur || slides[slides.push({ title: '', items: [] }) - 1]).items.push({ text: plain(t.tokens), bold: true });
      else {
        cur = cur || slides[slides.push({ title: '', items: [] }) - 1];
        if (t.type === 'paragraph' || t.type === 'text') cur.items.push({ text: plain(inlineOf(t)) });
        else if (t.type === 'list') {
          const walk = (list, lvl) => list.items.forEach(i => i.tokens.forEach(s => s.type === 'list' ? walk(s, lvl + 1) : cur.items.push({ text: plain(inlineOf(s)), bullet: true, lvl })));
          walk(t, 0);
        } else if (t.type === 'table') cur.table = [t.header, ...t.rows].map((r, i) => r.map(c => ({ text: plain(c.tokens), options: { bold: i === 0, fill: i === 0 ? { color: 'EEEEEE' } : undefined } })));
        else if (t.type === 'code') cur.items.push({ text: t.text, code: true });
      }
    }
    return slides;
  }

  // ---------- PowerPoint ----------
  async function toPptx(md, name) {
    try {
      const key = localStorage.getItem('nemotron-owner');
      const res = await fetch('/api/artifacts', {method:'POST',headers:Workspace.headers(key||''),body:JSON.stringify({name,body:md})});
      if(res.ok) return await res.blob();
    } catch {}
    console.warn('Server deck unavailable; using editable browser fallback without generated images.');
    await script(CDN + 'pptxgenjs@4.0.1/dist/pptxgen.bundle.js');
    return NemotronDeck(PptxGenJS, md, name).write({ outputType: 'blob' });
  }

  // ---------- Plain formats ----------
  const csvCell = v => {
    // Neutralise spreadsheet formula injection from model-derived text.
    const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v.trim()) ? "'" + v : v;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  function toCsv(md) {
    const tables = lex(md).filter(t => t.type === 'table');
    if (!tables.length) throw new Error('This document has no table, so there is nothing to put in a CSV file.');
    return tables.map(t => [t.header, ...t.rows].map(r => r.map(c => csvCell(plain(c.tokens))).join(',')).join('\n')).join('\n\n') + '\n';
  }
  function toText(md) {
    const walk = (tokens, ind = '') => tokens.map(t => {
      if (t.type === 'heading') { const s = plain(t.tokens); return t.depth === 1 ? `${s.toUpperCase()}\n${'='.repeat(s.length)}` : `${s}\n${'-'.repeat(s.length)}`; }
      if (t.type === 'paragraph' || t.type === 'text') return ind + plain(inlineOf(t));
      if (t.type === 'list') return t.items.map((i, n) => i.tokens.map(s => s.type === 'list' ? walk([s], ind + '  ') : `${ind}${t.ordered ? (t.start || 1) + n + '.' : '-'} ${plain(inlineOf(s))}`).join('\n')).join('\n');
      if (t.type === 'table') return [t.header, ...t.rows].map(r => r.map(c => plain(c.tokens)).join('\t')).join('\n');
      if (t.type === 'code') return t.text;
      if (t.type === 'blockquote') return walk(t.tokens, '> ');
      if (t.type === 'hr') return '-----';
      return '';
    }).filter(Boolean).join('\n\n');
    return walk(lex(md)) + '\n';
  }
  const toHtml = (md, name) => {const {body,design:cfg}=NemotronDesign.parse(md);md=body;return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name.replace(/[<&]/g, '')}</title>
<style>body{max-width:760px;margin:40px auto;padding:0 20px;font:${cfg.bodySize+3}px/1.7 ${cfg.bodyFont},sans-serif;color:#${cfg.text};background:#${cfg.background}}h1,h2,h3{font-family:${cfg.headingFont},sans-serif;line-height:1.3;color:#${cfg.primary}}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 10px;text-align:left}th{background:#f0f0f0}
pre{background:#f5f5f5;padding:14px;overflow-x:auto;border-radius:8px}code{font-family:Consolas,monospace;font-size:.9em}blockquote{border-left:3px solid #111;margin-left:0;padding-left:14px;color:#444}</style></head>
<body>${safe(md)}</body></html>`;};


  // ---------- Previews ----------
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text || '' });
  const colName = i => { let n = '', k = i + 1; while (k) { n = String.fromCharCode(65 + (k - 1) % 26) + n; k = Math.floor((k - 1) / 26); } return n; };
  const safe = md => {if(globalThis.marked&&globalThis.DOMPurify)return DOMPurify.sanitize(marked.parse(md,{gfm:true}),{FORBID_TAGS:['img','iframe','object','embed','form']});const pre=document.createElement('pre');pre.textContent=md;return pre.outerHTML;};

  function gridOf(rows) {
    const wrap = el('div', 'gridWrap'), t = el('table', 'grid'), head = el('tr');
    head.append(el('th'));
    (rows[0] || []).forEach((_, c) => head.append(el('th', '', colName(c))));
    t.append(head);
    rows.forEach((r, i) => { const tr = el('tr'); tr.append(el('th', '', String(i + 1))); r.forEach(v => tr.append(el('td', '', v))); t.append(tr); });
    wrap.append(t); return wrap;
  }

  async function showPreview(doc, box, blobFor) {
    const f = doc.format, md = doc.body, cleanMd=NemotronDesign.parse(md).body.replace(/^\s*\[pagebreak\]\s*$/gmi,'');
    box.className = 'docPreview'; box.replaceChildren();
    if (f === 'pdf') {
      doc.blob = doc.blob || await blobFor();
      await script(CDN + 'pdfjs-dist@3.11.174/build/pdf.min.js');
      pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      const pdf = await pdfjsLib.getDocument({ data: await doc.blob.arrayBuffer(), isEvalSupported: false }).promise;
      try{
      const width = Math.max(160,Math.min(640, box.clientWidth - 24)), dpr = Math.min(2, devicePixelRatio || 1);
      for (let n = 1; n <= Math.min(pdf.numPages, 12); n++) {
        const page = await pdf.getPage(n), base = page.getViewport({ scale: 1 }), k = width / base.width;
        const vp = page.getViewport({ scale: k * dpr }), c = el('canvas', 'sheet');
        c.width = vp.width; c.height = vp.height; c.style.width = width + 'px'; c.style.height = vp.height / dpr + 'px';
        box.append(c);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;page.cleanup();
      }
      if (pdf.numPages > 12) box.append(el('p', 'more', `Showing 12 of ${pdf.numPages} pages. Download to see all.`));
      }finally{await pdf.destroy();}
    } else if (f === 'docx') {
      const p = el('div', 'sheet paper'); p.innerHTML = safe(cleanMd); box.append(p);
    } else if (f === 'pptx') {
      for (const parsed of NemotronParseDeck(md, doc.name)) {
        const s = {...parsed, items: parsed.items.map(text => ({text, bullet:true})), table: parsed.table.length ? parsed.table.map(r => r.map(text => ({text}))) : null};
        const slide = el('div', 'sheet slide' + (s.cover ? ' cover' : '')), inner = el('div', 'slideIn');
        inner.append(el('h4', '', s.title));
        if (s.cover) { if (s.items[0]) inner.append(el('p', '', s.items.map(i => i.text).join(' · '))); }
        else {
          if (s.items.length) {
            const ul = el('ul');
            s.items.slice(0, 7).forEach(i => { const li = el('li', i.bullet ? 'l' + (i.lvl || 0) : 'plain', i.text); if (i.bold) li.style.fontWeight = 700; ul.append(li); });
            inner.append(ul);
          }
          if (s.table) inner.append(gridOf(s.table.map(r => r.map(c => c.text))));
        }
        slide.append(inner); box.append(slide);
      }
    } else if (f === 'xlsx' || f === 'csv') {
      const sheets = f === 'xlsx' ? sheetsOf(cleanMd) : [{ name: 'Data', rows: lex(cleanMd).filter(t => t.type === 'table').flatMap(t => [t.header, ...t.rows].map(r => r.map(c => plain(c.tokens)))) }];
      if (!sheets.length || !sheets[0].rows.length) throw new Error('No table found, so there is nothing to show.');
      const tabs = el('div', 'tabs'), holder = el('div', 'sheet gridHolder');
      const open = n => { holder.replaceChildren(gridOf(sheets[n].rows)); [...tabs.children].forEach((b, i) => b.classList.toggle('on', i === n)); };
      sheets.forEach((s, n) => { const b = el('button', '', s.name.slice(0, 24)); b.type = 'button'; b.onclick = () => open(n); tabs.append(b); });
      if (sheets.length > 1) box.append(tabs);
      box.append(holder); open(0);
    } else if (f === 'html') {
      const frame = el('iframe', 'sheet htmlFrame'); frame.setAttribute('sandbox', ''); frame.srcdoc = toHtml(md, doc.name); box.append(frame);
    } else {
      const p = el('div', 'sheet paper'); p.append(el('pre', '', f === 'txt' ? toText(md) : md)); box.append(p);
    }
  }

  async function build(format, name, md) {
    if (format === 'pdf') return toPdf(md, name);
    if (format === 'docx') return toDocx(md, name);
    if (format === 'xlsx') return toXlsx(NemotronDesign.parse(md).body);
    if (format === 'pptx') {const {design,raw}=NemotronDesign.parse(md);if(raw.slides&&!design.slides)throw Error('Exact slide count supports 1–100 slides.');const blob=await toPptx(md,name);if(design.slides){const r=await NemotronBrowserQA.inspectPPTX(blob);if(r.count!==design.slides)throw Error('Expected '+design.slides+' slides but generated '+r.count+'. Ask the AI to regenerate.');}return blob;}
    if(format!=='html')md=NemotronDesign.parse(md).body.replace(/^\s*\[pagebreak\]\s*$/gmi,'');
    const text = format === 'csv' ? toCsv(md) : format === 'txt' ? toText(md) : format === 'html' ? toHtml(md, name) : md;
    return new Blob([format === 'csv' ? '\ufeff' + text : text], { type: MIME[format] + ';charset=utf-8' });
  }

  // Finds <create_document> blocks in an answer (finished ones, and one still being written)
  function extract(md) {
    const docs = [];
    const add = (attrs, body, live) => {
      const get = k => (attrs.match(new RegExp(k + '\\s*=\\s*["“]([^"”]*)["”]')) || [])[1];
      const format = (get('format') || 'pdf').toLowerCase().replace(/^\./, '');
      docs.push({ live, format: FORMATS[format] ? format : 'pdf',
        name: (get('name') || 'document').replace(/\.[a-z]{2,4}$/i, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'document',
        body: body.trim() });
      return `\n\n[[DOC${docs.length - 1}]]\n\n`;
    };
    let shown = md.replace(/<create_document\s+([^>]*)>([\s\S]*?)<\/create_document>/g, (m, attrs, body) => add(attrs, body, false));
    // still being written: show what has been typed so far
    shown = shown.replace(/<create_document(\s[^>]*)?>([\s\S]*)$/, (m, attrs = '', body) => add(attrs, body.replace(/<\/?[a-z_]*$/i, ''), true));
    shown = shown.replace(/<create_document[^>]*$/, () => add('', '', true));
    return { shown, docs };
  }

  // A card that fills with the document as the model writes it
  function liveCard(doc) {
    const el = document.createElement('div'); el.className = 'docCard live';
    const head = document.createElement('div'); head.className = 'docHead';
    const dot = document.createElement('span'); dot.className = 'dot';
    const info = document.createElement('div'); info.className = 'docInfo';
    const title = document.createElement('strong'); title.textContent = `${doc.name}.${doc.format}`;
    const words = doc.body ? doc.body.split(/\s+/).filter(Boolean).length : 0;
    const kind = document.createElement('span'); kind.textContent = words ? `Writing… ${words} words` : 'Starting to write…';
    info.append(title, kind); head.append(dot, info);
    const page = document.createElement('div'); page.className = 'sheet paper docLive';
    if (doc.body) page.innerHTML = safe(NemotronDesign.parse(doc.body).body.replace(/^\s*\[pagebreak\]\s*$/gmi,''));
    const cursor = document.createElement('span'); cursor.className = 'cursor';
    (page.lastElementChild && !/^(TABLE|PRE|UL|OL)$/.test(page.lastElementChild.tagName) ? page.lastElementChild : page).append(cursor);
    el.append(head, page);
    requestAnimationFrame(() => { page.scrollTop = page.scrollHeight; });
    return el;
  }

  function card(doc) {
    if (doc.live) return liveCard(doc);
    const el = document.createElement('div'); el.className = 'docCard';
    const head = document.createElement('div'); head.className = 'docHead';
    const info = document.createElement('div'); info.className = 'docInfo';
    const title = document.createElement('strong'); title.textContent = `${doc.name}.${doc.format}`;
    const kind = document.createElement('span'); kind.textContent = FORMATS[doc.format];
    info.append(title, kind);
    const view=actionButton('eye','Preview document');view.setAttribute('aria-expanded','false');
    const get=actionButton('download','Download document');
    const qa=actionButton('shield','Quality check');
    const edit=actionButton('edit','Edit document');edit.onclick=()=>Workspace.editArtifact(doc);
    const tools=document.createElement('div');tools.className='nd-doc-actions';tools.setAttribute('role','group');tools.setAttribute('aria-label','Document actions');
    tools.append(view,edit,copyButton('Copy document text',NemotronDesign.parse(doc.body).body),...(['pdf','pptx'].includes(doc.format)?[qa]:[]),get);head.append(info,tools);
    // Build once even if Preview, Quality check and Download are clicked concurrently.
    let building=null;
    const blobFor=()=>doc.blob?Promise.resolve(doc.blob):building||(building=build(doc.format,doc.name,doc.body).then(blob=>doc.blob=blob).finally(()=>{building=null;}));
    if(navigator.canShare&&navigator.share&&typeof File==='function'){
      const share=actionButton('share','Share file');
      share.onclick=async()=>{
        share.disabled=true;
        try{
          const blob=await blobFor();
          const files=[new File([blob],doc.name+'.'+doc.format,{type:blob.type||'application/octet-stream'})];
          if(!navigator.canShare({files}))throw Error('Unsupported type');
          await navigator.share({files});
        }catch(e){if(e.name!=='AbortError')announce('File sharing unavailable. Use Download.');}
        finally{share.disabled=false;}
      };
      tools.append(share);
    }
    const preview = document.createElement('div'); preview.className = 'docPreview'; preview.hidden = true;
    const report=document.createElement('div');report.className='docPreview note';report.hidden=true;
    async function check(blob){const cfg=NemotronDesign.parse(doc.body).design;const r=doc.format==='pdf'?await NemotronBrowserQA.inspectPDF(blob,cfg.pages,true):await NemotronBrowserQA.inspectPPTX(blob);if(doc.format==='pptx'&&cfg.slides&&r.count!==cfg.slides)r.issues.unshift('Slide count is '+r.count+'; requested '+cfg.slides+'.');report.hidden=false;report.replaceChildren();const line=document.createElement('p');line.textContent=r.issues.length?'Quality check: '+r.issues.length+' possible issue(s)':'Quality check: no issues detected by available checks';report.append(line);for(const msg of [...r.issues,...r.notes]){const p=document.createElement('p');p.textContent=msg;report.append(p);}return r;}
    qa.onclick=async()=>{qa.disabled=true;try{await check(await blobFor());}catch(e){report.hidden=false;report.textContent=e.message;}finally{qa.disabled=false;}};
    view.onclick = async () => {
      preview.hidden = !preview.hidden;setAction(view,preview.hidden?'eye':'eyeOff',preview.hidden?'Preview document':'Hide preview');view.setAttribute('aria-expanded',String(!preview.hidden));
      if (preview.hidden || preview.dataset.ready) return;
      preview.textContent = 'Preparing preview…'; preview.className = 'docPreview note';view.disabled=true;preview.setAttribute('aria-busy','true');
      try { await showPreview(doc, preview,blobFor); preview.dataset.ready = '1'; }
      catch (e) { preview.textContent = e.message || 'Couldn’t make a preview.'; }
      finally{preview.classList.remove('note');preview.removeAttribute('aria-busy');view.disabled=false;}
    };
    get.onclick = async () => {
      get.disabled = true;setAction(get,'download','Preparing download');announce('Preparing document…');
      try {
        const blob = await blobFor();
        if(['pdf','pptx'].includes(doc.format)){try{const r=await check(blob);if(doc.format==='pptx'&&NemotronDesign.parse(doc.body).design.slides&&r.count!==NemotronDesign.parse(doc.body).design.slides){setAction(get,'download','Download document');get.disabled=false;alert('Exact slide count could not be satisfied. Please regenerate.');return;}if(r.issues.length&&!confirm('Quality checker found possible layout issues. Download anyway?')){setAction(get,'download','Download document');get.disabled=false;return;}}catch(e){report.hidden=false;report.textContent='Quality check unavailable: '+e.message;if(!confirm('Quality check unavailable. Download anyway?')){setAction(get,'download','Download document');get.disabled=false;return;}}}
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${doc.name}.${doc.format}` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        setAction(get,'check','Downloaded');announce('Document downloaded');setTimeout(()=>setAction(get,'download','Download document'),1400);
      } catch (e) { alert(e.message || 'Couldn’t make the file.'); setAction(get,'download','Download document'); }
      get.disabled = false;
    };
    el.append(head, preview, report);
    return el;
  }

  return { extract, card, build };
})();
