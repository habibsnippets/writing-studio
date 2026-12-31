/* ============================================================
   Writing Studio — online studio
   Notes and diagrams are kept in the browser (IndexedDB, see
   store.js), so they survive a reload and are only removed when
   the visitor deletes them. Nothing is sent to a server. The
   canvas engine is the same one the local app uses.
   ============================================================ */

import { mountCanvas } from "./canvas.js?v=20261231";
import { initPadLink } from "./pad-link.js?v=20261124j";
import { mathFromClipboard } from "../math-paste.js?v=20261127";
import {
  detectLanguage,
  insideFence,
  isCodeSnippet,
  languageLabel,
  loneCodeBlockAt,
  renderCodeBlock,
} from "../code-highlight.js?v=20261127";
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
const previewContent = $("previewContent");
const previewInk = $("previewInk");
const previewLaser = $("previewLaser");
const previewFocusBtn = $("previewFocusBtn");
const presentBar = $("presentBar");
const previewExitBtn = $("previewExitBtn");
const annUndoBtn = $("annUndo");
const annClearBtn = $("annClear");
const wordCount = $("wordCount");
const footHint = $("footHint");
const toastEl = $("toast");
const drawCount = $("drawCount");

/* --- state -------------------------------------------------- */

/** @type {{id: string, title: string, body: string, mode: "write"|"draw", drew: boolean}[]} */
const notes = [];
let activeId = null;
let previewOn = window.innerWidth >= 1000;
let previewFocusOn = false;
let focusModeOn = false;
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

function renderMarkdown(source, imageUrl = (url) => url, baseLine = 0) {
  const lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i += 1; continue; }

    /* Every block remembers the source line it started on, so a click in
       the preview can find the matching text in the editor. */
    const start = i;
    const lineAttr = ` data-line="${baseLine + start}"`;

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
      out.push(tex ? `<div class="math-block"${lineAttr}>${mathHtml(`$$${tex}$$`)}</div>` : "");
      continue;
    }

    const fence = line.match(/^\s*(`{3,}|~{3,})\s*([^\s`]*)/);
    if (fence) {
      const marker = fence[1];
      const char = marker[0] === "`" ? "`" : "~";
      const close = new RegExp(`^\\s*${char}{${marker.length},}\\s*$`);
      const code = [];
      i += 1;
      while (i < lines.length && !close.test(lines[i])) code.push(lines[i++]);
      i += 1;
      out.push(renderCodeBlock(code.join("\n"), fence[2], lineAttr));
      continue;
    }

    /* A snippet wrapped in single backticks (`` ` … ` ``) is inline code in
       Markdown, so it used to fold into one paragraph. Read it as a block. */
    const lone = loneCodeBlockAt(lines, i);
    if (lone) {
      if (lone.prefix) out.push(`<p${lineAttr}>${inlineMd(lone.prefix, imageUrl)}</p>`);
      out.push(renderCodeBlock(lone.code, lone.language, lone.prefix ? "" : lineAttr));
      if (lone.suffix) {
        out.push(`<p data-line="${baseLine + lone.end}">${inlineMd(lone.suffix, imageUrl)}</p>`);
      }
      i = lone.end + 1;
      continue;
    }

    const heading = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}${lineAttr}>${inlineMd(heading[2].replace(/\s+#+\s*$/, ""), imageUrl)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push(`<hr${lineAttr}>`);
      i += 1;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quoteStart = i;
      const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      out.push(`<blockquote${lineAttr}>${renderMarkdown(quote.join("\n"), imageUrl, baseLine + quoteStart)}</blockquote>`);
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
        `<table${lineAttr}><thead><tr>${head.map((cell) => `<th>${inlineMd(cell, imageUrl)}</th>`).join("")}</tr></thead>` +
        `<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${inlineMd(cell, imageUrl)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      );
      continue;
    }

    if (LIST_UL.test(line) || LIST_OL.test(line)) {
      const ordered = LIST_OL.test(line);
      const items = [];
      const itemLines = [];
      while (i < lines.length) {
        const match = ordered ? lines[i].match(LIST_OL) : lines[i].match(LIST_UL);
        if (!match) break;
        items.push(inlineMd(ordered ? match[2] : match[1], imageUrl));
        itemLines.push(i);
        i += 1;
      }
      const tag = ordered ? "ol" : "ul";
      out.push(
        `<${tag}${lineAttr}>` +
        items.map((item, index) => `<li data-line="${baseLine + itemLines[index]}">${item}</li>`).join("") +
        `</${tag}>`
      );
      continue;
    }

    const paragraph = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|>|```|[-*+]\s|\d+[.)]\s)/.test(lines[i])) {
      paragraph.push(lines[i]);
      i += 1;
    }
    out.push(`<p${lineAttr}>${paragraph.map((line) => inlineMd(line, imageUrl)).join("<br>")}</p>`);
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
  previewContent.innerHTML = html;
  /* A fullscreen annotation belongs to the text it was drawn over. */
  if (previewFocusOn) {
    clearAnnotations();
    syncAnnotationCanvas();
  }
}

