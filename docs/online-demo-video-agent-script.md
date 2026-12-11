# Writing Studio Online — demo video agent script

A recordable, shot-by-shot script for a ~3 minute demo of the **online studio**
(`/index.html` only). Give this file to the recording agent. It is the source of truth.

The film shows the moments that make the product different, in this order:

1. writing and live preview are one surface
2. images arrive by upload, paste, or link
3. the canvas draws like a diagram tool, not a paint program
4. 555 architecture stickers, groups, and Alt-click inside a group
5. clean export: crop, whole canvas, animated SVG
6. a paper link becomes an annotated quote
7. present full screen, mark it up, leave no marks
8. local-first notebook and portable download

---

## 0. Agent contract

```text
You are recording a ~3 minute product demo of Writing Studio Online.

Read this document completely, then execute it. The app is the online studio at
/index.html, served by `npm start`. Record the page viewport only, light theme,
1600x1000, fresh browser profile, clipboard and downloads granted.

Record each scene as its own clean clip. Follow the exact selectors and fallbacks
below. Hold 1.2-1.5 s after every state change. Move the cursor in 2-3 smooth steps.
Use fill() for long seeded text, then type short sentences on camera.

Do not invent features, do not click AI / Save to post / Publish, and do not claim
accounts, sync, AI, or publishing. The online studio has none of those.

Deliver:
  demo/raw/s01-cold-open.webm
  demo/raw/s02-write-preview.webm
  demo/raw/s03-images.webm
  demo/raw/s04-draw-connectors.webm
  demo/raw/s05-stickers-groups.webm
  demo/raw/s06-export.webm
  demo/raw/s07-pdf-quote.webm
  demo/raw/s08-present.webm
  demo/raw/s09-local-first.webm
  demo/raw/s10-pad-link.webm        (optional, only with a real second device)

  demo/timeline.md                  in/out, selector, visible result, fallback used
  demo/captions.srt                 the captions in section 4
  demo/coverage.md                  the table in section 3, checked off

If a shot fails twice, keep the clip, note it, and continue. Accuracy over coverage.
Do not fake a feature in the edit. Do not speed-ramp a failure into looking like a
success. If the state does not persist between pages, record one continuous take and
cut on the marks in timeline.md.
```

**Tone:** calm, precise, a little warm. No whooshes, no robot voice, no
"revolutionary". The hand-drawn canvas and paper palette carry the personality.

**Hard rules**

- Record the **online** studio. `/app.html` is the desktop app; do not use it.
- Keep the browser chrome out of frame.
- Do not toggle the theme in the main cut. Light paper throughout.
- Do not open DevTools, Settings, or the downloads shelf.
- Do not annotate the source editor. Annotation only exists in the preview.
- Do not promise search, folders, publishing, GitHub Pages, AI, sync, or accounts.

---

## 1. Capture setup

### 1.1 Start the app

```bash
npm install
npm start
```

Read the URL the server prints. It defaults to `http://127.0.0.1:4321` and moves to
`4322`, `4323`, and so on if the port is busy. Use the printed URL, not a guessed one.
Open `${URL}/index.html`.

### 1.2 Browser context

Use Playwright with `recordVideo`, or OBS/ffmpeg if you need true 60 fps.

```js
const context = await browser.newContext({
  viewport: { width: 1600, height: 1000 },
  deviceScaleFactor: 2,
  colorScheme: "light",
  permissions: ["clipboard-read", "clipboard-write"],
  acceptDownloads: true,
  recordVideo: { dir: "demo/raw", size: { width: 1600, height: 1000 } },
});
```

- **Video size:** verify with `ffprobe`; `recordVideo` may deliver 1600×1000 even at
  DSF 2. Deliver a 1600×1000 master, and make a 1920×1080 16:9 version only by
  cropping to 1600×900 first (do not stretch 16:10 to 16:9).
- **Frame rate:** Playwright video is typically ~25 fps. If the brief needs 60 fps,
  capture with OBS/ffmpeg at 60 and drive the same actions. Do not label a 25 fps
  capture as 60 fps.
- **Cursor:** Playwright video does not record the OS cursor. Inject the subtle cursor
  below into each recorded page, or composite a cursor from logged mouse positions.
  Use one method, never both.

