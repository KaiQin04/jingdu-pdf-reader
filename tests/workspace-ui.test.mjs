import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync,readFileSync } from 'node:fs';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
const tick=()=>new Promise(r=>setTimeout(r,0));
async function ui({connect=()=>Promise.resolve()}={}){
 assert.ok(existsSync('src/workspace.mjs'),'A unified workspace controller must exist');
 const built=await build({entryPoints:['src/workspace.mjs'],bundle:true,write:false,format:'iife',define:{PDF_WORKER_SOURCE:'"synthetic worker"',PDF_BINARY_DATA:'{}',WORKSPACE_PDF_CSS:'""',WORKSPACE_ARTICLE_CSS:'""'},loader:{'.html':'text','.css':'text'},plugins:[{name:'external-boundaries',setup(b){
 b.onResolve({filter:/^@modelcontextprotocol\/ext-apps$/},()=>({path:'host',namespace:'boundary'}));
 b.onResolve({filter:/^pdfjs-dist\/build\/pdf.mjs$/},()=>({path:'pdf',namespace:'boundary'}));
 b.onLoad({filter:/.*/,namespace:'boundary'},args=>({contents:args.path==='host'?`export class App {constructor(){window.apps.push(this);}connect(){window.connections++;return window.connect();}getHostContext(){return {availableDisplayModes:['inline','fullscreen'],theme:'light'};}getHostCapabilities(){return {message:{text:{}}};}sendMessage(p){window.sent.push(p);return window.send(p);}} export function applyDocumentTheme(){}`:`export class PDFWorker {constructor(){this.promise=Promise.resolve();}destroy(){window.pdfDestroyed++;}} export class PDFDataRangeTransport {constructor(){} abort(){} transportReady(){}} export class TextLayer {} export const AnnotationMode={DISABLE:0}; export function getDocument(){return {promise:new Promise(r=>window.resolvePdf=r),destroy(){window.taskDestroyed++;return Promise.resolve();}};}`,loader:'js'}));
 }}]});
 const w=new JSDOM(readFileSync('src/workspace.html','utf8'),{url:'https://synthetic.example',runScripts:'outside-only'}).window;
 Object.defineProperty(w,'parent',{value:{}});w.apps=[];w.connections=0;w.sent=[];w.send=async()=>({});w.pdfDestroyed=0;w.taskDestroyed=0;w.terminated=0;w.revoked=[];w.observers=[];
 w.ResizeObserver=class {constructor(){w.observers.push(this);}observe(){}disconnect(){this.disconnected=true;}};
 w.Worker=class {terminate(){w.terminated++;}};w.URL.createObjectURL=()=> 'blob:synthetic-pdf';w.URL.revokeObjectURL=u=>w.revoked.push(u);
 w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
 w.connect=connect;w.eval(built.outputFiles[0].text);await tick();return w;
}
function click(w,id){w.document.getElementById(id).click();}
function paste(w,text='Original paragraph.'){
 const d=w.document;d.getElementById('input-title').value='Synthetic';d.getElementById('input-url').value='https://example.com';d.getElementById('input-text').value=text;click(w,'read');
}
function select(w){const b=w.document.getElementById('body'),r=w.document.createRange();r.selectNodeContents(b);w.getSelection().removeAllRanges();w.getSelection().addRange(r);w.document.dispatchEvent(new w.Event('selectionchange'));}
test('workspace offers both modes without opening files, duplicate connections or duplicate handlers',async()=>{
 const w=await ui();try{
 assert.equal(w.connections,1);assert.equal(w.document.querySelectorAll('iframe').length,0);
 click(w,'choose-pdf');click(w,'choose-pdf');assert.ok(w.document.getElementById('file'));assert.equal(w.observers.length,1);
 click(w,'choose-article');assert.ok(w.document.getElementById('input-text'));assert.equal(w.observers[0].disconnected,true);
 paste(w);select(w);click(w,'ask-translate');click(w,'ask-translate');await tick();assert.equal(w.sent.length,1);assert.ok(w.sent[0].content[0].text.includes('Original paragraph.'));assert.equal(w.connections,1);
 }finally{w.close();}
});
test('switch requires confirmation for draft, can cancel, and then discards draft',async()=>{
 const w=await ui();try{click(w,'choose-article');w.document.getElementById('input-text').value='unsent';click(w,'choose-pdf');assert.equal(w.document.getElementById('switch-confirmation').hidden,false);click(w,'switch-cancel');assert.equal(w.document.getElementById('input-text').value,'unsent');click(w,'choose-pdf');click(w,'switch-confirm');assert.ok(w.document.getElementById('file'));click(w,'choose-article');assert.equal(w.document.getElementById('input-text').value,'');assert.equal(w.sent.length,0);}finally{w.close();}
});
test('switch cancels remaining parts and late accepted result cannot change new mode or resend',async()=>{
 const w=await ui();try{let resolve;w.send=()=>new Promise(r=>resolve=r);click(w,'choose-article');paste(w,'文'.repeat(25000));select(w);click(w,'ask-translate');assert.equal(w.sent.length,1);click(w,'choose-pdf');click(w,'switch-confirm');resolve({});await tick();assert.ok(w.document.getElementById('file'));assert.equal(w.sent.length,1);click(w,'choose-article');paste(w,'文'.repeat(25000));select(w);assert.equal(w.document.getElementById('ask-translate').disabled,true);click(w,'part-next');click(w,'ask-translate');assert.equal(w.sent.length,2);}finally{w.close();}
});
test('switch while PDF load is pending releases parser, task, object URL and ignores late PDF',async()=>{
 const w=await ui();try{click(w,'choose-pdf');const file={name:'synthetic.pdf',size:100,type:'application/pdf',slice:()=>({arrayBuffer:async()=>new TextEncoder().encode('%PDF-1.7 synthetic').buffer})};const input=w.document.getElementById('file');Object.defineProperty(input,'files',{value:[file]});input.dispatchEvent(new w.Event('change'));await tick();await tick();assert.equal(typeof w.resolvePdf,'function');click(w,'choose-article');click(w,'switch-confirm');assert.equal(w.terminated,1);assert.equal(w.pdfDestroyed,1);assert.equal(w.taskDestroyed,1);assert.deepEqual([...w.revoked],['blob:synthetic-pdf']);w.resolvePdf({numPages:1});await tick();assert.ok(w.document.getElementById('input-text'));assert.equal(w.sent.length,0);}finally{w.close();}
});
test('returning while an old send is pending unlocks the new selection when it settles',async()=>{
 const w=await ui();try{let resolve;w.send=()=>new Promise(r=>resolve=r);click(w,'choose-article');paste(w,'Old selected text');select(w);click(w,'ask-translate');click(w,'choose-pdf');click(w,'switch-confirm');click(w,'choose-article');paste(w,'New selected text');select(w);assert.equal(w.document.getElementById('ask-translate').disabled,true);resolve({});await tick();assert.equal(w.document.getElementById('ask-translate').disabled,false);assert.equal(w.sent.length,1);}finally{w.close();}
});
for(const outcome of ['rejected','uncertain'])test(`${outcome} requests stay blocked after leaving and reopening the same text`,async()=>{
 const w=await ui();try{w.send=()=>outcome==='rejected'?Promise.resolve({isError:true}):Promise.reject(Error('DISCONNECTED'));click(w,'choose-article');paste(w);select(w);click(w,'ask-translate');await tick();click(w,'choose-pdf');click(w,'switch-confirm');click(w,'choose-article');paste(w);select(w);click(w,'ask-translate');assert.equal(w.sent.length,1);assert.equal(w.document.getElementById('ask-translate').disabled,true);}finally{w.close();}
});
test('close confirmation is cancellable; teardown ignores late sends and cannot remount',async()=>{
 const w=await ui();try{let resolve;w.send=()=>new Promise(r=>resolve=r);click(w,'choose-article');paste(w);select(w);click(w,'ask-translate');click(w,'workspace-close');w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert.ok(w.document.getElementById('body'));assert.equal(w.document.getElementById('switch-confirmation').hidden,true);await w.apps[0].onteardown();resolve({});await tick();click(w,'choose-pdf');assert.equal(w.document.getElementById('workspace-view').children.length,0);assert.equal(w.sent.length,1);assert.equal(w.connections,1);}finally{w.close();}
});
test('Escape cancels the switch dialog without clearing the reviewed article selection',async()=>{
 const w=await ui();try{click(w,'choose-article');paste(w);select(w);click(w,'choose-pdf');w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(w.document.getElementById('switch-confirmation').hidden,true);assert.equal(w.document.getElementById('selection-panel').hidden,false);assert.equal(w.document.getElementById('selection-preview').value,'Original paragraph.');}finally{w.close();}
});
test('all long selection parts are sent only by explicit clicks in exact original order',async()=>{
 const w=await ui();try{const text='文'.repeat(11000)+'\n\n😀'+'z'.repeat(14000);click(w,'choose-article');paste(w,text);select(w);for(let i=0;i<3;i++){assert.equal(w.sent.length,i);click(w,'ask-explain');await tick();}assert.equal(w.sent.length,3);const parts=w.sent.map(p=>JSON.parse(p.content[0].text.slice(p.content[0].text.indexOf('{'))));assert.ok(parts.map(p=>p.text).join('')===text,'Joined sent text must exactly equal the original');assert.deepEqual(parts.map(p=>p.part.index),[1,2,3]);assert.ok(parts.every(p=>p.part.total===3&&p.url==='https://example.com'));assert.equal(w.document.getElementById('ask-explain').disabled,true);}finally{w.close();}
});
test('connection failure leaves reading available and prevents sending',async()=>{
 const w=await ui({connect:()=>Promise.reject(Error('HOST_UNAVAILABLE'))});try{click(w,'choose-article');paste(w);select(w);assert.equal(w.document.getElementById('ask-translate').disabled,true);assert.equal(w.document.getElementById('body').textContent,'Original paragraph.');assert.equal(w.sent.length,0);}finally{w.close();}
});
test('PDF auto-share opt-out survives article mode and returning to PDF',async()=>{
 const w=await ui();try{click(w,'choose-pdf');const toggle=w.document.getElementById('chat-auto');toggle.checked=false;toggle.dispatchEvent(new w.Event('change'));click(w,'choose-article');click(w,'choose-pdf');assert.equal(w.document.getElementById('chat-auto').checked,false);assert.equal(w.sent.length,0);}finally{w.close();}
});