function renderWords() {
  const words = activeNote() ? wordsIn(activeNote()) : 0;
  wordCount.textContent = `${words} word${words === 1 ? "" : "s"}`;
}

function setPreview(on) {
  if (!on && previewFocusOn) setPreviewFocus(false);
  previewOn = on;
  document.getElementById("writePane").querySelector(".write-body").classList.toggle("no-preview", !on);
  previewBtn.setAttribute("aria-pressed", String(on));
  previewBtn.title = on ? "Hide the markdown preview" : "Show the markdown preview";
  if (on) renderPreview();
}

function setMode(mode) {
  const note = activeNote();
  if (!note) return;
  /* Drawing takes the whole pane; a fullscreen preview would hide it. */
  if (mode === "draw" && previewFocusOn) setPreviewFocus(false);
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

/* --- preview → source ---------------------------------------- */

/* Clicking a rendered paragraph puts the editor on the line that produced
   it, the way a LaTeX editor pairs its PDF pane with the source. Fullscreen
   has no editor beside it, so the click is deliberately inert there. */

function caretAtPoint(x, y) {
  if (document.caretPositionFromPoint) {
    const position = document.caretPositionFromPoint(x, y);
    if (position) return { node: position.offsetNode, offset: position.offset };
    return null;
  }
  if (document.caretRangeFromPoint) {
    const range = document.caretRangeFromPoint(x, y);
    if (range) return { node: range.startContainer, offset: range.startOffset };
  }
  return null;
}

function wordAtPreviewPoint(x, y, block) {
  const caret = caretAtPoint(x, y);
  const node = caret?.node;
  if (!node || node.nodeType !== Node.TEXT_NODE || !block.contains(node)) return "";

  const value = node.nodeValue || "";
  const isWordChar = (ch) => /[\p{L}\p{N}_'-]/u.test(ch);
  let from = Math.min(caret.offset, value.length);
  let to = from;
  while (from > 0 && isWordChar(value[from - 1])) from -= 1;
  while (to < value.length && isWordChar(value[to])) to += 1;
  const word = value.slice(from, to);
  return word.length >= 2 ? word : "";
}

function nextPreviewLine(block) {
  const current = Number(block.dataset.line);
  let next = Infinity;
  for (const node of previewContent.querySelectorAll("[data-line]")) {
    const value = Number(node.dataset.line);
    if (Number.isFinite(value) && value > current && value < next) next = value;
  }
  return next;
}

/* Where the click landed inside the rendered block: which visual line it is
   and the text that sits before the caret on that line. Paragraphs keep the
   source's line breaks as <br> while a code block keeps them as newlines in
   <pre>, so both are counted the same way here. */
function previewCaretLine(block, caret) {
  const node = caret?.node;
  if (!node || node.nodeType !== Node.TEXT_NODE || !block.contains(node)) return null;

  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let line = 0;
  let before = "";
  let current;
  while ((current = walker.nextNode())) {
    if (current.nodeType === Node.ELEMENT_NODE) {
      if (current.tagName === "BR") {
        line += 1;
        before = "";
      }
      continue;
    }
    const value = current.nodeValue || "";
    if (current === node) {
      before += value.slice(0, Math.max(0, Math.min(caret.offset, value.length)));
      return { line, before };
    }
    const breaks = value.split("\n").length - 1;
    if (breaks) {
      line += breaks;
      before = value.slice(value.lastIndexOf("\n") + 1);
    } else {
      before += value;
    }
  }
  return null;
}

/* Table rows are source lines of their own: header, separator, then rows. */
function previewSourceRow(block, target) {
  const row = target.closest?.("tr");
  if (!row || !block.contains(row) || row.parentElement?.tagName !== "TBODY") return -1;
  return [...block.querySelectorAll("tbody tr")].indexOf(row);
}

/* A paragraph keeps the source's line breaks as <br>, so the clicked
   visual line maps straight back to its line in the editor. */
function previewSourceLine(block, startLine, caret, target, limit) {
  /* A fence's language label is not source text; its code starts on the
     line after the fence. */
  if (block.querySelector("pre")) {
    if (target.closest?.(".code-block-head")) return Math.min(limit, startLine + 1);
    const caretLine = previewCaretLine(block, caret);
    return Math.min(limit, startLine + 1 + (caretLine?.line ?? 0));
  }

  const row = previewSourceRow(block, target);
  if (row >= 0) return Math.min(limit, startLine + 2 + row);

  const caretLine = previewCaretLine(block, caret);
  return Math.min(limit, startLine + (caretLine?.line ?? 0));
}

const WORD_CHAR = /[\p{L}\p{N}_'-]/u;

/* How many times the clicked word already appeared before the caret on the
   clicked line. A repeated word must land on the occurrence that was
   clicked, not on the first one in the paragraph. */
function wordOrdinal(before, word) {
  if (!word || !before) return 0;
  let start = before.length;
  while (start > 0 && WORD_CHAR.test(before[start - 1])) start -= 1;
  return before.slice(0, start).split(word).length - 1;
}

/* Offset of the wanted occurrence of `word` inside one source line, or -1. */
function wordOffsetIn(line, word, ordinal) {
  let from = 0;
  for (let n = 0; n <= ordinal; n += 1) {
    const at = line.indexOf(word, from);
    if (at < 0) return -1;
    if (n === ordinal) return at;
    from = at + word.length;
  }
  return -1;
}

function previewSourceOffset(target, x, y) {
  const block = target.closest?.("[data-line]");
  if (!block || !previewContent.contains(block)) return -1;
  const startLine = Number(block.dataset.line);
  if (!Number.isFinite(startLine) || startLine < 0) return -1;

  const text = noteBody.value;
  const lines = text.split("\n");
  if (startLine >= lines.length) return -1;

  const starts = [];
  let cursor = 0;
  for (const line of lines) {
    starts.push(cursor);
    cursor += line.length + 1;
  }

  const start = starts[startLine];
  const nextLine = nextPreviewLine(block);
  const end = Number.isFinite(nextLine) && nextLine < starts.length ? starts[nextLine] : text.length;

  /* The clicked line stays inside the block that produced it. */
  const limit = Number.isFinite(nextLine) ? Math.min(lines.length - 1, nextLine - 1) : lines.length - 1;
  const caret = caretAtPoint(x, y);
  const line = previewSourceLine(block, startLine, caret, target, limit);
  const lineStart = starts[line];
  const lineEnd = lineStart + lines[line].length;

  /* The exact word saves a jump to the top of a long paragraph. Look on the
     clicked line first, at the occurrence that was actually clicked. */
  const word = wordAtPreviewPoint(x, y, block);
  if (word) {
    const ordinal = wordOrdinal(previewCaretLine(block, caret)?.before || "", word);
    const local = wordOffsetIn(text.slice(lineStart, lineEnd), word, ordinal);
    if (local >= 0) return lineStart + local;
    const first = wordOffsetIn(text.slice(lineStart, lineEnd), word, 0);
    if (first >= 0) return lineStart + first;
    const wider = wordOffsetIn(text.slice(start, end), word, 0);
    if (wider >= 0) return start + wider;
  }
  return lineStart;
}

let sourceFlashEl = null;

function flashEditorLine(topInEditor, lineHeight) {
  const rect = noteBody.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;

  if (!sourceFlashEl) {
    sourceFlashEl = document.createElement("div");
    sourceFlashEl.className = "source-flash";
    sourceFlashEl.setAttribute("aria-hidden", "true");
    document.body.appendChild(sourceFlashEl);
  }

  const top = Math.min(Math.max(0, topInEditor), Math.max(0, rect.height - lineHeight));
  sourceFlashEl.style.left = `${rect.left}px`;
  sourceFlashEl.style.top = `${rect.top + top}px`;
  sourceFlashEl.style.width = `${rect.width}px`;
  sourceFlashEl.style.height = `${lineHeight}px`;
  sourceFlashEl.classList.remove("is-on");
  void sourceFlashEl.offsetWidth;
  sourceFlashEl.classList.add("is-on");
}

/* Top of the visual row that holds the caret, in pixels from the top of the
   unscrolled editor. Long lines wrap, so counting "\n" is not enough: a
   hidden mirror with the textarea's metrics lays the text out the same way. */
let editorMirror = null;

function editorRowTop(offset, style, lineHeight) {
  if (!editorMirror) {
    editorMirror = document.createElement("div");
    editorMirror.setAttribute("aria-hidden", "true");
    document.body.appendChild(editorMirror);
  }

  const mirror = editorMirror.style;
  for (const prop of [
    "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontVariant",
    "fontKerning", "fontFeatureSettings", "fontVariationSettings", "textRendering",
    "lineHeight", "letterSpacing", "wordSpacing", "textIndent", "textTransform", "textAlign",
    "direction", "tabSize", "wordBreak", "lineBreak",
  ]) {
    mirror[prop] = style[prop];
  }
  mirror.position = "fixed";
  mirror.top = "0";
  mirror.left = "-99999px";
  mirror.visibility = "hidden";
  mirror.pointerEvents = "none";
  mirror.whiteSpace = "pre-wrap";
  mirror.overflowWrap = "break-word";
  mirror.boxSizing = "border-box";
  /* clientWidth leaves out the scrollbar, which takes width from the text. */
  mirror.width = `${noteBody.clientWidth}px`;

  /* The rest of the caret's line is laid out too: without it, a word that
     wraps as a whole would be measured on the row above. */
  const text = noteBody.value;
  const lineEnd = text.indexOf("\n", offset);
  const rest = text.slice(offset, lineEnd < 0 ? text.length : lineEnd);
  const after = document.createTextNode(rest || "\u200b");
  editorMirror.replaceChildren(text.slice(0, offset), after);

  const range = document.createRange();
  range.setStart(after, 0);
  range.setEnd(after, 1);
  const glyph = range.getBoundingClientRect();
  const top = glyph.top + glyph.height / 2 - lineHeight / 2 - editorMirror.getBoundingClientRect().top;
  editorMirror.textContent = "";
  return top;
}

let lastJump = { offset: -1, at: 0 };

function jumpNoteBodyToOffset(offset) {
  const text = noteBody.value;
  const caret = Math.max(0, Math.min(text.length, offset));

  /* A double click also fires its own event, so the same jump would run
     twice; the second one only restarts the flash. */
  const now = performance.now();
  if (offset === lastJump.offset && now - lastJump.at < 350) return;
  lastJump = { offset, at: now };

  /* A mouse gets a real caret; a touch reader keeps the keyboard closed, so
     tapping the preview never pops up the editor on a phone. */
  if (window.matchMedia?.("(pointer: fine)").matches) noteBody.focus({ preventScroll: true });
  noteBody.setSelectionRange(caret, caret);

  const style = getComputedStyle(noteBody);
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.78 || 24;
  const top = editorRowTop(caret, style, lineHeight);
  noteBody.scrollTop = Math.max(0, top - noteBody.clientHeight / 2 + lineHeight / 2);
  flashEditorLine(top - noteBody.scrollTop, lineHeight);
}

function onPreviewClick(event) {
  if (previewFocusOn) return;
  if (ann.tool !== "pointer") return;
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  /* A double click leaves its word selected, so only ignore a selection
     the user made before clicking. */
  if (event.detail < 2 && window.getSelection?.()?.toString().trim()) return;

  const target = event.target;
  if (!(target instanceof Element)) return;
  /* Links, media and controls keep their own behaviour. */
  if (target.closest("a,button,input,select,textarea,summary,audio,video,iframe,canvas,svg,img")) return;

  const offset = previewSourceOffset(target, event.clientX, event.clientY);
  if (offset >= 0) jumpNoteBodyToOffset(offset);
}

/* Both events are handled: a double click fires two clicks plus a dblclick,
   and a pen or trackpad sometimes reports only the dblclick. */
preview.addEventListener("click", onPreviewClick);
preview.addEventListener("dblclick", onPreviewClick);

/* --- fullscreen preview ------------------------------------- */

function setPreviewFocus(on) {
  if (on === previewFocusOn) return;
  if (on) {
    /* The preview only exists in Write mode, and it must be rendered
       before the fullscreen layout is measured. */
    if (activeNote()?.mode === "draw") setMode("write");
    if (!previewOn) setPreview(true);
  }

  previewFocusOn = on;
  app.classList.toggle("preview-focus", on);
  previewFocusBtn.setAttribute("aria-pressed", String(on));
  previewFocusBtn.setAttribute("aria-label", on ? "Exit fullscreen preview" : "Fullscreen preview");
  previewFocusBtn.title = on ? "Exit fullscreen preview" : "Fullscreen preview — present and annotate";
  presentBar.hidden = !on;

  setAnnotateTool("pointer");
  if (on) syncAnnotationCanvas();
  else clearAnnotations();
}

/* --- fullscreen focus mode ---------------------------------- */

/* Ctrl/Cmd+Shift+F gives the current Write or Draw pane the whole viewport:
   the rail and top bar step aside, and the same shortcut brings them back.
   Nothing about the saved layout changes, so leaving restores the view the
   user had. */
function setFocusMode(on) {
  if (on === focusModeOn) return;
  /* The preview presentation already owns the whole screen; step out of it
     before focusing the writing or drawing pane. */
  if (on && previewFocusOn) setPreviewFocus(false);
  focusModeOn = on;
  app.classList.toggle("focus-mode", on);
}

/* --- temporary preview annotations -------------------------- */

/* These live for the presentation only: they are never written to the note,
   and leaving fullscreen or re-rendering the preview clears them. */

const PREVIEW_INK = {
  pen: { color: "#e5484d", width: 2.6 },
  highlighter: { color: "rgba(255, 208, 0, 0.34)", width: 22 },
};
const LASER_LIFETIME = 1600;
const ANNOTATION_TOOLS = new Set(["pointer", "pen", "highlighter", "laser"]);

const ann = {
  tool: "pointer",
  strokes: [],
  current: null,
  laser: [],
  laserSeq: 0,
  hover: null,
  raf: 0,
  dpr: Math.min(window.devicePixelRatio || 1, 2.5),
  active: false,
  pointerId: null,
};

const inkCtx = previewInk?.getContext("2d") || null;
const laserCtx = previewLaser?.getContext("2d") || null;

function clearCanvas(ctx, canvas) {
  if (!ctx || !canvas) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function paintStroke(ctx, stroke) {
  const points = stroke.points;
  if (!points.length) return;

  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const next = points[i + 1];
    ctx.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + next.x) / 2, (points[i].y + next.y) / 2);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function redrawInk() {
  if (!inkCtx || !previewInk) return;
  clearCanvas(inkCtx, previewInk);
  inkCtx.setTransform(ann.dpr, 0, 0, ann.dpr, 0, 0);
  inkCtx.clearRect(0, 0, previewInk.width / ann.dpr, previewInk.height / ann.dpr);
  for (const stroke of ann.strokes) paintStroke(inkCtx, stroke);
  if (ann.current) paintStroke(inkCtx, ann.current);
}

/* The laser cools off point by point, so the head stays bright while the
   tail disappears behind it. */
function drawLaser(now = performance.now()) {
  if (!laserCtx || !previewLaser) return;
  if (ann.raf) {
    cancelAnimationFrame(ann.raf);
    ann.raf = 0;
  }

  clearCanvas(laserCtx, previewLaser);
  ann.laser = ann.laser.filter((point) => now - point.t <= LASER_LIFETIME);

  laserCtx.setTransform(ann.dpr, 0, 0, ann.dpr, 0, 0);
  laserCtx.lineCap = "round";
  laserCtx.lineJoin = "round";

  for (let i = 1; i < ann.laser.length; i += 1) {
    const from = ann.laser[i - 1];
    const to = ann.laser[i];
    if (from.stroke !== to.stroke) continue;
    const fade = Math.max(0, 1 - (now - to.t) / LASER_LIFETIME);
    if (fade <= 0) continue;

    laserCtx.strokeStyle = `rgba(229, 72, 77, ${0.2 * fade})`;
    laserCtx.lineWidth = 14 * (0.3 + 0.7 * fade);
    laserCtx.beginPath();
    laserCtx.moveTo(from.x, from.y);
    laserCtx.lineTo(to.x, to.y);
    laserCtx.stroke();

    laserCtx.strokeStyle = `rgba(255, 99, 99, ${0.85 * fade})`;
    laserCtx.lineWidth = 4 * (0.4 + 0.6 * fade);
    laserCtx.beginPath();
    laserCtx.moveTo(from.x, from.y);
    laserCtx.lineTo(to.x, to.y);
    laserCtx.stroke();
  }

  /* Before the first stroke the dot sits under the pointer, so picking the
     laser tool shows exactly where the beam will land. */
  const last = ann.laser[ann.laser.length - 1];
  const head = last || (ann.tool === "laser" ? ann.hover : null);
  if (!head) return;

  const headFade = last ? Math.max(0, 1 - (now - last.t) / LASER_LIFETIME) : 1;
  laserCtx.fillStyle = `rgba(229, 72, 77, ${0.16 * headFade})`;
  laserCtx.beginPath();
  laserCtx.arc(head.x, head.y, 12, 0, Math.PI * 2);
  laserCtx.fill();

  laserCtx.fillStyle = `rgba(255, 99, 99, ${0.9 * headFade})`;
  laserCtx.beginPath();
  laserCtx.arc(head.x, head.y, 5.5 * (0.5 + 0.5 * headFade), 0, Math.PI * 2);
  laserCtx.fill();

  if (last) ann.raf = requestAnimationFrame((time) => drawLaser(time));
}

/* Both canvases cover the preview's scrollable content, so a stroke keeps
   its place over the text while the reader scrolls. */
function syncAnnotationCanvas() {
  if (!inkCtx || !laserCtx || !previewInk || !previewLaser) return;
  const width = Math.max(1, preview.clientWidth, preview.scrollWidth);
  const height = Math.max(1, preview.clientHeight, preview.scrollHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  ann.dpr = dpr;

  for (const canvas of [previewInk, previewLaser]) {
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  redrawInk();
  drawLaser(performance.now());
}

function annotationPoint(event) {
  const rect = previewLaser.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function endAnnotationStroke(event) {
  if (event && event.pointerId !== ann.pointerId) return;
  if (ann.current) {
    if (ann.current.points.length) ann.strokes.push(ann.current);
    ann.current = null;
    redrawInk();
  }
  ann.active = false;
  ann.pointerId = null;
}

function setAnnotateTool(tool) {
  ann.tool = ANNOTATION_TOOLS.has(tool) ? tool : "pointer";
  endAnnotationStroke();
  for (const button of presentBar.querySelectorAll("[data-ann]")) {
    button.setAttribute("aria-pressed", String(button.dataset.ann === ann.tool));
  }
  ann.hover = null;
  previewLaser?.classList.toggle("is-drawing", previewFocusOn && ann.tool !== "pointer");
  previewLaser?.classList.toggle("is-laser", ann.tool === "laser");
  drawLaser(performance.now());
}

function clearAnnotations() {
  ann.strokes = [];
  ann.current = null;
  ann.laser = [];
  ann.laserSeq = 0;
  ann.hover = null;
  ann.active = false;
  ann.pointerId = null;
  if (ann.raf) {
    cancelAnimationFrame(ann.raf);
    ann.raf = 0;
  }
  redrawInk();
  if (laserCtx) clearCanvas(laserCtx, previewLaser);
}

previewLaser?.addEventListener("pointerdown", (event) => {
  if (!previewFocusOn || ann.tool === "pointer") return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  try {
    previewLaser.setPointerCapture(event.pointerId);
  } catch {}

  const point = annotationPoint(event);
  ann.active = true;
  ann.pointerId = event.pointerId;

  if (ann.tool === "laser") {
    ann.hover = point;
    ann.laserSeq += 1;
    ann.laser = [{ ...point, t: performance.now(), stroke: ann.laserSeq }];
    if (!ann.raf) ann.raf = requestAnimationFrame((time) => drawLaser(time));
    return;
  }

  const preset = PREVIEW_INK[ann.tool] || PREVIEW_INK.pen;
  ann.current = { tool: ann.tool, color: preset.color, width: preset.width, points: [point] };
  redrawInk();
});

previewLaser?.addEventListener("pointermove", (event) => {
  if (!previewFocusOn || ann.tool === "pointer") return;
  const point = annotationPoint(event);

  if (ann.tool === "laser" && !ann.active) {
    ann.hover = point;
    if (!ann.raf) drawLaser(performance.now());
    return;
  }

  if (!ann.active || event.pointerId !== ann.pointerId) return;

  if (ann.tool === "laser") {
    const last = ann.laser[ann.laser.length - 1];
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1.2) return;
    ann.laser.push({ ...point, t: performance.now(), stroke: last ? last.stroke : ann.laserSeq });
    if (!ann.raf) ann.raf = requestAnimationFrame((time) => drawLaser(time));
    return;
  }

  if (!ann.current) return;
  const last = ann.current.points[ann.current.points.length - 1];
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1) return;
  ann.current.points.push(point);
  redrawInk();
});

previewLaser?.addEventListener("pointerup", (event) => endAnnotationStroke(event));
previewLaser?.addEventListener("pointercancel", (event) => endAnnotationStroke(event));
previewLaser?.addEventListener("pointerleave", () => {
  if (!ann.hover) return;
  ann.hover = null;
  if (!ann.active) drawLaser(performance.now());
});

presentBar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-ann]");
  if (button) setAnnotateTool(button.dataset.ann);
});

annUndoBtn.addEventListener("click", () => {
  if (!ann.strokes.length) return;
  ann.strokes.pop();
  redrawInk();
});

annClearBtn.addEventListener("click", clearAnnotations);
previewExitBtn.addEventListener("click", () => setPreviewFocus(false));
previewFocusBtn.addEventListener("click", () => setPreviewFocus(!previewFocusOn));

document.addEventListener("keydown", (event) => {
  if (!previewFocusOn) return;

  if (event.key === "Escape") {
    event.preventDefault();
    if (ann.tool !== "pointer") setAnnotateTool("pointer");
    else setPreviewFocus(false);
    return;
  }

  if (event.metaKey || event.ctrlKey) {
    if (event.key.toLowerCase() === "z" && !event.shiftKey && ann.strokes.length) {
      event.preventDefault();
      ann.strokes.pop();
      redrawInk();
    }
    return;
  }
  if (event.altKey) return;

  const tool = { v: "pointer", p: "pen", h: "highlighter", k: "laser" }[event.key.toLowerCase()];
  if (tool) {
    event.preventDefault();
    setAnnotateTool(tool);
  }
});

if (typeof ResizeObserver === "function" && previewContent) {
  new ResizeObserver(() => {
    if (previewFocusOn) syncAnnotationCanvas();
  }).observe(previewContent);
}

window.addEventListener("resize", () => {
  if (previewFocusOn) syncAnnotationCanvas();
});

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

  /* Turn the tablet into a writing pad for this canvas. The button is
     injected at the leading edge of the drawing toolbar. */
  initPadLink({ canvasApi, surface: drawSurface, notify: toast });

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

/* Tab indents instead of leaving the field. The whole current line moves, its
   list marker included, so a bullet nests inside the one above rather than
   collecting spaces where the caret happened to be. A selection keeps its
   text: every touched line gains two leading spaces rather than being
   replaced. */
function indentWithTab(field) {
  const { selectionStart: start, selectionEnd: end, value } = field;
  if (start === end) {
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    field.setRangeText("  ", lineStart, lineStart, "end");
    field.selectionStart = field.selectionEnd = start + 2;
    return;
  }
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  let blockEnd = end;
  if (value[blockEnd - 1] === "\n") blockEnd -= 1;
  const block = value.slice(lineStart, blockEnd);
  const indented = block.replace(/^/gm, "  ");
  field.setRangeText(indented, lineStart, blockEnd, "end");
  field.selectionStart = lineStart;
  field.selectionEnd = lineStart + indented.length;
}

noteBody.addEventListener("keydown", (event) => {
  if (event.key !== "Tab" || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  indentWithTab(noteBody);
  noteBody.dispatchEvent(new Event("input", { bubbles: true }));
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
  code: () => {
    const selected = noteBody.value.slice(noteBody.selectionStart, noteBody.selectionEnd);
    /* A multi-line selection is a block, so fence it: single backticks would
       collapse the snippet into one paragraph of inline code. */
    if (selected.includes("\n")) {
      commands.codeblock();
      return;
    }
    surround("`", "`", "code");
  },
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
  codeblock: () => {
    const start = noteBody.selectionStart;
    const end = noteBody.selectionEnd;
    const selected = noteBody.value.slice(start, end);
    if (selected.trim()) {
      const lang = detectLanguage(selected);
      const body = selected.replace(/\s+$/, "");
      block(`\`\`\`${lang}\n${body}\n\`\`\`\n\n`);
      return;
    }
    /* An empty fence: the caret sits after the backticks so a language can
       be typed straight in. */
    block("```\n\n```", 3);
  },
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
  const plainText = file || inlineSvg ? "" : (event.clipboardData?.getData("text/plain") || "");
  /* A copied snippet becomes a real fenced block, with its language, instead
     of a paragraph that collapses onto one line. */
  const codeText = !file && !inlineSvg && isCodeSnippet(plainText)
    && !insideFence(noteBody.value, noteBody.selectionStart)
    ? plainText
    : "";
  const mathMd = file || inlineSvg || codeText ? "" : mathFromClipboard(event.clipboardData);
  if (!file && !inlineSvg && !codeText && !mathMd) return;

  event.preventDefault();
  const start = noteBody.selectionStart;
  const end = noteBody.selectionEnd;
  const before = noteBody.value.slice(0, start);
  const lead = !before ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";

  if (codeText) {
    const lang = detectLanguage(codeText);
    const body = String(codeText).replace(/\r\n?/g, "\n").replace(/\s+$/, "");
    noteBody.setRangeText(`${lead}\`\`\`${lang}\n${body}\n\`\`\`\n\n`, start, end, "end");
    noteBody.dispatchEvent(new Event("input", { bubbles: true }));
    noteBody.focus();
    toast(lang ? `Code pasted · ${languageLabel(lang)}` : "Code pasted as a code block");
    return;
  }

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

/* --- downloading a note with its images ---------------------- */

/* Editors such as Obsidian, Typora and GitHub do not render base64 data
   URLs in Markdown, so the images have to leave the note as real files.
   The note and a folder of pictures are packed into one .zip, and the body
   links them with relative paths that work wherever it is unzipped. */

const IMAGE_EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "image/bmp": "bmp",
  "image/tiff": "tiff",
};

function fileStem(text, fallback) {
  const stem = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return stem || fallback;
}

/* A data URL is either base64 or URL-encoded text (an inline SVG). */
function dataUrlBytes(url) {
  const match = /^data:([^;,]+)?(;[^,]*)?,([\s\S]*)$/.exec(String(url || ""));
  if (!match) return null;
  const mime = (match[1] || "image/png").toLowerCase();
  const params = match[2] || "";
  try {
    if (!/;base64/i.test(params)) {
      return { mime, bytes: new TextEncoder().encode(decodeURIComponent(match[3])) };
    }
    const binary = atob(match[3].replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { mime, bytes };
  } catch {
    return null;
  }
}

/* Rewrite every image in the note body to a file beside the note. */
function markdownWithImageFiles(note, body, slug) {
  const files = [];
  const folder = `${slug}_files`;
  const taken = new Set();
  /* The same picture used twice should be written once. */
  const written = new Map();

  const store = (alt, dataUrl) => {
    if (written.has(dataUrl)) return written.get(dataUrl);
    const decoded = dataUrlBytes(dataUrl);
    if (!decoded?.bytes.length) return null;
    const ext = IMAGE_EXTENSIONS[decoded.mime] || "png";
    const stem = fileStem(alt, `image-${files.length + 1}`);
    let name = `${stem}.${ext}`;
    for (let n = 2; taken.has(name); n++) name = `${stem}-${n}.${ext}`;
    taken.add(name);
    files.push({ name: `${folder}/${name}`, bytes: decoded.bytes });
    written.set(dataUrl, `${folder}/${name}`);
    return `${folder}/${name}`;
  };

  const resolve = imageResolver(note);
  let text = body.replace(
    /!\[([^\]]*)\]\(\s*(note-image-\d+\.(?:png|svg))\s*\)/g,
    (match, alt, token) => {
      const stored = resolve(token);
      const path = stored === token ? null : store(alt, stored);
      return path ? `![${alt}](${path})` : match;
    }
  );

  /* Images pasted straight in as data URLs get the same treatment. */
  text = text.replace(
    /!\[([^\]]*)\]\(\s*(data:image\/[^)\s][^)]*?)\s*\)/gi,
    (match, alt, dataUrl) => {
      const path = store(alt, dataUrl);
      return path ? `![${alt}](${path})` : match;
    }
  );

  return { text, files };
}

