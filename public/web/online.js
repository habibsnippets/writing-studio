/* ============================================================
   Writing Studio — online studio
   Notes and diagrams are kept in the browser (IndexedDB, see
   store.js), so they survive a reload and are only removed when
   the visitor deletes them. Nothing is sent to a server. The
   canvas engine is the same one the local app uses.
   ============================================================ */

import { mountCanvas } from "./canvas.js?v=20261122";
import { mathFromClipboard } from "../math-paste.js?v=20261122";
import { kvGet, kvSet } from "./store.js";

/* --- dom ---------------------------------------------------- */

const $ = (id) => document.getElementById(id);
const app = $("app");
const rail = $("rail");
const noteList = $("noteList");
const noteCount = $("noteCount");
const newNoteBtn = $("newNoteBtn");
const railToggle = $("railToggle");
const titleInput = $("noteTitle");
const modeTabs = $("modeTabs");
const previewBtn = $("previewBtn");
const downloadBtn = $("downloadBtn");
const themeBtn = $("themeBtn");
const writePane = $("writePane");
const writeToolbar = $("writeToolbar");
const writeImageInput = $("writeImageInput");
const drawPane = $("drawPane");
const drawSurface = $("drawSurface");
const noteBody = $("noteBody");
const preview = $("notePreview");
const wordCount = $("wordCount");
const footHint = $("footHint");
const toastEl = $("toast");
const drawCount = $("drawCount");

/* --- state -------------------------------------------------- */

/** @type {{id: string, title: string, body: string, mode: "write"|"draw", drew: boolean}[]} */
const notes = [];
let activeId = null;
let previewOn = window.innerWidth >= 1000;
let canvasApi = null;
let toastTimer = 0;

const uid = () =>
  (crypto.randomUUID && crypto.randomUUID()) ||
  `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const activeNote = () => notes.find((note) => note.id === activeId) || null;

/* --- notebook storage ---------------------------------------- */

const NOTES_KEY = "notes";
let saveTimer = 0;
/* Nothing may be written before the stored notebook has been read, or a save
   triggered while the page is still starting up would overwrite it with an
   empty list. */
let notebookLoaded = false;

/* The whole notebook is written at once: notes, their text, any embedded
   images and which note was open. IndexedDB has room for the images that
   would not fit in localStorage. */
function saveNotes() {
  clearTimeout(saveTimer);
  if (!notebookLoaded) return;
  kvSet(NOTES_KEY, JSON.stringify({ notes, activeId, savedAt: Date.now() })).catch(() => {});
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNotes, 250);
}

async function loadNotes() {
  let data = null;
  try {
    data = JSON.parse((await kvGet(NOTES_KEY)) || "null");
  } catch {
    data = null;
  }
  if (!Array.isArray(data?.notes) || !data.notes.length) return false;

  for (const saved of data.notes) {
    if (!saved || typeof saved !== "object") continue;
    notes.push({
      id: String(saved.id || uid()),
      title: String(saved.title || ""),
      body: String(saved.body || ""),
      mode: saved.mode === "draw" ? "draw" : "write",
      drew: !!saved.drew,
      images: Array.isArray(saved.images) ? saved.images.filter((src) => typeof src === "string") : [],
      updated: Number(saved.updated) || Date.now(),
    });
  }
  if (!notes.length) return false;

  activeId = notes.some((note) => note.id === data.activeId) ? data.activeId : notes[0].id;
  return true;
}

/* --- helpers ------------------------------------------------ */

function toast(message, ms = 2600) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add("is-on"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("is-on");
    setTimeout(() => { if (!toastEl.classList.contains("is-on")) toastEl.hidden = true; }, 220);
  }, ms);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
}

/* Only links that cannot run script. Relative paths are fine too. */
function safeUrl(raw) {
  const url = String(raw || "").trim();
  if (/^(?:https?:|mailto:|data:image\/)/i.test(url)) return escapeHtml(url);
  if (/^[./#]/.test(url) && !/^\/\//.test(url)) return escapeHtml(url);
  return "#";
}

/* --- markdown ----------------------------------------------- */

const INLINE_MATH_RE = /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<![\\$])\$(?![\s$])[^\n$]+?(?<![\s\\])\$(?![\d$])/g;

function mathHtml(expr) {
  const display = expr.startsWith("$$") || expr.startsWith("\\[");
  let tex = expr;
  if (/^\$\$[\s\S]*\$\$$/.test(expr)) tex = expr.slice(2, -2);
  else if (/^\\\[[\s\S]*\\\]$/.test(expr)) tex = expr.slice(2, -2);
  else if (/^\\\([\s\S]*\\\)$/.test(expr)) tex = expr.slice(2, -2);
  else if (/^\$[\s\S]*\$$/.test(expr)) tex = expr.slice(1, -1);
  if (!window.katex?.renderToString || !tex.trim()) return escapeHtml(expr);
  try {
    const rendered = window.katex.renderToString(tex, {
      displayMode: display,
      throwOnError: false,
      strict: "ignore",
      /* MathML keeps a copyable source annotation; data-tex is a second
         copy for browsers that omit the hidden MathML from the clipboard. */
      output: "htmlAndMathml",
    });
    return rendered.replace('<span class="katex"', `<span class="katex" data-tex="${escapeHtml(tex)}"`);
  } catch {
    return `<code>${escapeHtml(expr)}</code>`;
  }
}

function inlineMd(raw, imageUrl = (url) => url) {
  const codes = [];
  const maths = [];
  let text = String(raw).replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0000${codes.length - 1}\u0000`;
  });
  text = text.replace(INLINE_MATH_RE, (expr) => {
    maths.push(expr);
    return `\u0001${maths.length - 1}\u0001`;
  });
  text = escapeHtml(text);

  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,
    (_, alt, url) => `<img src="${safeUrl(imageUrl(url))}" alt="${escapeHtml(alt)}">`);
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_, label, url) => `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`);
  text = text.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  text = text.replace(/(^|[\s(])_([^_\n]+)_/g, "$1<em>$2</em>");
  text = text.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
  text = text.replace(/\u0000(\d+)\u0000/g, (_, index) => `<code>${escapeHtml(codes[Number(index)])}</code>`);
  text = text.replace(/\u0001(\d+)\u0001/g, (_, index) => mathHtml(maths[Number(index)]));
  return text;
}