```js
async function addCursor(page) {
  await page.evaluate(() => {
    if (document.getElementById("__demo-cursor")) return;
    const dot = document.createElement("div");
    dot.id = "__demo-cursor";
    Object.assign(dot.style, {
      position: "fixed", left: "0", top: "0", width: "16px", height: "16px",
      borderRadius: "50%", background: "rgba(20,20,20,.28)",
      border: "1.5px solid rgba(255,255,255,.92)",
      boxShadow: "0 1px 6px rgba(0,0,0,.35)", pointerEvents: "none",
      zIndex: 2147483647, transform: "translate(-50%,-50%)",
      transition: "width .12s, height .12s",
    });
    document.body.appendChild(dot);
    addEventListener("mousemove", (e) => {
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
    }, true);
    addEventListener("mousedown", () => {
      dot.style.width = "22px"; dot.style.height = "22px";
    }, true);
    addEventListener("mouseup", () => {
      dot.style.width = "16px"; dot.style.height = "16px";
    }, true);
  });
}
```

### 1.3 Per-scene clips

Record each scene on its own page so the edit has clean handles. Pages in the same
context share IndexedDB and `localStorage`, so the notebook state carries over.
Wait for autosave before closing a page.

```js
const RAW = "demo/raw";
async function record(name, fn) {
  const page = await context.newPage();
  await page.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  await page.waitForSelector("#noteTitle");
  await addCursor(page);
  await page.waitForTimeout(1200);       // let fonts + KaTeX settle
  await fn(page);
  await page.waitForTimeout(900);        // clean tail for the cut
  const video = page.video();
  await page.close();
  await video.saveAs(`${RAW}/${name}.webm`);
}
```

If `saveAs` resolves before close in your Playwright version, await it after
`page.close()`; the contract is the same: close to finalize, then save.

### 1.4 Helpers

```js
const box = await page.locator("#drawCanvas").boundingBox();
const P = (fx, fy) => ({
  x: box.x + box.width * fx,
  y: box.y + box.height * fy,
});

async function drag(page, a, b, steps = 14) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps });
  await page.mouse.up();
}

const mod = process.platform === "darwin" ? "Meta" : "Control";
```

Canvas coordinates in this document are fractions of the `#drawCanvas` bounding box.
Recompute the box after any resize, mode switch, panel open, or zoom change.

---

## 2. Pre-flight (not recorded)

Do this once, before any recorded take. The pre-flight builds the note and the finished
diagram that Scene 1 reveals. It is not part of the film.

### 2.1 Reset the workspace

Use a fresh profile. If reusing one, close every other tab first, then:

```js
await page.goto(`${BASE}/index.html`);
await page.evaluate(async () => {
  localStorage.clear();
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase("writing-studio-online");
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
});
await page.reload();
```

Deleting an IndexedDB database while the page holds a connection can block. Close
other tabs, or clear it from DevTools → Application → IndexedDB. Do not proceed with
old notes on the rail.

### 2.2 Seed the note

1. Click `#newNoteBtn`.
2. Fill `#noteTitle` with `How RAG works`.
3. Fill `#noteBody` with the copy in Appendix A.
4. Wait for `#previewContent .katex-display` and for the table to render.
5. Wait ~1.2 s for autosave.

### 2.3 Build the diagram

Switch to Draw. Click `#drawZoomLabel` once to reset zoom to 100%. Do not use
`#drawFit` for the build; the fractions in Appendix B assume the 100% view. Build the
scene in Appendix B.

Shape labels are separate text elements. Do **not** pre-merge them. Scene 4 moves the
Vector DB box and its label together with a marquee; Scene 5 merges the completed
diagram as one entity.

The finished scene must have:

- title `RAG pipeline`
- `Prompt`, `Embeddings`, `Vector DB`, `LLM` boxes with labels
- arrows Prompt → Embeddings, Embeddings → Vector DB, Embeddings → LLM
- **no** Vector DB → LLM arrow (Scene 4 draws it live)
- no selection, no open panels

Leave the composition slightly left of centre so the style panel and sticker panel do
not cover the right-hand box.

### 2.4 Prepare assets

Put these in `demo-assets/` (do not commit them):

- `figure.png` — a diagram or screenshot to import in Scene 3. Exporting the finished
  RAG canvas at 2× is a good default, or use any local architecture screenshot.
- `attention.pdf` — fallback only: `https://arxiv.org/pdf/1706.03762`.
- The image URL for Scene 3 must be verified before recording. Use a hotlink-friendly
  URL; `https://picsum.photos/seed/writing-studio/900/560` is the fallback. The image
  must load in a plain `<img>`, not just in a browser tab.

### 2.5 Reset the view

Reload once to clear undo history and restore the saved pan/zoom. Then:

1. Click Draw and wait for `#drawCanvas` (the canvas mounts lazily).
2. Click Write and wait for `#previewContent`.
3. Confirm Write mode, preview visible, light theme, 100% canvas zoom.
4. Confirm no selection, no panels, no toasts.

---

## 3. Feature coverage

Every requested use case appears on camera. Tick these off in `demo/coverage.md`.

