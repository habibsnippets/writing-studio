# Writing Studio Online — launch video kit

A feature map and a recordable, shot-by-shot script for a ~2 minute launch film.

This kit is written for a browser-use operator (e.g. Opus 5.5 with a screen recorder). It
covers only the **online studio** at `/index.html`, not the desktop app, and it deliberately
skips table-stakes features ("it has Markdown") in favour of the moments that make this
product feel different.

---

## 1. The film in one sentence

A single quiet tab where a sentence, an equation, a diagram, a paper and a live lesson all
stay in the same place — and none of it needs an account.

**Audience:** developers, researchers and teachers who write *and* draw to explain things.

**Four things the film should prove:** writing and previewing are one surface (click-to-source,
live Markdown/maths); equations survive copy/paste as editable text; diagrams behave like
diagrams (bound connectors, routing, flow, stickers, groups); and teaching/reading is
first-class (fullscreen ink, PDF import, quote-to-note).

**Tone:** calm, precise, a little warm. No whooshes, no "revolutionary", no robot voice.
The hand-drawn canvas and paper palette carry the personality.

**Length:** 2:05–2:15. A 45–60 second cut can be made from Scenes 1, 2, 4 and 7.

---

## 2. Capture contract

Give this section to the recording operator as-is.

| Item | Value |
| --- | --- |
| App | `http://127.0.0.1:4321/index.html` after `npm start` (use the port the server prints) |
| Production entry | the deployed root URL. Locally use `/index.html`; `/app.html` is the desktop app. |
| Viewport | `1600 × 1000`, device scale factor `2` (record 3200×2000, deliver 1600×1000 or 1080p) |
| Frame rate | 60 fps, constant |
| Browser chrome | hidden — record the page viewport only |
| Theme | light (paper). Do not toggle themes in the main cut. |
| Zoom | browser zoom 100%; canvas zoom 100% |
| Profile | fresh profile; no extensions, notifications off, bookmarks bar hidden |
| Clipboard | grant `clipboard-read` and `clipboard-write` before the take |
| Downloads | auto-accept, fixed download folder, download shelf hidden |
| Cursor | visible; add a soft highlight in post if the recorder does not capture one |

**Recording stack.** Prefer a Playwright-driven context with `recordVideo` (size `1600×1000`,
`deviceScaleFactor: 2`) so the capture is exactly the viewport and no browser chrome appears.
OBS or Screen Studio also work; crop to the page and add cursor smoothing. Transcode WebM to
H.264 for delivery.

**Build note.** `#drawExportScene` (whole-canvas export) is in the current working tree but may
not be deployed yet. Record locally with `npm start`, or deploy and confirm the button exists
before using the production URL.

**Before recording**

1. `npm start`.
2. Open the app once, wait for fonts and KaTeX, then reload.
3. Clear old state if the profile is not fresh: DevTools → Application → IndexedDB → delete
   `writing-studio-online`, then `localStorage.clear()` and reload. Deleting the database while
   the page holds a connection can block; close other tabs first, or clear it from DevTools.
4. Build the demo note and diagram from section 6. Reload once after building so undo
   history is empty and the saved view is stable.
5. Confirm the note opens in Write mode with the preview visible.

**Do not click these in the online build**

| Control | Why |
| --- | --- |
| AI / Explain | Online passes `getAiConfig: () => null`; it answers "AI is not available in the online studio". |
| **Save to post** in the export panel | The online studio's `uploadImage` deliberately throws "Use Download or Copy image in this tab"; it is desktop/publishing UI. |
| **Insert** in the export panel | Hidden until a post save exists; not part of the online flow. |
| **Ctrl/Cmd+S** while in Draw | It toasts "Use Export area → Download for the diagram". Use the export panel instead. |
| **Save SVG** in the area export | Needs a publishing target; use **Download SVG** or **Copy SVG**. |

### 2.1 Operator prompt (give this to Opus)

```text
You are recording a ~2 minute launch film for Writing Studio Online with browser-use.
The app is the online studio at /index.html. This document is the script and the source of truth.

Environment: 1600x1000 viewport, deviceScaleFactor 2, 60 fps, light theme, fresh profile,
clipboard and downloads granted, browser chrome hidden. Record each scene as a separate clip.

Follow Scenes 1-9 in order. Use the exact selectors and fallbacks in this document. Before each
action, wait for the target; after each state change, hold 1.2-1.5 s. Move the cursor smoothly.
Do not invent features, do not claim AI/publishing/sync, and do not click AI, Save to post, or
Ctrl+S in Draw mode. Do not speed up or edit the footage; record clean takes.

Deliver: s01-cold-open, s02-preview-edit, s03-equation, s04-connectors, s05-stickers-groups,
s06-export, s07-present, s08-pdf-quote, s09-close, plus timeline.md listing each clip's in/out,
the selector used, the visible result, and any fallback taken. If a shot fails twice, keep the
clip, note it, and continue. Accuracy over coverage.
```