const LIST_UL = /^\s*[-*+]\s+(.*)$/;
const LIST_OL = /^\s*(\d+)[.)]\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line) {
  return line.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((cell) => cell.trim());
}

function renderMarkdown(source, imageUrl = (url) => url) {
  const lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i += 1; continue; }

    /* Display maths can span lines, so collect it before paragraph parsing. */
    if (/^\s*\$\$/.test(line)) {
      let tex = line.replace(/^\s*\$\$/, "");
      i += 1;
      if (/\$\$\s*$/.test(tex)) {
        tex = tex.replace(/\$\$\s*$/, "");
      } else {
        const parts = [tex];
        while (i < lines.length && !/\$\$\s*$/.test(lines[i])) parts.push(lines[i++]);
        if (i < lines.length) {
          parts.push(lines[i].replace(/\$\$\s*$/, ""));
          i += 1;
        }
        tex = parts.join("\n");
      }
      tex = tex.trim();
      out.push(tex ? `<div class="math-block">${mathHtml(`$$${tex}$$`)}</div>` : "");
      continue;
    }

    const fence = line.match(/^\s*```+\s*([\w-]*)\s*$/);
    if (fence) {
      const code = [];
      i += 1;
      while (i < lines.length && !/^\s*```+\s*$/.test(lines[i])) code.push(lines[i++]);
      i += 1;
      out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${inlineMd(heading[2].replace(/\s+#+\s*$/, ""), imageUrl)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push("<hr>");
      i += 1;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      out.push(`<blockquote>${renderMarkdown(quote.join("\n"), imageUrl)}</blockquote>`);
      continue;
    }

    /* Pipe tables: header row plus a |---|---| separator. */
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      out.push(
        `<table><thead><tr>${head.map((cell) => `<th>${inlineMd(cell, imageUrl)}</th>`).join("")}</tr></thead>` +
        `<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${inlineMd(cell, imageUrl)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      );
      continue;
    }

    if (LIST_UL.test(line) || LIST_OL.test(line)) {
      const ordered = LIST_OL.test(line);
      const items = [];
      while (i < lines.length) {
        const match = ordered ? lines[i].match(LIST_OL) : lines[i].match(LIST_UL);
        if (!match) break;
        items.push(inlineMd(ordered ? match[2] : match[1], imageUrl));
        i += 1;
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.map((item) => `<li>${item}</li>`).join("")}</${tag}>`);
      continue;
    }

    const paragraph = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|>|```|[-*+]\s|\d+[.)]\s)/.test(lines[i])) {
      paragraph.push(lines[i]);
      i += 1;
    }
    out.push(`<p>${paragraph.map((line) => inlineMd(line, imageUrl)).join("<br>")}</p>`);
  }

  return out.join("");
}

/* --- notes --------------------------------------------------- */

function titleOf(note) {
  const explicit = note.title.trim();
  if (explicit) return explicit;
  const firstLine = note.body
    .split("\n")
    .map((line) => line.replace(/^\s{0,3}#{1,6}\s+/, "").replace(/!\[[^\]]*\]\([^)\s]*\)/g, "").trim())
    .find(Boolean);
  if (!firstLine) return "Untitled note";
  return firstLine.length > 60 ? `${firstLine.slice(0, 60).trim()}…` : firstLine;
}

function wordsIn(note) {
  const text = note.body.trim();
  return text ? text.split(/\s+/).length : 0;
}

function touch(note) {
  if (!note) return;
  note.updated = Date.now();
  scheduleSave();
}

function createNote({ focus = true } = {}) {
  const note = { id: uid(), title: "", body: "", mode: "write", drew: false, updated: Date.now() };
  notes.unshift(note);
  activeId = note.id;
  scheduleSave();
  syncAll({ focus });
  return note;
}

function selectNote(id) {
  if (id === activeId) return;
  const note = notes.find((item) => item.id === id);
  if (!note) return;
  commitDrawCount();
  activeId = id;
  scheduleSave();
  syncAll({ focus: false });
  /* On a phone the rail covers the whole workspace; get out of the way. */
  if (window.innerWidth <= 820) setRail(false);
}

function setRail(on) {
  app.classList.toggle("rail-hidden", !on);
  railToggle.setAttribute("aria-expanded", String(on));
  railToggle.setAttribute("aria-label", on ? "Hide notes" : "Show notes");
}

function removeNote(id) {
  const index = notes.findIndex((note) => note.id === id);
  if (index === -1) return;
  notes.splice(index, 1);
  /* Deleting a note takes its drawing with it; nothing else removes scenes. */
  canvasApi?.dropScene(id);
  scheduleSave();
  if (activeId === id) {
    activeId = notes[0]?.id || null;
    if (!activeId) createNote({ focus: false });
  }
  syncAll({ focus: false });
  toast("Note deleted");
}

/* The canvas reports its element count in its own footer; use it to know
   whether a note holds a drawing worth warning about. */
function commitDrawCount() {
  const note = activeNote();
  if (!note || note.mode !== "draw") return;
  const count = Number.parseInt((drawCount?.textContent || "").replace(/\D+/g, ""), 10);
  if (!note.drew && Number.isFinite(count) && count > 0) {
    note.drew = true;
    scheduleSave();
  }
}

/* --- rendering ----------------------------------------------- */

function renderList() {
  noteList.textContent = "";
  for (const note of notes) {
    const item = document.createElement("li");

    const button = document.createElement("button");
    button.type = "button";
    button.className = `note-item${note.id === activeId ? " is-active" : ""}`;
    button.setAttribute("aria-current", note.id === activeId ? "true" : "false");

    const body = document.createElement("span");
    body.className = "note-item-body";

    const title = document.createElement("span");
    title.className = "note-item-title";
    title.textContent = titleOf(note);

    const meta = document.createElement("span");
    meta.className = "note-item-meta";
    const words = wordsIn(note);
    meta.textContent = note.mode === "draw"
      ? "Drawing"
      : `${words} word${words === 1 ? "" : "s"}`;

    body.append(title, meta);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "note-del";
    del.textContent = "×";
    del.title = "Delete note";
    del.setAttribute("aria-label", `Delete ${titleOf(note)}`);
    del.addEventListener("click", (event) => {
      event.stopPropagation();
      removeNote(note.id);
    });

    button.append(body, del);
    button.addEventListener("click", () => selectNote(note.id));

    item.appendChild(button);
    noteList.appendChild(item);
  }

  noteCount.textContent = String(notes.length);
  document.title = `${titleOf(activeNote())} — Writing Studio online`;
}

/* Pasted diagrams live in the tab as data URLs, but the note body keeps a
   short token so the textarea stays readable. */
const IMAGE_TOKEN = /^note-image-(\d+)\.(?:png|svg)$/;

function imageResolver(note) {
  return (url) => {
    const match = IMAGE_TOKEN.exec(url);
    const stored = match ? note.images?.[Number(match[1]) - 1] : null;
    return stored || url;
  };
}

function renderPreview() {
  const note = activeNote();
  const html = note ? renderMarkdown(note.body, imageResolver(note)) : "";
  preview.innerHTML = html;
}

function renderWords() {
  const words = activeNote() ? wordsIn(activeNote()) : 0;
  wordCount.textContent = `${words} word${words === 1 ? "" : "s"}`;
}

function setPreview(on) {
  previewOn = on;
  document.getElementById("writePane").querySelector(".write-body").classList.toggle("no-preview", !on);
  previewBtn.setAttribute("aria-pressed", String(on));
  previewBtn.title = on ? "Hide the markdown preview" : "Show the markdown preview";
  if (on) renderPreview();
}

function setMode(mode) {
  const note = activeNote();
  if (!note) return;
  if (note.mode === "draw" && mode === "write") commitDrawCount();
  note.mode = mode;

  for (const tab of modeTabs.querySelectorAll(".mode-tab")) {
    const on = tab.dataset.mode === mode;
    tab.classList.toggle("is-active", on);
    tab.setAttribute("aria-selected", String(on));
  }

  downloadBtn.hidden = mode === "draw";
  renderList();

  if (mode === "draw") {
    writePane.hidden = true;
    drawPane.hidden = false;
    ensureCanvas();
    canvasApi.setSlug(note.id);
    canvasApi.open();
    footHint.textContent = "Saved in this browser";
  } else {
    canvasApi?.close();
    drawPane.hidden = true;
    writePane.hidden = false;
    footHint.textContent = "Saved in this browser";
  }
}

function syncAll({ focus = false } = {}) {
  const note = activeNote();
  if (!note) return;

  if (titleInput.value !== note.title) titleInput.value = note.title;
  titleInput.placeholder = titleOf(note);
  if (noteBody.value !== note.body) noteBody.value = note.body;

  renderList();
  renderWords();
  renderPreview();
  setMode(note.mode);

  if (focus) {
    if (note.mode === "write") noteBody.focus();
    else titleInput.focus();
  }
}

/* --- canvas -------------------------------------------------- */

function ensureCanvas() {
  if (canvasApi) return canvasApi;

  canvasApi = mountCanvas({
    root: drawSurface,
    getSlug: () => activeNote()?.id || null,
    ensureSlug: async () => activeNote()?.id || null,

    notify: toast,

    /* KaTeX is already loaded in this page; keep equation rendering local so
       the static online studio does not need the local server's endpoint. */
    renderMathHtml: (text) => renderMarkdown(text),

    /* There is no post to write into here, so an export snippet goes to the
       clipboard instead of a file on a server. */
    insertMarkdown: async (markdown) => {
      const copied = await copyText(markdown);
      toast(copied ? "Markdown copied" : "Copy the snippet from the panel");
    },

    uploadImage: async () => {
      throw new Error("Use Download or Copy image in this tab");
    },

    /* The AI explainer needs a key and a local proxy; neither exists online. */
    getAiConfig: () => null,
    openAiSettings: () => toast("AI is not available in the online studio"),
  });

  return canvasApi;
}

/* --- events -------------------------------------------------- */

newNoteBtn.addEventListener("click", () => {
  commitDrawCount();
  createNote({ focus: true });
  if (window.innerWidth <= 820) setRail(false);
});

railToggle.addEventListener("click", () => {
  setRail(app.classList.contains("rail-hidden"));
});

titleInput.addEventListener("input", () => {
  const note = activeNote();
  if (!note) return;
  note.title = titleInput.value;
  touch(note);
  renderList();
  renderWords();
});

noteBody.addEventListener("input", () => {
  const note = activeNote();
  if (!note) return;
  note.body = noteBody.value;
  touch(note);
  renderWords();
  renderPreview();
  renderList();
});

/* --- formatting toolbar ------------------------------------- */

function insert(text, selectFrom, selectTo) {
  const start = noteBody.selectionStart;
  const end = noteBody.selectionEnd;
  noteBody.setRangeText(text, start, end, "end");
  if (typeof selectFrom === "number") {
    noteBody.selectionStart = start + selectFrom;
    noteBody.selectionEnd = start + (selectTo ?? selectFrom);
  }
  noteBody.focus();
  noteBody.dispatchEvent(new Event("input", { bubbles: true }));
}

function surround(before, after, placeholder = "") {
  const start = noteBody.selectionStart;
  const end = noteBody.selectionEnd;
  const selected = noteBody.value.slice(start, end) || placeholder;
  insert(before + selected + after, before.length, before.length + selected.length);
}

function prefixLine(prefix) {
  const start = noteBody.selectionStart;
  const lineStart = noteBody.value.lastIndexOf("\n", start - 1) + 1;
  noteBody.setRangeText(prefix, lineStart, lineStart, "end");
  noteBody.focus();
  noteBody.dispatchEvent(new Event("input", { bubbles: true }));
}

function block(text, caret) {
  const start = noteBody.selectionStart;
  const atLineStart = start === 0 || noteBody.value[start - 1] === "\n";
  const pad = atLineStart ? "" : "\n";
  insert(pad + text + "\n", pad.length + (caret ?? text.length), pad.length + (caret ?? text.length));
}

const commands = {
  h2: () => prefixLine("## "),
  bold: () => surround("**", "**", "bold text"),
  italic: () => surround("*", "*", "italic"),
  strike: () => surround("~~", "~~", "text"),
  code: () => surround("`", "`", "code"),
  link: () => {
    const { selectionStart: start, selectionEnd: end, value } = noteBody;
    const selected = value.slice(start, end);
    if (/^https?:\/\//.test(selected)) insert(`[](${selected})`, 1, 1);
    else surround("[", "](https://)", "link text");
  },
  image: () => writeImageInput.click(),
  math: () => surround("$", "$", "E = mc^2"),
  mathblock: () => block("$$\n\\frac{a}{b} = c\n$$", 3),
  ul: () => prefixLine("- "),
  ol: () => prefixLine("1. "),
  quote: () => prefixLine("> "),
  codeblock: () => block("```python\n\n```", 12),
  table: () => block("| Column | Column |\n| --- | --- |\n| cell | cell |", 30),
  hr: () => block("---"),
};

writeToolbar.addEventListener("mousedown", (event) => {
  if (event.target.closest("[data-cmd]")) event.preventDefault();
});
writeToolbar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-cmd]");
  if (button) commands[button.dataset.cmd]?.();
});

writeImageInput.addEventListener("change", () => {
  const file = writeImageInput.files?.[0];
  writeImageInput.value = "";
  if (file) insertImageFile(file);
});

async function insertImageFile(file) {
  if (!file.type.startsWith("image/")) return toast("That is not an image");
  const note = activeNote();
  if (!note) return;
  try {
    const url = await readAsDataUrl(file);
    if (activeNote() !== note) return;
    note.images = note.images || [];
    note.images.push(url);
    const isSvg = file.type === "image/svg+xml";
    const alt = (file.name || "image")
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/[-_]+/g, " ")
      .trim() || "image";
    const token = `note-image-${note.images.length}.${isSvg ? "svg" : "png"}`;
    block(`![${alt}](${token})`);
    toast("Image embedded in the note");
  } catch (err) {
    toast(err.message || "Could not add the image");
  }
}

/* The write pane is a plain textarea, so a browser drops an image on paste.
   Keep the exported PNG in the note as a data URL and embed it. */
function imageFromClipboard(data) {
  for (const item of Array.from(data?.items || [])) {
    if (item.kind === "file" && item.type.startsWith("image/")) return item.getAsFile();
  }
  return Array.from(data?.files || []).find((file) => file.type.startsWith("image/")) || null;
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the pasted image"));
    reader.readAsDataURL(file);
  });
}

/* The canvas copies an inline SVG data URL so it works in other editors.
   Here we keep that data in the note's image store and leave only a short
   token in the textarea, so the full SVG never fills the write pane. */
function inlineSvgFromPaste(data) {
  if (!data?.getData) return "";
  const html = data.getData("text/html") || "";
  const text = (data.getData("text/plain") || "").trim();
  const htmlMatch = html.match(/<img\b[^>]*\bsrc=["'](data:image\/svg\+xml[^"']*)["']/i);
  const textMatch = text.match(/!\[[^\]]*\]\((data:image\/svg\+xml[^)]+)\)/i)
    || text.match(/^(data:image\/svg\+xml\S+)$/i);
  return (htmlMatch?.[1] || textMatch?.[1] || "").replace(/&amp;/g, "&");
}

noteBody.addEventListener("paste", async (event) => {
  const note = activeNote();
  if (!note) return;
  const file = imageFromClipboard(event.clipboardData);
  const inlineSvg = file ? "" : inlineSvgFromPaste(event.clipboardData);
  const mathMd = file || inlineSvg ? "" : mathFromClipboard(event.clipboardData);
  if (!file && !inlineSvg && !mathMd) return;

  event.preventDefault();
  const start = noteBody.selectionStart;
  const end = noteBody.selectionEnd;
  const before = noteBody.value.slice(0, start);
  const lead = !before ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";

  if (mathMd) {
    noteBody.setRangeText(mathMd.includes("\n\n") ? `${lead}${mathMd}\n\n` : mathMd, start, end, "end");
    noteBody.dispatchEvent(new Event("input", { bubbles: true }));
    noteBody.focus();
    toast("Equation pasted as LaTeX");
    return;
  }

  try {
    const url = inlineSvg || await readAsDataUrl(file);
    if (activeNote() !== note) return;
    note.images = note.images || [];
    note.images.push(url);
    const isSvg = !!inlineSvg || file?.type === "image/svg+xml";
    const token = `note-image-${note.images.length}.${isSvg ? "svg" : "png"}`;
    noteBody.setRangeText(`${lead}![diagram](${token})\n\n`, start, end, "end");
    noteBody.dispatchEvent(new Event("input", { bubbles: true }));
    noteBody.focus();
    toast("Diagram embedded in the note");
  } catch (err) {
    toast(err.message || "Could not paste the image");
  }
});

modeTabs.addEventListener("click", (event) => {
  const tab = event.target.closest(".mode-tab");
  if (!tab) return;
  setMode(tab.dataset.mode);
  scheduleSave();
  if (tab.dataset.mode === "write") noteBody.focus();
});

previewBtn.addEventListener("click", () => setPreview(!previewOn));

downloadBtn.addEventListener("click", () => {
  const note = activeNote();
  if (!note) return;
  const heading = note.title.trim();
  /* The saved file has to stand on its own, so tokens become data URLs. */
  const resolve = imageResolver(note);
  const body = note.body.replace(/!\[([^\]]*)\]\((note-image-\d+\.(?:png|svg))\)/g, (match, alt, token) => {
    const stored = resolve(token);
    return stored === token ? match : `![${alt}](${stored})`;
  });
  const text = heading && !new RegExp(`^#\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "m").test(body)
    ? `# ${heading}\n\n${body}`
    : body;
  const name = (heading || "note")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "note";

  const url = URL.createObjectURL(new Blob([text || " "], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Downloaded as markdown");
});

themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch (e) {}
  window.dispatchEvent(new Event("themechange"));
});

document.addEventListener("keydown", (event) => {
  const mod = event.metaKey || event.ctrlKey;
  if (mod && event.key.toLowerCase() === "s") {
    event.preventDefault();
    if (activeNote()?.mode === "write") downloadBtn.click();
    else toast("Use Export area → Download for the diagram");
  }
});

/* Nothing is thrown away on close, so the last keystroke is written out
   instead of warning about it. */
function flushNotes() {
  commitDrawCount();
  saveNotes();
}

window.addEventListener("pagehide", flushNotes);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushNotes();
});

window.addEventListener("resize", () => {
  if (window.innerWidth < 620 && previewOn) setPreview(false);
});

/* --- boot ---------------------------------------------------- */

{
  let saved = "light";
  try { saved = localStorage.getItem("theme") || "light"; } catch (e) {}
  document.documentElement.dataset.theme = saved;
}

/* A phone opens straight into the editor, not a full-screen note list. */
setRail(window.innerWidth > 820);
setPreview(previewOn);

/* Whatever was here last time comes back, and a first visit starts a note. */
const restored = await loadNotes();
notebookLoaded = true;
if (restored) syncAll({ focus: false });
else createNote({ focus: true });
noteBody.focus();
