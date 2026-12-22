# 開發與技術說明

[English README](../README.md) · [繁體中文說明](../README.zh-Hant.md)

## 本機開發

需要 Node.js 24 或更新版本。在專案根目錄依鎖檔全新安裝依賴；`.npmrc` 預設停用安裝腳本，不需要將它關閉：

```sh
npm ci
npm run build
npm test
npm run validate
node scripts/update-checksums.mjs
npm run check:package
npm run dev
```

測試會匯入 `dist/server/index.js`，因此全新安裝後須先建置。`check:package` 使用前一步產生的本機 `SHA256SUMS.json`；這份清單涵蓋本次來源與建置產物，不提交至 Git，也不是原始附件的 checksum。

本機預覽預設監聽 4173 埠，可用 `PORT` 修改；預覽 adapter 不包含在正式 Worker bundle。`npm run build` 產生自含 PDF.js、字型與 CMap 的閱讀頁及 Cloudflare Worker ESM。不要把依賴套件或字型的授權移除。本倉庫不含自動部署 workflow，公開原始碼不會更新現有網站。

## MCP

在自己的 HTTPS 網域使用 `/mcp`，例如 `https://reader.example/mcp`。

工具 `open_pdf_reader` 的參數固定為 `{}`，只開啟空白閱讀介面；不接受 PDF、檔名、URL 或文件內容，也不產生摘要。程式支援 MCP `2026-07-28`，自動化測試另涵蓋 `2025-11-25` 舊版初始化流程；這不是所有宿主的相容性保證；本服務尚未送 ChatGPT 目錄審查，也沒有官方認證。

**已知平台限制（前次交付記錄，2026-10-31）：**匿名驗證客戶端的 MCP POST 曾遭 Cloudflare Error 1010 封鎖，公眾端對端 MCP 連線尚未確認。網站閱讀入口可開啟，不代表 MCP 已可供所有客戶端連線。不要更換識別或路由繞過平台封鎖。

## 側邊入口與釘選