**Take discipline**

- Record each scene as its own clip. Do not try to do the whole film in one pass.
- Hold 1.2–1.5 s after every meaningful state change (panel opens, toast, export preview).
- Move the cursor in 2–3 smooth steps before clicking; never teleport.
- Use `fill()` for the long note body, then type one short sentence on camera. Typing 100
  words in real time is dead air; a jump-cut fill plus live typing reads as speed.
- If a shot fails twice, keep the clip, note the timestamp, and move on. The edit can drop it.

---

## 3. Feature map

The left column is the scene where the feature appears in the script below.

| Scene | Feature | What is genuinely good about it | Exact surface |
| --- | --- | --- | --- |
| 2 | **Preview is also an editor** | Click any word in the rendered preview and the Markdown source caret jumps to that word; the source line flashes. This removes the usual preview/source hunting and makes the preview feel editable. | `#previewContent`, `#noteBody` |
| 3 | **Equations survive the round trip** | Paste an equation copied from KaTeX, MathJax, MathML, a `data-tex` attribute, an image alt text, or plain linear text. The write pane inserts LaTeX; the canvas creates **editable rich text** at 2× resolution, not a screenshot. Double-click still shows the TeX. | `math-paste.js`, `#noteBody`, `#drawCanvas` |
| 4 | **Connectors that stay attached** | Draw between shapes; both ends snap to one of 8 anchors and remain bound when either shape moves. Sharp, curved or elbow routing; double-click adds waypoints; independent start/end heads. | Arrow/line tools, style panel |
| 4 | **Animated flow** | Dashed or dotted connectors animate their direction by default. The motion survives as an animated SVG export, with a reduced-motion guard. | `#flowToggle`, area export |
| 5 | **555 built-in stickers** | 11 categories of system-design and company marks, searchable, with paired logo-only / logo-and-name variants, drag-or-click placement, recents, and image-to-sticker upload. | `#drawStickersBtn`, `#stickerSearch`, `#stickersGrid` |
| 5 | **Merge, then reach inside** | Merge 2+ elements into one entity that moves, copies and deletes as a unit. **Alt-click** reaches a single member without unmerging; Alt-click also cycles stacked elements. Unmerge restores them. | `#drawMerge`, `#drawUnmerge` |
| 6 | **Whole-canvas export** | Exports the union of every element, re-rendered at 1×/2×/3× as lossless PNG or JPG 95%, on paper or transparent. Live dimensions, live thumbnail, copy PNG. This is the "clean asset" button. | `#drawExportScene` |
| 7 | **Present and annotate without marking the notes** | Fullscreen preview with pointer, pen, highlighter and laser. Laser fades point-by-point. Annotations are temporary: leaving fullscreen or re-rendering the preview clears them. | `#previewFocusBtn`, `#presentBar` |
| 8 | **A paper becomes a quote** | Paste an arXiv `/abs/` link (auto-rewritten to `/pdf/`) or a PDF; import up to 20 pages or a page range. Text items stay on the page element, and the **Quote** tool turns a dragged passage into a Markdown blockquote. | `#drawPdf`, `#pdfUrlInput`, Quote tool |
| 9 | **Local-first notebook** | Notes, drawings, images and PDF pages live in IndexedDB. Titles come from the first line; the rail shows word counts or "Drawing". Reload restores the last note and mode. No account; your notes stay in this browser. | `#noteList`, IndexedDB |
| 9 | **Portable download** | Download the note as `.md`, or as `.zip` with images moved to `<name>_files/`, links rewritten, and duplicate images de-duplicated. | `#downloadBtn` |
| — | **Markdown + KaTeX, live** | The baseline, shown rather than announced: headings, lists, tables, code, quotes and display math update as you type. | `#previewContent` |
| — | **Paste an image into prose** | Paste a screenshot or copied diagram into the note; it becomes a short `note-image-N.png` token that the preview resolves, and the zip turns into a real file. | `#noteBody` paste |
| — | **Area export + animated SVG** | Drag a crop around one part of the canvas, download PNG, copy the image, or — when the crop contains flowing dashed/dotted strokes — copy/download an animated SVG. | `#drawExport` |
| — | **Hand-drawn styling** | Stroke and fill swatches, hachure fill, three roughnesses, sharp/round edges, 4 fonts, 4 text sizes, opacity and alignment. The Virgil hand font is what makes the canvas feel like paper. | `#drawStyles` |
| — | **Diagram into the note** | Copy a crop as PNG (or an animated SVG), switch to Write, paste; the preview shows the diagram and the zip exports it as a real file. | Export → Copy, note paste |

