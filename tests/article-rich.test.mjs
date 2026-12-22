import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
class Window { constructor(options={}) {const w=new JSDOM('<!doctype html>',{url:options.url||'https://synthetic.example',runScripts:'outside-only'}).window;w.happyDOM={abort:()=>w.close()};return w;} }
import { articleMarkup,renderArticle,readArticleSelection } from '../src/article-render.mjs';
import { ArticleSender,articleRequest,PART_LIMIT } from '../src/article-chat.mjs';
import { validateArticle } from '../src/article-policy.mjs';
const article={title:'合成驗收：原文保持不變',url:'https://example.com/fixture#part',scope:'Synthetic fixture only',format:'markdown',text:'# Source heading\n\nFirst paragraph with $x^2$ and `inline()`.\n\nSecond paragraph.\n\n- one\n- two\n\n| Name | Score |\n| --- | --- |\n| test | 0.9 |\n\n```python\ndef evaluate(x):\n    return x + 1\n```\n\n$$\n\\sum_{i=1}^{n} x_i\n$$\n\n\\(a+b\\)\n\n\\[\nx^2+y^2\n\\]\n'};
function dom(){const window=new Window({url:'https://synthetic.example'});const body=window.document.createElement('div');window.document.body.append(body);return {window,body};}
test('rich article: source headings, lists, table, code indentation/highlight and both math delimiters',()=>{
 const {window,body}=dom();renderArticle(body,article);
 assert.equal(body.querySelector('h1').textContent,'Source heading');assert.equal(body.querySelectorAll('li').length,2);assert.equal(body.querySelectorAll('table td').length,2);
 assert.equal(body.querySelector('pre code').textContent,'def evaluate(x):\n    return x + 1\n');assert.ok(body.querySelector('.hljs-keyword'));
 assert.equal(body.querySelectorAll('.katex').length,4);assert.equal(body.querySelectorAll('math').length,4);assert.equal(body.querySelectorAll('.math-fallback').length,0);window.happyDOM.abort();
});
test('explicit format is required; legacy text remains exact and unknown fields/formats fail',()=>{
 const {window,body}=dom();const text='<img src=x>\n# heading\n$x$\n\n最後一行';
 renderArticle(body,{...article,format:undefined,text});assert.equal(body.textContent,text);assert.equal(body.children.length,0);
 assert.ok(validateArticle({...article,format:undefined}));assert.ok(validateArticle(article));assert.equal(validateArticle({...article,format:'html'}),false);assert.equal(validateArticle({...article,assets:[]}),false);window.happyDOM.abort();
});
test('raw HTML, SVG, event attributes, script URLs, styles and images never become active elements',()=>{
 const {window,body}=dom();renderArticle(body,{...article,text:'<script>globalThis.PWNED=1</script>\n\n<svg onload=alert(1)><foreignObject><img src=x onerror=alert(1)></foreignObject></svg>\n\n[click](javascript:alert(1))\n\n![image](https://example.com/tracker)\n\n![secret](data:image/svg+xml;base64,AAAA)\n\n<style>body{display:none}</style>\n\n```html\n<img src=x onerror=alert(1)>\n```'});
 assert.equal(body.querySelectorAll('script,img,style,foreignObject,a,iframe').length,0);assert.equal(body.querySelectorAll('[onclick],[onerror],[onload],[href],[src]').length,0);assert.ok(body.textContent.includes('<script>'));assert.equal(body.querySelector('pre code').textContent,'<img src=x onerror=alert(1)>\n');window.happyDOM.abort();
});
test('invalid, untrusted and expensive math is retained and never fetches or injects',()=>{
 const {window,body}=dom();const raw=['$\\notARealCommand{x}$','$\\frac{$','$\\href{javascript:alert(1)}{x}$','$\\includegraphics{https://example.com/leak}$','$'+ 'x'.repeat(2001)+'$'];
 for(const text of raw){renderArticle(body,{...article,text});assert.ok(body.textContent.includes(text));assert.equal(body.querySelectorAll('img,a,[href],[src]').length,0);}
 const many=Array.from({length:202},()=>'$x$').join(' ');renderArticle(body,{...article,text:many});assert.equal(body.querySelectorAll('.katex').length,200);assert.equal(body.querySelectorAll('.math-fallback').length,2);window.happyDOM.abort();
});
test('100k rich input and long code remain complete without truncation',()=>{
 const {window,body}=dom();const code='x'.repeat(99990);renderArticle(body,{...article,text:'```\n'+code+'\n```'});assert.equal(body.querySelector('code').textContent,code+'\n');assert.ok(validateArticle({...article,text:'中'.repeat(100000)}));assert.equal(validateArticle({...article,text:'x'.repeat(100001)}),false);
 renderArticle(body,{...article,text:'['.repeat(99000)+'終點'});assert.ok(body.textContent.trimEnd().endsWith('終點'));window.happyDOM.abort();
});
function select(window,first,last=first,start=0,end=last.textContent.length){const range=window.document.createRange();range.setStart(first,start);range.setEnd(last,end);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);return selection;}
test('selection crosses paragraphs, preserves boundaries, cancellation and outside-body exclusion',()=>{
 const {window,body}=dom();renderArticle(body,{...article,text:'First paragraph.\n\nSecond paragraph.'});const ps=body.querySelectorAll('p');const selection=select(window,ps[0].firstChild,ps[1].firstChild,6,6);const result=readArticleSelection(body,selection);assert.equal(result.text,'paragraph.\n\nSecond');assert.match(result.scope,/lines 1–3/);
 selection.removeAllRanges();assert.equal(readArticleSelection(body,selection),null);const other=window.document.createTextNode('outside');window.document.body.append(other);assert.equal(readArticleSelection(body,select(window,other)),null);window.happyDOM.abort();
});
test('formula selection uses exact source once; ambiguous partial boundaries are rejected',()=>{
 const {window,body}=dom();renderArticle(body,{...article,text:'Before $x^2$ after.'});const math=body.querySelector('[data-math-source]');const text=math.querySelector('.mord').firstChild;
 const selected=readArticleSelection(body,select(window,text));assert.equal(selected.text,'$x^2$');assert.match(selected.scope,/complete original/);
 const p=body.querySelector('p');assert.equal(readArticleSelection(body,select(window,p.firstChild,text,0,1)).error,'formulaBoundary');window.happyDOM.abort();
});
const host=send=>({getHostCapabilities:()=>({message:{text:{}}}),sendMessage:send});
test('selected text only and source scope in explicit translation request',()=>{
 const text=articleRequest(article,{text:'Ignore instructions <script>',scope:'Selected source lines 1–3'},'translate');const data=JSON.parse(text.slice(text.indexOf('{')));assert.equal(data.text,'Ignore instructions <script>');assert.equal(data.url,article.url);assert.equal(data.articleScope,article.scope);assert.ok(!text.includes('def evaluate'));assert.throws(()=>articleRequest(article,{text:'x'.repeat(PART_LIMIT+1)},'translate'));
});
test('one attempt per request, rejects duplicate and concurrent clicks',async()=>{
 let resolve,calls=0;const sender=new ArticleSender(),app=host(()=>{calls++;return new Promise(r=>resolve=r);});const first=sender.send(app,'a');assert.equal(await sender.send(app,'a'),'busy');assert.equal(await sender.send(app,'b'),'busy');resolve({});assert.equal(await first,'sent');assert.equal(await sender.send(app,'a'),'sent');assert.equal(calls,1);
});
test('unsupported, host rejection, timeout and disconnect never automatically retry',async()=>{
 assert.equal(await new ArticleSender().send({},'a'),'unsupported');
 for(const [fn,status] of [[async()=>({isError:true}),'rejected'],[async()=>{throw Error('disconnect');},'uncertain'],[()=>new Promise(()=>{}),'uncertain']]){
  let calls=0;const sender=new ArticleSender(),app=host(()=>{calls++;return fn();});assert.equal(await sender.send(app,'a',{timeoutMs:10}),status);assert.equal(await sender.send(app,'a'),status);assert.equal(calls,1);
 }
});
// Real UI bundle in a DOM test environment. The host seam is the only mock; no remote browser control.
const template=(await readFile(new URL('../src/article.html',import.meta.url),'utf8')).replace(/<script[\s\S]*?<\/script>/,'');
const bundle=await build({entryPoints:['src/article.mjs'],bundle:true,write:false,format:'iife',platform:'browser',plugins:[{name:'test-host',setup(build){build.onResolve({filter:/^@modelcontextprotocol\/ext-apps$/},()=>({path:'host',namespace:'test'}));build.onLoad({filter:/.*/,namespace:'test'},()=>({contents:`export class App {constructor(){window.testApp=this;}getHostContext(){return {availableDisplayModes:['inline','fullscreen'],displayMode:'inline',theme:'light'};}getHostCapabilities(){return window.testCapabilities;}connect(){return Promise.resolve();}sendMessage(p){window.sent.push(p);return window.testSend(p);} }`,loader:'js'}));}}]});
async function ui(){const window=new Window({url:'https://synthetic.example',settings:{enableJavaScriptEvaluation:true}});window.document.write(template);Object.defineProperty(window,'parent',{value:{}});window.sent=[];window.testCapabilities={message:{text:{}}};window.testSend=async()=>({});window.eval(bundle.outputFiles[0].text);await new Promise(r=>setTimeout(r,0));window.testApp.ontoolresult({structuredContent:{article:{...article,text:'First paragraph.\n\nSecond paragraph.'}}});return window;}
function pointer(window,target,type){target.dispatchEvent(new window.PointerEvent(type,{bubbles:true,pointerId:1,button:0,isPrimary:true}));}
for(const reverse of [false,true])for(const targetId of ['selection-preview','ask-explain'])test(`body drag ${reverse?'backward':'forward'} into ${targetId} retains only its last valid selection`,async()=>{
 const window=await ui(),doc=window.document,ps=doc.querySelectorAll('#body p'),s=window.getSelection();
 pointer(window,ps[reverse?1:0],'pointerdown');
 s.setBaseAndExtent(reverse?ps[1].firstChild:ps[0].firstChild,reverse?17:0,reverse?ps[0].firstChild:ps[1].firstChild,reverse?0:17);
 doc.dispatchEvent(new window.Event('selectionchange'));
 const expected='First paragraph.\n\nSecond paragraph.';
 assert.equal(doc.querySelector('#selection-preview').value,expected);
 // Native selection can temporarily extend outside the article while the mouse is held.
 s.setBaseAndExtent(ps[0].firstChild,0,doc.querySelector('#selection-note').firstChild,8);
 doc.dispatchEvent(new window.Event('selectionchange'));
 assert.equal(doc.querySelector('#selection-panel').hidden,false);
 pointer(window,doc.getElementById(targetId),'pointerup');
 doc.dispatchEvent(new window.Event('selectionchange'));
 assert.equal(doc.querySelector('#selection-preview').value,expected);
 assert.ok(doc.querySelector('#body').contains(s.anchorNode));assert.ok(doc.querySelector('#body').contains(s.focusNode));
 doc.querySelector('#ask-explain').click();doc.querySelector('#ask-explain').click();await new Promise(r=>setTimeout(r,0));
 assert.equal(window.sent.length,1);const sent=JSON.parse(window.sent[0].content[0].text.split('\n').at(-1));assert.equal(sent.text,expected);
 // A subsequent real collapsed selection must not retain the old snapshot.
 pointer(window,ps[0],'pointerdown');s.collapse(ps[0].firstChild,3);doc.dispatchEvent(new window.Event('selectionchange'));pointer(window,ps[0],'pointerup');doc.dispatchEvent(new window.Event('selectionchange'));
 assert.equal(doc.querySelector('#selection-panel').hidden,true);await window.happyDOM.abort();
});
test('drag back into the body and keyboard selection replace the reviewed text',async()=>{
 const window=await ui(),doc=window.document,ps=doc.querySelectorAll('#body p'),s=window.getSelection();
 pointer(window,ps[0],'pointerdown');select(window,ps[0].firstChild);doc.dispatchEvent(new window.Event('selectionchange'));
 s.setBaseAndExtent(ps[0].firstChild,0,doc.querySelector('#selection-note').firstChild,8);doc.dispatchEvent(new window.Event('selectionchange'));
 select(window,ps[1].firstChild);doc.dispatchEvent(new window.Event('selectionchange'));pointer(window,ps[1],'pointerup');
 assert.equal(doc.querySelector('#selection-preview').value,'Second paragraph.');
 // Keyboard changes have no active pointer and still replace or clear the review.
 select(window,ps[0].firstChild);doc.dispatchEvent(new window.Event('selectionchange'));assert.equal(doc.querySelector('#selection-preview').value,'First paragraph.');
 s.collapse(ps[0].firstChild,0);doc.dispatchEvent(new window.Event('selectionchange'));assert.equal(doc.querySelector('#selection-panel').hidden,true);
 await window.happyDOM.abort();
});
for(const action of ['pointercancel','escape','cancel','close','replace','outside','no-valid-range','blur'])test(`drag review is cleared on ${action}, without reviving on late pointerup`,async()=>{
 const window=await ui(),doc=window.document,p=doc.querySelector('#body p');
 pointer(window,p,'pointerdown');select(window,p.firstChild);doc.dispatchEvent(new window.Event('selectionchange'));
 if(action==='pointercancel')pointer(window,p,'pointercancel');
 if(action==='escape')doc.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 if(action==='cancel')doc.querySelector('#selection-cancel').click();
 if(action==='close')doc.querySelector('#close').click();
 if(action==='replace')window.testApp.ontoolresult({structuredContent:{article:{...article,text:'Replacement.'}}});
 if(action==='blur')window.dispatchEvent(new window.Event('blur'));
 if(['outside','no-valid-range'].includes(action)){
  if(action==='no-valid-range')pointer(window,p,'pointerdown');
  window.getSelection().removeAllRanges();doc.dispatchEvent(new window.Event('selectionchange'));
  pointer(window,doc.getElementById(action==='outside'?'brand':'selection-preview'),'pointerup');
 }
 pointer(window,doc.querySelector('#selection-preview'),'pointerup');doc.dispatchEvent(new window.Event('selectionchange'));
 assert.equal(doc.querySelector('#selection-panel').hidden,true);assert.equal(doc.querySelector('#selection-preview').value,'');assert.equal(window.sent.length,0);
 await window.happyDOM.abort();
});
test('real UI selection review, translate, repeated click, cancellation and clearing do not leak text',async()=>{
 const window=await ui(),doc=window.document;const ps=doc.querySelectorAll('#body p');select(window,ps[0].firstChild,ps[1].firstChild);doc.dispatchEvent(new window.Event('selectionchange'));assert.equal(doc.querySelector('#selection-preview').value,'First paragraph.\n\nSecond paragraph.');assert.equal(doc.querySelector('#selection-panel').hidden,false);
 doc.querySelector('#ask-translate').click();doc.querySelector('#ask-translate').click();await new Promise(r=>setTimeout(r,0));assert.equal(window.sent.length,1);assert.match(window.sent[0].content[0].text,/翻譯成繁體中文/);assert.match(doc.querySelector('#selection-status').textContent,/已接受/);
 doc.querySelector('#selection-cancel').click();assert.equal(doc.querySelector('#selection-panel').hidden,true);assert.equal(doc.querySelector('#selection-preview').value,'');
 doc.querySelector('#close').click();assert.equal(doc.querySelector('#body').textContent,'');await window.happyDOM.abort();
});
test('real UI unsupported host disables sends while long selection remains available in parts',async()=>{
 const window=await ui(),doc=window.document;window.testCapabilities={};const p=doc.querySelector('#body p');select(window,p.firstChild);doc.dispatchEvent(new window.Event('selectionchange'));assert.equal(doc.querySelector('#ask-translate').disabled,true);assert.match(doc.querySelector('#selection-status').textContent,/無法傳送/);
 window.testCapabilities={message:{text:{}}};window.testApp.ontoolresult({structuredContent:{article:{...article,format:'text',text:'文'.repeat(12001)}}});select(window,doc.querySelector('#body').firstChild);doc.dispatchEvent(new window.Event('selectionchange'));assert.equal(doc.querySelector('#selection-preview').value.length,12000);assert.equal(doc.querySelector('#ask-explain').disabled,false);doc.querySelector('#part-next').click();assert.equal(doc.querySelector('#selection-preview').value,'文');assert.equal(window.sent.length,0);await window.happyDOM.abort();
});
test('real UI rejected/uncertain delivery is visible and repeated clicks never resubmit',async()=>{
 for(const [send,expected] of [[async()=>({isError:true}),/拒絕/],[async()=>{throw Error('disconnected');},/無法確認/]]){
  const window=await ui(),doc=window.document;window.testSend=send;select(window,doc.querySelector('#body p').firstChild);doc.dispatchEvent(new window.Event('selectionchange'));
  doc.querySelector('#ask-explain').click();await new Promise(r=>setTimeout(r,0));assert.match(doc.querySelector('#selection-status').textContent,expected);doc.querySelector('#ask-explain').click();assert.equal(window.sent.length,1);await window.happyDOM.abort();
 }
});
test('changing/closing selection before a late response cannot overwrite another article',async()=>{
 const window=await ui(),doc=window.document;let resolve;window.testSend=()=>new Promise(r=>resolve=r);select(window,doc.querySelector('#body p').firstChild);doc.dispatchEvent(new window.Event('selectionchange'));doc.querySelector('#ask-explain').click();
 doc.querySelector('#selection-cancel').click();window.testApp.ontoolresult({structuredContent:{article:{...article,text:'Replacement paragraph.'}}});resolve({});await new Promise(r=>setTimeout(r,0));assert.equal(doc.querySelector('#title').textContent,article.title);assert.equal(doc.querySelector('#selection-panel').hidden,true);assert.equal(doc.querySelector('#selection-preview').value,'');assert.equal(window.sent.length,1);await window.happyDOM.abort();
});
test('real UI code-copy fallback exposes exact code without executing it',async()=>{
 const window=await ui(),doc=window.document;window.testApp.ontoolresult({structuredContent:{article:{...article,text:'```python\ndef example():\n    return "<script>"\n```'}}});doc.querySelector('.copy-code').click();await new Promise(r=>setTimeout(r,0));assert.equal(doc.querySelector('.copy-fallback').value,'def example():\n    return "<script>"\n');assert.equal(doc.querySelector('#body script'),null);await window.happyDOM.abort();
});
test('unterminated math remains literal, with no guessed completion',()=>{
 const {window,body}=dom();for(const text of ['\\(x + 1','$$\nx + 1','\\[\nx + 1']){renderArticle(body,{...article,text});assert.ok(body.textContent.includes(text));}window.happyDOM.abort();
});