| # | Feature | Scene | What proves it |
| --- | --- | --- | --- |
| 1 | Write + live preview | 2 | Typing updates the rendered note as the words land |
| 2 | Preview is a second editor | 2 | Click a word in the preview; the source caret jumps and flashes |
| 3 | Markdown, tables, maths, code | 2 | Seeded note renders all four; maths is live |
| 4 | Import an image from disk | 3 | Image toolbar → file → preview shows it |
| 5 | Import an image from a link | 3 | Markdown image URL renders in the preview |
| 6 | Draw shapes, labels, connectors | 1, 4, 5 | Finished diagram; live connector; sticker placement |
| 7 | Equations stay editable | 2, 4 | Copy the rendered equation; paste onto the canvas; double-click shows TeX |
| 8 | Connectors bind to shapes | 4 | Arrow snaps to anchors and follows a moved box |
| 9 | Elbow routing + animated flow | 4 | Route turns corners; dashed dashes drift |
| 10 | 555 stickers / 11 categories | 5 | Panel count, dense grid, search `Pinecone` |
| 11 | Merge + Alt-click inside | 5 | Group moves as one; Alt-click tightens to one element |
| 12 | Area export + animated SVG | 6 | Crop panel; SVG controls visible when the crop flows |
| 13 | Whole-canvas export 3× | 6 | 3× + transparent PNG; live dimensions |
| 14 | PDF directly from a link | 7 | arXiv `/abs/` link is fetched and rendered |
| 15 | Page range + highlight + quote | 7 | Choose page 1; highlight; Quote → blockquote in the note |
| 16 | Present + annotate + laser | 8 | Pen, highlighter, fading laser; exit leaves the page clean |
| 17 | Local-first notebook | 9 | Reload restores the note, mode, drawing |
| 18 | Portable download | 9 | `.md` when text-only; `.zip` with images when not |
| 19 | Tablet as a drawing pad | 10 (optional) | Pad Link QR + live strokes, only with a real device |

**Visible throughout:** hand-drawn Virgil type, paper palette, hachure/roughness,
light theme. Do not spend a beat explaining them.

---

## 4. Scene script

Times are for the edit, not the raw take. Record longer and cut to these marks.
Hold 1.2–1.5 s after every meaningful state change.

### Scene 1 — Cold open (0:00–0:08)

**Purpose:** establish that words and pictures live in one tab.

**Start:** `How RAG works` open in Write, preview visible, finished diagram on Draw.

**Actions**

1. Move the cursor to the preview and pause one beat.
2. Click `.mode-tab[data-mode="draw"]`; wait for `#drawCanvas`; hold 2 s on the diagram.
3. Click `.mode-tab[data-mode="write"]`; wait for `#previewContent`; hold 1 s.

**Must be visible:** the finished RAG diagram, then the rendered note.

**VO:** "Most writing tools make you choose: words, or pictures. Writing Studio refuses."

**Caption:** `write · draw · teach`

**Fallback:** if the diagram is missing, stay in Write and skip the Draw flash. The line
still works over the preview.

---

### Scene 2 — The preview edits back (0:08–0:30)

**Purpose:** prove live preview and click-to-source, then hand the equation to Scene 4.

**Start:** Write mode, preview on, preview scrolled to the top.

**Actions**

1. Set `#notePreview.scrollTop = 0`. Focus `#noteBody` and place the caret at the end of
the first paragraph, after `library card.`:

```js
const at = await page.evaluate(() => {
  const v = document.querySelector("#noteBody").value;
  return v.indexOf("library card.") + "library card.".length;
});
await page.evaluate((pos) => {
  const ta = document.querySelector("#noteBody");
  ta.focus();
  ta.setSelectionRange(pos, pos);
}, at);
```

2. Type ` The diagram is the argument.` with ~35 ms between keys. The preview updates in
place; hold 1.2 s.
3. Click the word **answers** in the first paragraph of `#previewContent` (use a Range to
find its box and click its centre). Hold 1.5 s on the source flash.

```js
const pt = await page.evaluate(() => {
  const p = [...document.querySelectorAll("#previewContent p")]
    .find((el) => el.textContent.includes("A language model answers"));
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const i = node.textContent.indexOf("answers");
    if (i >= 0) {
      const r = document.createRange();
      r.setStart(node, i);
      r.setEnd(node, i + "answers".length);
      const b = r.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }
  }
  return null;
});
await page.mouse.click(pt.x, pt.y);
```

4. Type `often ` at the caret. The sentence becomes `A language model often answers…`;
hold 1 s on the updated preview.
5. Select the display equation: `#previewContent .katex-display`. Select its contents
with a DOM Range, then `Control+C` / `Meta+C`. Hold 0.8 s.