let crcTable = null;

function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/* A stored (uncompressed) zip: images are already compressed, and this needs
   no library and no async compression step. */
function zipBlob(files) {
  const encoder = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const bytes = file.bytes;
    const crc = crc32(bytes);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);      // version needed to extract
    local.setUint16(6, 0x0800, true);  // filenames are UTF-8
    local.setUint16(8, 0, true);       // stored, no compression
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);      // no extra field
    parts.push(new Uint8Array(local.buffer), name, bytes);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(10, 0, true);
    entry.setUint16(12, time, true);
    entry.setUint16(14, date, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, bytes.length, true);
    entry.setUint32(24, bytes.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(38, 0, true);      // no external attributes
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);

    offset += 30 + name.length + bytes.length;
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

downloadBtn.addEventListener("click", () => {
  const note = activeNote();
  if (!note) return;
  const heading = note.title.trim();
  const name = (heading || "note")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "note";

  const withFiles = markdownWithImageFiles(note, note.body, name);
  const text = heading && !new RegExp(`^#\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "m").test(withFiles.text)
    ? `# ${heading}\n\n${withFiles.text}`
    : withFiles.text;

  if (!withFiles.files.length) {
    saveBlob(new Blob([text || " "], { type: "text/markdown;charset=utf-8" }), `${name}.md`);
    toast("Downloaded as markdown");
    return;
  }

  /* One .zip: the note plus its pictures, which stay linked by a path
     relative to the note. */
  const markdown = new TextEncoder().encode(text || " ");
  saveBlob(zipBlob([{ name: `${name}.md`, bytes: markdown }, ...withFiles.files]), `${name}.zip`);
  toast(`Downloaded ${name}.zip — unzip it so the pictures stay with the note`, 4200);
});

themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch (e) {}
  window.dispatchEvent(new Event("themechange"));
});

document.addEventListener("keydown", (event) => {
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (mod && event.shiftKey && key === "f") {
    event.preventDefault();
    setFocusMode(!focusModeOn);
    return;
  }
  if (mod && key === "s") {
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