**Also implemented, but not hero moments:** select/hand/rectangle/diamond/ellipse/line/arrow/
pen/highlighter/laser/eraser/text tools; undo/redo; drag-to-pan, scroll-to-pan, Ctrl/Cmd+wheel
zoom and fit; 8 anchor points; independent start/end heads and 5 head styles;
sharp/curved/elbow paths; waypoints;
styling (stroke and fill swatches, none/solid/hachure, 3 widths, 3 dash patterns, opacity,
sharp/round edges, 4 fonts, 4 sizes, alignment, 3 roughnesses); drag-and-drop images and PDFs;
image paste in prose; note delete (which also deletes its drawing); save status; light/dark
theme; the responsive note rail; Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z, Ctrl/Cmd+D duplicate, Ctrl/Cmd+A,
Ctrl/Cmd+C/V, arrow-key nudge (1 px, 10 px with Shift), and Space-to-pan.

**Not in the online build:** accounts, sync, folders, note search, publishing, AI explanations,
saving diagrams to a post, and a split Write/Draw view. Do not promise these on camera.

---

## 4. The features in more detail

Use this section to answer "what should I actually show, and why is it better?" It is also
the source of truth for captions.

### 4.1 Preview → source

Every rendered block carries its source line. Clicking a word in the preview resolves the
clicked character to a caret offset, scrolls `#noteBody` to the matching line, places the
caret on that word, and flashes the line for a moment. It is inert in fullscreen, where the
same click is used for selecting text while presenting.

**Show:** click the first word of the first paragraph, not a heading. The caret and flash
land on that exact sentence while the preview stays put. Then type one word to prove the
round trip is live.

### 4.2 Equation recovery

`math-paste.js` first respects explicit `$…$` / `$$…$$` on the clipboard, then reads
`data-tex`/`data-latex`, MathJax scripts, wiki image alt text, KaTeX/MathJax annotations and
MathML; as a last resort it converts linear notation from the visible glyphs. It returns TeX,
not a picture.

- In **Write**, the TeX is inserted as inline or display math and rendered by KaTeX.
- In **Draw**, it creates a rich-text element rendered at 2× and stored as editable text. A
  double-click opens the TeX source; font, size and colour re-render it.

**Show:** copy a rendered formula from the preview itself, paste it onto the canvas, drag it
clear of the diagram, double-click to reveal the TeX, Escape. The narration is "not a
screenshot" — the double-click is the proof.

### 4.3 Connectors, routing and flow

- Ends snap to 8 anchors on a shape and stay bound through moves, resizes and group moves.
- Hold **Shift** while drawing to lock to 45°.
- **Path:** sharp, curved or elbow. Elbow routing is automatic; double-click a connector to
  add waypoints (elbow routes recalculate around them).
- **Start head / End head:** none, arrow, triangle, bar, dot — independently.
- **Line:** solid, dashed, dotted. Dashed/dotted turns on **Animate flow** by default; the
  toggle is in the style panel.
- Animated SVG export is available only when the exported crop contains a flowing stroke.

**Show:** complete the missing `Vector DB → LLM` connector, set it to elbow + dashed, let the
dashes move, then drag the `Vector DB` box and let both connectors follow.

### 4.4 Stickers

555 stickers in 11 categories: AWS (36), Google Cloud (20), Azure (22), Cloud & DevOps (78),
Networking (43), Operating Systems (50), Databases (65), AI/ML (52), Architecture & Pipelines
(57), AI Companies (54), Big Tech (78). Brands with a real mark ship two variants; the grid
shows one card and opens a small picker for "Logo only" or "Logo + name". Search covers label
and category. Clicking cascades from the middle of the view; dragging drops under the cursor.
"Your stickers" accepts any image up to 12 MB, frames it like a paper card, and makes it
reusable for the session.

**Show:** open the panel, pause on the grid, search `Pinecone`, click the result, drag it onto
the vector-store box. One search is more convincing than a long scroll.

### 4.5 Merge and nested access

