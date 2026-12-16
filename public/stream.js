// Incremental SSE parser: linear in incoming data size, even for large image events.
(function (root) {
  'use strict';
  function parser(onEvent, maxEvent = 6000000) {
    const decoder = new TextDecoder();
    let fragments = [], lineSize = 0, data = [], eventSize = 0, pendingCR = false, ended = false;
    function line(s) {
      if (!s) {
        if (data.length) { const value = data.join('\n'); data = []; eventSize = 0; onEvent(value); }
        return;
      }
      if (s.startsWith(':')) return;
      const i = s.indexOf(':'), field = i < 0 ? s : s.slice(0,i);
      if (field !== 'data') return;
      const value = i < 0 ? '' : s.slice(i+1).replace(/^ /,'');
      eventSize += value.length + 1;
      if (eventSize > maxEvent) throw Error('Response event is too large.');
      data.push(value);
    }
    function append(s) {
      if(!s)return;
      lineSize += s.length;
      if(lineSize+eventSize>maxEvent+16)throw Error('Response event is too large.');
      fragments.push(s);
    }
    function consume(text) {
      if(!text)return;
      let start=0;
      if(pendingCR){if(text[0]==='\n')start=1;pendingCR=false;}
      for(let i=start;i<text.length;i++){
        const c=text[i];if(c!=='\r'&&c!=='\n')continue;
        append(text.slice(start,i));const complete=fragments.join('');fragments=[];lineSize=0;line(complete);
        if(c==='\r'){if(text[i+1]==='\n')i++;else if(i===text.length-1)pendingCR=true;}
        start=i+1;
      }
      append(text.slice(start));
    }
    return {
      push(bytes){if(ended)throw Error('Stream already closed.');consume(decoder.decode(bytes,{stream:true}));},
      end(){if(ended)return;ended=true;consume(decoder.decode());return {incomplete:!!(lineSize||data.length)};}
    };
  }
  root.NemotronStream=Object.freeze({parser});
})(globalThis);