整合版僅由 `open_article_workspace({})`（title「靜讀」）宣告 `global` 與 `thread`；`open_pdf_reader` 保留原有名稱、工具契約、圖標及資源，移除選單 entrypoints。[官方入口文件](https://developers.openai.com/plugins/build/extensions#sidebar-apps)分別將它們定義為全域側邊入口與對話側邊入口；[自訂 MCP 說明](https://developers.openai.com/api/docs/guides/custom-mcp-server#how-to-use)要求先完成安裝與接入，且受宿主及 workspace 權限限制。

這能確認程式已提供入口 metadata，不能證明每個帳號一定自動釘選或顯示相同位置。下載 GitHub 原始碼不會自動安裝 plugin。尚未以另一個帳號完成實測，也未變更既有使用者的釘選、權限或 plugin 設定。

介面文字可在英文與繁中切換，預設英文；切換只更新已標記的介面文字，不重新開啟 PDF、不翻譯文件內容／檔名／引文／使用者註記，也不保存語言偏好。JSON 格式與文件指紋不變。Markdown 匯出可依介面語言選擇標題文字。

## 部署與資料邊界

正式 Worker 需要非秘密環境設定 `PDF_READER_SITE_ORIGIN`，值為服務自己的完整 HTTPS origin。僅提供 `/`、`/reader`、`/privacy`、`/help`、`/licenses` 、`/article` 及 POST `/mcp`；不設檔案儲存或使用者資料庫。預覽 adapter 的 origin 是開發設定，部署其他網域時須與實際服務設定一致。

使用自訂網域時，`PDF_READER_SITE_ORIGIN` 保留原平台的 HTTPS origin，以維持既有 MCP 接入；選用設定 `PDF_READER_PUBLIC_ORIGIN` 可再指定一個完整 HTTPS origin。程式只接受這兩個明確設定的網址：未設定第二個網址時維持原行為，設定格式錯誤時拒絕服務。這是程式內的網址白名單，不放寬 CSP；自訂網域仍須完成 Sites 的 DNS 與 TLS 驗證。

閱讀器以 sandbox、雜湊腳本、blob Worker 及 `connect-src 'none'` 限制網路活動。PDF 與註記在記憶體處理；自動分享開啟時，開檔會透過宿主橋接傳送擷取的全文文字；另保留手動傳送與宿主下載。PDF 分享的資料不經本服務接收或儲存；文章工具則會接收傳入的文章資料並回傳給宿主，詳見下方文章模式。託管平台仍可能保存一般存取紀錄及安全 Cookie。

<a id="pdf-text-sharing"></a>

## PDF 文字分享

「開啟 PDF 時自動分享文字」預設開啟，設定與傳送對象在檔案選取前顯示，且以 `aria-describedby` 關聯到開檔控制。設定只保留於目前視窗，不使用持久儲存，新視窗恢復開啟。檔案解析完成且宿主宣告 `getHostCapabilities().message.text` 時，擷取整份文件文字後，以既有 SDK 的 `app.sendMessage`（`ui/message`）傳送一則使用者訊息；不把 PDF 或文字傳回本服務。獨立網站及不支援的宿主不會傳送，仍可手動複製。

每個 PDF 物件以 `WeakSet` 記錄一次自動嘗試，不儲存檔名清單或文件識別碼。重複初始化、theme／host-context 更新、捲動或縮放不會重送。取消、超量、拒收及無法確認送達都不自動重試；關閉再勾選設定也不會重試已嘗試的同一份開檔，須明確使用手動面板或重新開檔。關閉設定、換檔及關閉文件會取消尚未完成的擷取，舊操作的晚到結果不得覆寫新文件狀態；已交給宿主的訊息無法撤回。

自動分享資格在每次檔案開啟開始時擷取，關閉設定即失效，即使 PDF 仍在解析或宿主尚未完成連線也是如此。重新開啟設定只影響下一次開檔，不回溯傳送已選擇本機閱讀的文件。

「ChatGPT」面板保留選取文字、目前頁與全文的唯讀預覽，按「傳給 ChatGPT」才送出這份手動預覽。自動擷取與傳送時暫停手動分享控制，避免同時送出；閱讀與捲動不會中斷自動全文擷取。`open_pdf_reader` 仍只接收空物件，工具本身不接收文件、不產生摘要，並提醒模型應等實際文字訊息到達才宣稱已取得內容。

預覽包含固定說明、經控制字元清理的檔名與實體 PDF 頁碼。PDF、檔名及擷取文字都視為不可信參考資料；不插入 HTML。沒有可擷取文字的頁面會保留佔位標記及計數，完全沒有文字則拒絕產生預覽。不包含圖片、圖表、手寫或其他本機註記；文字擷取可能失去版面與閱讀順序，PDF 頁碼可能不同於印刷頁碼。

分享與本機閱讀的上限分開：預覽最多 200 頁、100,000 個 UTF-16 code units（包含固定說明、檔名與頁碼）、400,000 UTF-8 bytes，擷取限時 30 秒；選取文字沿用 4,000 字元上限。超量、取消或擷取失敗時不會傳送，也不截斷後冒充全文。宿主可能拒絕更小的訊息，需改傳目前頁或較短文字。

傳送期間禁止重複點擊，不自動重試；拒收或無法確認結果時保留預覽供複製。逾時不能證明未送達，應先檢查對話再重試。關閉或換檔會取消尚未完成的擷取並清除本機預覽，但不會撤回已送出的訊息。SDK／模擬宿主驗證與真正 ChatGPT 對話接收需分開記錄，不能只依橋接回覆宣稱模型已讀完全文。

`useWasm: false` 保持不變。PDF.js 6 的 CCITT／JBIG2 與 JPEG 2000 JavaScript fallback 由 `scripts/pdf-worker.mjs` 靜態打包，避免原本的動態 URL 載入在離線環境失敗後只留下文字層與白頁。建置會檢查上游載入程式形狀，變動時直接失敗，要求重新核對；未加入 `unsafe-eval` 或 `wasm-unsafe-eval`。CCITT 合成掃描已經像素回歸與瀏覽器驗證；其他編碼不因此視為完整相容性驗收。

MCP 的文章工具具有 1 MiB 請求上限（含 JSON 跳脫與 envelope）；其他方法維持 32 KiB 解析後上限，全域串流讀取上限為 1 MiB。另有巢狀深度 16、10 秒處理時限及每個 isolate 4 個同時請求上限。這些不是跨節點限流，也不是阻斷服務攻擊的保證。

## 大檔與縮放

500 MiB／5,000 頁是拒收上限，不是可流暢開啟的保證。大型或複雜文件仍可能耗用大量記憶體。顯示縮放目標為 25–600%；個別超大頁面的顯示尺寸另限寬 8,192／高 6,000 CSS px，實際可用倍率可能更低。畫布單軸上限 8,192 px；可見頁合計配置預算為 1,150 萬像素（從 1,200 萬預算預留 50 萬），最多 12 個可見／鄰頁。大倍率會降低點陣解析度，可能較模糊。

## 第三方授權

建置會保留依賴的授權全文並在網站 `/licenses` 提供：

- PDF.js：Apache-2.0；CMaps 另有 Adobe 的授權條件。
- PDFium／Foxit 標準字型：所附 PDFium Authors 三條款 BSD 文字。
- Liberation 字型：所附 GPL v2 及例外條款。散布字型時須保留原授權，不應將其改標成主程式的授權。
- 掃描影像解碼器：保留 PDFium／JBIG2／OpenJPEG 及 Mozilla wrapper 所附 BSD／Apache-2.0 原文。
- MCP 套件：以套件所附 LICENSE 為準，包含 Apache-2.0 遷移說明及仍適用 MIT 的既有貢獻；不是全部改為同一授權。
- Zod：MIT。
- 文章排版使用 markdown-it、KaTeX、highlight.js 與 DOMPurify，建置時保留各套件授權。

MCP 已打包的 `content-type` 程式碼另附完整 MIT 授權。各檔案、版本、建置路徑與字型散布注意事項見[第三方授權對照](third-party-licenses.md)。自有程式的授權不取代第三方條款；本次檢查不構成完整法律審查。


## 網頁文章閱讀模式（0.4.0）

新增 `open_article_reader({title, url, text, scope?, format?})`，保留原 `open_pdf_reader({})` 與 PDF UI。工具回傳 `structuredContent.article`，宿主透過 MCP Apps `ui/notifications/tool-result` 交給 `ui://jingdu-reader/v2/article.html`（v1 URI 保留為相容別名）。文章 UI 不從 URL 抓取資料，也不與 Chrome 外掛直接通訊。實際路徑是：使用者指定分頁 → ChatGPT 的分頁讀取工具取得內容 → ChatGPT 呼叫文章工具 → 宿主開啟靜讀文章 UI。

`title` 上限 500、`url` 2,048、`scope` 300 個 UTF-16 code units；`text` 上限 100,000 個 UTF-16 code units 與 400,000 UTF-8 bytes。輸入及 UI 均驗證；超過上限拒收，不回傳截斷的正文。更長的內容可用明確標記的分段分別開啟，每次工具呼叫是獨立閱讀頁。HTTP 請求上限 1 MiB 可容納上限內正文的 JSON 跳脫。宿主的工具呼叫／結果限制仍可能更小。

`format` 省略或為 `text` 時使用純文字；明確設為 `markdown` 時，使用 markdown-it（HTML 關閉）、有限語言的 highlight.js、KaTeX 與 DOMPurify 呈現標題、列表、表格、程式碼與公式。不下載圖片、執行原文程式碼或嵌入原網頁。`scope` 可標示已知選取範圍，未提供時顯示「擷取正文」。純文字正文及來源以 `textContent` 放入 DOM；Markdown 只將受控 renderer 的輸出經 DOMPurify 消毒後加入 DOM。圖片變成說明／來源文字，連結不自動導覽。來源只接受無帳密的 HTTP(S) URL，只有使用者點擊「開啟原文」才請支援的宿主開啟連結。UI 不發出網路請求，不使用持久儲存。工具不將文章寫入資料庫、檔案或應用程式日誌；每次回傳僅含該次呼叫內容。資料會經本服務，並可能保留於 ChatGPT 的對話與工具結果。

獨立入口 `/article` 支援貼上標題、來源網址與正文；在瀏覽器記憶體內閱讀，無須 MCP，也不把文字 POST 到服務。提供繁中／英文介面、16–32 px 字級、淺／深色、捲動閱讀；支援宿主可切換全螢幕。關閉文章或重新整理不保留內容。

### 驗證與接續部署

- `npm test`：PDF 回歸、文章雙版本 MCP round trip、Unicode 長文邊界、超量拒收、跨請求無殘留、CSP 與 URL 驗證。
- `npm run test:browser`：預設使用已安裝的 Google Chrome，亦可設定 `CHROME_BIN` 指向 Chromium 執行檔；用獨立 headless profile 與本機伺服器，從真實 Worker 呼叫工具及資源，再由 SDK AppBridge 送入 opaque sandbox iframe。驗證正文、長文尾端、HTML 當文字、字級、主題、語言、來源操作、全螢幕、手機排版及 PDF 畫布。這是模擬宿主，不是 ChatGPT Chrome 外掛端到端驗收。

### 冷瓷排版與選取分享

`src/cold-porcelain/` 的 tokens 與元件來自使用者 cold-porcelain skill；字型保留官方 fallback stack，不加入 Google Fonts 或 CDN。文章 HTML 由 starter 的語言、主題與元件規則整合；PDF 僅加相容外觀樣式，不改動文件內容、文字層幾何、搜尋、註記與分享流程。

Markdown 支援 fenced code（python/javascript/json/bash/sql；未知語言或超過 20,000 字元顯示完整原碼）、行內 `$...$`／`\(...\)`、獨立 `$$...$$`／`\[...\]`。公式每個上限 2,000 字元、每篇最多渲染 200 個，超限或解析失敗原樣保留。KaTeX 的 trust callback 一律拒絕並保留被拒公式，限制 maxExpand/maxSize；不共享文章間巨集。數學字型以 data URL 本機打包；兩層 CSP 不放寬外部連線。Markdown 本文仍使用原有 100,000 UTF-16／400,000 UTF-8 bytes 限額與 1 MiB HTTP ceiling。

選取僅限正文內的 Range。跨段保留段落分界；完整公式傳原始 LaTeX，從公式中途跨到其他文字的選取拒絕並提示重選。預覽及來源範圍先顯示，只有按翻譯／解釋才呼叫 capability-aware `sendMessage`。不使用 sampling、updateModelContext 或外部翻譯 API；sendMessage 確認不是翻譯答案，回答留在對話。選取完整保留，依段落／程式碼／公式邊界盡量分成每則最多 12,000 UTF-16 字元；超長區塊使用 Unicode 安全切點並標記接續。每次明確點擊僅送一段，預覽、切換及取消不傳送；同一已開啟文章中的相同選取與動作僅嘗試一次。逾時／斷線標為不確定，不重新送出。獨立文章關閉／換文清除本機 ledger；整合工作區保留已嘗試請求到 workspace teardown，避免跨模式重送。晚到結果不覆蓋新視圖。

合成 DOM 測試：`tests/article-rich.test.mjs` 使用 jsdom 與實際 UI bundle，mock 只有宿主 App。涵蓋安全、公式、長文、選取、分享拒絕與競態。實際 sandbox UI 的本機預覽：先 `npm run build`，再 `node tests/article-preview.mjs`，用瀏覽器開啟 `http://127.0.0.1:4175/host`。其宿主、內容與訊息都為合成資料，不表示正式 ChatGPT 已通過。


## 空入口與長選取修復

`open_article_workspace({})` 宣告 global/thread entrypoints，回傳 `{articleWorkspace:true}`；整合版使用 `ui://jingdu-reader/v1/workspace.html` 開 PDF／文章選擇器；必填正文工具與 PDF 工具不改契約。v2 UI 資源及 v1 相容別名提供相同當前 UI，避免舊會話資源 URI 失效。選單實際刷新與 ChatGPT 回答仍需宿主驗收。

`ArticleBatch` 只允許逐次明確送出；不自動連續傳送。每段帶來源、選取範圍、UTF-16 起訖、段次與總段數。發送 ledger 防止相同請求重送；拒絕、逾時、斷線立即停止。取消與換文忽略晚到回應，已在途的訊息不能撤回。成功回覆僅表示宿主接受，不表示已翻譯完成。整體仍受每篇匯入 100,000 UTF-16／400,000 UTF-8 bytes 限制，宿主也可能拒收較小訊息。

## 單入口整合

`mountPdfReader` 與 `mountArticleReader` 管理各模式的根節點及生命週期；`view-scope` 將 DOM 查詢限定於原根節點，並於卸載移除 document/window 事件監聽、封鎖卸載模式新的宿主呼叫。workspace 僅建立一條 App 連線；切換確認後取消後續文章段落，PDF 沿用 closeDocument 釋放 parser、range、搜尋 worker 與 object URL，另斷開 ResizeObserver。遲到回應只能觸及舊根節點；送出狀態結束時重新啟用目前選取控制。

workspace 使用本地打包的靜態模板與模式樣式，沒有新增 iframe、外部資源或網路許可；其 CSP 僅沿用 PDF 既有的本機 blob worker 能力，獨立文章 CSP 不變。PDF 自動分享偏好在同一 workspace 中保留。關閉工作區清除模式與文章防重 ledger。入口工具、原 PDF 工具、帶正文匯入工具及獨立 /reader、/article 各自仍可使用。合成驗收案例見 [工作區測試](../tests/workspace-ui.test.mjs)。