Merging assigns a shared group id. The group is selected, moved, copied and deleted as one
entity. **Alt-click** a member to select only that member (and to cycle through stacked
elements at the same point). Unmerge removes the grouping. Groups with fewer than two members
are pruned.

**Show:** Shift-click four boxes, Merge, drag the cluster a few pixels and back, Alt-click one
box so the selection tightens to it, Unmerge, click empty canvas.

### 4.6 Whole-canvas export

The export uses the union bounds of every element, with padding, and re-renders at the chosen
scale rather than upscaling a screenshot. Formats: PNG (lossless) or JPG (quality 0.95).
Scales: 1×, 2×, 3×. Background: paper or transparent (transparent is PNG-only; JPG falls back
to paper). The dialog shows live dimensions and a live thumbnail. **Copy** always copies PNG.

**Show:** open the dialog, click 3×, click Transparent, pause on the dimensions, Download.
Do not open the export from a note with nothing on the canvas — it toasts "Draw something
first".

### 4.7 Present and annotate

Fullscreen preview replaces the editor with the rendered note and a presentation bar:
pointer, pen, highlighter, laser, undo, clear. The laser is a fading trail, not a static
line. The ink lives on a temporary overlay; it is discarded when you leave fullscreen or when
the preview re-renders. Escape returns to the pointer, then exits.

**Show:** circle the opening paragraph with the pen, underline "library card" with the
highlighter, circle the equation with the laser, exit, and hold the clean page. The absence of
marks is the punchline.

### 4.8 PDFs and quotes

Paste an arXiv abstract URL and it is rewritten to the PDF URL; the server's `/api/proxy-pdf`
route fetches it CORS-free. Or upload a local PDF. Choose all pages (first 20) or a range like
`1-3,5`. Pages render at 660 CSS px width (1320 device px). Large PDFs are compressed. Text
items are kept on the page element so the **Quote** tool can select a dragged passage and copy
it as `> …` Markdown.

**Show:** import page 1 of `https://arxiv.org/abs/1706.03762`, highlight one sentence, drag the
Quote tool over another, paste into a note, and let the blockquote render. The quote only
works on text-based PDFs; say so if a scan returns nothing.

### 4.9 The notebook and portability

- IndexedDB database `writing-studio-online`, key-value store. Notes are debounced and flushed
  on page hide.
- Titles derive from the first line; word count or "Drawing" appears in the rail.
- Deleting a note deletes its drawing scene.
- Download: `.md` when there are no images; `.zip` when there are. In the zip, images move to
  `<name>_files/`, links are rewritten, and repeated images are stored once.
- Last open note and per-note Write/Draw mode are remembered.

**Show:** the rail with two notes, reload, the note returns exactly as it was. This is the
closing proof, not a feature tour.

---

## 5. The 2 minute script

Times are for the edit, not the raw take. Record longer and cut to these marks.

### Scene 1 — Cold open (0:00–0:07)

**Picture:** light theme, `How RAG works` open in Write with preview on the right. Cursor
drifts to the Draw tab, clicks, rests one beat on the finished diagram, clicks back to Write.

**Browser-use actions**

1. Wait for `#noteTitle` to have value `How RAG works` and `#previewContent` to be visible.
2. Click `.mode-tab[data-mode="draw"]`; wait 500 ms; hold.
3. Click `.mode-tab[data-mode="write"]`; wait for `#previewContent`; hold 1 s.

**VO:** "Most writing tools make you choose: words, or pictures. Writing Studio refuses."

**Caption:** `write · draw · teach`

**Fallback:** if the diagram is not built yet, stay in Write and skip the Draw flash. The line
still works over the preview.

---

### Scene 2 — The preview edits back (0:07–0:25)

**Picture:** cursor at the end of the note. Type a short sentence; the preview updates as the
words land. Then click the first word of the first paragraph in the preview; the source pane
scrolls and flashes that line.

**Browser-use actions**

1. Click `#noteBody`; press `Control+End` (or `Meta+ArrowDown`).
2. Type: `\n\nThe diagram is the argument.` — let the preview update with each keystroke.
3. Scroll `#previewContent` to the top if needed. Locate the paragraph beginning `Retrieval is
   the trick.` and click its first line near the left edge (about 6 px in, vertically centred
   on the first line) so the hit lands on the word **Retrieval**.
4. Hold 1.5 s on the source flash, then type ` Live.` at the caret.

**VO:** "Write in Markdown. Tables, quotes, code, maths — the preview keeps up. And when a
sentence feels wrong, click it in the preview. The editor lands on the exact word. No
hunting."