```js
await page.evaluate(() => {
  const el = document.querySelector("#previewContent .katex-display");
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
});
await page.keyboard.press(`${mod}+C`);
```

**Must be visible:** the preview updating per keystroke; the source line flash and caret
jump; the word inserted at the clicked word; the equation selected.

**VO:** "Write Markdown — tables, quotes, code, maths — and the preview keeps up. When a
sentence feels wrong, click it in the preview. The editor lands on the exact word. No
hunting."

**Caption:** `the preview is a second editor`

**Fallbacks**

- If the click lands on the wrong line, click the first line of the paragraph; the caret
  still moves to that line and the flash is the proof.
- If rich copy fails, copy again from the KaTeX annotation; if it still fails, use the
  text-tool fallback in Scene 4 and keep the clip.

---

### Scene 3 — Images: upload, link, and the short reference (0:30–0:48)

**Purpose:** show images as normal writing material, not an attachment dialog.

**Start:** end of the note, preview visible.

**Actions**

1. Click at the end of `#noteBody`; press `Control+End`.
2. Click `[data-cmd="image"]` and handle the file chooser:

```js
const [chooser] = await Promise.all([
  page.waitForEvent("filechooser"),
  page.click('[data-cmd="image"]'),
]);
await chooser.setFiles("demo-assets/figure.png");
```

3. Wait for the preview image and the toast `Image embedded in the note`. Scroll
`#notePreview` to the bottom so the image is visible; hold 1.2 s.
4. Type a blank line and a Markdown image link, slowly enough to read:

```text
![Transformer architecture](https://picsum.photos/seed/writing-studio/900/560)
```

5. Wait for `#previewContent img[src*="picsum"]`; scroll it into view; hold 1.5 s.

**Must be visible:** the image in the preview, the short `note-image-N.png` reference in
the source, then a second image loaded from a URL.

**VO:** "Bring in an image: upload it, paste a screenshot, or point Markdown at a URL.
The note keeps a short reference; the preview renders the real thing."

**Caption:** `images: upload · paste · link`

**Fallbacks**

- If the remote image does not load, cut the link beat and keep the upload. Do not show
  a broken image or claim the link worked.
- Image-by-link is a Markdown feature, not a separate URL dialog. Do not invent one.

---

### Scene 4 — Draw: editable equations and connectors that hold (0:48–1:18)

**Purpose:** the canvas is a technical diagram tool, and an equation is text, not a
screenshot.

**Start:** Draw mode, finished RAG diagram, equation on the clipboard.

**Actions**

1. Click an empty spot near `(0.78, 0.80)`; press `Control+V` / `Meta+V`.
2. The equation is placed at the centre of the view and selected. Drag it from its centre
   to the lower-left, around `(0.20, 0.82)`. Do not drop it on a box.
3. Double-click the equation. The text editor shows `$$…$$`; hold 1.2 s; press Escape.
4. Press `a` (arrow). Drag from the centre of `Vector DB` `(0.71, 0.34)` to the centre of
   `LLM` `(0.45, 0.64)`, with 12 intermediate moves. It must bind at both ends.
5. Press `v`; click the new connector near its midpoint `(0.58, 0.49)`.
6. In `#drawStyles`, click `[data-path="elbow"]`, then `[data-stroke="dashed"]`. Confirm
   `#flowToggle` is pressed; if not, click it. Hold 1 s while the dashes drift.
   If the style panel covers the right edge, drag it by `#stylePanelHead` to the
   lower-left and keep it open for Scene 5.
7. Marquee the `Vector DB` box **and its label**: drag from `(0.61, 0.21)` to
   `(0.82, 0.45)` in blank space.
8. Drag the selection 40 px right and 30 px up. Hold 1.5 s while both connectors reroute.
9. Click empty canvas.

**Must be visible:** the equation as crisp canvas text, the TeX on double-click, the
elbow connector, the moving dashes, and both connectors following the box.

**VO:** "Equations survive the trip. Paste one from any page — or from your own preview —
and it arrives as editable text, not a screenshot. Connectors snap to the shape's
anchors, not the pixel. Elbow routes turn corners; dashed lines animate their direction.
Move the box — the diagram holds together."

**Caption:** `editable equations · connectors that stay attached`

**Fallbacks**

- If paste fails, press `t`, click a blank spot, type
  `$$\mathrm{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}}\right)V$$`, then Escape.
  It is the same result; the copy is just a better story.
- If the arrow does not bind, redraw it from edge anchor to edge anchor.
- If the style panel is absent, the arrow is not selected. Click its midpoint again.
- If the marquee misses the label, click the box, Shift-click the label, then drag.

---

### Scene 5 — 555 stickers, then reach inside the group (1:18–1:40)

**Purpose:** architecture icons are first-class, and grouping does not trap elements.

