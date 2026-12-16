// Same image routing in the composer, reference resizer and server handler.
(function(root){
  const imageNoun='(?:image|photo(?:graph)?|illustration|picture|artwork|wallpaper|logo|poster|sticker|drawing|painting|sketch|concept art|portrait|render)';
  const prefix=/^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?/i;
  const create=new RegExp('^(?:create|generate|draw|render|make|design|produce)\\s+(?:(?:me|an?|the|some|standalone|beautiful|high[- ](?:resolution|quality)|detailed|realistic|ultra[- ]?realistic|photorealistic|cinematic|digital|ai(?:[- ]generated)?|3d|2d|4k|8k|square|landscape|vertical|horizontal|wide|watercolou?r|professional|stunning)\\s+){0,10}'+imageNoun+'\\b','i');
  const edit=new RegExp('^(?:edit|modify|retouch|transform|restyle|recolou?r|redesign|enhance|restore|upscale)\\s+(?:(?:this|that|the|my|uploaded|previous|attached|an?)\\s+){0,5}'+imageNoun+'\\b','i');
  const textProduct=/\b(?:diagram|graph|flowchart|chart|table|code|architecture|equation|ui|interface|website|app|program|pseudocode|pptx?|slides?|presentation|powerpoint|spreadsheet|docx?|pdf|word document|markdown|transcription)\b/i;
  const nonImage=/^(?:\s+(?:editing|generation|generator|processing|recognition|classification|analysis|resizing|compression|detection|search|description|caption|prompt|tutorial|viewer|converter|upload|editor|placeholder|component|api|tool|code|script|function|program|model|app|website|gallery|file|dataset|pipeline|using (?:python|javascript|css|html|code)))\b/i;
  function intent(text,hasPhoto=false){
    const q=String(text||'').split(/<file\b/i)[0].trim().replace(prefix,'');
    if(!q||/^(?:how|why|what|tell|write|explain|evaluate|describe|analy[sz]e|read|identify|show me how)\b/i.test(q))return null;
    const hit=q.match(create);
    if(hit)return nonImage.test(q.slice(hit[0].length))?null:hasPhoto?'edit':'generate';
    const modification=q.match(edit);
    if(modification)return nonImage.test(q.slice(modification[0].length))?null:'edit';
    if(textProduct.test(q)||/\b(?:to|into|as)\s+(?:plain |editable )?text\b/i.test(q))return null;
    if(/^(?:draw|illustrate|paint|sketch)\s+.+/i.test(q)&&!/\b(?:conclusions?|comparisons?|parallels?|example|algorithm|theorem)\b/i.test(q))return hasPhoto?'edit':'generate';
    if(hasPhoto&&/^(?:change|remove|replace|add|turn|make|crop|colou?rize|convert|erase|brighten|sharpen|blur|rotate|upscale)\b/i.test(q))return 'edit';
    return null;
  }
  root.NemotronImageIntent=intent;
})(globalThis);