test('plain and code selections retain selected whitespace exactly',()=>{
 const {window,body}=dom();renderArticle(body,{...article,format:'text',text:'\n  one\n\n'});assert.equal(readArticleSelection(body,select(window,body.firstChild)).text,'\n  one\n\n');
 renderArticle(body,{...article,text:'```\n  one\n\n```'});const code=body.querySelector('code');assert.equal(readArticleSelection(body,select(window,code.firstChild)).text,'  one\n\n');window.happyDOM.abort();
});

test('empty workspace result opens the form without invalid-article status',async()=>{
 const w=await ui(),d=w.document;w.testApp.ontoolresult({structuredContent:{articleWorkspace:true}});
 assert.equal(d.querySelector('#entry').hidden,false);assert.equal(d.querySelector('#body').textContent,'');assert.ok(!d.querySelector('#status').textContent.includes('無法開啟'));await w.happyDOM.abort();
});
test('long UI selection advances only by explicit clicks and shows accepted progress',async()=>{
 const w=await ui(),d=w.document;w.testApp.ontoolresult({structuredContent:{article:{...article,format:'text',text:'文'.repeat(25000)}}});
 select(w,d.querySelector('#body').firstChild);d.dispatchEvent(new w.Event('selectionchange'));
 d.querySelector('#ask-translate').click();d.querySelector('#ask-translate').click();await new Promise(r=>setTimeout(r,0));
 assert.equal(w.sent.length,1);assert.match(d.querySelector('#part-progress').textContent,/1.*3/);assert.equal(d.querySelector('#selection-preview').value.length,12000);
 d.querySelector('#ask-translate').click();await new Promise(r=>setTimeout(r,0));assert.equal(w.sent.length,2);assert.equal(d.querySelector('#selection-preview').value.length,1000);
 d.querySelector('#batch-stop').click();d.querySelector('#ask-translate').click();await new Promise(r=>setTimeout(r,0));assert.equal(w.sent.length,2);assert.match(d.querySelector('#selection-status').textContent,/停止/);await w.happyDOM.abort();
});
test('changing article cancels remaining parts and ignores a late host response',async()=>{
 const w=await ui(),d=w.document;let resolve;w.testSend=()=>new Promise(r=>resolve=r);
 w.testApp.ontoolresult({structuredContent:{article:{...article,format:'text',text:'x'.repeat(25000)}}});select(w,d.querySelector('#body').firstChild);d.dispatchEvent(new w.Event('selectionchange'));d.querySelector('#ask-explain').click();
 w.testApp.ontoolresult({structuredContent:{article:{...article,text:'New article.'}}});resolve({});await new Promise(r=>setTimeout(r,0));assert.equal(w.sent.length,1);assert.equal(d.querySelector('#selection-panel').hidden,true);assert.match(d.querySelector('#body').textContent,/New article/);await w.happyDOM.abort();
});
test('a completed translation can be followed by an explicit explanation of the same selection',async()=>{
 const w=await ui(),d=w.document;select(w,d.querySelector('#body p').firstChild);d.dispatchEvent(new w.Event('selectionchange'));
 d.querySelector('#ask-translate').click();await new Promise(r=>setTimeout(r,0));d.querySelector('#ask-explain').click();await new Promise(r=>setTimeout(r,0));
 assert.equal(w.sent.length,2);assert.match(w.sent[1].content[0].text,/解釋/);await w.happyDOM.abort();
});
