import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const origin='https://reader.synthetic.example';
async function call(method,params={}){
 const r=await worker.fetch(new Request(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),{PDF_READER_SITE_ORIGIN:origin});
 assert.equal(r.status,200);return (await r.json()).result;
}
test('one empty-input menu entry opens a workspace offering both PDF and article',async()=>{
 const list=(await call('tools/list')).tools,entries=list.filter(t=>t._meta?.['openai/ui']?.entrypoints?.length);
 assert.equal(entries.length,1,'The menu must not expose separate PDF/article entries');
 const entry=entries[0];assert.equal(entry.title,'靜讀');assert.deepEqual(entry.inputSchema.properties,{});
 assert.deepEqual(entry._meta['openai/ui'].entrypoints,[{type:'global'},{type:'thread'}]);
 const result=await call('tools/call',{name:entry.name,arguments:{}});assert.equal(result.isError,undefined);
 const resource=(await call('resources/read',{uri:entry._meta.ui.resourceUri})).contents[0];
 assert.match(resource.text,/開啟 PDF/);assert.match(resource.text,/貼上文章/);
 assert.deepEqual(resource._meta.ui.csp.connectDomains,[]);assert.deepEqual(resource._meta.ui.csp.frameDomains,[]);
 const pdf=await call('tools/call',{name:'open_pdf_reader',arguments:{}});assert.equal(pdf.isError,undefined);
 const article={title:'Synthetic',url:'https://example.com',text:'Exact original.'};
 assert.deepEqual((await call('tools/call',{name:'open_article_reader',arguments:article})).structuredContent.article,article);
});