**Start:** Draw, diagram complete, no selection.

**Actions**

1. Click `#drawStickersBtn`; wait for `#stickersGrid .sticker-item`. Hold 1.2 s on the
   dense grid and the count.
2. Click `#stickerSearch`; type `Pinecone`; wait for the filtered grid.
3. Click the first `.sticker-item[data-sticker]`. The sticker lands at the centre of the
   view. Click `#stickersClose`.
4. Drag the sticker by its centre to the right of the `Vector DB` box, around
   `(0.87, 0.38)`. Hold 1 s.
5. Press `v`. If the style panel covers the right edge, drag it by `#stylePanelHead` to
   the lower-left first. Marquee the finished diagram from `(0.06, 0.10)` to
   `(0.95, 0.80)`. Confirm the equation sits outside the marquee and the sticker is
   fully inside it.
6. Click `#drawMerge`. Drag the cluster 20 px down and 20 px right; hold 1.2 s.
7. Alt-click the `Embeddings` box. Hold 1 s on the tighter selection.
8. Click `#drawUnmerge`; click empty canvas.

**Must be visible:** the sticker panel, a real search, the sticker on the diagram, the
group moving as one, and Alt-click narrowing to a single box.

**VO:** "Real system-design icons — 555 of them, searchable. Drag one in. Group the whole
diagram, move it as one, and Alt-click to reach a single element inside."

**Caption:** `555 stickers · merge · Alt-click inside`

**Fallbacks**

- If the brand has two variants, a small picker opens; choose **Logo + name**.
- If Shift-click multi-select is used instead of a marquee, select the boxes, their
  labels, and the connectors before merging.
- If Alt-click does not tighten, Alt-click again; do not unmerge first.
- If the sticker panel covers the target, close it before dragging.

---

### Scene 6 — The clean asset (1:40–1:57)

**Purpose:** one diagram leaves as a crop, a whole-canvas image, or an animated SVG.

**Start:** Draw, diagram complete, no selection.

**Actions**

1. Press `v`; click empty canvas.
2. Click `#drawExport`; drag a crop around the diagram from `(0.06, 0.10)` to
   `(0.96, 0.84)`; wait for `#exportPanel`.
3. Hold 1.5 s on the live thumbnail. If `#exportDownloadSvg` is visible, hover it.
4. Click `#exportDownload`; wait for the download. Click `#exportCancel` if the panel
   remains open.
5. Click `#drawExportScene`; wait for `#sceneExportPanel`.
6. Click `#sceneExportScales [data-scale="3"]`, then
   `#sceneExportBackgrounds [data-bg="transparent"]`.
7. Hold 1.5 s on the live dimensions and thumbnail. Click `#sceneExportDownload`; wait
   for the download.
8. Close the panel.

**Must be visible:** the crop preview; the SVG option when available; the 3× transparent
whole-canvas preview and its dimensions.

**VO:** "Export just the crop — PNG, or an animated SVG when the selection contains a
flowing line. Or take the whole canvas at 3×, transparent, ready for a slide, a post, or
a deck."

**Caption:** `export the crop or the whole canvas`

**Fallbacks**

- If the SVG controls are hidden, the crop has no animated stroke. Do not fake them;
  mention the SVG only in voiceover if it is genuinely available.
- If the whole-canvas dialog says "Draw something first", the canvas is empty. Abort
  and rebuild before recording.
- Transparent is PNG-only. Keep PNG selected.

---

### Scene 7 — A paper link becomes a quote (1:57–2:22)

**Purpose:** reading and note-taking are part of the same surface.

**Start:** RAG note, Draw or Write.

**Actions**

1. Click `#newNoteBtn`; fill `#noteTitle` with `Attention — close read`.
2. Click `.mode-tab[data-mode="draw"]`; wait for `#drawCanvas`.
3. Click `#drawPdf`; wait for `#pdfPanel`.
4. Click `#pdfUrlInput`; type `https://arxiv.org/abs/1706.03762`; click `#pdfUrlSubmit`.
5. Wait up to 45 s for the download and for `#pdfExtractRow` to become visible and
   `#pdfImport` to enable. Hold 1 s on the page count.
6. Click `#pdfChoiceSome`; fill `#pdfPages` with `1`; click `#pdfImport`.
7. Wait for the panel to close and the page to appear (5–15 s). Click `#drawFit`.
8. Take a screenshot and pick a clearly visible sentence in the abstract. Click
   `[data-tool="highlight"]`; drag across that sentence.
9. Click `[data-tool="quote"]`; drag across a different sentence; wait for the toast
   `Quote copied — paste it into the write pane`.
10. Click `.mode-tab[data-mode="write"]`; click `#noteBody`; press `Control+End`; press
    `Control+V`.