**Caption:** `the preview is a second editor`

**Fallback:** clicking the paragraph's first line is enough even if the word is off by a
character; the caret still moves to that line. If the flash is missed, click the table cell
`Retrieve` and hold.

---

### Scene 3 — The equation that stays editable (0:25–0:40)

**Picture:** preview's display equation gets selected and copied. Switch to Draw; paste. The
formula appears as crisp canvas text, selected. Drag it into a clear area; double-click to
show the TeX; Escape.

**Browser-use actions**

1. In `#previewContent`, select the display formula (drag from the left of the formula to the
   right, or triple-click it). Press `Control+C` / `Meta+C`.
2. Click `.mode-tab[data-mode="draw"]`; wait for `#drawCanvas`.
3. Click an empty spot on the canvas, then press `Control+V` / `Meta+V`.
4. The formula is placed at the centre of the view and selected. Drag it by its middle to a
   blank lower-left area. Do not drop it on a shape.
5. Double-click the formula; the text editor shows the `$$…$$` source. Hold 1 s. Press Escape.

**VO:** "Equations survive the trip. Copy one from any page — or from your own preview — and
paste it onto the canvas. It arrives as crisp, editable text, not a screenshot."

**Caption:** `paste the equation, keep the source`

**Fallback:** if the clipboard route fails, press `t` for the text tool, click a blank spot,
type `$$\mathrm{softmax}(QK^\top/\sqrt{d_k})V$$`, Escape. It is the same result; the copy is
just a better story. The exact TeX is in Appendix A.

---

### Scene 4 — Connectors that hold (0:40–0:58)

**Picture:** the four boxes (Prompt, Embeddings, Vector DB, LLM) with three arrows. Draw the
missing Vector DB → LLM connector. It snaps to both shapes. Set elbow + dashed; the dashes
flow. Drag the Vector DB box; both connectors stay attached.

**Browser-use actions**

1. Click `[data-tool="arrow"]`.
2. Drag from the centre of `Vector DB` to the centre of `LLM` (or edge to edge; either binds).
   Use 12 intermediate mouse moves.
3. Press `v` (select), click the new connector near its midpoint.
4. In `#drawStyles`, click `[data-path="elbow"]`, then `[data-stroke="dashed"]`. Confirm
   `#flowToggle` is pressed; if not, click it.
5. With the select tool, drag the `Vector DB` box 40 px right and 30 px up. Hold 1.5 s while
   the elbow reroutes.
6. Press Escape / click empty canvas.

**VO:** "Connectors snap to the shape, not the pixel. Elbow routes turn corners. Dashed lines
animate to show direction. Move a box — the diagram holds together."

**Caption:** `connectors that stay attached`

**Fallback:** if the drag creates a line but no binding, drag from the shape's edge anchor to
the other shape's edge. If `[data-path="elbow"]` is not visible, press `v` and click the
connector's middle again; the style panel only appears for a selection.

---

### Scene 5 — Icons, groups, and the thing inside (0:58–1:16)

**Picture:** sticker panel opens on a dense grid. Search `Pinecone`. Click the card; the
sticker appears. Drag it onto the vector-store box. Close the panel. Shift-click the four
boxes, Merge, move the cluster, Alt-click one member, Unmerge.

**Browser-use actions**

1. Click `#drawStickersBtn`; wait for `#stickersGrid .sticker-item`.
2. Click `#stickerSearch`; type `Pinecone`; wait for the filtered grid.
3. Click the first `.sticker-item[data-sticker]`. It lands in the middle of the view.
4. Drag the sticker by its centre next to the `Vector DB` label. Click `#stickersClose`.
5. Click the `Prompt` box; Shift-click `Embeddings`, `Vector DB`, `LLM`.
6. Click `#drawMerge`.
7. Drag the cluster 20 px down and 20 px right; hold.
8. Alt-click the `Embeddings` box. Hold 1 s on the tighter selection.
9. Click `#drawUnmerge`; click empty canvas.

**VO:** "Drag in a real system-design icon — 555 are built in. Group a cluster, move it as
one, and Alt-click to reach a single element inside."

**Caption:** `555 stickers · merge · Alt-click inside`

**Fallback:** if Shift-click multi-select misses, drag a marquee around all four boxes from
blank space above-left to below-right. If the sticker's brand has two variants, a small picker
opens; choose "Logo + name" (the first option). If `#drawUnmerge` is not visible after the
Alt-click, marquee the cluster again and click it.

---

### Scene 6 — The clean asset (1:16–1:29)

