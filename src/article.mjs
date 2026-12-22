import { App } from '@modelcontextprotocol/ext-apps';
import { validateArticle } from './article-policy.mjs';
import { renderArticle, readArticleSelection } from './article-render.mjs';
import { ArticleSender, ArticleBatch, planArticleSelection, canSendArticle } from './article-chat.mjs';
import { createViewScope } from './view-scope.mjs';
export function mountArticleReader({root=globalThis.document,host=null,managed=false,sharedSender=null}={}){
const scope=createViewScope(root,host),document=scope.document,window=scope.window;
const $ = id => document.getElementById(id);
const messages = {
 'zh-Hant': {brand:'靜讀 · 文章',new:'貼上文章',smaller:'縮小字級',larger:'放大字級',theme:'外觀',auto:'跟隨系統',light:'白瓷',dark:'霽藍',fullscreen:'全螢幕',inline:'返回對話',close:'關閉文章','entry-title':'把文章帶進靜讀','entry-help':'貼上標題、來源與原文開始閱讀，或請 ChatGPT 讀取指定分頁後用靜讀開啟。選取文字可分段請求翻譯／解釋；回答顯示在 ChatGPT 對話。','title-label':'標題','url-label':'來源網址','text-label':'正文','format-label':'內容格式','entry-note':'貼上的內容只留在目前視窗。',read:'開始閱讀','source-open':'開啟原文',end:'閱讀完畢',waiting:'等待文章，或貼上文字開始閱讀。',invalid:'無法開啟。請提供標題、http(s) 來源網址與正文；正文上限為 100,000 字元。',unavailable:'目前未連接 ChatGPT；可貼上文章閱讀。',failed:'無法開啟來源，請複製來源網址自行開啟。',received:'擷取正文',pasted:'貼上的正文','reading-hint':'選取正文，可請 ChatGPT 翻譯或解釋。','selection-title':'選取的原文','selection-note':'只送出下方選取文字、標題、來源與範圍。回答顯示在 ChatGPT 對話中。','ask-translate':'翻譯成繁中','ask-explain':'解釋這段','selection-cancel':'取消選取',ready:'核對本段後，點擊翻譯或解釋送出；每次只送一段。',sending:'正在送給 ChatGPT…',sent:'ChatGPT 已接受請求，請回到對話查看回答。',rejected:'ChatGPT 拒絕了這次請求，未自動重送。可複製選取文字至對話。',uncertain:'無法確認是否已送出。請先查看對話；這次請求不會再送。',unsupported:'這個環境無法傳送給 ChatGPT。可複製下方文字至對話。',cancelled:'已停止後續段落。已送出的請求無法撤回；不會自動重送。',formulaBoundary:'選取從公式中間開始或結束。請選取整個公式或純文字段落。',copy:'複製程式碼',copied:'程式碼已複製。',copyFallback:'無法直接複製；請在下方欄位選取並複製。','media-note':'圖片保留說明與來源位置；本版不載入圖片。',plain:'純文字',markdown:'Markdown（含程式碼、公式）'},
 en: {brand:'Jingdu · Article',new:'Paste article',smaller:'Smaller text',larger:'Larger text',theme:'Appearance',auto:'System',light:'Porcelain',dark:'Jilan',fullscreen:'Fullscreen',inline:'Back to chat',close:'Close article','entry-title':'Bring an article into Jingdu','entry-help':'Paste the title, source and original text, or ask ChatGPT to read your selected tab and open it in Jingdu. Select text to request translation or explanation in parts; answers appear in the ChatGPT conversation.','title-label':'Title','url-label':'Source URL','text-label':'Article text','format-label':'Content format','entry-note':'Pasted content stays in this window.',read:'Read article','source-open':'Open source',end:'End of article',waiting:'Waiting for an article, or paste text to start reading.',invalid:'Provide a title, an http(s) source URL and article text up to 100,000 characters.',unavailable:'ChatGPT is not connected. You can still paste an article.',failed:'Could not open source. Copy its URL to open it yourself.',received:'Extracted article text',pasted:'Pasted article text','reading-hint':'Select article text to ask ChatGPT to translate or explain.','selection-title':'Selected original text','selection-note':'Only the selected text below, title, source and scope are sent. The answer appears in the ChatGPT conversation.','ask-translate':'Translate to Traditional Chinese','ask-explain':'Explain selection','selection-cancel':'Cancel selection',ready:'Review this part, then click translate or explain. One part per click.',sending:'Sending to ChatGPT…',sent:'ChatGPT accepted the request. Return to the conversation for its answer.',rejected:'ChatGPT rejected this request. No automatic retry. You can copy the text to chat.',uncertain:'Delivery is uncertain. Check the conversation first; this request will not be sent again.',unsupported:'This host cannot send to ChatGPT. Copy the selected text below to chat.',cancelled:'Remaining parts stopped. In-flight messages cannot be retracted; no automatic retry.',formulaBoundary:'The selection starts or ends inside a formula. Select the whole formula or a text paragraph.',copy:'Copy code',copied:'Code copied.',copyFallback:'Direct copy unavailable. Select and copy the code below.','media-note':'Images retain their description and source location; this version does not load them.',plain:'Plain text',markdown:'Markdown (code and math)'}
};
let language='zh-Hant',article=null,app=scope.host,hostReady=false,fontSize=18,statusKey='waiting',origin='received',selection=null,selectionState='ready';
// Standalone ledger is per article; the unified workspace retains attempted
// requests until teardown so mode changes cannot retry uncertain deliveries.
let sender=sharedSender||new ArticleSender();
let bodyDrag=null,parts=[],partIndex=0,batch=null;
const t=key=>messages[language][key];
function status(key){statusKey=key;$('status').textContent=key?t(key):'';}
function translate(){
 document.documentElement.lang=language==='zh-Hant'?'zh-Hant-TW':'en';document.title=t('brand');
 for(const id of ['brand','new','fullscreen','inline','close','entry-title','entry-help','title-label','url-label','text-label','format-label','entry-note','read','source-open','end','reading-hint','selection-title','selection-note','ask-translate','ask-explain','selection-cancel','media-note'])$(id).textContent=t(id);
 for(const id of ['smaller','larger','theme'])$(id).setAttribute('aria-label',t(id));
 for(const option of $('theme').options)option.textContent=t(option.value);
 $('input-format').options[0].textContent=t('plain');$('input-format').options[1].textContent=t('markdown');
 for(const button of document.querySelectorAll('.copy-code'))button.textContent=t('copy');
 if(article)$('scope').textContent=article.scope||t(origin);
 status(statusKey);selectionControls();
}
function hostControls(context=hostReady?app.getHostContext():null){
 for(const mode of ['inline','fullscreen'])$(mode).hidden=!context?.availableDisplayModes?.includes(mode)||context.displayMode===mode;
 $('source-open').hidden=!article||!hostReady||!app.getHostCapabilities()?.openLinks;
 if($('theme').value==='auto')document.documentElement.dataset.theme=['dark','light'].includes(context?.theme)?context.theme:'auto';
 selectionControls();
}
function cancelSelection(){batch?.cancel();batch=null;parts=[];partIndex=0;bodyDrag=null;selection=null;selectionState='ready';$('selection-preview').value='';$('selection-panel').hidden=true;window.getSelection()?.removeAllRanges();}
function clear(){
 article=null;sender=sharedSender||new ArticleSender();cancelSelection();for(const id of ['title','source','scope','body'])$(id).textContent='';
 for(const id of ['input-title','input-url','input-text'])$(id).value='';
 $('viewport').hidden=true;$('entry').hidden=false;hostControls();status('waiting');
}
function addCodeControls(){
 for(const pre of $('body').querySelectorAll('pre')){
  const code=pre.querySelector('code');if(!code)continue;
  const wrap=document.createElement('section');wrap.className='code-block';pre.before(wrap);wrap.append(pre);
  const bar=document.createElement('div');bar.className='code-tools';bar.dataset.copyUi='';
  const label=document.createElement('span');label.textContent=code.dataset.language||'code';
  const button=document.createElement('button');button.type='button';button.className='cp-btn cp-btn--quiet copy-code';button.textContent=t('copy');bar.append(label,button);wrap.prepend(bar);
  button.addEventListener('click',async()=>{
   try{if(!navigator.clipboard?.writeText)throw Error('UNAVAILABLE');await navigator.clipboard.writeText(code.textContent);status('copied');}
   catch{let field=wrap.querySelector('textarea');if(!field){field=document.createElement('textarea');field.className='cp-input copy-fallback';field.dataset.copyUi='';field.readOnly=true;field.setAttribute('aria-label',t('copy'));field.value=code.textContent;wrap.append(field);}field.focus();field.select();status('copyFallback');}
  });
 }
}
function show(value,from='received'){
 if(!validateArticle(value)){clear();status('invalid');return;}
 cancelSelection();sender=sharedSender||new ArticleSender();article={...value};origin=from;
 $('title').textContent=article.title;$('source').textContent=article.url;$('scope').textContent=article.scope||t(origin);
 try{renderArticle($('body'),article);addCodeControls();}catch{clear();status('invalid');return;}
 $('media-note').hidden=!$('body').querySelector('.image-placeholder');
 for(const id of ['input-title','input-url','input-text'])$(id).value='';
 $('entry').hidden=true;$('viewport').hidden=false;$('viewport').scrollTop=0;status('');hostControls();
}
function selectionControls(){
 if(!selection)return;
 const available=hostReady&&canSendArticle(app),error=selection.error;
 $('selection-preview').value=parts[partIndex]?.text||'';
 $('part-preview-label').textContent=language==='en'?`Preview part ${partIndex+1} / ${parts.length} · ${selection.text?.length||0} characters selected`:`預覽第 ${partIndex+1} / ${parts.length} 段 · 共選取 ${selection.text?.length||0} 字元`;
 const accepted=batch?.accepted||0;
 $('part-progress').textContent=language==='en'?`Accepted ${accepted} / ${parts.length}. Each part requires a click; answers appear in chat.`:`已接受 ${accepted} / ${parts.length} 段。每段需點擊送出；回答請看 ChatGPT 對話。`;
 $('part-prev').textContent=language==='en'?'Previous part':'上一段';$('part-next').textContent=language==='en'?'Next part':'下一段';
 $('part-prev').disabled=partIndex===0;$('part-next').disabled=partIndex>=parts.length-1;
 $('batch-stop').textContent=language==='en'?'Stop sending parts':'停止分段傳送';
 $('batch-stop').disabled=!batch||['sent','cancelled','rejected','uncertain'].includes(batch.status);
 $('part-note').textContent=parts[partIndex]?.continuation?(language==='en'?'This part may continue a paragraph, code block or formula; no text was omitted.':'本段可能接續段落、程式碼或公式；原文未省略。'):'';
 $('selection-status').textContent=t(error||(!available?'unsupported':batch?.status||selectionState));
 for(const [id,action] of [['ask-translate','translate'],['ask-explain','explain']]){
  const candidate=!error?((batch?.action===action?batch:null)||new ArticleBatch(article,selection,action,sender)):null;
  const next=candidate?.accepted||0;
  $(id).textContent=t(id)+(parts.length>1?(language==='en'?` · Send part ${Math.min(next+1,parts.length)} / ${parts.length}`:` · 送出第 ${Math.min(next+1,parts.length)} / ${parts.length} 段`):'');
  $(id).disabled=!!(error||!available||sender.busy||(batch&&batch.action!==action&&batch.status!=='sent')||!['ready','unsupported'].includes(candidate?.status)||partIndex!==next);
 }
}
function captureSelection(){
 if(!article)return;
 const current=window.getSelection();
 // Clicking or keyboard-focusing the review tray keeps the reviewed selection snapshot.
 if(!bodyDrag&&$('selection-panel').contains(document.activeElement))return;
 const next=readArticleSelection($('body'),current);
 // A native drag may briefly cross the review tray. Do not destroy the range
 // (or resize the reading area) before the gesture has finished.
 if(!next){if(!bodyDrag&&selection)cancelSelection();return;}
 if(bodyDrag)bodyDrag.range={anchor:current.anchorNode,anchorOffset:current.anchorOffset,focus:current.focusNode,focusOffset:current.focusOffset};
 if(selection&&selection.text===next.text&&selection.scope===next.scope&&selection.error===next.error)return;
 batch?.cancel();batch=null;selection=next;selectionState='ready';parts=next.error?[]:planArticleSelection(next.text);partIndex=0;
 $('selection-range').textContent=next.scope||'';$('selection-panel').hidden=false;selectionControls();
}
async function ask(action){
 if(!article||!selection||selection.error||sender.busy)return;
 if(batch&&batch.action!==action){if(batch.status!=='sent')return;batch=null;}
 batch||=new ArticleBatch(article,selection,action,sender);
 if(partIndex!==batch.accepted)return;
 const current=batch,saved=selection,documentAtSend=article;
 const pending=current.sendNext(app);selectionControls();
 await pending;
 if(article===documentAtSend&&selection===saved&&batch===current)partIndex=Math.min(current.accepted,parts.length-1);
 if(article&&selection)selectionControls();
}
$('part-prev').addEventListener('click',()=>{partIndex=Math.max(0,partIndex-1);selectionControls();});
$('part-next').addEventListener('click',()=>{partIndex=Math.min(parts.length-1,partIndex+1);selectionControls();});
$('batch-stop').addEventListener('click',()=>{batch?.cancel();selectionControls();});
$('read').addEventListener('click',()=>show({title:$('input-title').value,url:$('input-url').value,text:$('input-text').value,format:$('input-format').value},'pasted'));
$('new').addEventListener('click',()=>{clear();$('input-title').focus();});
$('close').addEventListener('click',()=>{clear();$('input-title').focus();});
$('language').addEventListener('change',()=>{language=$('language').value;translate();});
$('theme').addEventListener('change',()=>{document.documentElement.dataset.theme=$('theme').value;hostControls();});
function resize(delta){fontSize=Math.max(16,Math.min(32,fontSize+delta));document.documentElement.style.setProperty('--size',`${fontSize}px`);$('smaller').disabled=fontSize===16;$('larger').disabled=fontSize===32;}
$('smaller').addEventListener('click',()=>resize(-2));$('larger').addEventListener('click',()=>resize(2));
$('source-open').addEventListener('click',async()=>{try{if(article&&hostReady)await app.openLink({url:article.url});}catch{status('failed');}});
for(const mode of ['inline','fullscreen'])$(mode).addEventListener('click',async()=>{try{const result=await app.requestDisplayMode({mode});hostControls({...app.getHostContext(),displayMode:result.mode});}catch{status('failed');}});
document.addEventListener('pointerdown',event=>{
 if(event.button!==0||event.isPrimary===false)return;
 bodyDrag=article&&$('body').contains(event.target)?{id:event.pointerId,range:null}:null;
},true);
document.addEventListener('pointerup',event=>{
 if(!bodyDrag||bodyDrag.id!==event.pointerId)return;
 captureSelection();
 const saved=bodyDrag.range;
 bodyDrag=null;
 const target=document.elementFromPoint?.(event.clientX,event.clientY)||event.target;
 if($('selection-panel').contains(target)&&saved){
  // Restore only a range captured inside this gesture's article, never tray text.
  window.getSelection()?.setBaseAndExtent(saved.anchor,saved.anchorOffset,saved.focus,saved.focusOffset);
 }else if(!readArticleSelection($('body'),window.getSelection()))cancelSelection();
 captureSelection();
},true);
document.addEventListener('pointercancel',event=>{if(bodyDrag?.id===event.pointerId)cancelSelection();},true);
window.addEventListener('blur',()=>{if(bodyDrag)cancelSelection();});
document.addEventListener('selectionchange',captureSelection);
$('selection-cancel').addEventListener('click',()=>{cancelSelection();$('viewport').focus();});
document.addEventListener('keydown',event=>{if(event.key==='Escape')cancelSelection();});
for(const [id,action] of [['ask-translate','translate'],['ask-explain','explain']])$(id).addEventListener('click',()=>ask(action));
if(!managed&&globalThis.window.parent!==globalThis.window&&!document.documentElement.hasAttribute('data-local')){
 app=new App({name:'Jingdu Article Reader',version:'0.4.0'},{availableDisplayModes:['inline','fullscreen']},{autoResize:false});
 app.ontoolresult=result=>{if(result.isError){clear();status('invalid');}else if(result.structuredContent?.articleWorkspace===true)clear();else show(result.structuredContent?.article);};
 app.ontoolcancelled=()=>clear();app.onhostcontextchanged=()=>hostControls();app.onteardown=async()=>{clear();return {};};
 app.connect(undefined,{timeout:5000}).then(()=>{hostReady=true;hostControls();}).catch(()=>{if(!article)status('unavailable');});
}
translate();document.documentElement.dataset.readerReady='true';

return {hostChanged(){if(!scope.active)return;hostReady=!!app;hostControls();},hasContent:()=>!!article||sender.busy||['input-title','input-url','input-text'].some(id=>$(id).value.length),dispose(){if(!scope.active)return;clear();scope.dispose();}};
}
if(!globalThis.document.documentElement.hasAttribute('data-workspace')) mountArticleReader();
