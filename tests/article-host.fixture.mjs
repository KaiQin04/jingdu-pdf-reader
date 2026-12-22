import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
const rpc=async(method,params)=>{
 const response=await fetch('/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
 const body=await response.json();if(body.error)throw Error(JSON.stringify(body.error));return body.result;
};
window.openArticle=async article=>{
 const result=await rpc('tools/call',{name:'open_article_reader',arguments:article});
 const tools=await rpc('tools/list',{});const tool=tools.tools.find(t=>t.name==='open_article_reader');
 const resource=await rpc('resources/read',{uri:tool._meta.ui.resourceUri});
 const frame=document.createElement('iframe');frame.id='app';frame.setAttribute('sandbox','allow-scripts');frame.style=`width:100%;height:${document.getElementById('container')?'100%':'100vh'};border:0`;(document.getElementById('container')||document.body).replaceChildren(frame);
 const mode=document.getElementById('reply')?.value||'success';
 const bridge=new AppBridge(null,{name:'Synthetic test host',version:'1'},{openLinks:{},...(mode==='unsupported'?{}:{message:{text:{}}})},{hostContext:{theme:'light',displayMode:'inline',availableDisplayModes:['inline','fullscreen']}});
 window.bridge=bridge;window.sourceLinks=[];window.sent=[];
 bridge.onopenlink=async({url})=>{window.sourceLinks.push(url);return {};};
 bridge.onmessage=async params=>{window.sent.push(params);const log=document.getElementById('log');if(log)log.textContent=`合成宿主收到 ${window.sent.length} 則訊息。\n`+params.content[0].text;if(mode==='timeout')return new Promise(()=>{});return mode==='reject'?{isError:true}:{};};
 bridge.onrequestdisplaymode=async({mode})=>{bridge.setHostContext({theme:'light',displayMode:mode,availableDisplayModes:['inline','fullscreen']});return {mode};};
 bridge.oninitialized=async()=>{await bridge.sendToolInput({arguments:article});await bridge.sendToolResult(result);};
 await bridge.connect(new PostMessageTransport(frame.contentWindow,frame.contentWindow));
 frame.srcdoc=resource.contents[0].text;
};
const demo={title:'讓評估回到可驗證的證據',url:'https://example.com/synthetic-evaluation',scope:'合成驗收文章 · 非 O’Reilly 原文',format:'markdown',text:[
'閱讀模型輸出時，保留原始文字與實驗條件，才能比較每一次改動。這份合成文章用來檢查排版、選取與 ChatGPT 分享。',
'## 把結果放在相同尺度',
'我們用 $e_i = y_i - \\hat{y}_i$ 記錄每一筆誤差，並保持輸入與程式碼不變。',
'$$\n\\operatorname{MSE} = \\frac{1}{n}\\sum_{i=1}^{n}(y_i-\\hat{y}_i)^2\n$$',
'```python\ndef mean_squared_error(actual, predicted):\n    errors = [(a - p) ** 2 for a, p in zip(actual, predicted)]\n    return sum(errors) / len(errors)\n```',
'| 方法 | 樣本數 | 誤差 |\n| --- | --- | --- |\n| 基準 | 120 | 0.18 |\n| 修訂 | 120 | 0.12 |',
'表中數值皆為合成示意，不是模型成效聲明。',
'## 留下可以回頭核對的線索',
'- 保留資料範圍與來源。\n- 程式碼以原始縮排顯示。\n- 選取這些段落，請 ChatGPT 翻譯或解釋。',
'Good evaluation makes uncertainty visible. A readable report keeps the evidence close to the claim.',
'> 閱讀可以慢一點，證據必須清楚。',
'![示意圖位置](https://example.com/synthetic-chart.png)',
'未支援的公式原樣保留：$\\unknownMacro{x}$。',
'最後一段：這裡是合成驗收文章的結尾。'
].join('\n\n')};
if(document.getElementById('rich')){
 document.getElementById('rich').onclick=()=>window.openArticle(demo);
 document.getElementById('plain').onclick=()=>window.openArticle({...demo,format:'text',text:'純文字相容模式。\n\n# 保留原始標記\n<script>不會執行</script>\n\n最後一行。'});
 document.getElementById('phone').onclick=()=>{document.getElementById('container').style.width='390px';document.getElementById('container').style.maxWidth='100%';document.getElementById('container').style.height='844px';};
 document.getElementById('desktop').onclick=()=>{document.getElementById('container').style.width='100%';document.getElementById('container').style.height='900px';};
 document.getElementById('pdf').onclick=()=>{const frame=document.createElement('iframe');frame.id='app';frame.setAttribute('sandbox','allow-scripts');frame.src='/reader';document.getElementById('container').replaceChildren(frame);};
 await window.openArticle(demo);
}