**Picture:** Export canvas dialog. Click 3×, then Transparent. The preview and dimensions
update. Download. Toast confirms.

**Browser-use actions**

1. Click `#drawExportScene`; wait for `#sceneExportPanel`.
2. Click `#sceneExportScales [data-scale="3"]`.
3. Click `#sceneExportBackgrounds [data-bg="transparent"]`.
4. Hold 1.5 s on the live thumbnail and the `… × … px · PNG (lossless)` metadata.
5. Click `#sceneExportDownload`; wait for the toast. Close the panel if it stays open.

**VO:** "Export the whole canvas at 3× — transparent PNG, JPG, or paper. One diagram, ready
for a deck, a post, or a slide."

**Caption:** `the whole canvas. 3×. transparent.`

**Fallback:** if the dialog opens with no thumbnail, the canvas is empty — go back and confirm
the diagram exists. If the download shelf appears despite prefs, crop it out in post; the
toast is the proof.

---

### Scene 7 — Teach it, then leave no trace (1:29–1:45)

**Picture:** Write tab, fullscreen preview. Pen circles the opening paragraph. Highlighter
underlines "library card". Laser circles the equation and fades. Exit. The page is clean.

**Browser-use actions**

1. Click `.mode-tab[data-mode="write"]`; wait for `#previewContent`.
2. Click `#previewFocusBtn`; wait for `#presentBar` visible and fullscreen.
3. Click `[data-ann="pen"]`; drag a loose circle around the first paragraph.
4. Click `[data-ann="highlighter"]`; drag a horizontal stroke under `library card`.
5. Click `[data-ann="laser"]`; press and move in a circle around the display equation; release.
   Hold 1 s while the trail fades.
6. Click `#previewExitBtn` (or press Escape twice). Hold 1.5 s on the clean preview.

**VO:** "Present your notes full screen. Pen, highlighter, laser. Mark them up live. Leave —
and the notes are untouched."

**Caption:** `mark it up. leave no marks.`

**Fallback:** if fullscreen is blocked, use the browser's fullscreen permission or record the
large preview without entering fullscreen; the annotations still appear. Do not annotate the
source editor — the overlay only exists in the preview.

---

### Scene 8 — A paper becomes a quote (1:45–2:04)

**Picture:** new note `Attention — close read`. Draw tab, PDF panel. Paste an arXiv abstract
link; Load. Choose one page; Import. A paper page lands. Highlighter across a sentence. Quote
tool drags another sentence. Switch to Write; paste. The blockquote renders.

**Browser-use actions**

1. Click `#newNoteBtn`; click `#noteTitle`; type `Attention — close read`.
2. Click `.mode-tab[data-mode="draw"]`; wait for `#drawCanvas`.
3. Click `#drawPdf`; wait for `#pdfPanel`.
4. Click `#pdfUrlInput`; type `https://arxiv.org/abs/1706.03762`; click `#pdfUrlSubmit`.
   Wait for the page count / "Load" to finish (up to 20 s).
5. Click `#pdfChoiceSome`; click `#pdfPages`; type `1`; click `#pdfImport`.
   Wait for the panel to close and the page to appear (5–15 s).
6. Click `[data-tool="highlight"]`; drag across a visible sentence on the page.
7. Click `[data-tool="quote"]`; drag across a different sentence. Wait for the "Quote copied"
   toast.
8. Click `.mode-tab[data-mode="write"]`; click `#noteBody`; press `Control+End`; press
   `Control+V`.
9. Scroll `#previewContent` to the quote if needed, then hold on the rendered `> …` blockquote.

**VO:** "For close reading, pull a paper straight from arXiv. Highlight it. Quote a passage,
and paste it into your notes."

**Caption:** `a paper becomes a quote`

**Fallback:** use a local PDF via `#pdfInput` if the network or proxy fails. If the quote toast
says nothing was found, the page is a scan without a text layer; use a text-based PDF.
The quote is copied as `> ` lines, so it pastes as a blockquote.

---

### Scene 9 — Close (2:04–2:14)

**Picture:** the note rail with both notes (one "Drawing", one word count). Reload. The note
returns exactly as it was. End card.

**Browser-use actions**

1. Point at `#noteList`; hover the two notes for a beat.
2. Press `Control+R` / `Meta+R`; wait for `#noteTitle` and `#previewContent`.
3. Hold 2 s on the restored note.
4. Cut to the end card.

**VO:** "Everything saves in your browser as you go. No account. Your writing never leaves
this browser. Close the tab — come back, and it's all still here."

