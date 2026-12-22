import MarkdownIt from 'markdown-it';
import katex from 'katex';
import hljs from 'highlight.js/lib/core';
import python from 'highlight.js/lib/languages/python';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import sql from 'highlight.js/lib/languages/sql';
import createDOMPurify from 'dompurify';

for (const [name, grammar] of Object.entries({python,javascript,json,bash,sql})) hljs.registerLanguage(name, grammar);
const md = new MarkdownIt({html:false,linkify:false,typographer:false,maxNesting:32});
const escape = md.utils.escapeHtml;
// No HTML, remote media, automatic navigation, inferred code language or model-provided CSS.
md.renderer.rules.link_open = (tokens,i) => `<span class="article-link" title="${escape(tokens[i].attrGet('href') || '')}">`;
md.renderer.rules.link_close = () => '</span>';
md.renderer.rules.image = (tokens,i) => `<span class="image-placeholder">[${escape(tokens[i].content || 'Image')} — ${escape(tokens[i].attrGet('src') || '')}]</span>`;
md.renderer.rules.fence = (tokens,i) => {
  const token=tokens[i], language=token.info.trim().split(/\s/)[0];
  let content=escape(token.content);
  // Bound highlighter work; larger/unknown-language blocks remain complete plain code.
  if(token.content.length<=20000 && hljs.getLanguage(language)) {
    try { content=hljs.highlight(token.content,{language,ignoreIllegals:true}).value; } catch { /* preserve code */ }
  }
  return `<pre data-source-start="${token.map[0]+1}" data-source-end="${token.map[1]}"><code data-language="${escape(language)}">${content}</code></pre>\n`;
};
function math(source, display, raw, env) {
  env.mathCount=(env.mathCount||0)+1;
  let result, denied=false;
  // Oversized or excessive math is preserved literally, never silently dropped.
  try {
    if(source.length>2000 || env.mathCount>200) throw Error('MATH_BUDGET');
    result=katex.renderToString(source,{displayMode:display,throwOnError:true,trust:()=>{denied=true;return false;},strict:'error',maxSize:20,maxExpand:200,output:'htmlAndMathml',macros:{}});
    if(denied)throw Error('UNTRUSTED_MATH_COMMAND');
  } catch { return `<${display?'div':'span'} class="math-fallback">${escape(raw)}</${display?'div':'span'}>`; }
  return `<${display?'div':'span'} class="article-math" data-math-source="${escape(raw)}">${result}</${display?'div':'span'}>`;
}
md.inline.ruler.before('escape','article_math',(state,silent)=>{
  const rest=state.src.slice(state.pos), paren=rest.startsWith('\\('), dollar=rest[0]==='$' && rest[1]!=='$';
  if(!paren&&!dollar)return false;
  const open=paren?'\\(':'$',close=paren?'\\)':'$';
  if(dollar && (!rest[1] || /\s/.test(rest[1])))return false;
  let end=rest.indexOf(close,open.length);
  while(end>=0&&rest[end-1]==='\\')end=rest.indexOf(close,end+close.length);
  if(paren&&(end<0||rest.slice(open.length,end).includes('\n'))){const length=rest.indexOf('\n')<0?rest.length:rest.indexOf('\n');if(!silent){const token=state.push('text','',0);token.content=rest.slice(0,length);}state.pos+=length;return true;}
  if(end<0||rest.slice(open.length,end).includes('\n')||dollar&&(/\s/.test(rest[end-1])||/\d/.test(rest[end+1]||'')))return false;
  if(!silent){const token=state.push('article_math','',0);token.content=rest.slice(open.length,end);token.meta={raw:rest.slice(0,end+close.length)};}
  state.pos+=end+close.length;return true;
});
md.renderer.rules.article_math=(tokens,i,options,env)=>math(tokens[i].content,false,tokens[i].meta.raw,env);
md.block.ruler.before('fence','article_math_block',(state,start,end,silent)=>{
  if(state.sCount[start]-state.blkIndent>=4)return false;
  const first=state.src.slice(state.bMarks[start]+state.tShift[start],state.eMarks[start]);
  const open=first.startsWith('$$')?'$$':first.startsWith('\\[')?'\\[':null;
  if(!open)return false;
  const close=open==='$$'?'$$':'\\]';let last=start,raw=first;
  while(!raw.slice(open.length).trimEnd().endsWith(close)&&++last<end){raw+='\n'+state.src.slice(state.bMarks[last]+state.tShift[last],state.eMarks[last]);}
  if(last>=end){if(silent)return true;const token=state.push('fence','code',0);token.content=raw;token.info='';token.map=[start,end];state.line=end;return true;}
  if(silent)return true;
  const trimmed=raw.trimEnd(),token=state.push('article_math_block','',0);
  token.block=true;token.content=trimmed.slice(open.length,-close.length);token.meta={raw};token.map=[start,last+1];state.line=last+1;return true;
},{alt:['paragraph','reference','blockquote','list']});
md.renderer.rules.article_math_block=(tokens,i,options,env)=>`<div data-source-start="${tokens[i].map[0]+1}" data-source-end="${tokens[i].map[1]}">${math(tokens[i].content,true,tokens[i].meta.raw,env)}</div>\n`;
md.core.ruler.push('source_lines',state=>{
  for(const token of state.tokens)if(token.map&&token.nesting===1){token.attrSet('data-source-start',String(token.map[0]+1));token.attrSet('data-source-end',String(token.map[1]));}
});

