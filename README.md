# Jingdu · PDF and article reader

English | [繁體中文](README.zh-Hant.md) · [v0.4.0 release notes](docs/releases/v0.4.0.md)

Read a paper or an article beside your ChatGPT conversation. In a supported sidebar, open **靜讀** and choose **開啟 PDF** (open a PDF) or **貼上文章** (paste an article). The workspace opens empty. Export annotations before switching modes because switching closes the current document.

## Read an article

1. Paste a title, source URL and body. Choose plain text or Markdown, then start reading. Markdown supports tables, highlighted code and math. Jingdu uses the supplied text and does not fetch the URL or load external images.
2. Select a passage and preview the text. In a supported host, choose translation or explanation and read the answer in your conversation. Long selections split into parts of up to 12,000 UTF-16 code units. Each part requires a separate click.
3. To read locally, use the standalone `/article` page on your deployment. Pasted content stays in memory until you close the article or reload the page. Host actions are unavailable there.

A connected host can also pass the title, URL and text to `open_article_reader`. That content travels through the MCP service and may remain in the conversation. The service does not store it in a database. Each import accepts up to 100,000 UTF-16 code units of body text. Split longer articles into labeled sections.

## Read a PDF

1. Choose **開啟 PDF**. In a supported ChatGPT host, **Auto-share text when I open a PDF** is on by default. **Turn it off before opening the file for local reading.** The PDF toolbar offers English and Traditional Chinese.
2. Open a PDF from your device. If you chose local reading, you can start reading immediately.
3. If sharing is on, wait for **ChatGPT accepted the text**, then ask a question in the conversation.

Only PDFs opened while auto-sharing is on are shared automatically. Turning it back on applies only to the next PDF you open; it never sends a file opened for local reading. Automatic sharing makes one attempt per file opening and does not retry after failure, rejection, cancellation or uncertain delivery. Turning it off during extraction stops preparation; a message that has started sending cannot be recalled. The setting resets to on in a new reader window.

For a page or selected text, or if an automatic attempt fails, click **ChatGPT** in the toolbar to preview and send manually. If sending is unavailable, copy the preview with Ctrl+C (⌘+C on Mac) and paste it into your conversation. The standalone website cannot send to ChatGPT.

This shares extracted text with the filename and physical PDF page numbers, which may differ from printed page numbers. The original PDF, images, diagrams, and local notes are not attached. Pages without extractable text are marked in the preview. Large documents may need to be shared a page or passage at a time; see the [development notes](docs/development.md#pdf-text-sharing) for limits.

To find passages or check the original, use search, the table of contents, or the two-page and side-by-side views in the reader window. You can also highlight, underline, comment, draw by hand, or capture an area of a page. In the export preview, copy your notes as JSON or Markdown. To continue later, reopen the same PDF and import the JSON.

## Interface preview

![English reader interface](docs/images/reader-en.jpg)

Local standalone preview using a synthetic PDF, showing the English interface and search results. No real user documents. This does not demonstrate ChatGPT installation, sidebar pinning, or cross-account verification.

## ChatGPT sidebar entry

The single `open_article_workspace({})` tool declares both global-sidebar and conversation-side-panel entries, as described in the [official entrypoint reference](https://developers.openai.com/plugins/build/extensions#sidebar-apps). They require a connected app and a host that supports these extensions. The original `open_pdf_reader({})` tool remains available for direct calls. Cloning this repository does not install or automatically pin the plugin. Appearance and automatic pinning have not been verified on another account; public end-to-end MCP access is also unconfirmed. See the [connection notes](docs/development.md#mcp).

## Save before you leave

Annotations stay only in the current window. They are not saved automatically and are not written to the original PDF. Export them before closing or refreshing the page.

## Privacy

Your original PDF is processed in your browser and is not uploaded to this service. In supported ChatGPT hosts, automatic sharing is on by default: opening a PDF sends extracted text, the filename, PDF page numbers and a short standard note to the host, under its policies. Turn it off before opening to read locally. Original PDFs, images, diagrams and local annotations are not included in automatic sharing.

**Send to ChatGPT** manually shares the preview. **Download via ChatGPT** (「交由 ChatGPT 下載」 in Traditional Chinese) separately shares previewed notes or captures, which may include filenames or quoted text. Closing the reader or turning sharing off does not retract content already sent. On the standalone site, sending and host download are disabled; you can copy text or save an image yourself.

The site is hosted on Cloudflare, which may keep standard access logs and set security cookies. During the trial, we recommend using non-sensitive documents.

## Current limitations

- No OCR. Image-only scanned PDFs cannot be searched; scanned PDFs with a text layer can.
- You cannot edit the original PDF, load a PDF from a URL, or sync to the cloud.
- Each PDF must be no larger than 500 MiB and no longer than 5,000 pages. Larger files use more memory.

## More

- [Try the standalone web reader](https://pdf.zhiweiqin.me)
- [ChatGPT connection and development notes (Traditional Chinese)](docs/development.md)
- [MITNC-1.0 license for original project code](LICENSE)
- [Third-party licenses (Traditional Chinese)](docs/third-party-licenses.md)