**Caption:** `local-first. no account.`

**End card:** `Writing Studio Online` / `write · draw · teach` / the deployed URL.

---

## 6. Pre-flight build

Do this **before** the recorded takes. It is not in the film.

### 6.1 The note

Create a note, set the title to `How RAG works`, and fill the body with the copy in Appendix A.
The first word of the first paragraph is deliberately `Retrieval` so the preview click is easy
to aim at. The display equation is the one copied in Scene 3.

### 6.2 The diagram

Switch to Draw, set canvas zoom to 100% (`#drawZoomLabel`), and build this scene. Coordinates
are fractions of the `#drawCanvas` bounding box, so they survive a different viewport.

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

Style the boxes consistently: rounded edges, paper fill, solid 2 px ink stroke, `Virgil` or
the hand font for labels, `M` or `L` size. A little roughness is good; the product is meant to
look hand-drawn, not CAD.

Set the title big (`XL`, hand font) and the shape labels medium. If the style panel covers the
right edge of the canvas, shift the whole composition 4% left before recording.

### 6.3 The paper note

Do not build it in advance unless you want two notes on the rail for the close. Scene 8 creates
it live. Pre-download a fallback PDF to the desktop so the take is not blocked by the network.

### 6.4 Reset the view

After building, reload once. This clears undo history and restores the saved pan/zoom. Then
click Draw and wait for `#drawCanvas` (the canvas mounts lazily on the first Draw switch),
click Write, and leave the app there. The canvas is now mounted for the take. Confirm:

- `#noteTitle` = `How RAG works`
- Write mode active, preview visible
- Draw mode shows the four boxes and three arrows
- No selection, no open panels, no toasts

---

## 7. Browser-use runbook

### 7.1 Selectors

**Shell and notebook**

`#noteList`, `.note-item`, `#newNoteBtn`, `#noteTitle`, `#noteBody`, `#wordCount`,
`#downloadBtn`, `#themeBtn`, `.mode-tab[data-mode="write"]`, `.mode-tab[data-mode="draw"]`,
`#previewBtn`, `#previewFocusBtn`, `#previewContent`, `#presentBar`, `#previewExitBtn`,
`[data-ann="pointer|pen|highlighter|laser"]`, `#annUndo`, `#annClear`.

**Canvas**

`#drawCanvas`, `#drawStage`, `#drawStyles`, `#drawMerge`, `#drawUnmerge`,
`#drawUndo`, `#drawRedo`, `#drawZoomLabel`, `#drawFit`, `#drawStatus`, `#drawCount`,
`[data-tool="select|hand|rect|diamond|ellipse|line|arrow|pen|highlight|laser|eraser|text|quote"]`,
`#flowToggle`, `[data-path="sharp|curved|elbow"]`, `[data-stroke="solid|dashed|dotted"]`,
`#startHeads`, `#endHeads`.

**Stickers**

`#drawStickersBtn`, `#drawStickers`, `#stickerSearch`, `#stickerCategory`, `#stickersGrid`,
`.sticker-item[data-sticker]`, `#stickersUpload`, `#stickersClose`.

**PDF**

`#drawPdf`, `#pdfPanel`, `#pdfUrlInput`, `#pdfUrlSubmit`, `#pdfChoiceAll`, `#pdfChoiceSome`,
`#pdfPages`, `#pdfImport`, `#pdfInput`, `#pdfCancel`, `#pdfNote`.

**Export**

`#drawExport`, `#drawExportScene`, `#sceneExportPanel`, `#sceneExportThumb`,
`#sceneExportMeta`, `#sceneExportFormats`, `#sceneExportScales`, `#sceneExportBackgrounds`,
`#sceneExportDownload`, `#sceneExportCopy`, `#sceneExportCancel`;
`#exportPanel`, `#exportThumb`, `#exportTitle`, `#exportCopy`, `#exportDownload`,
`#exportDownloadSvg`, `#exportCopySvg`, `#exportRetake`, `#exportCancel`.

If an ID is missing, fall back to role + accessible name: the buttons are labelled
"New note", "Preview", "Present", "Stickers", "PDF", "Export canvas", "Download PNG", etc.
Do not guess a coordinate for a button; use the element box.

### 7.2 Canvas gestures

- Compute the box once per scene:
  `box = await page.locator("#drawCanvas").boundingBox()`, then
  `P(fx, fy) = (box.x + box.width*fx, box.y + box.height*fy)`.
