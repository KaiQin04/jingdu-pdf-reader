import {App} from '@modelcontextprotocol/ext-apps';
import {mountPdfReader} from './reader.mjs';
import {mountArticleReader} from './article.mjs';
import {ArticleSender} from './article-chat.mjs';
import pdfTemplate from './reader.html';
import articleTemplate from './article.html';
const $=id=>document.getElementById(id),container=$('workspace-view');
let view=null,mode=null,pending=null,closed=false,app=null,ready=false;
class WorkspaceSender extends ArticleSender {
 async send(...args){try{return await super.send(...args);}finally{if(closed)this.attempts.clear();else if(ready)view?.hostChanged();}}
}
const welcome=container.firstElementChild.cloneNode(true),sender=new WorkspaceSender(),pdfPreferences={};
// Build-time templates only. No article, filename or host input is parsed as HTML.
const body=template=>template.match(/<body[^>]*>([\s\S]*?)<\/body>/i)[1].replace(/<script\b[\s\S]*?<\/script>/gi,'');
function cancel(){pending=null;container.inert=false;$('switch-confirmation').hidden=true;$('choose-'+(mode||'article')).focus();}
function activate(next){
 if(closed||next===mode)return;
 pending=null;container.inert=false;$('switch-confirmation').hidden=true;view?.dispose();view=null;mode=next;container.replaceChildren();
 $('mode-style').textContent=next==='pdf'?WORKSPACE_PDF_CSS:next==='article'?WORKSPACE_ARTICLE_CSS:'';
 document.title='靜讀';document.documentElement.style.removeProperty('--size');
 if(next){
  const root=document.createElement('section');root.innerHTML=body(next==='pdf'?pdfTemplate:articleTemplate);container.append(root);
  view=next==='pdf'?mountPdfReader({root,host:app,managed:true,preferences:pdfPreferences}):mountArticleReader({root,host:app,managed:true,sharedSender:sender});
  if(ready)view.hostChanged();
 }else container.append(welcome.cloneNode(true));
 for(const name of ['pdf','article'])$('choose-'+name).setAttribute('aria-pressed',String(name===next));
 $('workspace-status').textContent='';
}
function choose(next){
 if(closed||next===mode)return;
 if(view?.hasContent()){pending=next;container.inert=true;$('switch-confirmation').hidden=false;$('switch-cancel').focus();return;}
 activate(next);
}
for(const name of ['pdf','article'])$('choose-'+name).addEventListener('click',()=>choose(name));
$('workspace-close').addEventListener('click',()=>choose(null));
$('switch-cancel').addEventListener('click',cancel);
$('switch-confirm').addEventListener('click',()=>{if(!$('switch-confirmation').hidden)activate(pending);});
document.addEventListener('keydown',e=>{
 if($('switch-confirmation').hidden)return;
 if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel();}
 if(e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation();(document.activeElement===$('switch-cancel')?$('switch-confirm'):$('switch-cancel')).focus();}
},true);
function teardown(){if(closed)return;closed=true;pending=null;view?.dispose();view=null;sender.attempts.clear();container.replaceChildren();$('switch-confirmation').hidden=true;}
window.addEventListener('pagehide',teardown);
if(window.parent!==window&&!document.documentElement.hasAttribute('data-local')){
 app=new App({name:'Jingdu',version:'0.4.0'},{availableDisplayModes:['inline','fullscreen']},{autoResize:false});
 // This zero-input tool has no article payload. Imported articles retain their
 // own resource and contract; a late opener result must not reset current work.
 app.ontoolresult=result=>{if(!closed&&result.isError)$('workspace-status').textContent='無法開啟內容。';};
 app.ontoolcancelled=()=>{if(!closed)choose(null);};
 app.onhostcontextchanged=()=>{if(!closed&&ready)view?.hostChanged();};
 app.onteardown=async()=>{teardown();return {};};
 app.connect(undefined,{timeout:5000}).then(()=>{if(closed)return;ready=true;view?.hostChanged();}).catch(()=>{if(!closed)$('workspace-status').textContent='尚未連接 ChatGPT；仍可在此閱讀。';});
}
document.documentElement.dataset.readerReady='true';