/** Markdown source is never replaced, saved, fetched, or treated as executable HTML. */
export function articleMarkup(text){return md.render(text,{});}
export function renderArticle(body,article){
  body.className=article.format==='markdown'?'cp-prose cp-type-body rich':'cp-type-body plain';
  if(article.format!=='markdown'){body.textContent=article.text;return;}
  const purifier=createDOMPurify(body.ownerDocument.defaultView);
  body.innerHTML=purifier.sanitize(articleMarkup(article.text),{
    USE_PROFILES:{html:true,mathMl:true,svg:true},
    FORBID_TAGS:['img','a','style','script','iframe','object','embed','input','form','video','audio','foreignObject'],
    FORBID_ATTR:['src','href','xlink:href','srcset','id','name'],
  });
  for(const table of body.querySelectorAll('table')){
    table.className='cp-table';const wrap=body.ownerDocument.createElement('div');wrap.className='cp-table-wrap';table.before(wrap);wrap.append(table);
    for(const th of table.querySelectorAll('thead th'))th.scope='col';
  }
  for(const quote of body.querySelectorAll('blockquote'))quote.className='cp-kai';
}

/** Read only ranges inside the body. Preserve paragraph breaks; include full formula source once. */
export function readArticleSelection(body,selection){
  if(!selection?.rangeCount||selection.isCollapsed)return null;
  const range=selection.getRangeAt(0);
  if(!body.contains(range.startContainer)||!body.contains(range.endContainer))return null;
  if(body.classList.contains('plain')){const text=range.toString();return text.trim()?{text,scope:range.startContainer===body.firstChild&&range.endContainer===body.firstChild?`Selected UTF-16 characters ${range.startOffset+1}–${range.endOffset}`:'Selected article text'}:null;}
  const ancestor=(node,selector)=>(node.nodeType===1?node:node.parentElement)?.closest(selector);
  const codeStart=ancestor(range.startContainer,'pre'),codeEnd=ancestor(range.endContainer,'pre');
  if(codeStart&&codeStart===codeEnd){const text=range.toString();return text.trim()?{text,scope:`Selected code within source lines ${codeStart.dataset.sourceStart}–${codeStart.dataset.sourceEnd}`}:null;}
  const fragment=range.cloneContents();
  fragment.querySelectorAll('button,[data-copy-ui]').forEach(node=>node.remove());
  let formula=false;
  fragment.querySelectorAll('[data-math-source]').forEach(node=>{formula=true;node.replaceWith(body.ownerDocument.createTextNode(node.dataset.mathSource));});
  // A range entirely inside a formula has no cloned wrapper. Use its exact stored source.
  const parent=node=>(node.nodeType===1?node:node.parentElement)?.closest('[data-math-source]');
  const firstMath=parent(range.startContainer),lastMath=parent(range.endContainer);
  if(firstMath&&firstMath===lastMath){return {text:firstMath.dataset.mathSource,scope:'Selected formula (complete original LaTeX)'};}
  if(firstMath||lastMath)return {error:'formulaBoundary'};
  const pieces=[];
  function visit(node){
    if(node.nodeType===3){pieces.push(node.textContent);return;}
    if(node.nodeType!==1&&node.nodeType!==11)return;
    if(node.nodeName==='BR'){pieces.push('\n');return;}
    const block=/^(P|DIV|PRE|H[1-6]|LI|TR|BLOCKQUOTE|UL|OL)$/.test(node.nodeName);
    if(block&&pieces.length&&!pieces.at(-1).endsWith('\n'))pieces.push('\n');
    for(const child of node.childNodes)visit(child);
    if(block)pieces.push('\n');else if(/^(TD|TH)$/.test(node.nodeName))pieces.push('\t');
  }
  visit(fragment);const text=pieces.join('').replace(/^\n+|\n+$/g,'');
  if(!text.trim())return null;
  const element=node=>node.nodeType===1?node:node.parentElement;
  const first=element(range.startContainer).closest('[data-source-start]'),last=element(range.endContainer).closest('[data-source-end]');
  return {text,scope:first&&last?`Selected text within source lines ${first.dataset.sourceStart}–${last.dataset.sourceEnd}${formula?'; formulas use complete original LaTeX':''}`:'Selected article text'};
}
