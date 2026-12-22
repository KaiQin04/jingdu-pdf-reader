import test from 'node:test';
import assert from 'node:assert/strict';
import * as chat from '../src/article-chat.mjs';
const article={title:'Synthetic',url:'https://example.com',scope:'Synthetic scope'};
const host=send=>({getHostCapabilities:()=>({message:{text:{}}}),sendMessage:send});
test('long selection plans preserve every UTF-16 unit and Unicode in order',()=>{
 for(const text of ['a'.repeat(12000),'a'.repeat(12001),'文'.repeat(50000),'文'.repeat(100000),'a'.repeat(11999)+'🙂'+'b'.repeat(12000),('paragraph\n\n').repeat(10000)]){
  const parts=chat.planArticleSelection(text);assert.equal(parts.map(p=>p.text).join(''),text);
  let offset=0;for(const p of parts){assert.equal(p.start,offset);offset=p.end;assert.equal(p.text,text.slice(p.start,p.end));assert.ok(p.text.length<=12000);assert.ok(p.text.isWellFormed());}
 }
});
test('a rejection after one accepted part preserves progress and never sends the tail',async()=>{
 let calls=0;const app=host(async()=>({isError:++calls===2}));
 const batch=new chat.ArticleBatch(article,{text:'z'.repeat(50000)},'translate',new chat.ArticleSender());
 assert.equal(await batch.sendNext(app),'ready');assert.equal(batch.accepted,1);
 assert.equal(await batch.sendNext(app),'rejected');assert.equal(batch.accepted,1);
 await batch.sendNext(app);assert.equal(calls,2);
});
test('code and display math stay together when they fit; huge blocks are labelled continuations',()=>{
 for(const block of ['```python\nx=1\n\n'+ 'x'.repeat(500)+'\n```\n\n','$$\nx^2\n\n'+'y'.repeat(500)+'\n$$\n\n']){
  const text='a'.repeat(11900)+'\n\n'+block+'z'.repeat(3000),parts=chat.planArticleSelection(text);
  assert.ok(parts.some(p=>p.text.includes(block)));assert.equal(parts.map(p=>p.text).join(''),text);
 }
 const parts=chat.planArticleSelection('```\n'+'x'.repeat(25000)+'\n```');assert.ok(parts.some(p=>p.continuation));
});
test('batch requires one explicit send per part, reports acceptance and never duplicates',async()=>{
 const sent=[],batch=new chat.ArticleBatch(article,{text:'文'.repeat(50000),scope:'Selected text'},'translate',new chat.ArticleSender());
 const app=host(async p=>{sent.push(JSON.parse(p.content[0].text.split('\n').at(-1)));return {};});
 assert.equal(sent.length,0);
 while(batch.status!=='sent'){await batch.sendNext(app);assert.equal(sent.length,batch.accepted);}
 await batch.sendNext(app);assert.equal(sent.length,batch.parts.length);assert.equal(sent.map(p=>p.text).join(''),'文'.repeat(50000));
 sent.forEach((p,i)=>{assert.equal(p.part.index,i+1);assert.equal(p.part.total,sent.length);assert.equal(p.url,article.url);});
});
test('double click, cancellation and late acceptance cannot start another part',async()=>{
 let resolve,calls=0;const batch=new chat.ArticleBatch(article,{text:'x'.repeat(24001)},'explain',new chat.ArticleSender());
 const app=host(()=>{calls++;return new Promise(r=>resolve=r);});const pending=batch.sendNext(app);assert.equal(await batch.sendNext(app),'busy');batch.cancel();resolve({});await pending;
 assert.equal(batch.status,'cancelled');await batch.sendNext(app);assert.equal(calls,1);
});
for(const failure of ['rejected','uncertain'])test(`batch stops on ${failure}, including re-opening the same selection`,async()=>{
 const sender=new chat.ArticleSender();let calls=0;
 const app=host(async()=>{calls++;if(failure==='uncertain')throw Error('disconnect');return {isError:true};});
 const selection={text:'x'.repeat(50000)};const batch=new chat.ArticleBatch(article,selection,'translate',sender);
 assert.equal(await batch.sendNext(app),failure);await batch.sendNext(app);assert.equal(calls,1);
 const again=new chat.ArticleBatch(article,selection,'translate',sender);await again.sendNext(app);assert.equal(calls,1);
});
test('batch timeout stops, and cancelling before send transmits nothing',async()=>{
 let calls=0;const app=host(()=>{calls++;return new Promise(()=>{});});
 const batch=new chat.ArticleBatch(article,{text:'x'.repeat(13000)},'translate',new chat.ArticleSender());
 assert.equal(await batch.sendNext(app,{timeoutMs:5}),'uncertain');await batch.sendNext(app);assert.equal(calls,1);
 const cancelled=new chat.ArticleBatch(article,{text:'another'},'translate',new chat.ArticleSender());cancelled.cancel();await cancelled.sendNext(app);assert.equal(calls,1);
});