11. Scroll the preview to the quote and hold 1.5 s on the rendered blockquote.

**Must be visible:** the arXiv link in the panel, the page count, the rendered paper
page, the highlight, the quote toast, and the blockquote in the note.

**VO:** "Paste a paper link — arXiv, a PDF URL, anything. The page lands on the canvas.
Highlight it, or drag the quote tool across a passage and paste it into your notes as a
blockquote."

**Caption:** `a paper link becomes a quote`

**Fallbacks**

- If the proxy or network fails, use `#pdfFilePickBtn` with `demo-assets/attention.pdf`
  and keep the link story in voiceover only if you actually tried it. Do not claim a
  fetch that did not happen.
- Quote only works on a text layer. If the toast says no selectable text, the page is a
  scan; use a text-based PDF or drop the quote beat.
- The import cap is 20 pages. Do not select more.

---

### Scene 8 — Teach it, then leave no trace (2:22–2:38)

**Purpose:** presenting is built in, and annotations are temporary.

**Start:** RAG note, Write mode, preview visible.

**Actions**

1. Click the `.note-item` row containing `How RAG works`. The note may reopen in Draw;
   click `.mode-tab[data-mode="write"]` and wait for `#previewContent`.
2. Scroll the preview to the top. Click `#previewFocusBtn`; wait for `#presentBar`.
3. Click `[data-ann="pen"]`; draw a loose circle around the opening paragraph.
4. Click `[data-ann="highlighter"]`; drag a stroke under `library card`.
5. Click `[data-ann="laser"]`; press and circle the display equation; release. Hold 1 s
   while the trail fades.
6. Click `#previewExitBtn`. Hold 1.5 s on the clean preview.

**Must be visible:** the presentation bar, pen ink, highlighter, the fading laser, and a
clean page after exit.

**VO:** "Present your notes full screen. Pen, highlighter, laser. Mark them up live.
Leave — and the notes are untouched."

**Caption:** `mark it up. leave no marks.`

**Fallbacks**

- If fullscreen is refused, record the normal preview; the overlay still works. Do not
  annotate the source editor.
- Use a screenshot to locate `library card`; if it is off-screen, underline the first
  sentence instead.

---

### Scene 9 — Close: local-first, portable (2:38–2:55)

**Purpose:** the notebook is private and survives closing the tab.

**Start:** RAG note, Write, preview visible; two notes on the rail.

**Actions**

1. Hover `#noteList`; let the two notes register (one drawing, one word count). Hold 1 s.
2. Press `Control+R` / `Meta+R`; wait for `#noteTitle` and `#previewContent`; hold 2 s.
3. Click `#downloadBtn`; wait for the download. Hold 1 s.
4. Cut to the end card.

**Must be visible:** the rail with both notes, the reload, the restored note, and the
download action.

**VO:** "Everything saves in your browser as you go. No account. Your writing never leaves
this browser. Close the tab — come back, and it's all still here. Download the note as
Markdown — or as a zip with its images when it has any."

**Caption:** `local-first. no account.`

**End card**

```text
Writing Studio Online
write · draw · teach
<the deployed URL>
```

Hold 2.5 s. No music sting.

**Fallback:** if the download shelf appears, crop it out; the click is the proof. Do not
open a file manager on camera.

---

### Scene 10 — Optional: tablet as a drawing pad (2:55–3:08)

Record only if a real tablet or phone is paired. Skip it otherwise; do not fake it.

**Actions**

1. Draw mode. Click `#drawPadLink`; wait for `#padLinkModal`.
2. Hold 1.5 s on the QR code and pairing code.
3. Pair the tablet at `/pad`; draw two strokes with the pen tool.
4. Hold on the studio canvas as the strokes and cursor follow.
5. Close the modal.

**VO:** "Or turn a tablet into the drawing surface. Strokes land here over a direct
device-to-device connection — nothing stored on a server."

**Caption:** `tablet as a pad`

**Fallbacks**

- Pad Link needs a tablet-reachable URL. On `127.0.0.1` the modal warns that the tablet
  cannot reach it; record against the deployed URL, or skip the scene.
- If pairing fails twice, keep the modal shot and note it. Do not stage fake strokes.

---

## 5. Selector reference

**Shell and notebook**

`#noteList`, `.note-item`, `#newNoteBtn`, `#noteTitle`, `#noteBody`, `#wordCount`,
`#downloadBtn`, `#themeBtn`, `.mode-tab[data-mode="write"]`,
`.mode-tab[data-mode="draw"]`, `#previewBtn`, `#previewFocusBtn`, `#previewContent`,
`#notePreview`, `#presentBar`, `#previewExitBtn`,
`[data-ann="pointer|pen|highlighter|laser"]`, `#annUndo`, `#annClear`.