- Every drag: `mouse.move(start)`, `mouse.down()`, 8–14 `mouse.move` steps, `mouse.up()`.
- Use 60–80 ms between the two clicks of a double-click.
- Multi-select: hold `Shift` across clicks, release after the last.
- Nested access: hold `Alt` for the click only; release immediately.
- After drawing, press `v` to return to select; `Escape` cancels an in-progress or text edit.
- If the style panel does not appear, the element is not selected. Click it once; do not
  assume the tool did it.

### 7.3 Clipboard

Grant permissions at context creation. If copy/paste silently fails:

- Copy: `navigator.clipboard.writeText` may work even when rich HTML does not. But an equation
  copied as plain text still recovers via linear notation; use `Ctrl+C` on the selection.
- Paste: use the keyboard, not `insertText`; the paste handler listens for the real event.
- If paste is blocked entirely, use the text-tool fallback in Scene 3 and keep the shot.

### 7.4 PDFs

- Prefer the URL flow: no OS file dialog, and the arXiv rewrite is part of the story.
- Allow up to 20 s for fetch and 15 s for render. Do not click Import twice; the button
  disables while busy.
- Max 20 pages per import. `Some pages` accepts `1`, `1-3`, `1,4,7`.
- The text quote needs a text layer. If the page renders but Quote finds nothing, switch to a
  text-based PDF; do not fake it.
- If the proxy fails, use `#pdfInput` with a local file and say "or drop in your own PDF" in
  the caption.

### 7.5 Downloads and fullscreen

- Set `acceptDownloads: true` and a known download directory before launch.
- Hide the download shelf in browser prefs; otherwise frame it out.
- Fullscreen may require a user gesture; the click on `#previewFocusBtn` is that gesture. If
  the browser refuses, record the normal preview and crop; the overlay still works.
- Escape exits pointer mode first, then fullscreen. If in doubt, click `#previewExitBtn`.

### 7.6 Screen-recording settings

- 60 fps, high bitrate (20–30 Mbps) for the canvas's thin lines.
- Disable notifications, updates, and screen savers.
- Record a 3-second clean plate of the empty paper background for transitions.
- Capture a separate cursor pass if the recorder can; otherwise add a 24 px soft highlight in
  post at the recorded coordinates.
- Keep raw clips and a timestamp log: `scene`, `in`, `out`, `selector`, `result`.

---

## 8. Edit notes

- Cut on the click, not after it. Let the state change land, then cut.
- Speed-ramp the long operations (PDF import, note fill) at 4–6×; keep the toast readable.
- Captions sit bottom-left, one line, lowercase, paper-coloured pill with ink text.
- Do not add UI sound effects; a quiet room tone and one soft pad are enough.
- The only "effect" is a 6 px push-in on the preview click and the export dialog. Everything
  else is a straight screen.
- End card: hold 2.5 s, no music sting.

**Deliverables**

1. `writing-studio-online-launch-16x9.mp4` — 1600×1000 or 1920×1080, H.264, 60 fps.
2. `writing-studio-online-launch-captions.srt` — the captions above.
3. `writing-studio-online-launch-thumb.png` — the diagram + equation frame, exported at 3×.
4. Optional 9:16 cut: Scenes 2, 3, 4, 7 stacked with captions.

---

## Appendix A — demo note copy

Paste this into `#noteBody` after setting the title. The first word is intentionally
`Retrieval`.

```markdown
## Retrieval, not memorization

Retrieval is the trick. A language model answers from its weights; a retriever gives it a library card.

The question becomes a vector, the vector finds neighbours, and the neighbours become context:

$$\mathrm{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}}\right)V$$

| Stage | What happens | Runs in |
| --- | --- | --- |
| Embed | text → vectors | the model |
| Retrieve | nearest neighbours | the index |
| Generate | answer with context | the model |

> The model supplies the language. The library supplies the truth.
```

Equation TeX for the fallback:

```tex
\mathrm{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}}\right)V
```

arXiv demo URL: `https://arxiv.org/abs/1706.03762` (the PDF is fetched through the app's
`/api/proxy-pdf` route).

---

## Appendix B — the 45-second cut

If the launch needs a short social cut, keep:

1. **0:00–0:07** cold open (Write ↔ Draw flash).
2. **0:07–0:16** click-to-source.
3. **0:16–0:25** equation paste + double-click.
4. **0:25–0:38** draw the missing connector, elbow + dashed + flow, move the box.
5. **0:38–0:45** fullscreen pen/laser, exit clean, end card.

Drop the sticker, merge, export and PDF beats; they are the "watch the full film" material.
