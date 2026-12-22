// Local CUA acceptance fixture. Synthetic content only; never part of the production bundle.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import worker from '../dist/server/index.js';
const origin='https://synthetic.example';
const bundle=await build({entryPoints:['tests/article-host.fixture.mjs'],bundle:true,write:false,format:'esm',platform:'browser'});
const html=await readFile('tests/article-preview.html','utf8');
http.createServer(async(req,res)=>{
 try{
  if(req.url==='/host'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  if(req.url==='/host.js'){res.setHeader('Content-Type','application/javascript');res.end(bundle.outputFiles[0].contents);return;}
  const result=await worker.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:req,duplex:'half'})}),{PDF_READER_SITE_ORIGIN:origin});
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Test server error');}
}).listen(4175,'127.0.0.1',()=>console.log('Local synthetic acceptance: http://127.0.0.1:4175/host'));