**Canvas**

`#drawCanvas`, `#drawStage`, `#drawSurface`, `#drawStyles`, `#drawMerge`, `#drawUnmerge`,
`#drawUndo`, `#drawRedo`, `#drawZoomLabel`, `#drawFit`, `#drawStatus`, `#drawCount`,
`[data-tool="select|hand|rect|diamond|ellipse|line|arrow|pen|highlight|laser|eraser|text|quote"]`,
`#flowToggle`, `[data-path="sharp|curved|elbow"]`, `[data-stroke="solid|dashed|dotted"]`,
`#startHeads`, `#endHeads`, `#drawImage`, `#imageInput`, `#drawPdf`, `#pdfInput`.

**Stickers**

`#drawStickersBtn`, `#drawStickers`, `#stickerSearch`, `#stickerCategory`, `#stickersGrid`,
`.sticker-item[data-sticker]`, `#stickersUpload`, `#stickersClose`.

**PDF**

`#drawPdf`, `#pdfPanel`, `#pdfUrlInput`, `#pdfUrlSubmit`, `#pdfChoiceAll`,
`#pdfChoiceSome`, `#pdfPages`, `#pdfImport`, `#pdfCancel`, `#pdfNote`, `#pdfFilePickBtn`.

**Export**

`#drawExport`, `#drawExportScene`, `#sceneExportPanel`, `#sceneExportThumb`,
`#sceneExportMeta`, `#sceneExportFormats`, `#sceneExportScales`,
`#sceneExportBackgrounds`, `#sceneExportDownload`, `#sceneExportCopy`,
`#sceneExportCancel`; `#exportPanel`, `#exportThumb`, `#exportTitle`, `#exportCopy`,
`#exportDownload`, `#exportDownloadSvg`, `#exportCopySvg`, `#exportRetake`,
`#exportCancel`.

If an ID is missing, use the accessible name (`New note`, `Preview`, `Present`,
`Stickers`, `PDF`, `Export canvas`, `Download PNG`, etc.) and the element box. Never
guess a coordinate for a button.

---

## 6. Failure playbook

**Never click or claim**

| Control | Why |
| --- | --- |
| AI / Explain | Online passes `getAiConfig: () => null`; it says AI is unavailable |
| **Save to post** in export | Online `uploadImage` throws "Use Download or Copy image in this tab" |
| **Insert** in export | Hidden until a post save exists; not part of the online flow |
| Publish / Unpublish / Pin | Desktop/publishing UI; absent online |
| Ctrl/Cmd+S in Draw | Toasts "Use Export area → Download for the diagram" |
| **Save SVG** (area export) | Needs a publishing target; use Download SVG or Copy SVG |

**If something goes wrong**

- **State does not persist between pages:** record one continuous take on one page and
  cut on the timeline marks.
- **Canvas is not mounted:** switch to Draw and wait for `#drawCanvas`; it mounts lazily.
- **Style panel does not appear:** the element is not selected. Press `v` and click it.
- **Text click in preview misses:** click the first line of the same paragraph; the caret
  still jumps. Do not click the heading.
- **Clipboard fails:** write the clipboard from `page.evaluate` before pasting; if that
  fails, use the text-tool fallback for the equation.
- **PDF fetch fails:** use the local PDF. Do not claim a network import that failed.
- **Quote finds no text:** the PDF is a scan; switch to a text-based PDF or drop the beat.
- **Fullscreen is refused:** record the normal preview; the ink overlay still works.
- **Sticker search returns nothing:** clear the search and pick a visible card; do not
  type a brand that is not in the library.
- **Download shelf appears:** crop it in post; do not interact with it on camera.

**Take discipline**

- Record each scene separately. Do not perform the whole film in one pass.
- Hold 1.2–1.5 s after every state change.
- Move the cursor in 2–3 smooth steps; never teleport.
- Use `fill()` for the seeded note, then type one short sentence on camera. Typing 100
  words in real time is dead air.
- If a shot fails twice, keep the clip, log the timestamp, and move on.

---

## 7. Edit and delivery

- Cut on the click, not after it. Let the state change land, then cut.
- Speed-ramp only genuinely long operations (PDF fetch, note fill) at 4–6×; keep toasts
  readable. Do not speed-ramp a failure.
- Captions: bottom-left, one line, lowercase, paper-coloured pill with ink text. Keep
  them out of the way of the diagram.
- No UI sound effects. A quiet room tone and one soft pad are enough.
- The only "effect" is a 6 px push-in on the preview click and the export dialog.
  Everything else is a straight screen.
- Master: 1600×1000, H.264, yuv420p, constant frame rate. 16:9 version: crop to
  1600×900, then scale to 1920×1080.
