// Synthetic host acceptance: real Worker tools/resource -> SDK AppBridge -> sandboxed UI.
// This is not a live ChatGPT/Chrome-extension acceptance test.
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import worker from '../dist/server/index.js';
const origin='https://synthetic.example';
const bundle=await build({entryPoints:['tests/article-host.fixture.mjs'],bundle:true,write:false,format:'esm',platform:'browser'});
const server=http.createServer(async(req,res)=>{
 try{
  if(req.url==='/host'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><body style="margin:0"><script type="module" src="/host.js"></script>');return;}
  if(req.url==='/host.js'){res.setHeader('Content-Type','application/javascript');res.end(bundle.outputFiles[0].contents);return;}
  const result=await worker.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:req,duplex:'half'})}),{PDF_READER_SITE_ORIGIN:origin});
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Test server error');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 const target=process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'};
 browser=await chromium.launch({...target,headless:true});
 const page=await browser.newPage({viewport:{width:1100,height:850}}),errors=[],external=[];
 page.on('pageerror',error=>errors.push(error.message));page.on('request',req=>{if(!req.url().startsWith('http://127.0.0.1')&&!req.url().startsWith('data:')&&!req.url().startsWith('blob:'))external.push(req.url());});
 const base=`http://127.0.0.1:${server.address().port}`;
 await page.goto(base+'/host');await page.waitForFunction(()=>typeof window.openArticle==='function');
 const article={title:'讓閱讀回到文字本身',url:'https://example.com/reading',text:'這是一篇用來測試靜讀的示範文章。\n\n當介面退到一旁，文字便有了自己的節奏。段落之間留一點空間，讀者可以慢慢看，也可以停下來思考。\n\nGood reading needs space, clear typography, and a quiet surface.\n\n這裡保留原本的段落與換行。',scope:'測試文章'};
 await page.evaluate(a=>window.openArticle(a),article);
 let frame=page.frameLocator('#app');await frame.locator('#title').filter({hasText:article.title}).waitFor();
 assert.equal(await frame.locator('#body').textContent(),article.text);
 await frame.locator('#source-open').click();assert.deepEqual(await page.evaluate(()=>window.sourceLinks),[article.url]);
 await frame.locator('#larger').click();assert.equal(await frame.locator('#body').evaluate(el=>getComputedStyle(el).fontSize),'20px');
 await frame.locator('#theme').selectOption('dark');assert.equal(await frame.locator('html').getAttribute('data-theme'),'dark');
 await frame.locator('#language').selectOption('en');assert.equal(await frame.locator('#title').textContent(),article.title);assert.equal(await frame.locator('#body').textContent(),article.text);
 await frame.locator('#fullscreen').click();await frame.locator('#inline').waitFor({state:'visible'});
 await frame.locator('#theme').selectOption('light');await frame.locator('#language').selectOption('zh-Hant');
 await mkdir('evidence',{recursive:true});await page.screenshot({path:'evidence/article-desktop.png'});
 await page.setViewportSize({width:390,height:844});await frame.locator('#viewport').evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await page.screenshot({path:'evidence/article-mobile.png'});
 assert.equal(await frame.locator('#viewport').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 const long={...article,text:'中英 Long text。\n\n'.repeat(6000)+'<script>window.PWNED=1</script>\n<img src="https://example.com/leak" onerror="alert(1)">\n終點'};
 assert.ok(long.text.length<=100000);await page.evaluate(a=>window.openArticle(a),long);frame=page.frameLocator('#app');
 await frame.locator('#body').filter({hasText:'終點'}).waitFor();assert.equal(await frame.locator('#body').textContent(),long.text);assert.equal(await frame.locator('#body script,#body img').count(),0);
 await frame.locator('#viewport').evaluate(el=>el.scrollTop=el.scrollHeight);assert.ok(await frame.locator('#viewport').evaluate(el=>el.scrollTop>1000));
 // Host lifecycle clears old text; malformed results never leave the old article showing.
 await page.evaluate(()=>window.bridge.sendToolResult({content:[],structuredContent:{article:{title:'invalid'}}}));await frame.locator('#entry').waitFor({state:'visible'});assert.equal(await frame.locator('#body').textContent(),'');
 await page.goto(base+'/article');await page.locator('#input-title').fill(article.title);await page.locator('#input-url').fill(article.url);await page.locator('#input-text').fill(article.text);await page.locator('#read').click();assert.equal(await page.locator('#body').textContent(),article.text);
 await page.locator('#close').click();assert.equal(await page.locator('#body').textContent(),'');assert.equal(await page.locator('#input-text').inputValue(),'');
 // Open an actual PDF in the unchanged standalone reader.
 await page.goto(base+'/');const pdf=page.frameLocator('iframe');await pdf.locator('#file').setInputFiles('tests/fixtures/normal.pdf');await pdf.locator('#canvas').waitFor({state:'visible'});await page.waitForTimeout(500);assert.ok(await pdf.locator('#canvas').evaluate(el=>el.width>0&&el.height>0));
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS: MCP -> SDK AppBridge -> article UI, Unicode/long text, safe literal HTML, source action, fullscreen, language/theme/type, mobile layout, paste/clear, PDF canvas; no outbound requests or browser errors.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