- End card: 2.5 s, no sting.

**Deliverables**

1. `writing-studio-online-demo.mp4` — 2:55 core, optional 3:08 with Pad Link.
2. `demo/captions.srt` — the captions above.
3. `demo/timeline.md` — scene, in, out, selector, result, fallback.
4. `demo/coverage.md` — every row in section 3 checked off.
5. Optional 9:16 cut: Scenes 2, 3, 5, 8 stacked with captions.

---

## Appendix A — demo note copy

Paste this into `#noteBody` after setting the title. The word `answers` in the first
paragraph is the Scene 2 click target, and the display equation is the Scene 4 paste.

````markdown
## Retrieval, not memorization

Retrieval is the trick. A language model answers from its weights; a retriever gives it a library card.

The question becomes a vector, the vector finds neighbours, and the neighbours become context:

$$\mathrm{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}}\right)V$$

| Stage | What happens | Runs in |
| --- | --- | --- |
| Embed | text → vectors | the model |
| Retrieve | nearest neighbours | the index |
| Generate | answer with context | the model |

```python
context = retriever.search(question, k=4)
answer = llm.generate(question, context)
```

> The model supplies the language. The library supplies the truth.
````

Equation TeX for the Scene 4 fallback:

```tex
\mathrm{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}}\right)V
```

arXiv demo URL: `https://arxiv.org/abs/1706.03762`. The app rewrites `/abs/` to
`/pdf/` and fetches it through `/api/proxy-pdf`.

---

## Appendix B — diagram build (pre-flight)

Coordinates are fractions of the `#drawCanvas` bounding box. Reset zoom to 100% first.
Set the canvas to a comfortable working size; the style panel can be dragged away.

| Element | Tool | Start (x, y) | End (x, y) | Label |
| --- | --- | --- | --- | --- |
| Title | text | click `(0.11, 0.16)` | — | `RAG pipeline` |
| Prompt | rectangle | `(0.10, 0.26)` | `(0.28, 0.42)` | `Prompt` |
| Embeddings | rectangle | `(0.36, 0.26)` | `(0.54, 0.42)` | `Embeddings` |
| Vector DB | rectangle | `(0.62, 0.26)` | `(0.80, 0.42)` | `Vector DB` |
| LLM | rectangle | `(0.36, 0.56)` | `(0.54, 0.72)` | `LLM` |

Then draw three arrows **centre to centre** (they bind and are hidden under the boxes):

- Prompt → Embeddings
- Embeddings → Vector DB
- Embeddings → LLM

Leave **Vector DB → LLM** undrawn; Scene 4 draws it live.

**Styling**

1. Draw the first rectangle, then style it: pale paper fill, solid 2 px ink stroke,
   rounded edges, `artist` roughness. The next shapes inherit this style.
2. Double-click inside each rectangle, type its label, press Escape. Set the label font
   to the hand font (`Virgil`) and size `M`; new text inherits it.
3. Set the title to `XL` (36), hand font, and leave it at the top left.
4. If the style panel covers the right edge, shift the composition about 4% left.

**Do not pre-merge the labels.** Scene 4 marquees the Vector DB box and its label
together; Scene 5 merges the finished diagram as one entity.

**Final check**

- `#drawCount` shows roughly 12 elements (4 boxes + 4 labels + 3 arrows + title).
- No selection, no style panel, no sticker panel, no toasts.
- The diagram is fully visible at 100% zoom.

---

## Appendix C — timeline template

```markdown
| Scene | In | Out | Selector / action | Visible result | Fallback |
| --- | --- | --- | --- | --- | --- |
| s01 | 0:00 | 0:08 | .mode-tab[data-mode="draw"] | Write ↔ Draw flash | skip Draw |
| s02 | 0:08 | 0:30 | #previewContent p | live preview + source jump | click first line |
| s03 | 0:30 | 0:48 | [data-cmd="image"] | upload + remote image link | upload only |
| s04 | 0:48 | 1:18 | [data-tool="arrow"] | bound elbow, flowing dashes | edge-to-edge |
| s05 | 1:18 | 1:40 | #drawStickersBtn | sticker search + merge | marquee select |
| s06 | 1:40 | 1:57 | #drawExportScene | 3× transparent PNG | area PNG only |
| s07 | 1:57 | 2:22 | #pdfUrlInput | arXiv page + quote | local PDF |
| s08 | 2:22 | 2:38 | #previewFocusBtn | pen / highlighter / laser | normal preview |
| s09 | 2:38 | 2:55 | #downloadBtn | reload restores, download | crop shelf |
| s10 | 2:55 | 3:08 | #drawPadLink | tablet strokes (optional) | skip |
```
