/* ============================================================
   Writing studio — client.

   Plain DOM, no framework. The server owns every fact: the list,
   the files, the build. This file only collects keystrokes and
   shows what came back.
   ============================================================ */

import { mountCanvas } from "./canvas.js?v=20261124j";
import { initPadLink } from "./web/pad-link.js?v=20261124j";
import { mathFromClipboard } from "./math-paste.js";
import {
  detectLanguage,
  insideFence,
  isCodeSnippet,
  languageLabel,
} from "./code-highlight.js?v=20261126";

const $ = (id) => document.getElementById(id);

const el = {
  app: document.querySelector(".app"),
  toggleRail: $("toggleRail"),
  newPost: $("newPost"),
  search: $("search"),
  list: $("list"),
  gitState: $("gitState"),
  copyPush: $("copyPush"),
  title: $("title"),
  statusChip: $("statusChip"),
  metaLine: $("metaLine"),
  scopeStrip: $("scopeStrip"),
  scopeBadge: $("scopeBadge"),
  scopeText: $("scopeText"),
  metaRow: document.querySelector(".meta-row"),
  saveBtn: $("saveBtn"),
  publishBtn: $("publishBtn"),
  menuBtn: $("menuBtn"),
  menu: $("menu"),
  shortcutsBtn: $("shortcutsBtn"),
  helpBtn: $("helpBtn"),
  helpHint: $("helpHint"),
  helpHintClose: $("helpHintClose"),
  quickOpenModal: $("quickOpenModal"),
  quickOpenInput: $("quickOpenInput"),
  quickOpenList: $("quickOpenList"),
  quickOpenCount: $("quickOpenCount"),
  shortcutsModal: $("shortcutsModal"),
  shortcutsList: $("shortcutsList"),
  shortcutsSearch: $("shortcutsSearch"),
  appVersion: $("appVersion"),
  shortcutsModalClose: $("shortcutsModalClose"),
  shortcutsDone: $("shortcutsDone"),
  openPost: $("openPost"),
  pinBtn: $("pinBtn"),
  unpublishBtn: $("unpublishBtn"),
  deleteBtn: $("deleteBtn"),
  removeModal: $("removeModal"),
  removeTitle: $("removeTitle"),
  removeSummary: $("removeSummary"),
  removeArchiveTitle: $("removeArchiveTitle"),
  removeArchivePath: $("removeArchivePath"),
  removeArchiveNote: $("removeArchiveNote"),
  removeCommands: $("removeCommands"),
  removeNote: $("removeNote"),
  removeCopyBtn: $("removeCopyBtn"),
  removeOpenBtn: $("removeOpenBtn"),
  removeDoneBtn: $("removeDoneBtn"),
  removeClose: $("removeClose"),
  publishSiteBtn: $("publishSiteBtn"),
  publishModal: $("publishModal"),
  publishSummary: $("publishSummary"),
  publishCommands: $("publishCommands"),
  publishNote: $("publishNote"),
  publishCopyBtn: $("publishCopyBtn"),
  publishOpenBtn: $("publishOpenBtn"),
  publishDoneBtn: $("publishDoneBtn"),
  publishClose: $("publishClose"),
  slug: $("slug"),
  date: $("date"),
  desc: $("desc"),
  banner: $("banner"),
  panes: $("panes"),
  writePane: $("writePane"),
  modeWrite: $("modeWrite"),
  modeDraw: $("modeDraw"),
  modeSplit: $("modeSplit"),
  paneHint: $("paneHint"),
  focusModeBtn: $("focusModeBtn"),
  focusModeLabel: $("focusModeLabel"),
  previewFocusBtn: $("previewFocusBtn"),
  previewFocusLabel: $("previewFocusLabel"),
  presentBar: $("presentBar"),
  previewExitBtn: $("previewExitBtn"),
  annUndoBtn: $("annUndo"),
  annClearBtn: $("annClear"),
  writeSurface: $("writeSurface"),
  drawSurface: $("drawSurface"),
  toolbar: $("toolbar"),
  editor: $("editor"),
  linkSuggest: $("linkSuggest"),
  linkSuggestKicker: $("linkSuggestKicker"),
  linkSuggestUrl: $("linkSuggestUrl"),
  linkSuggestAdd: $("linkSuggestAdd"),
  linkSuggestKeep: $("linkSuggestKeep"),
  stats: $("stats"),
  savedState: $("savedState"),
  autosave: $("autosaveToggle"),
  preview: $("preview"),
  previewState: $("previewState"),
  recompileBtn: $("recompileBtn"),
  toggleSplit: $("toggleSplit"),
  themeToggle: $("themeToggle"),
  fileInput: $("fileInput"),
  toast: $("toast"),
  connectSite: $("connectSite"),
  connectSiteLabel: $("connectSiteLabel"),
  connectDot: $("connectDot"),
  siteModal: $("siteModal"),
  siteModalClose: $("siteModalClose"),
  siteModalKicker: $("siteModalKicker"),
  siteModalTitle: $("siteModalTitle"),
  siteProgress: $("siteProgress"),
  siteWizard: $("siteWizard"),
  siteManage: $("siteManage"),
  siteRepoPath: $("siteRepoPath"),
  siteGenerator: $("siteGenerator"),
  sitePublicUrl: $("sitePublicUrl"),
  siteResume: $("siteResume"),
  siteResumeName: $("siteResumeName"),
  siteResumePath: $("siteResumePath"),
  siteResumeNote: $("siteResumeNote"),
  siteResumeBtn: $("siteResumeBtn"),
  siteResumeOr: $("siteResumeOr"),
  siteScanSummary: $("siteScanSummary"),
  siteScanWarnings: $("siteScanWarnings"),
  siteSectionCount: $("siteSectionCount"),
  siteSectionList: $("siteSectionList"),
  siteManualFolder: $("siteManualFolder"),
  siteAddFolderBtn: $("siteAddFolderBtn"),
  siteReviewSummary: $("siteReviewSummary"),
  siteNewDraft: $("siteNewDraft"),
  siteDraftHint: $("siteDraftHint"),
  siteConventions: $("siteConventions"),
  siteError: $("siteError"),
  siteWizardFoot: $("siteWizardFoot"),
  siteManageFoot: $("siteManageFoot"),
  siteBackBtn: $("siteBackBtn"),
  siteNextBtn: $("siteNextBtn"),
  siteFootNote: $("siteFootNote"),
  siteEditBtn: $("siteEditBtn"),
  siteDisconnectBtn: $("siteDisconnectBtn"),
  siteManageClose: $("siteManageClose"),
  siteManageName: $("siteManageName"),
  siteManagePath: $("siteManagePath"),
  siteManageGenerator: $("siteManageGenerator"),
  siteManageUrl: $("siteManageUrl"),
  siteManageSections: $("siteManageSections"),
  importBtn: $("importBtn"),
  importMenu: $("importMenu"),
  importFilesChoice: $("importFilesChoice"),
  importFolderChoice: $("importFolderChoice"),
  importInput: $("importInput"),
  importFolderInput: $("importFolderInput"),
  importModal: $("importModal"),
  importModalTitle: $("importModalTitle"),
  importModalClose: $("importModalClose"),
  importModalCancel: $("importModalCancel"),
  importConfirm: $("importConfirm"),
  importFiles: $("importFiles"),
  importDest: $("importDest"),
  importError: $("importError"),
  dropVeil: $("dropVeil"),
  noteModal: $("noteModal"),
  noteModalClose: $("noteModalClose"),
  noteModalTitle: $("noteModalTitle"),
  noteCreateFields: $("noteCreateFields"),
  folderCreateFields: $("folderCreateFields"),
  noteTitle: $("noteTitle"),
  noteFolder: $("noteFolder"),
  noteFolderNew: $("noteFolderNew"),
  noteFolderPath: $("noteFolderPath"),
  noteFolderInline: $("noteFolderInline"),
  noteFolderName: $("noteFolderName"),
  noteFolderCreate: $("noteFolderCreate"),
  noteFolderCancel: $("noteFolderCancel"),
  noteFolderInlineHint: $("noteFolderInlineHint"),
  folderName: $("folderName"),
  folderParent: $("folderParent"),
  noteCreateBtn: $("noteCreateBtn"),
  noteModalCancel: $("noteModalCancel"),
  noteError: $("noteError"),
  sectionModal: $("sectionModal"),
  sectionChoices: $("sectionChoices"),
  sectionModalClose: $("sectionModalClose"),
  sectionModalCancel: $("sectionModalCancel"),
  aiModal: $("aiModal"),
};

const state = {
  notes: { folders: [], notes: [], counts: { notes: 0, folders: 0 } },
  localPosts: [],
  sitePosts: [],
  git: null,
  workspace: null,
  savedWorkspace: null,
  siteSections: [],
  /* What to move once a section is chosen from the picker. */
  pendingMove: null,
  siteStep: 1,
  siteScan: null,
  siteSelected: new Set(),
  siteMode: "wizard",
  siteBusy: false,
  targetSection: null,
  source: null, // "note" | "local" | "site"
  meta: null, // saved metadata for the open document, null for a brand-new one
  removal: null,
  legacy: false,
  tex: false,
  dirty: false,
  saving: false,
  slugLocked: false,
  previewOn: true,
  previewStale: false,
  railOn: true,
  focusOn: false,
  previewFocusOn: false,
  previewFocusReturn: null, // { railOn } captured when preview fullscreen starts
  focusReturn: null, // { railOn, previewOn } captured when focus mode starts
  mode: "write", // write | draw | split
  words: 0,
  minutes: 1,
  noteModalMode: "note",
  noteDraftFolder: "",
  selectedFolder: "", // folder highlighted in the sidebar after creation
  importMode: "files",
  pendingAnchor: "",
  collapsedFolders: new Set(),
  collapsedGroups: new Set(),
};

/* The diagram canvas owns its own scene. It asks us for a document key,
   calls save() when an export needs a note/post to live under, and hands
   the finished markdown back for insertion. */
const canvasStudio = mountCanvas({
  root: el.drawSurface,
  getSlug: () => state.meta ? (state.meta.path || state.meta.id || state.meta.slug) : null,
  ensureSlug: async () => {
    if (state.meta) return state.meta.path || state.meta.id || state.meta.slug;
    await save({ silent: true });
    return state.meta ? (state.meta.path || state.meta.id || state.meta.slug) : null;
  },
  uploadImage: uploadImageBlob,
  insertMarkdown: (markdown) => {
    /* Keep the split view open when inserting an export into the post. */
    if (state.mode !== "split") setMode("write");
    insert(markdown);
  },
  notify: toast,
  getAiConfig,
  openAiSettings: openAiModal,
});

/* The desktop studio is served from localhost, which a tablet cannot reach.
   Pair through the hosted pad page; the drawing itself still arrives here
   directly over WebRTC. */
initPadLink({
  canvasApi: canvasStudio,
  surface: el.drawSurface,
  notify: toast,
  remotePadUrl: "https://writingstudio.in/pad",
});

/* --- tiny helpers ----------------------------------------- */

const escapeHtml = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const todayISO = () => new Date().toISOString().slice(0, 10);

const slugify = (s = "") =>
  String(s)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const WORD = /\s+/;

const countWords = (text = "") =>
  text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .split(WORD)
    .filter(Boolean).length;

async function api(path, opts) {
  const res = await fetch(path, opts);
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { error: raw || `HTTP ${res.status}` };
  }
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.output = data.output;
    err.data = data;
    throw err;
  }
  return data;
}

const postJson = (path, payload) =>
  api(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

let toastTimer;
function toast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.toast.hidden = true), 2600);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast("Copied");
}

/* --- write / draw ------------------------------------------ */

function setMode(mode) {
  const split = mode === "split";
  const drawing = mode === "draw";
  if ((drawing || split) && (state.legacy || el.modeDraw.disabled || el.modeSplit.disabled)) return;
  if (mode === state.mode) return;

  const cameFromDraw = state.mode === "draw";
  state.mode = split ? "split" : drawing ? "draw" : "write";

  el.writePane.classList.toggle("is-split", split);
  el.writeSurface.hidden = split ? false : drawing;
  el.drawSurface.hidden = split ? false : !drawing;
  el.modeWrite.classList.toggle("is-active", !drawing && !split);
  el.modeDraw.classList.toggle("is-active", drawing);
  el.modeSplit.classList.toggle("is-active", split);
  el.modeWrite.setAttribute("aria-selected", String(!drawing && !split));
  el.modeDraw.setAttribute("aria-selected", String(drawing));
  el.modeSplit.setAttribute("aria-selected", String(split));
  el.paneHint.textContent = split ? "write + draw" : drawing ? "diagram · png" : "markdown";

  if (split) {
    /* Both surfaces are visible: open the canvas without pulling focus
       away from whichever side the user was last using. */
    el.editor.blur();
    canvasStudio.open({ focus: cameFromDraw });
    if (!cameFromDraw) el.editor.focus({ preventScroll: true });
  } else if (drawing) {
    el.editor.blur();
    canvasStudio.open();
  } else {
    canvasStudio.close();
    el.editor.focus({ preventScroll: true });
  }
}

el.modeWrite.addEventListener("click", () => setMode("write"));
el.modeDraw.addEventListener("click", () => setMode("draw"));
el.modeSplit.addEventListener("click", () => setMode(state.mode === "split" ? "write" : "split"));

/* --- list -------------------------------------------------- */

async function refreshList() {
  const [notes, local] = await Promise.all([api("/api/notes/tree"), api("/api/posts")]);
  state.notes = notes || { folders: [], notes: [], counts: { notes: 0, folders: 0 } };
  state.localPosts = local.posts || [];
  state.git = local.git;

  if (state.workspace) {
    try {
      const data = await api("/api/workspace/posts");
      state.sitePosts = data.posts || [];
      state.siteSections = data.sections || state.workspace.sections || [];
      if (data.workspace) state.workspace = data.workspace;
    } catch (err) {
      state.sitePosts = [];
      state.siteSections = state.workspace.sections || [];
      showBanner("error", `<strong>The connected site could not be read.</strong> ${escapeHtml(err.message)}`);
    }
  } else {
    state.sitePosts = [];
    state.siteSections = [];
  }

  applyWorkspaceChrome();
  renderList();
  renderGit();
}

const ICON = {
  lock: `<svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.7" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
  folder: `<svg class="tree-folder-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.8 4.3h4l1.3 1.5h7.1v6.4a1.5 1.5 0 0 1-1.5 1.5H3.3a1.5 1.5 0 0 1-1.5-1.5V4.3Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M1.8 6.2h12.4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`,
  file: `<svg class="tree-file-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1.8h5l3.5 3.5v8.9H4V1.8Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M9 1.8v3.7h3.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  chevron: `<svg class="tree-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  pencil: `<svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><path d="m3 13 1-3.5L11.8 1.7a1.6 1.6 0 0 1 2.3 2.3L6.3 11.8 3 13Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="m10.8 2.8 2.4 2.4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`,
  pages: `<svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 5.2v5.6M5.2 8h5.6" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
  plus: `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  notePlus: `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.5 1.8h5.2l3.8 3.8v8.6H3.5V1.8Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M8.5 1.9v3.9h3.9M8 7.5v5M5.5 10h5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  folderPlus: `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M1.8 4.3h4l1.3 1.5h7.1v6.4a1.5 1.5 0 0 1-1.5 1.5H3.3a1.5 1.5 0 0 1-1.5-1.5V4.3Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M8 8v4M6 10h4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
  trash: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.3 4.5V2.8h3.4v1.7M4.4 4.5l.6 9h6l.6-9M6.7 7v4M9.3 7v4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  toBlog: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5v9M13 3.5v9M4.5 8h6M8 5.5 10.5 8 8 10.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  toNote: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5v9M13 3.5v9M11 8H5M7.5 5.5 5 8l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  toPages: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h7M7 5.5 9.5 8 7 10.5M13 3v10" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

function groupHead(label, icon, actions = [], drop = "", { group = "", collapsed = false } = {}) {
  const buttons = actions
    .map(
      ({ action, label: actionLabel, icon: actionIcon = ICON.plus }) => `
        <button class="group-action" type="button" data-action="${escapeHtml(action)}" title="${escapeHtml(actionLabel)}" aria-label="${escapeHtml(actionLabel)}">${actionIcon}</button>`
    )
    .join("");
  const name = group
    ? `<button class="group-name group-toggle" type="button" data-action="toggle-group" data-group="${escapeHtml(group)}" aria-expanded="${collapsed ? "false" : "true"}">${ICON.chevron}${icon}${escapeHtml(label)}</button>`
    : `<span class="group-name">${icon}${escapeHtml(label)}</span>`;
  return `
    <div class="group group-head"${drop ? ` data-drop="${escapeHtml(drop)}"` : ""}>
      ${name}
      ${buttons ? `<span class="group-actions">${buttons}</span>` : ""}
    </div>`;
}

function noteMatches(note, q) {
  if (!q) return true;
  return (
    String(note.title || "").toLowerCase().includes(q) ||
    String(note.path || "").toLowerCase().includes(q) ||
    String(note.folder || "").toLowerCase().includes(q)
  );
}

function buildNoteTree(folders = [], notes = []) {
  const root = { path: "", name: "", children: [], notes: [] };
  const map = new Map([["", root]]);
  for (const folder of folders) {
    const node = { ...folder, children: [], notes: [] };
    map.set(folder.path, node);
    const parent = map.get(folder.parent) || root;
    parent.children.push(node);
  }
  for (const note of notes) {
    const parent = map.get(note.folder) || root;
    parent.notes.push(note);
  }
  const sortNode = (node) => {
    node.children.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    node.notes.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
    node.children.forEach(sortNode);
  };
  sortNode(root);
  return root;
}

function countTreeNotes(node) {
  return node.notes.length + node.children.reduce((sum, child) => sum + countTreeNotes(child), 0);
}

function nodeMatches(node, q) {
  if (!q) return true;
  if (String(node.name || "").toLowerCase().includes(q)) return true;
  return node.notes.some((note) => noteMatches(note, q)) || node.children.some((child) => nodeMatches(child, q));
}

function shortDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function renderNoteRow(note, depth, q) {
  if (!noteMatches(note, q)) return "";
  const active = !state.selectedFolder && state.source === "note" && state.meta?.path === note.path;
  return `
    <div class="tree-row note-row" style="--depth:${depth}">
      <button class="tree-main" type="button" data-source="note" data-key="${escapeHtml(note.path)}" aria-current="${active ? "true" : "false"}">
        ${ICON.file}
        <span class="tree-copy">
          <span class="item-title">${escapeHtml(note.title)}</span>
          <span class="item-meta">${escapeHtml(note.folder || "private notes")} · edited ${escapeHtml(shortDate(note.updated))}</span>
        </span>
      </button>
      <span class="tree-actions">
        <button class="tree-action" type="button" data-action="note-to-local" data-path="${escapeHtml(note.path)}" title="Move to local blog" aria-label="Move ${escapeHtml(note.title)} to the local blog">${ICON.toBlog}</button>
        ${state.workspace ? `<button class="tree-action" type="button" data-action="note-to-site" data-path="${escapeHtml(note.path)}" title="Move to GitHub Pages" aria-label="Move ${escapeHtml(note.title)} to GitHub Pages">${ICON.toPages}</button>` : ""}
        <button class="tree-action danger" type="button" data-action="delete-note" data-path="${escapeHtml(note.path)}" title="Delete note" aria-label="Delete ${escapeHtml(note.title)}">${ICON.trash}</button>
      </span>
    </div>`;
}

function renderNoteTree(node, depth = 0, q = "") {
  let html = "";
  for (const child of node.children) {
    if (!nodeMatches(child, q)) continue;
    const collapsed = !q && state.collapsedFolders.has(child.path);
    const children = renderNoteTree(child, depth + 1, q);
    const count = countTreeNotes(child);
    const selected = state.selectedFolder === child.path;
    html += `
      <div class="tree-row folder-row" style="--depth:${depth}" data-folder-path="${escapeHtml(child.path)}" data-drop="note:${escapeHtml(child.path)}">
        <button class="tree-main" type="button" data-action="toggle-folder" data-folder="${escapeHtml(child.path)}" aria-expanded="${collapsed ? "false" : "true"}" aria-current="${selected ? "true" : "false"}">
          ${ICON.chevron}
          ${ICON.folder}
          <span class="tree-name">${escapeHtml(child.name)}</span>
          <span class="tree-count">${count}</span>
        </button>
        <span class="tree-actions">
          <button class="tree-action" type="button" data-action="new-note" data-folder="${escapeHtml(child.path)}" title="New note in ${escapeHtml(child.name)}" aria-label="New note in ${escapeHtml(child.name)}">${ICON.notePlus}</button>
          <button class="tree-action" type="button" data-action="new-subfolder" data-folder="${escapeHtml(child.path)}" title="New subfolder in ${escapeHtml(child.name)}" aria-label="New subfolder in ${escapeHtml(child.name)}">${ICON.folderPlus}</button>
          <button class="tree-action danger" type="button" data-action="delete-folder" data-folder="${escapeHtml(child.path)}" title="Delete folder" aria-label="Delete folder ${escapeHtml(child.name)}">${ICON.trash}</button>
        </span>
      </div>
      <div class="tree-children"${collapsed ? " hidden" : ""}>${children}</div>`;
  }
  for (const note of node.notes) html += renderNoteRow(note, depth, q);
  return html;
}

function renderLocalItem(post, q) {
  const match = !q || String(post.title || "").toLowerCase().includes(q) || String(post.slug || "").toLowerCase().includes(q);
  if (!match) return "";
  const pinMark = `<svg class="pin-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.4 2.2 13.8 5.6l-1.6.6-3.1 3.1.4 3.4-5.2-5.2 3.4.4 3.1-3.1Z"/><path d="m5.7 10.3-2.9 2.9"/></svg>`;
  const active = !state.selectedFolder && state.source === "local" && state.meta?.slug === post.slug;
  const archived = post.archivedFrom ? "archived · " : "";
  return `
    <div class="tree-row note-row">
      <button class="tree-main" type="button" data-source="local" data-key="${escapeHtml(post.slug)}" aria-current="${active ? "true" : "false"}">
        <span class="tree-copy">
          <span class="item-title">${post.pinned ? pinMark : ""}${escapeHtml(post.title)}</span>
          <span class="item-meta">${archived}${post.pinned ? "pinned · " : ""}${post.draft ? "draft · " : ""}${escapeHtml(post.date || "")} · ${post.minutes || 1} min${post.hasBody ? "" : " · no file"}</span>
        </span>
      </button>
      <span class="tree-actions">
        <button class="tree-action" type="button" data-action="local-to-note" data-slug="${escapeHtml(post.slug)}" title="Move to private notes" aria-label="Move ${escapeHtml(post.title)} to private notes">${ICON.toNote}</button>
        ${state.workspace ? `<button class="tree-action" type="button" data-action="local-to-site" data-slug="${escapeHtml(post.slug)}" title="Move to GitHub Pages" aria-label="Move ${escapeHtml(post.title)} to GitHub Pages">${ICON.toPages}</button>` : ""}
      </span>
    </div>`;
}

function renderSiteItem(post, q) {
  const match =
    !q ||
    String(post.title || "").toLowerCase().includes(q) ||
    String(post.slug || "").toLowerCase().includes(q) ||
    String(post.path || "").toLowerCase().includes(q);
  if (!match) return "";
  const active = !state.selectedFolder && state.source === "site" && state.meta?.id === post.id;
  return `
    <button class="item" type="button" data-source="site" data-key="${escapeHtml(post.id)}" aria-current="${active ? "true" : "false"}">
      <span class="item-title">${escapeHtml(post.title)}</span>
      <span class="item-meta">${post.readOnly ? "imported · " : ""}${post.draft ? "draft · " : ""}${escapeHtml(post.date || "no date")} · ${post.minutes || 1} min</span>
    </button>`;
}

function orderedLocalPosts() {
  return [...state.localPosts].sort(
    (a, b) =>
      Number(!!b.pinned) - Number(!!a.pinned) ||
      String(b.dateISO || "").localeCompare(String(a.dateISO || ""))
  );
}

function renderList() {
  const q = el.search.value.trim().toLowerCase();
  const groups = [];

  const noteCount = state.notes?.counts?.notes ?? state.notes?.notes?.length ?? 0;
  const notesCollapsed = !q && state.collapsedGroups.has("notes");
  groups.push(
    groupHead(
      `Private notes · ${noteCount}`,
      ICON.lock,
      [
        { action: "new-note", label: "New private note", icon: ICON.notePlus },
        { action: "new-folder", label: "New private folder", icon: ICON.folderPlus },
      ],
      "note:",
      { group: "notes", collapsed: notesCollapsed }
    )
  );

  if (!notesCollapsed) {
    const tree = buildNoteTree(state.notes?.folders || [], state.notes?.notes || []);
    const treeHtml = renderNoteTree(tree, 0, q);
    if (treeHtml) {
      groups.push(`<div class="note-tree">${treeHtml}</div>`);
    } else {
      groups.push(
        `<div class="tree-empty">${
          q
            ? "No private notes match that filter."
            : `<strong>Your private vault is empty.</strong>
               <span>Create a folder to group notes, or start a note at the root. Everything stays under <code>data/notes</code>.</span>
               <span class="tree-empty-actions">
                 <button class="btn" type="button" data-action="new-folder">${ICON.folderPlus} New folder</button>
                 <button class="btn btn-primary" type="button" data-action="new-note">${ICON.notePlus} New note</button>
               </span>`
        }</div>`
      );
    }
  }

  const localCollapsed = !q && state.collapsedGroups.has("local");
  groups.push(
    groupHead(
      `Local blog · ${state.localPosts.length}`,
      ICON.pencil,
      [{ action: "new-local-post", label: "New local blog post" }],
      "local",
      { group: "local", collapsed: localCollapsed }
    )
  );
  if (!localCollapsed) {
    const localHtml = orderedLocalPosts().map((post) => renderLocalItem(post, q)).join("");
    groups.push(localHtml || `<p class="tree-empty">${q ? "No local blog posts match." : "No local blog posts yet. Use the + to start one."}</p>`);
  }

  if (state.workspace) {
    groups.push(
      groupHead(
        `GitHub Pages · ${state.workspace.repoName}`,
        ICON.pages,
        [{ action: "new-site-post", label: "New GitHub Pages post" }]
      )
    );
    const sections = state.siteSections.length ? state.siteSections : state.workspace.sections || [];
    let siteHtml = "";
    for (const section of sections) {
      const posts = state.sitePosts.filter((post) => post.sectionId === section.id);
      const matching = posts.filter(
        (post) =>
          !q ||
          String(post.title || "").toLowerCase().includes(q) ||
          String(post.slug || "").toLowerCase().includes(q) ||
          String(post.path || "").toLowerCase().includes(q)
      );
      /* An empty section still shows, so a new site's blog / notes /
         articles folders appear in the sidebar before the first post. */
      if (!matching.length && (q || posts.length)) continue;
      const group = `site:${section.id}`;
      const sectionCollapsed = !q && state.collapsedGroups.has(group);
      siteHtml += `<button class="group group-sub group-toggle-sub" type="button" data-action="toggle-group" data-group="${escapeHtml(group)}" data-drop="site:${escapeHtml(section.id)}" aria-expanded="${sectionCollapsed ? "false" : "true"}">${ICON.chevron}<span>${escapeHtml(section.name)} · ${matching.length}</span></button>`;
      if (!sectionCollapsed) siteHtml += matching.map((post) => renderSiteItem(post, "")).join("");
    }
    groups.push(siteHtml || `<p class="tree-empty">${q ? "No Pages writing matches." : "No writing found in the connected site."}</p>`);
  }

  el.list.innerHTML = groups.join("");
}

function renderGit() {
  if (state.workspace) {
    el.gitState.textContent = `Pages · ${state.workspace.repoName}`;
    el.gitState.title = `${state.workspace.repoRoot} — private notes stay in data/notes and are never pushed.`;
    el.copyPush.hidden = true;
    el.copyPush.title = "";
    return;
  }
  el.gitState.title = "";
  el.copyPush.hidden = false;
  if (!state.git) return;
  el.gitState.textContent = state.git.clean
    ? `clean · ${state.git.branch}`
    : `${state.git.changed} uncommitted · ${state.git.branch}`;
}

const COLLAPSE_KEY = "writing-studio:collapsed-folders";
const GROUP_COLLAPSE_KEY = "writing-studio:collapsed-groups";

function persistCollapsed() {
  try {
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...state.collapsedFolders]));
  } catch {}
}

function persistCollapsedGroups() {
  try {
    localStorage.setItem(GROUP_COLLAPSE_KEY, JSON.stringify([...state.collapsedGroups]));
  } catch {}
}

function cssEscape(value) {
  return window.CSS?.escape ? CSS.escape(value) : String(value).replace(/["\\]/g, "\\$&");
}

/* New folders and notes are revealed in the sidebar: their parent groups
   and folders open and the row scrolls into view, so a deep vault never
   requires hunting for what was just created. */
function expandNoteSidebarPath(path) {
  let prefix = "";
  for (const part of String(path || "").split("/").filter(Boolean)) {
    prefix = prefix ? `${prefix}/${part}` : part;
    state.collapsedFolders.delete(prefix);
  }
  state.collapsedGroups.delete("notes");
  persistCollapsed();
  persistCollapsedGroups();
}

function revealNoteSidebar(selector) {
  const scroll = () => {
    const row = el.list.querySelector(selector);
    if (row) row.scrollIntoView({ block: "nearest" });
    return !!row;
  };
  renderList();
  requestAnimationFrame(() => {
    if (scroll() || !el.search.value) return;
    /* An active filter can hide the new row, so clear it to keep the
       freshly created folder or note in view. */
    el.search.value = "";
    renderList();
    requestAnimationFrame(scroll);
  });
}

async function handleListAction(button) {
  const action = button.dataset.action;
  if (action === "toggle-group") {
    const group = button.dataset.group;
    if (state.collapsedGroups.has(group)) state.collapsedGroups.delete(group);
    else state.collapsedGroups.add(group);
    persistCollapsedGroups();
    renderList();
    return;
  }
  if (action === "toggle-folder") {
    const folder = button.dataset.folder;
    if (state.collapsedFolders.has(folder)) state.collapsedFolders.delete(folder);
    else state.collapsedFolders.add(folder);
    persistCollapsed();
    renderList();
    return;
  }
  if (action === "new-note") {
    startNewNote(button.dataset.folder || "");
    return;
  }
  if (action === "new-folder") {
    openNoteModal({ mode: "folder" });
    return;
  }
  if (action === "new-subfolder") {
    openNoteModal({ mode: "folder", folder: button.dataset.folder || "" });
    return;
  }
  if (action === "new-local-post") {
    startNewLocalPost();
    return;
  }
  if (action === "new-site-post") {
    startNewSitePost();
    return;
  }
  if (action === "delete-note") {
    await removeNote(button.dataset.path);
    return;
  }
  if (action === "note-to-local") {
    await moveNoteToLocal(button.dataset.path);
    return;
  }
  if (action === "local-to-note") {
    await moveLocalToNote(button.dataset.slug);
    return;
  }
  if (action === "note-to-site") {
    await moveNoteToSite(button.dataset.path);
    return;
  }
  if (action === "local-to-site") {
    await moveLocalToSite(button.dataset.slug);
    return;
  }
  if (action === "delete-folder") {
    await removeFolder(button.dataset.folder);
  }
}

el.list.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]");
  if (action) {
    handleListAction(action);
    return;
  }
  const item = event.target.closest("[data-source]");
  if (item) openPost(item.dataset.key, item.dataset.source);
});

el.search.addEventListener("input", renderList);

/* --- opening ----------------------------------------------- */

const LAST_DOC_KEY = "writing-studio:last-document";

function rememberLastDocument(key, source) {
  try { localStorage.setItem(LAST_DOC_KEY, JSON.stringify({ key, source })); } catch {}
}

/* The document that was open when the studio was last used, if it still
   exists. Only notes and local posts are restored here. */
function lastDocument() {
  try {
    const last = JSON.parse(localStorage.getItem(LAST_DOC_KEY) || "null");
    if (last?.source === "note" && state.notes.notes.some((n) => n.path === last.key)) return last;
    if (last?.source === "local" && state.localPosts.some((p) => p.slug === last.key)) return last;
  } catch {}
  return null;
}

async function openPost(key, source = "local", anchor = "") {
  await flushDirty();
  state.pendingAnchor = source === "note" ? String(anchor || "") : "";

  let data;
  if (source === "note") {
    data = await api(`/api/notes/note?path=${encodeURIComponent(key)}`);
  } else if (source === "site") {
    data = await api(`/api/workspace/post?id=${encodeURIComponent(key)}`);
  } else {
    data = await api(`/api/post?slug=${encodeURIComponent(key)}`);
  }

  state.source = source;
  state.selectedFolder = "";
  state.meta = data.meta;
  rememberLastDocument(key, source);
  state.legacy = source === "note" ? false : data.readOnly === true || (data.markdown === null && !!data.legacyHtml);
  state.tex = source === "site" && data.meta.format === ".tex";
  state.slugLocked = true;
  state.dirty = false;
  state.targetSection = data.meta.sectionId || state.targetSection;
  clearLinkSuggestion();

  el.title.value = data.meta.title;
  el.slug.value = data.meta.slug || data.meta.filename || "";
  el.date.value = data.meta.dateISO || "";
  el.desc.value = data.meta.description || "";
  el.editor.value = data.markdown ?? data.legacyHtml ?? "";
  resetEditorHistory();
  el.editor.disabled = state.legacy;
  el.toolbar.hidden = state.legacy || state.tex;
  el.saveBtn.disabled = state.legacy;
  el.publishBtn.disabled = state.legacy;

  state.words = data.meta.words || countWords(el.editor.value);
  state.minutes = data.meta.minutes || 1;

  hideBanner();
  state.previewStale = false;
  updatePreviewChrome();
  if (state.legacy) {
    if (source === "site") {
      /* The connected site's HTML fragment is previewed through the
         server so its images can be routed through /site-assets/. */
      el.preview.removeAttribute("src");
      renderPreview();
    } else {
      el.preview.removeAttribute("srcdoc");
      el.preview.src = `/writing/${key}/`;
    }
    const filePath = data.meta.path || (source === "local" ? `content/${key}.html` : key);
    showBanner(
      "note",
      `<strong>${data.meta.archivedFrom ? "Archived HTML post" : "Imported HTML post"}.</strong> This one is stored as raw HTML, so the studio can preview it but not edit it — change <code>${escapeHtml(filePath)}</code> in your editor instead.`
    );
  } else {
    el.preview.removeAttribute("src");
    renderPreview();
    if (state.tex) {
      showBanner(
        "note",
        "<strong>LaTeX post.</strong> You are editing the text between <code>\\begin{document}</code> and <code>\\end{document}</code>. Title and date are saved to <code>\\title</code> and <code>\\date</code>; the preview shows the source, so build the PDF or page with your usual LaTeX workflow."
      );
    }
  }

  /* Each document gets its own local diagram scene. */
  el.modeDraw.disabled = state.legacy;
  el.modeDraw.title = state.legacy
    ? "Imported HTML posts are read-only"
    : "Draw diagrams — the editable scene stays in this browser";
  el.modeSplit.disabled = state.legacy;
  el.modeSplit.title = state.legacy
    ? "Imported HTML posts are read-only"
    : "Split write and draw side by side";
  if (state.legacy) setMode("write");
  canvasStudio.setSlug(state.meta.path || state.meta.id || key);

  updateChrome();
  markClean();
  renderList();
}

function applyWorkspaceChrome() {
  const connected = !!state.workspace;
  el.connectSite.classList.toggle("is-connected", connected);
  el.connectSiteLabel.textContent = connected ? "Connected" : "Connect to Pages";
  el.connectSite.title = connected
    ? `Connected to ${state.workspace.repoName} — manage GitHub Pages`
    : state.savedWorkspace
      ? `Reconnect to ${state.savedWorkspace.repoName} — GitHub Pages`
      : "Connect to GitHub Pages";
  el.connectDot.hidden = !connected;
}

/* The sidebar and top bar mix three deliberately separate scopes:
   private local notes, the studio's own local blog, and a connected
   GitHub Pages site. These controls follow whichever is open. */
function applySourceChrome() {
  const source = state.source;
  const isNote = source === "note";
  const isSite = source === "site";
  const isLocal = source === "local";

  el.metaRow.hidden = isNote;
  el.publishBtn.hidden = !isLocal;
  el.pinBtn.hidden = !isLocal;
  el.unpublishBtn.hidden = !isLocal;
  /* A connected post is already saved; publishing it is the manual the
     dialog spells out. New, unsaved Pages posts have nothing to publish. */
  el.publishSiteBtn.hidden = !(isSite && state.meta);
  el.deleteBtn.hidden = !source || (isSite && !state.meta);
  el.openPost.hidden = isNote || !source;
  el.menuBtn.hidden = !source || (isSite && !state.meta);
  el.saveBtn.textContent = isNote ? "Save note" : "Save";
  el.deleteBtn.textContent = isNote ? "Delete note…" : isSite ? "Remove from Pages…" : "Delete post…";
  el.publishBtn.textContent = state.meta?.draft ? "Publish" : "Update";
  el.pinBtn.textContent = state.meta?.pinned ? "Unpin from top" : "Pin to top";

  el.slug.disabled = isNote || (isSite && !!state.meta) || state.legacy;
  el.date.disabled = el.desc.disabled = isNote || state.legacy;
  el.pinBtn.disabled = !isLocal || !state.meta;
  el.unpublishBtn.disabled = !isLocal || !state.meta || !state.meta.draft;
  el.deleteBtn.disabled = !state.meta;

  if (el.menuBtn.hidden) closeMenu();
}

function showScope(scope, html) {
  if (!scope) {
    el.scopeStrip.hidden = true;
    el.scopeStrip.removeAttribute("data-scope");
    el.scopeText.innerHTML = "";
    return;
  }
  el.scopeStrip.hidden = false;
  el.scopeStrip.dataset.scope = scope;
  el.scopeBadge.textContent = scope === "note" ? "Private" : scope === "site" ? "GitHub Pages" : "Local blog";
  el.scopeText.innerHTML = html;
}

function updateChrome() {
  syncAutosaveToggle();
  const meta = state.meta;
  const source = state.source;
  const draft = meta ? !!meta.draft : true;

  applySourceChrome();

  if (source === "note") {
    el.statusChip.textContent = meta ? "Private" : "New note";
    el.statusChip.dataset.state = "private";
    el.metaLine.textContent = meta
      ? `${meta.folder || "Private notes"} · ${meta.filename || meta.path}`
      : "stored in data/notes · never published";
    el.openPost.href = "#";
    el.openPost.setAttribute("aria-disabled", "true");
    el.openPost.title = "Private notes have no public URL";
    showScope(
      "note",
      `<strong>Private local note.</strong> Stored in <code>data/notes</code> — never built, pushed, or mixed with GitHub Pages writing.`
    );
  } else if (source === "site") {
    const sections = state.siteSections.length ? state.siteSections : state.workspace?.sections || [];
    const section = sections.find((candidate) => candidate.id === meta?.sectionId)
      || sections.find((candidate) => candidate.id === state.targetSection);
    el.statusChip.textContent = meta ? (draft ? "Draft" : "On site") : "New";
    el.statusChip.dataset.state = draft ? "draft" : "published";
    el.metaLine.textContent = meta
      ? `${section?.name || meta.sectionName || "Writing"} · ${meta.path}`
      : `${section?.name || "Writing"} · not saved yet`;

    el.openPost.href = meta?.url || "#";
    el.openPost.setAttribute("aria-disabled", meta?.url ? "false" : "true");
    el.openPost.title = meta?.url ? "Open the live page" : "No public URL is known for this post";
    showScope(
      "site",
      `<strong>GitHub Pages.</strong> Saving writes into <code>${escapeHtml(state.workspace?.repoRoot || "")}</code>; Git stays manual.`
    );
  } else if (source === "local") {
    el.statusChip.textContent = meta ? (draft ? "Draft" : "Published") : "New";
    el.statusChip.dataset.state = draft ? "draft" : "published";
    el.metaLine.textContent = meta
      ? meta.archivedFrom
        ? `archived from ${meta.archivedFrom.repo || "GitHub Pages"} · ${meta.draft ? "draft" : "local copy"}`
        : `/writing/${meta.slug}/`
      : "not saved yet";
    el.openPost.href = meta ? `/writing/${meta.slug}/` : "#";
    el.openPost.setAttribute("aria-disabled", meta ? "false" : "true");
    el.openPost.title = meta?.archivedFrom ? "Open the archived local copy" : "";
    showScope(
      "local",
      meta?.archivedFrom
        ? `<strong>Archived from GitHub Pages.</strong> The original source was removed from <code>${escapeHtml(meta.archivedFrom.path || "")}</code> and saved here as a local draft.`
        : `<strong>Local blog.</strong> This is the studio's own publishable archive — separate from private notes and GitHub Pages.`
    );
  } else {
    el.statusChip.textContent = "New";
    el.statusChip.dataset.state = "draft";
    el.metaLine.textContent = "nothing open";
    el.openPost.href = "#";
    el.openPost.setAttribute("aria-disabled", "true");
    el.openPost.title = "";
    showScope(null);
  }

  const words = state.words || countWords(el.editor.value);
  const minutes = Math.max(1, Math.round(words / 210));
  el.stats.textContent = `${words} word${words === 1 ? "" : "s"} · ~${minutes} min`;
  applyWorkspaceChrome();
}

/* Autosave is remembered per kind of writing. Local posts and private
   notes live in the studio's own folder, so it defaults on. A connected
   Pages site is the person's real repository: it defaults off, and they
   opt in. */
function autosaveKey() {
  return state.source === "site" ? "autosave:site" : "autosave:local";
}

function autosaveOn() {
  let stored = null;
  try { stored = localStorage.getItem(autosaveKey()); } catch (e) {}
  if (stored === "1") return true;
  if (stored === "0") return false;
  return state.source !== "site";
}

function syncAutosaveToggle() {
  if (el.autosave) el.autosave.checked = autosaveOn();
}

/* Moving away from unsaved edits: save them when autosave is on, ask
   when it is off, so a manual-save repo never changes behind the back. */
async function flushDirty() {
  if (!state.dirty) return true;
  if (autosaveOn() || state.source !== "site") {
    return !!(await save({ silent: true }));
  }
  const name = state.meta?.title || el.title.value || "this post";
  if (confirm(`Save your changes to “${name}” in your site before leaving?\n\nOK saves them. Cancel discards them.`)) {
    return !!(await save({ silent: true }));
  }
  state.dirty = false;
  return true;
}

el.autosave?.addEventListener("change", () => {
  try { localStorage.setItem(autosaveKey(), el.autosave.checked ? "1" : "0"); } catch (e) {}
  if (el.autosave.checked && state.dirty) scheduleSave();
  else if (state.dirty) markDirty();
});

function markDirty() {
  state.dirty = true;
  el.savedState.textContent = autosaveOn() ? "unsaved changes" : "unsaved — press Ctrl/Cmd+S to save";
  el.savedState.dataset.state = "dirty";
}

function markClean(at) {
  el.savedState.textContent = at ? `saved ${new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "saved";
  el.savedState.dataset.state = "saved";
}

/* --- banner ------------------------------------------------ */

function showBanner(kind, html) {
  el.banner.hidden = false;
  el.banner.dataset.kind = kind;
  el.banner.innerHTML = html;
}

/* Tell clones when GitHub has newer studio code. Pulling is safe: posts,
   notes and the built site live in git-ignored folders. */
async function checkForUpdate() {
  try {
    const info = await api("/api/update");
    if (!info.available || !el.banner.hidden) return;
    const cmd = "git pull && npm install";
    const note = info.localEdits
      ? " You have local edits to studio files, so commit or stash them first."
      : " Your writing is not touched.";
    showBanner(
      "info",
      `<div class="banner-row"><strong>A studio update is available</strong> (${info.behind} new commit${info.behind === 1 ? "" : "s"}).${note}
       Run <code>${cmd}</code> in the studio folder, then restart.
       <button class="linkish" type="button" data-copy="${cmd}">copy</button>
       <button class="linkish" type="button" data-dismiss>dismiss</button></div>`
    );
  } catch {}
}

function hideBanner() {
  el.banner.hidden = true;
  el.banner.innerHTML = "";
}

el.banner.addEventListener("click", (event) => {
  const copyBtn = event.target.closest("[data-copy]");
  if (copyBtn) copy(copyBtn.dataset.copy);
  if (event.target.closest("[data-removal-open]") && state.removal) showRemoveResult(state.removal);
  if (event.target.closest("[data-dismiss]")) hideBanner();
});

/* --- saving ------------------------------------------------ */

function collectMeta() {
  const sectionId = state.meta?.sectionId || state.targetSection || state.workspace?.sections?.[0]?.id;
  const meta = {
    slug: el.slug.value.trim(),
    title: el.title.value,
    dateISO: el.date.value || (state.meta ? state.meta.dateISO || "" : todayISO()),
    description: el.desc.value,
    draft: state.meta ? !!state.meta.draft : defaultDraftFor(sectionId),
  };
  if (state.source === "site") {
    if (state.meta?.id) meta.id = state.meta.id;
    meta.sectionId = sectionId;
  }
  return meta;
}

/* A new post's draft state depends on what the site can actually
   express. A Jekyll-style draft folder only marks files inside it as
   drafts; a new note in `notes/` is a normal page. */
function defaultDraftFor(sectionId) {
  if (state.source !== "site" || !state.workspace) return true;
  const sections = state.siteSections.length ? state.siteSections : state.workspace.sections || [];
  const section = sections.find((candidate) => candidate.id === sectionId);
  if (section?.kind === "drafts") return true;
  const fm = state.workspace.frontmatter || {};
  if (fm.draft || fm.published) return !!state.workspace.defaultDraft;
  return false;
}

function uniqueSlug(base) {
  const root = base || "untitled";
  if (!state.localPosts.some((post) => post.slug === root)) return root;
  let n = 2;
  while (state.localPosts.some((post) => post.slug === `${root}-${n}`)) n++;
  return `${root}-${n}`;
}

async function save({ silent = false } = {}) {
  if (state.legacy || state.saving || !state.source) return state.meta;
  if (state.source === "note" && !state.meta?.path) return null;

  if (state.source !== "note" && !state.meta) {
    if (!el.slug.value.trim()) el.slug.value = uniqueSlug(slugify(el.title.value) || slugify(todayISO()));
    if (!el.title.value.trim() && !el.editor.value.trim()) return null;
    if (!el.title.value.trim()) el.title.value = "Untitled";
  }

  state.saving = true;
  el.savedState.textContent = "saving…";
  el.savedState.dataset.state = "";

  try {
    let data;
    if (state.source === "note") {
      data = await postJson("/api/notes/note", {
        path: state.meta.path,
        title: el.title.value,
        markdown: el.editor.value,
      });
    } else {
      const meta = collectMeta();
      if (!meta.slug) return null;
      const endpoint = state.source === "site" ? "/api/workspace/post" : "/api/post";
      data = await postJson(endpoint, { meta, markdown: el.editor.value });
    }

    const wasNew = !state.meta;
    state.meta = data.meta;
    state.targetSection = data.meta.sectionId || state.targetSection;
    state.dirty = false;
    markClean(data.savedAt);
    updateChrome();
    if (wasNew) {
      el.slug.value = data.meta.slug || data.meta.filename || "";
      /* The scene was created under the scratch key; carry it over. */
      canvasStudio.setSlug(data.meta.path || data.meta.id || data.meta.slug, { migrate: true });
    }
    await refreshList();
    if (!silent) {
      toast(
        state.source === "note"
          ? "Saved privately"
          : state.source === "site"
            ? "Saved to your site"
            : "Saved"
      );
    }
    return data.meta;
  } catch (err) {
    el.savedState.textContent = err.message;
    el.savedState.dataset.state = "error";
    if (!silent) showBanner("error", `<strong>Could not save.</strong> ${escapeHtml(err.message)}`);
    return null;
  } finally {
    state.saving = false;
  }
}

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  if (!autosaveOn()) return;
  saveTimer = setTimeout(() => {
    if (state.dirty) save({ silent: true });
  }, 1400);
}

/* --- preview ----------------------------------------------- */

/* Overleaf-style: the preview rebuilds only when asked for, so the
   right pane never jumps around while a paragraph is half-typed. */
function markPreviewStale() {
  if (state.legacy || !state.previewOn) return;
  state.previewStale = true;
  updatePreviewChrome();
}

function updatePreviewChrome({ compiling = false } = {}) {
  if (el.previewState) el.previewState.hidden = !state.previewStale;
  if (el.recompileBtn) {
    el.recompileBtn.classList.toggle("is-stale", state.previewStale && !compiling);
    el.recompileBtn.disabled = compiling;
  }
}

el.recompileBtn?.addEventListener("click", () => renderPreview());

/* Overleaf-style source sync: clicking (or double-clicking) a word in the
   rendered preview puts the caret on that same word in the Markdown.

   The preview carries no source positions, so the clicked word is found
   by its context instead: the words around it in the preview are aligned
   against the words around every copy of it in the editor, and the copy
   with the best-matching neighbourhood wins. Working word-by-word means
   Markdown syntax, link URLs, list markers and table pipes in the source
   are just skipped over, a repeated word lands on the copy that was
   clicked, and edits made since the last compile only matter if they
   touch the clicked word's immediate neighbourhood. Embeds and images are
   matched by their file reference. */

const SYNC_IGNORE_SELECTOR =
  "a,button,input,textarea,select,audio,video,iframe,canvas,svg,object,embed,summary,[role='button'],[contenteditable='true']";

/* Rendered text that has no counterpart in the source: KaTeX's hidden
   MathML copy, a code fence's language label, scripts. */
const SYNC_SKIP_SELECTOR =
  ".katex-mathml,.code-block-head,script,style,noscript,template,[aria-hidden='true']:not(.katex-html):not(.katex-html *)";

/* Text nodes on either side of one of these never form a single word. */
const SYNC_WORD_BREAK_SELECTOR =
  "p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,div,figure,figcaption,dt,dd,dl,ul,ol,table,thead,tbody,tfoot,tr,caption,section,article,aside,details,summary,header,footer,main,body,br,hr";

const SYNC_TOKEN = /[\p{L}\p{N}]+/gu;
const SYNC_CONTEXT = 8;

/* Normalize to letters/digits + single spaces, keeping a map from each
   normalized character back to its offset in the Markdown source. */
function normalizeWithMap(source) {
  const chars = [];
  const map = [];
  let pendingSpace = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (/[\p{L}\p{N}]/u.test(ch)) {
      if (pendingSpace && chars.length) {
        chars.push(" ");
        map.push(i);
      }
      pendingSpace = false;
      chars.push(ch.toLowerCase());
      map.push(i);
    } else if (/\s/.test(ch)) {
      pendingSpace = true;
    }
  }
  return { text: chars.join(""), map };
}

function collectOccurrences(haystack, needle) {
  const found = [];
  if (!needle) return found;
  let at = haystack.indexOf(needle);
  while (at !== -1 && found.length < 400) {
    found.push(at);
    at = haystack.indexOf(needle, at + 1);
  }
  return found;
}

/* Long paragraphs are matched by their opening words, so a preview that
   adds numbers or inline decorations still finds its source. */
function findTextOffset(source, text, fraction = 0) {
  const hay = normalizeWithMap(source);
  const target = normalizeWithMap(text).text.trim();
  if (!hay.text || target.length < 2) return -1;

  const lengths = [];
  for (const n of [target.length, 160, 100, 60, 36, 20, 12, 7, 4]) {
    if (n <= target.length && n >= 2 && !lengths.includes(n)) lengths.push(n);
  }

  let best = -1;
  let bestScore = Infinity;
  for (const length of lengths) {
    const needle = target.slice(0, length);
    const occurrences = collectOccurrences(hay.text, needle);
    if (!occurrences.length) continue;
    for (const at of occurrences) {
      const score = Math.abs(at / hay.text.length - fraction);
      if (score < bestScore) {
        best = hay.map[at];
        bestScore = score;
      }
    }
    /* A full-text hit is trustworthy once found; a short prefix only wins
       when nothing longer is available. */
    if (best >= 0 && length >= Math.min(20, target.length)) break;
  }
  return best;
}

function findReferenceOffset(source, reference) {
  const clean = String(reference || "").trim().replace(/\\/g, "/");
  if (!clean) return -1;
  const base = clean.split("/").pop();
  const stem = base.replace(/\.[^.]+$/, "");
  const cleanStem = clean.replace(/\.[^.]+$/, "");
  for (const candidate of [clean, base, cleanStem, stem]) {
    if (!candidate) continue;
    for (const needle of [
      `![[${candidate}`,
      `[[${candidate}`,
      `](${candidate}`,
      `src="${candidate}`,
      `src='${candidate}`,
    ]) {
      const at = source.indexOf(needle);
      if (at !== -1) return at;
    }
    if (base && base !== clean) {
      const at = source.toLowerCase().indexOf(base.toLowerCase());
      if (at !== -1) return at;
    }
  }
  return -1;
}

function findImageOffset(source, image) {
  const src = image.getAttribute("src") || "";
  let path = src;
  try {
    path = new URL(src, "https://studio.local/").pathname;
  } catch {}
  try {
    path = decodeURIComponent(path);
  } catch {}
  const bySrc = findReferenceOffset(source, path);
  if (bySrc >= 0) return bySrc;
  const alt = (image.getAttribute("alt") || "").trim();
  if (alt) {
    const byAlt = findReferenceOffset(source, alt);
    if (byAlt >= 0) return byAlt;
    const byAltText = findTextOffset(source, alt);
    if (byAltText >= 0) return byAltText;
  }
  return -1;
}

function caretAtPoint(doc, x, y) {
  try {
    if (doc.caretPositionFromPoint) {
      const position = doc.caretPositionFromPoint(x, y);
      if (position?.offsetNode) return { node: position.offsetNode, offset: position.offset };
    }
    if (doc.caretRangeFromPoint) {
      const range = doc.caretRangeFromPoint(x, y);
      if (range) return { node: range.startContainer, offset: range.startOffset };
    }
  } catch {}
  return null;
}

function syncTokens(text) {
  const tokens = [];
  for (const match of String(text).matchAll(SYNC_TOKEN)) {
    tokens.push({ word: match[0].toLowerCase(), start: match.index, end: match.index + match[0].length });
  }
  return tokens;
}

/* The preview's text as one string, with each text node's place in it, so
   a word split over several highlight spans still reads as one word. */
function previewTextIndex(root) {
  const doc = root.ownerDocument;
  const segments = [];
  let flat = "";
  let lastBlock = null;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || parent.closest(SYNC_SKIP_SELECTOR)) continue;
    /* KaTeX lays every glyph out in its own span; the source writes them
       with operators in between, so each one is a word of its own. */
    const inMath = Boolean(parent.closest(".katex"));
    const block = parent.closest(SYNC_WORD_BREAK_SELECTOR);
    if (flat && (inMath || block !== lastBlock)) flat += " ";
    segments.push({ node, at: flat.length });
    flat += node.nodeValue || "";
    lastBlock = inMath ? null : block;
  }
  return { flat, segments, tokens: syncTokens(flat) };
}

/* Index of the preview word under the caret, or nearest to it. */
function previewTokenAt(index, caret, target) {
  let at = -1;
  if (caret?.node?.nodeType === Node.TEXT_NODE) {
    const segment = index.segments.find((entry) => entry.node === caret.node);
    if (segment) at = segment.at + Math.min(caret.offset, (caret.node.nodeValue || "").length);
  }
  if (at < 0 && target) {
    const segment = index.segments.find((entry) => target.contains(entry.node));
    if (segment) at = segment.at;
  }
  if (at < 0) return -1;

  let best = -1;
  let bestDistance = Infinity;
  index.tokens.forEach((token, i) => {
    const distance = at < token.start ? token.start - at : at > token.end ? at - token.end : 0;
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return bestDistance <= 40 ? best : -1;
}

/* Longest common subsequence of two short word lists, weighted so the
   words right next to the clicked one count the most. */
function contextScore(a, b) {
  if (!a.length || !b.length) return 0;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = new Float64Array(rows * cols);
  for (let i = 1; i < rows; i += 1) {
    const weight = 1 / (1 + 0.15 * (i - 1));
    for (let j = 1; j < cols; j += 1) {
      const here = i * cols + j;
      const diagonal = table[(i - 1) * cols + (j - 1)] + (a[i - 1] === b[j - 1] ? weight : 0);
      table[here] = Math.max(diagonal, table[(i - 1) * cols + j], table[i * cols + (j - 1)]);
    }
  }
  return table[rows * cols - 1];
}

const wordsAround = (tokens, from, step, count) => {
  const out = [];
  for (let i = from; i >= 0 && i < tokens.length && out.length < count; i += step) out.push(tokens[i].word);
  return out;
};

/* The source word that best matches preview word `k`, by context. */
function matchSourceToken(previewTokens, k, sourceTokens) {
  const word = previewTokens[k].word;
  const before = wordsAround(previewTokens, k - 1, -1, SYNC_CONTEXT);
  const after = wordsAround(previewTokens, k + 1, 1, SYNC_CONTEXT);
  /* The source has extra words (URLs, fence languages, HTML), so look a
     little wider there. */
  const span = SYNC_CONTEXT * 2;
  const fraction = previewTokens.length > 1 ? k / (previewTokens.length - 1) : 0;

  let best = -1;
  let bestScore = -Infinity;
  for (let j = 0; j < sourceTokens.length; j += 1) {
    if (sourceTokens[j].word !== word) continue;
    const score =
      contextScore(before, wordsAround(sourceTokens, j - 1, -1, span)) +
      contextScore(after, wordsAround(sourceTokens, j + 1, 1, span));
    /* Equal neighbourhoods (true repeats) go to the copy whose place in the
       document is closest to the clicked one. */
    const place = sourceTokens.length > 1 ? j / (sourceTokens.length - 1) : 0;
    const total = score - Math.abs(place - fraction) * 0.5;
    if (total > bestScore) {
      best = j;
      bestScore = total;
    }
  }
  return best;
}

/* Source range for the clicked preview word: the word itself when it is
   found, else the nearest neighbour that is (for a word typed away since
   the last compile, or a symbol the preview drew itself). */
function sourceRangeForPreviewPoint(doc, root, point, target) {
  const source = el.editor.value;
  const index = previewTextIndex(root);
  if (!index.tokens.length) return null;
  const caret = caretAtPoint(doc, point.clientX, point.clientY);
  const k = previewTokenAt(index, caret, target);
  if (k < 0) return null;
  const sourceTokens = syncTokens(source);
  if (!sourceTokens.length) return null;

  const exact = matchSourceToken(index.tokens, k, sourceTokens);
  if (exact >= 0) return { start: sourceTokens[exact].start, end: sourceTokens[exact].end, exact: true };

  for (let distance = 1; distance <= SYNC_CONTEXT; distance += 1) {
    for (const near of [k + distance, k - distance]) {
      if (near < 0 || near >= index.tokens.length) continue;
      const j = matchSourceToken(index.tokens, near, sourceTokens);
      if (j < 0) continue;
      const at = near < k ? sourceTokens[j].end : sourceTokens[j].start;
      return { start: at, end: at, exact: false };
    }
  }
  return null;
}

function sourceRangeForPreviewNode(node, doc, point) {
  const source = el.editor.value;
  if (!source) return null;
  const root = doc.querySelector(".prose") || doc.querySelector("article") || doc.body;
  /* The article shell (title, date, pager) is not part of the source. */
  if (!root || !root.contains(node)) return null;

  const embed = node.closest("[data-obsidian-embed]");
  if (embed) {
    const target = embed.getAttribute("data-obsidian-embed") || "";
    const at = findReferenceOffset(source, target);
    if (at >= 0) return { start: at, end: at, exact: false };
  }

  const image = node.closest("img") || node.closest("figure")?.querySelector("img");
  if (image) {
    const at = findImageOffset(source, image);
    return at >= 0 ? { start: at, end: at, exact: false } : null;
  }

  /* Links, controls, media and drawings keep their own behavior. */
  if (node.closest(SYNC_IGNORE_SELECTOR)) return null;

  return sourceRangeForPreviewPoint(doc, root, point, node);
}

/* Where `offset` sits inside the textarea, in pixels from its top edge
   (unscrolled). Long Markdown lines wrap, so counting "\n" is not enough;
   a hidden mirror with the textarea's metrics lays the text out the same
   way. */
let editorMirror = null;
function editorOffsetTop(offset) {
  const field = el.editor;
  const style = getComputedStyle(field);
  if (!editorMirror) {
    editorMirror = document.createElement("div");
    editorMirror.setAttribute("aria-hidden", "true");
    document.body.appendChild(editorMirror);
  }
  const mirror = editorMirror.style;
  for (const prop of [
    "boxSizing", "width", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderStyle",
    "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariant", "fontStretch",
    "lineHeight", "letterSpacing", "wordSpacing", "textIndent", "textTransform", "tabSize",
    "overflowWrap", "wordBreak",
  ]) {
    mirror[prop] = style[prop];
  }
  mirror.position = "absolute";
  mirror.visibility = "hidden";
  mirror.top = "0";
  mirror.left = "-99999px";
  mirror.height = "auto";
  mirror.overflow = "hidden";
  mirror.whiteSpace = "pre-wrap";
  if (style.overflowWrap === "normal") mirror.overflowWrap = "break-word";
  /* The textarea's scrollbar takes width from its text. */
  mirror.width = `${field.clientWidth + (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.borderRightWidth) || 0)}px`;
  if (style.boxSizing !== "border-box") {
    mirror.width = `${field.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)}px`;
  }

  editorMirror.textContent = field.value.slice(0, offset);
  const marker = document.createElement("span");
  marker.textContent = "​";
  editorMirror.appendChild(marker);
  return marker.offsetTop - (parseFloat(style.borderTopWidth) || 0);
}

function jumpEditorToRange({ start, end, exact }, { selectWord = false } = {}) {
  const text = el.editor.value;
  const caret = Math.max(0, Math.min(text.length, start));
  let stop = caret;

  /* The write pane must be on screen for the jump to be visible. */
  if (state.previewFocusOn) exitPreviewFocus();
  if (state.mode === "draw") setMode("write");

  /* A double click selected a word over there; select the same word here.
     Like the browser's own word selection, an apostrophe inside a word
     belongs to it and a hyphen ends it. */
  if (selectWord && exact) {
    stop = Math.max(caret, Math.min(text.length, end));
    const inner = /['’]/u;
    const letter = /[\p{L}\p{N}]/u;
    while (stop + 1 < text.length && inner.test(text[stop]) && letter.test(text[stop + 1])) {
      stop += 1;
      while (stop < text.length && letter.test(text[stop])) stop += 1;
    }
  }

  el.editor.focus({ preventScroll: true });
  el.editor.setSelectionRange(caret, stop);

  const style = getComputedStyle(el.editor);
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.6 || 24;
  let top;
  try {
    top = editorOffsetTop(caret);
  } catch {
    const padTop = parseFloat(style.paddingTop) || 0;
    top = padTop + (text.slice(0, caret).split("\n").length - 1) * lineHeight;
  }
  el.editor.scrollTop = Math.max(0, top - el.editor.clientHeight / 2 + lineHeight);
  flashEditorLine(top - el.editor.scrollTop, lineHeight);
}

let sourceFlashEl = null;

function flashEditorLine(topInEditor, lineHeight) {
  const rect = el.editor.getBoundingClientRect();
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

/* Bound once per preview document. It runs from the iframe's own load
   event, not a one-shot onload set by renderPreview(), so a preview that
   finishes loading after a second compile has started still gets it. */
const syncedPreviews = new WeakSet();

function initPreviewSync() {
  let doc;
  try {
    doc = el.preview.contentDocument;
  } catch {
    return;
  }
  const win = doc?.defaultView;
  if (!doc || !win || syncedPreviews.has(doc)) return;
  syncedPreviews.add(doc);

  const onClick = (event) => {
    /* Fullscreen has no editor beside it, so a click is deliberately inert. */
    if (state.previewFocusOn) return;
    if (el.editor.disabled) return;
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    /* A single click that ends a text selection should not steal it. A
       double-click always selects its word, so that guard cannot apply. */
    if (event.type === "click" && event.detail === 1 && win.getSelection?.()?.toString().trim()) return;
    /* The click of a double click repeats the dblclick's work. */
    if (event.type === "click" && event.detail >= 2) return;
    const node = event.target;
    if (!(node instanceof win.Element)) return;
    let range = null;
    try {
      range = sourceRangeForPreviewNode(node, doc, event);
    } catch (err) {
      console.warn("Preview sync failed", err);
    }
    if (!range) return;
    jumpEditorToRange(range, { selectWord: event.type === "dblclick" });
  };

  doc.addEventListener("click", onClick);
  doc.addEventListener("dblclick", onClick);
}

el.preview.addEventListener("load", () => initPreviewSync());

async function renderPreview() {
  if (!state.previewOn || !state.source) return;
  /* Local imported HTML is served from the built page instead. A
     connected site's HTML is rendered by the server preview. */
  if (state.legacy && state.source !== "site") return;
  updatePreviewChrome({ compiling: true });
  let scroll = 0;
  try {
    scroll = el.preview.contentWindow?.scrollY || 0;
  } catch {
    /* cross-origin during the first paint */
  }

  el.preview.onload = () => {
    try {
      el.preview.contentWindow?.scrollTo(0, scroll);
      const currentTheme = document.documentElement.getAttribute("data-theme") || "light";
      el.preview.contentDocument?.documentElement.setAttribute("data-theme", currentTheme);
      const anchor = state.pendingAnchor;
      state.pendingAnchor = "";
      if (anchor && !anchor.startsWith("^")) {
        const doc = el.preview.contentDocument;
        const wanted = anchor.trim().toLowerCase();
        const headings = [...(doc?.querySelectorAll("h1, h2, h3, h4, h5, h6") || [])];
        const target = headings.find((heading) => heading.textContent.trim().toLowerCase() === wanted)
          || doc?.getElementById(slugify(anchor));
        target?.scrollIntoView({ block: "start" });
      }
      initPreviewSync();
      initPreviewAnnotations();
    } catch {}
    el.preview.onload = null;
  };

  try {
    let endpoint;
    let payload;
    if (state.source === "note") {
      endpoint = "/api/notes/preview";
      payload = {
        path: state.meta?.path || "",
        title: el.title.value,
        markdown: el.editor.value,
      };
    } else {
      endpoint = state.source === "site" ? "/api/workspace/preview" : "/api/preview";
      payload = { meta: collectMeta() };
      if (state.tex) payload.tex = true;
      if (state.legacy) payload.legacyHtml = el.editor.value;
      else payload.markdown = el.editor.value;
    }
    const data = await postJson(endpoint, payload);
    el.preview.srcdoc = data.html;
    state.words = data.words;
    state.minutes = data.minutes;
    state.previewStale = false;
    updateChrome();
  } catch (err) {
    showBanner("error", `<strong>Preview failed.</strong> ${escapeHtml(err.message)}`);
  } finally {
    updatePreviewChrome();
  }
}

/* --- writing surface --------------------------------------- */

el.title.addEventListener("input", () => {
  if (!state.slugLocked) el.slug.value = slugify(el.title.value);
  markDirty();
  scheduleSave();
  markPreviewStale();
});

el.slug.addEventListener("input", () => {
  state.slugLocked = el.slug.value.trim().length > 0;
  el.slug.value = slugify(el.slug.value);
  markDirty();
  scheduleSave();
});

for (const field of [el.date, el.desc]) {
  field.addEventListener("input", () => {
    markDirty();
    scheduleSave();
    markPreviewStale();
  });
}

el.editor.addEventListener("input", () => {
  markDirty();
  state.words = countWords(el.editor.value);
  updateChrome();
  scheduleSave();
  markPreviewStale();
});

/* --- undo history ------------------------------------------ */

/* A textarea keeps its undo stack in the document that owns focus. Moving
   focus into the preview iframe throws that stack away, so Ctrl/Cmd+Z went
   dead as soon as a preview was clicked. Edits the studio makes itself
   (toolbar, Tab, pasted links) never entered the native stack at all, since
   setRangeText() bypasses it. Keep our own stack so undo always works, and
   group a run of typing into one step the way a plain textarea does. */

const HISTORY_LIMIT = 200;
const TYPING_GROUP_MS = 900;

const editorHistory = {
  undo: [],
  redo: [],
  typingAt: 0,
  applying: false,
};

function editorSnapshot() {
  return {
    value: el.editor.value,
    start: el.editor.selectionStart,
    end: el.editor.selectionEnd,
  };
}

function resetEditorHistory() {
  editorHistory.undo = [];
  editorHistory.redo = [];
  editorHistory.typingAt = 0;
}

/* Call before changing the editor. `coalesce` folds a keystroke into the
   run of typing that is already undoable as one step. */
function recordEditorChange({ coalesce = false } = {}) {
  if (editorHistory.applying) return;
  const now = Date.now();
  if (coalesce && now - editorHistory.typingAt < TYPING_GROUP_MS) {
    editorHistory.typingAt = now;
    return;
  }
  editorHistory.undo.push(editorSnapshot());
  if (editorHistory.undo.length > HISTORY_LIMIT) editorHistory.undo.shift();
  editorHistory.redo = [];
  editorHistory.typingAt = coalesce ? now : 0;
}

function applyEditorSnapshot(snapshot) {
  editorHistory.applying = true;
  el.editor.value = snapshot.value;
  const start = Math.max(0, Math.min(snapshot.value.length, snapshot.start));
  const end = Math.max(start, Math.min(snapshot.value.length, snapshot.end));
  el.editor.setSelectionRange(start, end);
  editorHistory.applying = false;
  /* Reuse the input handlers: word count, dirty mark, autosave, stale mark. */
  el.editor.dispatchEvent(new Event("input"));
}

function undoEditor() {
  const snapshot = editorHistory.undo.pop();
  if (!snapshot) return false;
  editorHistory.redo.push(editorSnapshot());
  editorHistory.typingAt = 0;
  applyEditorSnapshot(snapshot);
  return true;
}

function redoEditor() {
  const snapshot = editorHistory.redo.pop();
  if (!snapshot) return false;
  editorHistory.undo.push(editorSnapshot());
  editorHistory.typingAt = 0;
  applyEditorSnapshot(snapshot);
  return true;
}

el.editor.addEventListener("beforeinput", (event) => {
  if (event.isComposing) return;
  const type = event.inputType || "";
  const typing =
    type === "insertText" ||
    type === "insertCompositionText" ||
    type === "deleteContentBackward" ||
    type === "deleteContentForward" ||
    type === "deleteWordBackward" ||
    type === "deleteWordForward";
  /* Replacing a selection or pasting is its own undo step. */
  const replaces = el.editor.selectionStart !== el.editor.selectionEnd;
  recordEditorChange({ coalesce: typing && !replaces });
});

/* Tab indents instead of leaving the field. The whole current line moves, its
   list marker included, so a bullet nests inside the one above rather than
   collecting spaces where the caret happened to be. A selection keeps its
   text: every touched line gains two leading spaces rather than being
   replaced. */
function indentWithTab(field) {
  const { selectionStart: start, selectionEnd: end, value } = field;
  recordEditorChange();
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

/* Enter keeps the current line's indentation, and repeats a Markdown list
   marker (bullets, or the next number), so typed lists flow without
   retyping the prefix. Enter on an item that is still empty ends the list
   instead: the marker is removed and the line becomes plain text. */
function continueLineOnEnter(field) {
  const { selectionStart: start, selectionEnd: end, value } = field;
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const line = value.slice(lineStart, start);
  const indent = (line.match(/^[ \t]*/) || [""])[0];
  const rest = line.slice(indent.length);
  const bullet = rest.match(/^([-*+])[ \t]+/);
  const numbered = rest.match(/^(\d+)([.)])[ \t]+/);
  if (!indent && !bullet && !numbered) return false;

  /* A bare marker with nothing before or after the caret is an empty item;
     dropping its marker leaves a normal line and no new bullet. */
  const emptyItem = start === end &&
    (start >= value.length || value[start] === "\n") &&
    /^([-*+]|\d+[.)])[ \t]*$/.test(rest);

  recordEditorChange();
  if (emptyItem) {
    field.setRangeText("", lineStart, start, "end");
  } else {
    const marker = bullet ? `${bullet[1]} ` : numbered ? `${Number(numbered[1]) + 1}${numbered[2]} ` : "";
    field.setRangeText(`\n${indent}${marker}`, start, end, "end");
  }
  field.dispatchEvent(new Event("input"));
  return true;
}

el.editor.addEventListener("keydown", (event) => {
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (mod && !event.altKey && key === "z") {
    event.preventDefault();
    event.stopPropagation();
    if (event.shiftKey) redoEditor();
    else undoEditor();
    return;
  }
  if (mod && !event.altKey && key === "y") {
    event.preventDefault();
    event.stopPropagation();
    redoEditor();
    return;
  }
  if (event.key === "Enter" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
    if (event.isComposing) return;
    if (continueLineOnEnter(el.editor)) event.preventDefault();
    return;
  }
  if (event.key !== "Tab" || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  indentWithTab(el.editor);
  el.editor.dispatchEvent(new Event("input"));
});

/* --- pasted links ------------------------------------------ */

let pendingLink = null;

function clearLinkSuggestion() {
  pendingLink = null;
  if (el.linkSuggest) el.linkSuggest.hidden = true;
}

/* "link" turns the pasted URL into [text](url); "plain" keeps it as text. */
function resolvePendingLink(mode = "plain") {
  if (!pendingLink) return;
  const { url, start, end, selected } = pendingLink;
  pendingLink = null;
  el.linkSuggest.hidden = true;

  const label = String(selected || "").trim();
  const text = mode === "link" ? `[${label || url}](${url})` : url;
  recordEditorChange();
  el.editor.setRangeText(text, start, end, "end");
  el.editor.focus();
  el.editor.dispatchEvent(new Event("input"));
}

function offerLinkPaste(url, start, end, selected) {
  pendingLink = { url, start, end, selected };
  el.linkSuggestKicker.textContent = String(selected || "").trim()
    ? "Link the selected text"
    : "Turn this into a link";
  el.linkSuggestUrl.textContent = url;
  el.linkSuggest.hidden = false;
}

el.linkSuggestAdd?.addEventListener("click", () => resolvePendingLink("link"));
el.linkSuggestKeep?.addEventListener("click", () => resolvePendingLink("plain"));

/* Any click elsewhere — or any key — keeps the URL as plain text so a paste
   is never silently lost. */
document.addEventListener("click", (event) => {
  if (!pendingLink) return;
  if (event.target.closest?.("#linkSuggest")) return;
  resolvePendingLink("plain");
});

/* --- selection helpers ------------------------------------- */

function insert(text, selectFrom, selectTo) {
  const start = el.editor.selectionStart;
  const end = el.editor.selectionEnd;
  recordEditorChange();
  el.editor.setRangeText(text, start, end, "end");
  if (typeof selectFrom === "number") {
    el.editor.selectionStart = start + selectFrom;
    el.editor.selectionEnd = start + (selectTo ?? selectFrom);
  }
  el.editor.focus();
  el.editor.dispatchEvent(new Event("input"));
}

function surround(before, after, placeholder = "") {
  const start = el.editor.selectionStart;
  const end = el.editor.selectionEnd;
  const selected = el.editor.value.slice(start, end) || placeholder;
  insert(before + selected + after, before.length, before.length + selected.length);
}

function prefixLine(prefix) {
  const start = el.editor.selectionStart;
  const lineStart = el.editor.value.lastIndexOf("\n", start - 1) + 1;
  recordEditorChange();
  el.editor.setRangeText(prefix, lineStart, lineStart, "end");
  el.editor.focus();
  el.editor.dispatchEvent(new Event("input"));
}

function block(text, caret) {
  const start = el.editor.selectionStart;
  const atLineStart = start === 0 || el.editor.value[start - 1] === "\n";
  const pad = atLineStart ? "" : "\n";
  insert(pad + text + "\n", pad.length + (caret ?? text.length), pad.length + (caret ?? text.length));
}

const commands = {
  h2: () => prefixLine("## "),
  bold: () => surround("**", "**", "bold text"),
  italic: () => surround("*", "*", "italic"),
  strike: () => surround("~~", "~~", "text"),
  code: () => {
    const selected = el.editor.value.slice(el.editor.selectionStart, el.editor.selectionEnd);
    /* A multi-line selection is a block, so fence it: single backticks would
       collapse the snippet into one paragraph of inline code. */
    if (selected.includes("\n")) {
      commands.codeblock();
      return;
    }
    surround("`", "`", "code");
  },
  link: () => {
    const { selectionStart: s, selectionEnd: e, value } = el.editor;
    const selected = value.slice(s, e);
    if (/^https?:\/\//.test(selected)) insert(`[](${selected})`, 1, 1);
    else surround("[", "](https://)", "link text");
  },
  image: () => el.fileInput.click(),
  math: () => surround("$", "$", "E = mc^2"),
  mathblock: () => block("$$\n\\frac{a}{b} = c\n$$", 3),
  ul: () => prefixLine("- "),
  ol: () => prefixLine("1. "),
  quote: () => prefixLine("> "),
  codeblock: () => {
    const start = el.editor.selectionStart;
    const end = el.editor.selectionEnd;
    const selected = el.editor.value.slice(start, end);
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

el.toolbar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-cmd]");
  if (!button) return;
  commands[button.dataset.cmd]?.();
});

/* --- images ------------------------------------------------ */

async function uploadBlob(blob, filename = "image.png") {
  if (!state.source) throw new Error("Open a note or post first");
  if (state.legacy) throw new Error("Imported HTML posts are read-only");
  if (!state.meta || state.dirty) {
    const saved = await save({ silent: true });
    if (!saved) throw new Error(state.source === "note" ? "Give the note a title first" : "Add a title first");
  }

  let uploadUrl;
  if (state.source === "note") {
    uploadUrl = `/api/notes/upload?path=${encodeURIComponent(state.meta.path)}`;
  } else if (state.source === "site") {
    if (!state.meta.id) throw new Error("Save the post before adding media");
    uploadUrl = `/api/workspace/upload?id=${encodeURIComponent(state.meta.id)}`;
  } else {
    uploadUrl = `/api/upload?slug=${encodeURIComponent(state.meta.slug)}`;
  }

  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "content-type": blob.type || "application/octet-stream",
      "x-filename": encodeURIComponent(filename || "image.png"),
    },
    body: blob,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "upload failed");
  return data;
}

/* Copy SVG puts an inline data URL on the clipboard so it works in any
   Markdown editor. Inside the studio we turn that into a normal asset
   instead, so the write pane keeps a short one-line image reference. */
function inlineSvgFromPaste(data) {
  if (!data?.getData) return "";
  const html = data.getData("text/html") || "";
  const text = (data.getData("text/plain") || "").trim();
  const htmlMatch = html.match(/<img\b[^>]*\bsrc=["'](data:image\/svg\+xml[^"']*)["']/i);
  const textMatch = text.match(/!\[[^\]]*\]\((data:image\/svg\+xml[^)]+)\)/i)
    || text.match(/^(data:image\/svg\+xml\S+)$/i);
  return (htmlMatch?.[1] || textMatch?.[1] || "").replace(/&amp;/g, "&");
}

function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("The pasted SVG is not a valid data URL");
  const header = dataUrl.slice(5, comma);
  const payload = dataUrl.slice(comma + 1);
  const type = header.split(";")[0] || "image/svg+xml";
  if (/;base64/i.test(header)) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type });
  }
  return new Blob([decodeURIComponent(payload)], { type });
}

async function insertSvgData(dataUrl) {
  try {
    el.savedState.textContent = "uploading diagram…";
    const data = await uploadBlob(dataUrlToBlob(dataUrl), "diagram.svg");
    block(`![diagram](${data.path})`);
    toast(`Added ${data.name} · ${Math.round(data.bytes / 1024)} KB`);
  } catch (err) {
    showBanner("error", `<strong>SVG upload failed.</strong> ${escapeHtml(err.message)}`);
  }
}

async function insertImage(file) {
  if (!file.type.startsWith("image/")) return toast("That is not an image");

  try {
    el.savedState.textContent = "uploading image…";
    const data = await uploadBlob(file, file.name || "image.png");

    const alt =
      (file.name || "image")
        .replace(/\.[a-z0-9]+$/i, "")
        .replace(/[-_]+/g, " ")
        .trim() || "image";
    block(`![${alt}](${data.path})`);
    toast(`Added ${data.name} · ${Math.round(data.bytes / 1024)} KB`);
  } catch (err) {
    showBanner("error", `<strong>Image upload failed.</strong> ${escapeHtml(err.message)}`);
  }
}

/* The diagram canvas saves PNGs through this so they land beside a
   private note, a local post, or a connected Pages post — whichever is
   actually open — instead of always using the studio's own uploads. */
async function uploadImageBlob(blob, filename = "image.png") {
  return uploadBlob(blob, filename);
}

el.fileInput.addEventListener("change", () => {
  const file = el.fileInput.files?.[0];
  el.fileInput.value = "";
  if (file) insertImage(file);
});

el.editor.addEventListener("dragover", (event) => {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  el.editor.style.background = "rgba(11, 98, 196, 0.04)";
});

el.editor.addEventListener("dragleave", () => {
  el.editor.style.background = "";
});

el.editor.addEventListener("drop", (event) => {
  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  event.preventDefault();
  el.editor.style.background = "";
  insertImage(file);
});

el.editor.addEventListener("paste", (event) => {
  const file = Array.from(event.clipboardData?.files || []).find((f) => f.type.startsWith("image/"));
  if (file) {
    event.preventDefault();
    insertImage(file);
    return;
  }

  const inlineSvg = inlineSvgFromPaste(event.clipboardData);
  if (inlineSvg) {
    event.preventDefault();
    insertSvgData(inlineSvg);
    return;
  }

  /* A copied snippet becomes a real fenced block, with its language, instead
     of a paragraph that collapses onto one line. */
  const pastedText = event.clipboardData?.getData("text/plain") || "";
  if (isCodeSnippet(pastedText) && !insideFence(el.editor.value, el.editor.selectionStart)) {
    event.preventDefault();
    const lang = detectLanguage(pastedText);
    const body = pastedText.replace(/\r\n?/g, "\n").replace(/\s+$/, "");
    block(`\`\`\`${lang}\n${body}\n\`\`\`\n\n`);
    toast(lang ? `Code pasted · ${languageLabel(lang)}` : "Code pasted as a code block");
    return;
  }

  const mathMd = mathFromClipboard(event.clipboardData);
  if (mathMd) {
    event.preventDefault();
    if (mathMd.startsWith("$$") || mathMd.includes("\n\n")) block(mathMd);
    else insert(mathMd);
    return;
  }

  /* The canvas copies a full ![diagram](path) snippet, but if only a
     bare image path is on the clipboard, wrap it automatically.
     Relative names keep working — the build resolves them against
     the post's asset folder. */
  const text = event.clipboardData?.getData("text/plain")?.trim() || "";
  if (text && !text.includes("](")) {
    if (/^(?:https?:\/\/|\/|\.\/)?[^\s]+\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(text)) {
      event.preventDefault();
      insert(`![diagram](${text})`);
      return;
    }
    /* A bare link is offered as markdown, the way Gmail offers to link
       text you just pasted a URL over. */
    if (/^(?:https?:\/\/|www\.)[^\s]+$/i.test(text)) {
      event.preventDefault();
      const start = el.editor.selectionStart;
      const end = el.editor.selectionEnd;
      offerLinkPaste(text, start, end, el.editor.value.slice(start, end));
    }
  }
});

/* --- publish ----------------------------------------------- */

/* "built 23 post pages + writing/posts.js …" -> "23 pages rebuilt" */
const builtLine = (output = "") => {
  const n = (output.match(/built (\d+) post/) || [])[1];
  return n ? `${n} pages rebuilt` : "the archive was rebuilt";
};

async function publish() {
  if (state.legacy || state.source !== "local") return;

  if (!state.meta) {
    const saved = await save({ silent: true });
    if (!saved) return toast("Add a title first");
  }
  await flushDirty();

  el.publishBtn.disabled = true;
  el.publishBtn.textContent = "Building…";

  try {
    const data = await postJson("/api/publish", { meta: collectMeta(), markdown: el.editor.value });
    state.meta = { ...state.meta, draft: false };
    state.dirty = false;
    updateChrome();
    await refreshList();

    showBanner(
      "ok",
      `<strong>Published locally.</strong> ${builtLine(data.output)} — your site is still the old one until you push:
       <div class="banner-row">
         <code>${escapeHtml(data.git.command)}</code>
         <button class="linkish" type="button" data-copy="${escapeHtml(data.git.command)}">copy</button>
         <button class="linkish" type="button" data-dismiss>dismiss</button>
       </div>`
    );
    toast("Published locally — now push");
  } catch (err) {
    showBanner(
      "error",
      `<strong>Publish failed.</strong> ${escapeHtml(err.message)}${err.output ? `<code>${escapeHtml(err.output)}</code>` : ""}`
    );
    updateChrome();
  } finally {
    el.publishBtn.disabled = false;
    el.publishBtn.textContent = state.meta?.draft ? "Publish" : "Update";
  }
}

async function togglePin() {
  closeMenu();
  if (!state.meta || state.source !== "local") return;
  const next = !state.meta.pinned;

  try {
    const data = await postJson("/api/post", {
      meta: { ...collectMeta(), pinned: next },
      markdown: el.editor.value,
    });
    state.meta = data.meta;
    state.dirty = false;
    updateChrome();
    await refreshList();
    toast(next ? "Pinned to the top" : "Unpinned");
  } catch (err) {
    showBanner("error", `<strong>Could not update the pin.</strong> ${escapeHtml(err.message)}`);
  }
}

el.pinBtn.addEventListener("click", togglePin);

async function unpublish() {
  closeMenu();
  if (!state.meta || state.source !== "local") return;
  try {
    const data = await postJson("/api/unpublish", { meta: collectMeta(), markdown: el.editor.value });
    state.meta = { ...state.meta, draft: true };
    updateChrome();
    await refreshList();
    showBanner("note", `<strong>Back in drafts.</strong> ${builtLine(data.output)} — push to remove it from the live site.`);
  } catch (err) {
    showBanner("error", `<strong>Could not unpublish.</strong> ${escapeHtml(err.message)}`);
  }
}

async function remove() {
  closeMenu();
  if (!state.meta || state.source !== "local") return;
  const ok = confirm(`Delete “${state.meta.title}”?\n\nThis removes the markdown, its images and the built page from the repo.`);
  if (!ok) return;

  const sceneSlug = state.meta.path || state.meta.id || state.meta.slug;
  try {
    const data = await postJson("/api/delete", { slug: state.meta.slug });
    resetEditor(null, "local");
    canvasStudio.dropScene(sceneSlug);
    await refreshList();
    showBanner("note", `<strong>Deleted.</strong> ${builtLine(data.output)} — the files are gone; push to finish.`);
  } catch (err) {
    showBanner("error", `<strong>Could not delete.</strong> ${escapeHtml(err.message)}`);
  }
}

/* --- remove a published Pages post ------------------------- */

function showRemoveResult(data) {
  state.removal = data;
  const removed = data.removed || {};
  const archive = data.archive || {};

  el.removeSummary.innerHTML =
    `<strong>${escapeHtml(removed.title || archive.title || "The post")}</strong> was archived to your Local blog, ` +
    `then removed from <code>${escapeHtml(data.repoName || "the Pages repo")}</code>.`;

  el.removeArchiveTitle.textContent = archive.title || removed.title || "Local copy";
  el.removeArchivePath.textContent = archive.path || "";
  const bits = [archive.readOnly ? "HTML · read-only preview" : "Markdown"];
  bits.push("draft");
  if (archive.assets) bits.push(`${archive.assets} image${archive.assets === 1 ? "" : "s"} copied`);
  el.removeArchiveNote.textContent = bits.join(" · ");

  el.removeCommands.textContent = (data.commands || []).join("\n");
  el.removeOpenBtn.disabled = !archive.slug;

  const notes = [];
  if (data.cleanup?.path) {
    notes.push(`The stale built page at ${data.cleanup.path} is removed by the commands above.`);
  }
  if (data.build?.command) {
    notes.push(`Build detected: ${data.build.command}.`);
  } else {
    notes.push("No build command was detected — add your site's usual build step before committing.");
  }
  if (archive.assets) {
    notes.push("The original images stay in the Pages repo; the local archive has its own copies.");
  }
  el.removeNote.textContent = notes.join(" ");
  el.removeModal.hidden = false;
}

/* --- publish a connected Pages post ------------------------ */

let publishPlan = null;

async function openPublishPlan() {
  closeMenu();
  if (state.source !== "site" || !state.meta?.id) return;

  try {
    const data = await postJson("/api/workspace/publish-commands", { id: state.meta.id });
    publishPlan = data;
    el.publishSummary.innerHTML =
      `<strong>${escapeHtml(data.title || "This post")}</strong> is saved in <code>${escapeHtml(data.path || "")}</code>` +
      `${data.repoName ? ` in <code>${escapeHtml(data.repoName)}</code>` : ""}.`;
    el.publishCommands.textContent = (data.commands || []).join("\n");
    el.publishNote.textContent = data.build?.command
      ? `A build step was detected (${data.build.source}), so the commands rebuild the site before committing. GitHub Pages serves the pushed result.`
      : "No build step was detected: a plain static site is live as soon as the push lands. The studio did not run these commands.";
    el.publishOpenBtn.hidden = !data.url;
    if (data.url) el.publishOpenBtn.href = data.url;
    el.publishModal.hidden = false;
  } catch (err) {
    showBanner("error", `<strong>Could not prepare the publish commands.</strong> ${escapeHtml(err.message)}`);
  }
}

function closePublishModal() {
  el.publishModal.hidden = true;
}

function closeRemoveModal() {
  el.removeModal.hidden = true;
  /* A local HTML archive previews through an iframe. If the result
     dialog opened before that iframe painted, nudge it once the
     overlay is gone. */
  if (state.source === "local" && state.legacy) {
    const src = el.preview.getAttribute("src");
    if (src) el.preview.src = src;
  }
}

async function openRemovalCopy() {
  const slug = state.removal?.archive?.slug;
  if (!slug) return;
  closeRemoveModal();
  if (state.source === "local" && state.meta?.slug === slug) return;
  try {
    await openPost(slug, "local");
    if (state.removal) showRemovalBanner();
  } catch (err) {
    showBanner("error", `<strong>Could not open the local copy.</strong> ${escapeHtml(err.message)}`);
  }
}

function showRemovalBanner() {
  showBanner(
    "note",
    `<strong>Archived to the Local blog.</strong> The Pages source is gone. ` +
      `<button class="linkish" type="button" data-removal-open>Show removal commands</button>`
  );
}

async function removeSitePost() {
  closeMenu();
  if (!state.meta || state.source !== "site") return;

  const title = state.meta.title || "this post";
  const ok = confirm(
    `Remove “${title}” from GitHub Pages?\n\n` +
      "It will be archived to your Local blog first, then deleted from the Pages repo and its posts.json index.\n\n" +
      "The studio will show the Git commands to publish the removal. It will not run Git or a build."
  );
  if (!ok) return;

  if (!(await flushDirty())) return;

  try {
    const data = await postJson("/api/workspace/remove", { id: state.meta.id });
    await refreshList();

    if (data.archive?.slug) {
      try {
        await openPost(data.archive.slug, "local");
      } catch (err) {
        showBanner("error", `<strong>Archived, but the local copy could not be opened.</strong> ${escapeHtml(err.message)}`);
      }
    }
    showRemoveResult(data);
    showRemovalBanner();
    toast("Archived to the Local blog");
  } catch (err) {
    await refreshList().catch(() => {});
    if (err.data?.archive) {
      showBanner(
        "error",
        `<strong>Archived locally, but not removed from Pages.</strong> ${escapeHtml(err.message)} The copy is in the Local blog.`
      );
    } else {
      showBanner("error", `<strong>Could not remove the post.</strong> ${escapeHtml(err.message)}`);
    }
  }
}

/* --- private note deletion --------------------------------- */

async function removeNote(notePath) {
  const note = state.notes.notes.find((candidate) => candidate.path === notePath);
  const label = note?.title || notePath;
  const ok = confirm(`Delete “${label}”?\n\nThis permanently removes the Markdown file from data/notes.`);
  if (!ok) return;

  try {
    await postJson("/api/notes/delete", { path: notePath });
    const wasOpen = state.source === "note" && state.meta?.path === notePath;
    if (wasOpen) resetEditor(null, null);
    canvasStudio.dropScene(notePath);
    await refreshList();
    toast("Private note deleted");
  } catch (err) {
    showBanner("error", `<strong>Could not delete the note.</strong> ${escapeHtml(err.message)}`);
  }
}

/* --- moving between private notes and the local blog --- */

async function moveNoteToLocal(notePath) {
  const note = state.notes.notes.find((candidate) => candidate.path === notePath);
  const label = note?.title || notePath;
  const wasOpen = state.source === "note" && state.meta?.path === notePath;
  const ok = confirm(
    `Move “${label}” to the Local blog?\n\n` +
      "The note, its Markdown and the pictures it links to move into one article folder. " +
      "It leaves the private notes vault."
  );
  if (!ok) return;
  if (wasOpen && !(await flushDirty())) return;

  try {
    const data = await postJson("/api/notes/move-to-local", { path: notePath });
    await refreshList();
    if (wasOpen) await openPost(data.to.slug, "local");
    toast(`Moved “${label}” to the Local blog`);
  } catch (err) {
    showBanner("error", `<strong>Could not move the note.</strong> ${escapeHtml(err.message)}`);
  }
}

async function moveLocalToNote(slug) {
  const post = state.localPosts.find((candidate) => candidate.slug === slug);
  const label = post?.title || slug;
  const wasOpen = state.source === "local" && state.meta?.slug === slug;
  const ok = confirm(
    `Move “${label}” to Private notes?\n\n` +
      "The article folder and its pictures become a private note and its assets folder. " +
      "It leaves the Local blog."
  );
  if (!ok) return;
  if (wasOpen && !(await flushDirty())) return;

  try {
    const data = await postJson("/api/posts/move-to-note", { slug });
    await refreshList();
    if (wasOpen) await openPost(data.to.path, "note");
    toast(`Moved “${label}” to Private notes`);
  } catch (err) {
    showBanner("error", `<strong>Could not move the post.</strong> ${escapeHtml(err.message)}`);
  }
}

/* --- moving into the connected GitHub Pages site --- */

function connectedSections() {
  return state.siteSections.length ? state.siteSections : state.workspace?.sections || [];
}

function siteMoveReady() {
  if (!state.workspace) {
    toast("Connect a GitHub Pages site first");
    return false;
  }
  if (!connectedSections().length) {
    toast("No writing sections are connected");
    return false;
  }
  return true;
}

async function moveLocalToSite(slug) {
  if (!siteMoveReady()) return;
  const post = state.localPosts.find((candidate) => candidate.slug === slug);
  const label = post?.title || slug;
  const ok = confirm(
    `Move “${label}” to GitHub Pages (${state.workspace.repoName})?\n\n` +
      "The article, its Markdown and every image, drawing or file it uses are copied into the connected site. " +
      "The Local blog copy is then removed. The studio does not run Git, so review the files and commit them yourself."
  );
  if (!ok) return;

  const sections = connectedSections();
  if (sections.length > 1) {
    openSectionPicker({ kind: "local", key: slug, label });
    return;
  }
  await performLocalToSite(slug, sections[0].id);
}

async function performLocalToSite(slug, sectionId) {
  const label = state.localPosts.find((candidate) => candidate.slug === slug)?.title || slug;
  const wasOpen = state.source === "local" && state.meta?.slug === slug;
  if (wasOpen && !(await flushDirty())) return;

  try {
    const data = await postJson("/api/posts/move-to-site", { slug, sectionId });
    await refreshList();
    if (wasOpen) await openPost(data.to.id, "site");
    showBanner(
      "site",
      `<strong>Moved to GitHub Pages.</strong> “${escapeHtml(label)}” is now <code>${escapeHtml(data.to.path)}</code> in ${escapeHtml(data.to.repoName || "the connected site")}. ` +
        "Review it, then commit and push from your terminal."
    );
    toast("Moved to GitHub Pages");
  } catch (err) {
    showBanner("error", `<strong>Could not move the post.</strong> ${escapeHtml(err.message)}`);
  }
}

async function moveNoteToSite(notePath) {
  if (!siteMoveReady()) return;
  const note = state.notes.notes.find((candidate) => candidate.path === notePath);
  const label = note?.title || notePath;
  const ok = confirm(
    `Move “${label}” to GitHub Pages (${state.workspace.repoName})?\n\n` +
      "The note, its Markdown and every image, drawing or file it uses are copied into the connected site. " +
      "The private note is then removed from your vault. The studio does not run Git, so review the files and commit them yourself."
  );
  if (!ok) return;

  const sections = connectedSections();
  if (sections.length > 1) {
    openSectionPicker({ kind: "note", key: notePath, label });
    return;
  }
  await performNoteToSite(notePath, sections[0].id);
}

async function performNoteToSite(notePath, sectionId) {
  const label = state.notes.notes.find((candidate) => candidate.path === notePath)?.title || notePath;
  const wasOpen = state.source === "note" && state.meta?.path === notePath;
  if (wasOpen && !(await flushDirty())) return;

  try {
    const data = await postJson("/api/notes/move-to-site", { path: notePath, sectionId });
    await refreshList();
    if (wasOpen) await openPost(data.to.id, "site");
    showBanner(
      "site",
      `<strong>Moved to GitHub Pages.</strong> “${escapeHtml(label)}” is now <code>${escapeHtml(data.to.path)}</code> in ${escapeHtml(data.to.repoName || "the connected site")}. ` +
        "Review it, then commit and push from your terminal."
    );
    toast("Moved to GitHub Pages");
  } catch (err) {
    showBanner("error", `<strong>Could not move the note.</strong> ${escapeHtml(err.message)}`);
  }
}

async function removeFolder(folder) {
  const prefix = `${folder}/`;
  const count = state.notes.notes.filter(
    (note) => note.path === folder || note.path.startsWith(prefix)
  ).length;
  const name = folder.split("/").filter(Boolean).pop() || folder;
  const ok = confirm(
    `Delete the folder “${name}”${count ? ` and its ${count} note${count === 1 ? "" : "s"}` : ""}?\n\nThis permanently removes them from data/notes.`
  );
  if (!ok) return;

  try {
    await postJson("/api/notes/folder/delete", { folder });
    const wasOpen =
      state.source === "note" &&
      (state.meta?.path === folder || state.meta?.path?.startsWith(prefix));
    if (wasOpen) resetEditor(null, null);
    state.collapsedFolders.delete(folder);
    persistCollapsed();
    await refreshList();
    toast("Folder deleted");
  } catch (err) {
    showBanner("error", `<strong>Could not delete the folder.</strong> ${escapeHtml(err.message)}`);
  }
}

async function removeOpenNote() {
  if (state.source === "note" && state.meta?.path) await removeNote(state.meta.path);
}

/* --- chrome ------------------------------------------------ */

function resetEditor(sectionId = null, source = state.source || null) {
  state.source = source;
  state.selectedFolder = "";
  state.meta = null;
  state.legacy = false;
  state.tex = false;
  state.dirty = false;
  state.slugLocked = false;
  state.words = 0;
  state.minutes = 1;

  if (source === "site" && state.workspace) {
    state.targetSection =
      sectionId ||
      state.targetSection ||
      state.siteSections[0]?.id ||
      state.workspace.sections?.[0]?.id ||
      null;
  } else if (source !== "site") {
    state.targetSection = null;
  }

  el.title.value = "";
  el.slug.value = "";
  el.slug.disabled = false;
  el.slugLocked = false;
  el.date.value = todayISO();
  el.date.disabled = false;
  el.desc.value = "";
  el.desc.disabled = false;
  el.editor.value = "";
  resetEditorHistory();
  el.editor.disabled = false;
  el.toolbar.hidden = false;
  el.saveBtn.disabled = false;
  el.publishBtn.disabled = false;
  el.preview.removeAttribute("src");
  el.preview.removeAttribute("srcdoc");
  state.previewStale = false;
  updatePreviewChrome();
  clearLinkSuggestion();

  hideBanner();
  el.modeDraw.disabled = false;
  el.modeDraw.title = "Draw diagrams — the editable scene stays in this browser";
  el.modeSplit.disabled = false;
  el.modeSplit.title = "Split write and draw side by side";
  canvasStudio.setSlug(null, { reset: true });
  if (state.mode !== "write") setMode("write");

  updateChrome();
  markClean();
  renderList();
  el.title.focus({ preventScroll: true });
}

async function startNewNote(folder = "") {
  await flushDirty();
  openNoteModal({ mode: "note", folder });
}

async function startNewLocalPost() {
  await flushDirty();
  resetEditor(null, "local");
}

async function startNewSitePost() {
  await flushDirty();
  if (!state.workspace) return toast("Connect a GitHub Pages site first");
  const sections = state.siteSections.length ? state.siteSections : state.workspace.sections || [];
  if (!sections.length) return toast("No writing sections are connected");
  if (sections.length > 1) {
    openSectionPicker();
    return;
  }
  resetEditor(sections[0].id, "site");
}

el.newPost.addEventListener("click", () => startNewNote(""));

el.saveBtn.addEventListener("click", () => save());

el.publishBtn.addEventListener("click", publish);

el.unpublishBtn.addEventListener("click", unpublish);

el.deleteBtn.addEventListener("click", () => {
  if (state.source === "note") removeOpenNote();
  else if (state.source === "site") removeSitePost();
  else remove();
});

el.removeClose.addEventListener("click", closeRemoveModal);
el.removeDoneBtn.addEventListener("click", closeRemoveModal);
el.removeCopyBtn.addEventListener("click", () => copy((state.removal?.commands || []).join("\n")));
el.removeOpenBtn.addEventListener("click", openRemovalCopy);
el.removeModal.addEventListener("click", (event) => {
  if (event.target === el.removeModal) closeRemoveModal();
});

el.publishSiteBtn.addEventListener("click", openPublishPlan);
el.publishClose.addEventListener("click", closePublishModal);
el.publishDoneBtn.addEventListener("click", closePublishModal);
el.publishCopyBtn.addEventListener("click", () =>
  copy((publishPlan?.commands || []).join("\n"))
);
el.publishModal.addEventListener("click", (event) => {
  if (event.target === el.publishModal) closePublishModal();
});

function openMenu() {
  el.menu.hidden = false;
  el.menuBtn.setAttribute("aria-expanded", "true");
}
function closeMenu() {
  el.menu.hidden = true;
  el.menuBtn.setAttribute("aria-expanded", "false");
}
el.menuBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  el.menu.hidden ? openMenu() : closeMenu();
});
document.addEventListener("click", (event) => {
  if (!el.menu.contains(event.target) && event.target !== el.menuBtn) closeMenu();
});

function setPreview(on, { render = true } = {}) {
  /* Preview belongs to the normal workspace layout. Asking for it while
     focused exits fullscreen and restores the saved rail/preview state. */
  if (on && state.focusOn) exitFocusMode();
  if (!on && state.previewFocusOn) exitPreviewFocus();

  /* Splitting only makes sense with the preview out of the way; opening
     the preview collapses back to the editor. */
  if (on && state.mode === "split") setMode("write");
  state.previewOn = on;
  el.panes.classList.toggle("no-preview", !on);
  el.modeSplit.hidden = on;
  el.toggleSplit.classList.toggle("is-on", on);
  el.toggleSplit.setAttribute("aria-pressed", String(on));
  const label = on ? "Hide preview" : "Show preview";
  el.toggleSplit.title = label;
  el.toggleSplit.setAttribute("aria-label", label);
  if (on && render) renderPreview();
}

el.toggleSplit.addEventListener("click", () => setPreview(!state.previewOn));

const RAIL_KEY = "writing-studio:rail-hidden";

function setRail(on, { persist = true } = {}) {
  state.railOn = on;
  el.app.classList.toggle("rail-hidden", !on);
  el.toggleRail.setAttribute("aria-expanded", String(on));
  const label = on ? "Hide sidebar" : "Show sidebar";
  el.toggleRail.title = label;
  el.toggleRail.setAttribute("aria-label", label);
  if (!persist) return;
  try {
    localStorage.setItem(RAIL_KEY, on ? "0" : "1");
  } catch {}
}

el.toggleRail.addEventListener("click", () => setRail(!state.railOn));

/* --- fullscreen / focus mode ------------------------------- */

function syncFocusChrome() {
  const on = state.focusOn;
  el.focusModeBtn.setAttribute("aria-pressed", String(on));
  el.focusModeBtn.setAttribute("aria-label", on ? "Exit fullscreen" : "Enter fullscreen");
  el.focusModeBtn.title = on
    ? "Exit fullscreen"
    : "Fullscreen — hide the sidebar, preview and top bar";
  el.focusModeLabel.textContent = on ? "Exit full" : "Fullscreen";
}

function enterFocusMode() {
  if (state.focusOn) return;

  /* Remember the workspace the user had before fullscreen. */
  state.focusReturn = { railOn: state.railOn, previewOn: state.previewOn };
  state.focusOn = true;

  /* Fullscreen is for writing or drawing: put both panels away without
     changing the saved rail preference. */
  setRail(false, { persist: false });
  if (state.previewOn) setPreview(false, { render: false });

  el.app.classList.add("focus-mode");
  syncFocusChrome();
}

function exitFocusMode() {
  if (!state.focusOn) return;

  const saved = state.focusReturn;
  state.focusOn = false;
  state.focusReturn = null;
  el.app.classList.remove("focus-mode");
  syncFocusChrome();

  /* Restore the exact layout the user had before entering fullscreen.
     A split view deliberately has no preview, so keep it intact if the
     user switched to Split while focused. */
  if (saved) {
    setRail(saved.railOn, { persist: false });
    if (saved.previewOn && state.mode !== "split") setPreview(true, { render: false });
  }
}

el.focusModeBtn.addEventListener("click", () => {
  state.focusOn ? exitFocusMode() : enterFocusMode();
});

/* Preview fullscreen: the same chrome-free layout, but the rendered
   preview fills the screen instead of the editor. */
function syncPreviewFocusChrome() {
  const on = state.previewFocusOn;
  el.previewFocusBtn.setAttribute("aria-pressed", String(on));
  el.previewFocusBtn.setAttribute("aria-label", on ? "Exit fullscreen preview" : "Enter fullscreen preview");
  el.previewFocusBtn.title = on
    ? "Exit fullscreen"
    : "Fullscreen — hide the sidebar, editor and top bar";
  el.previewFocusLabel.textContent = on ? "Exit full" : "Fullscreen";
}

function enterPreviewFocus() {
  if (state.previewFocusOn || !state.previewOn) return;
  state.previewFocusReturn = { railOn: state.railOn };
  state.previewFocusOn = true;
  setRail(false, { persist: false });
  el.app.classList.add("preview-focus");
  syncPreviewFocusChrome();
  setAnnotateTool("pointer");
  el.presentBar.hidden = false;
  requestAnimationFrame(() => {
    if (state.previewFocusOn) syncAnnotationLayers();
  });
}

function exitPreviewFocus() {
  if (!state.previewFocusOn) return;
  const saved = state.previewFocusReturn;
  state.previewFocusOn = false;
  state.previewFocusReturn = null;
  el.presentBar.hidden = true;
  /* The drawing layer must stop swallowing clicks in split view. */
  setAnnotateTool("pointer");
  clearAnnotations();
  el.app.classList.remove("preview-focus");
  syncPreviewFocusChrome();
  if (saved) setRail(saved.railOn, { persist: false });
}

el.previewFocusBtn.addEventListener("click", () => {
  state.previewFocusOn ? exitPreviewFocus() : enterPreviewFocus();
});

/* --- preview annotations ----------------------------------- */

/* The preview is an iframe, so the ink lives inside its document: the
   strokes then share the text's coordinate space and scroll with it.
   Annotations are temporary and never written to the note. */

const PREVIEW_INK = {
  pen: { color: "#e5484d", width: 2.6 },
  highlighter: { color: "rgba(255, 208, 0, 0.34)", width: 22 },
};
const LASER_LIFETIME = 1600;
const ANNOTATION_TOOLS = new Set(["pointer", "pen", "highlighter", "laser"]);
const ANNOTATION_LAYER_STYLE = "position:absolute;top:0;left:0;display:block;pointer-events:none;z-index:2147483000;";

const ann = {
  tool: "pointer",
  strokes: [],
  current: null,
  laser: [],
  laserSeq: 0,
  hover: null,
  raf: 0,
  dpr: 1,
  active: false,
  pointerId: null,
  doc: null,
  ink: null,
  laserEl: null,
};

function previewDoc() {
  try {
    return el.preview.contentDocument;
  } catch {
    return null;
  }
}

function annotationContext(canvas) {
  return canvas?.getContext("2d") || null;
}

function initPreviewAnnotations() {
  const doc = previewDoc();
  if (!doc?.body) return;
  if (ann.doc === doc && ann.laserEl?.isConnected) {
    syncAnnotationLayers();
    return;
  }

  ann.doc = doc;
  clearAnnotations();

  const make = (id, className) => {
    const canvas = doc.createElement("canvas");
    canvas.id = id;
    canvas.className = className;
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("style", ANNOTATION_LAYER_STYLE);
    doc.body.append(canvas);
    return canvas;
  };

  ann.ink = doc.getElementById("previewInk") || make("previewInk", "preview-ink");
  ann.laserEl = doc.getElementById("previewLaser") || make("previewLaser", "preview-laser");
  ann.laserEl.style.pointerEvents = "none";

  ann.laserEl.addEventListener("pointerdown", onAnnotationDown);
  ann.laserEl.addEventListener("pointermove", onAnnotationMove);
  ann.laserEl.addEventListener("pointerup", onAnnotationUp);
  ann.laserEl.addEventListener("pointercancel", onAnnotationUp);
  ann.laserEl.addEventListener("pointerleave", onAnnotationLeave);

  syncAnnotationLayers();
  setAnnotateTool(ann.tool);
}

function syncAnnotationLayers() {
  const doc = ann.doc;
  if (!doc?.documentElement || !ann.ink || !ann.laserEl) return;
  const root = doc.documentElement;
  const body = doc.body;
  const width = Math.max(1, root.clientWidth, root.scrollWidth, body?.scrollWidth || 0);
  const height = Math.max(1, root.clientHeight, root.scrollHeight, body?.scrollHeight || 0);
  const dpr = Math.min(doc.defaultView?.devicePixelRatio || window.devicePixelRatio || 1, 2.5);
  ann.dpr = dpr;

  for (const canvas of [ann.ink, ann.laserEl]) {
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
  const ctx = annotationContext(ann.ink);
  if (!ctx || !ann.ink) return;
  clearCanvas(ctx, ann.ink);
  ctx.setTransform(ann.dpr, 0, 0, ann.dpr, 0, 0);
  for (const stroke of ann.strokes) paintStroke(ctx, stroke);
  if (ann.current) paintStroke(ctx, ann.current);
}

/* The laser cools off point by point; before the first stroke its dot sits
   under the pointer so the presenter can see where the beam will land. */
function drawLaser(now = performance.now()) {
  const ctx = annotationContext(ann.laserEl);
  if (!ctx || !ann.laserEl) return;
  if (ann.raf) {
    cancelAnimationFrame(ann.raf);
    ann.raf = 0;
  }

  clearCanvas(ctx, ann.laserEl);
  ann.laser = ann.laser.filter((point) => now - point.t <= LASER_LIFETIME);

  ctx.setTransform(ann.dpr, 0, 0, ann.dpr, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 1; i < ann.laser.length; i += 1) {
    const from = ann.laser[i - 1];
    const to = ann.laser[i];
    if (from.stroke !== to.stroke) continue;
    const fade = Math.max(0, 1 - (now - to.t) / LASER_LIFETIME);
    if (fade <= 0) continue;

    ctx.strokeStyle = `rgba(229, 72, 77, ${0.2 * fade})`;
    ctx.lineWidth = 14 * (0.3 + 0.7 * fade);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 99, 99, ${0.85 * fade})`;
    ctx.lineWidth = 4 * (0.4 + 0.6 * fade);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  const last = ann.laser[ann.laser.length - 1];
  const head = last || (ann.tool === "laser" ? ann.hover : null);
  if (!head) return;

  const headFade = last ? Math.max(0, 1 - (now - last.t) / LASER_LIFETIME) : 1;
  ctx.fillStyle = `rgba(229, 72, 77, ${0.16 * headFade})`;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(255, 99, 99, ${0.9 * headFade})`;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 5.5 * (0.5 + 0.5 * headFade), 0, Math.PI * 2);
  ctx.fill();

  if (last) ann.raf = requestAnimationFrame((time) => drawLaser(time));
}

function annotationPoint(event) {
  const rect = ann.laserEl.getBoundingClientRect();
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
  const ctx = annotationContext(ann.laserEl);
  if (ctx) clearCanvas(ctx, ann.laserEl);
}

function setAnnotateTool(tool) {
  ann.tool = ANNOTATION_TOOLS.has(tool) ? tool : "pointer";
  endAnnotationStroke();
  for (const button of el.presentBar.querySelectorAll("[data-ann]")) {
    button.setAttribute("aria-pressed", String(button.dataset.ann === ann.tool));
  }
  const drawing = state.previewFocusOn && ann.tool !== "pointer";
  if (ann.laserEl) {
    ann.laserEl.style.pointerEvents = drawing ? "auto" : "none";
    ann.laserEl.style.touchAction = drawing ? "none" : "auto";
    ann.laserEl.style.cursor = ann.tool === "laser" ? "none" : drawing ? "crosshair" : "auto";
  }
  ann.hover = null;
  drawLaser(performance.now());
}

function onAnnotationDown(event) {
  if (!state.previewFocusOn || ann.tool === "pointer") return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  try {
    ann.laserEl.setPointerCapture(event.pointerId);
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
}

function onAnnotationMove(event) {
  if (!state.previewFocusOn || ann.tool === "pointer") return;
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
}

function onAnnotationUp(event) {
  endAnnotationStroke(event);
}

function onAnnotationLeave() {
  if (!ann.hover) return;
  ann.hover = null;
  if (!ann.active) drawLaser(performance.now());
}

el.presentBar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-ann]");
  if (button) setAnnotateTool(button.dataset.ann);
});
el.annUndoBtn.addEventListener("click", () => {
  if (!ann.strokes.length) return;
  ann.strokes.pop();
  redrawInk();
});
el.annClearBtn.addEventListener("click", () => clearAnnotations());
el.previewExitBtn.addEventListener("click", () => exitPreviewFocus());

document.addEventListener("keydown", (event) => {
  if (!state.previewFocusOn || anyModalOpen()) return;

  if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
    if (!ann.strokes.length) return;
    event.preventDefault();
    ann.strokes.pop();
    redrawInk();
    return;
  }
  if (event.altKey || event.metaKey || event.ctrlKey) return;

  const tool = { v: "pointer", p: "pen", h: "highlighter", k: "laser" }[event.key.toLowerCase()];
  if (!tool) return;
  event.preventDefault();
  setAnnotateTool(tool);
});

if (typeof ResizeObserver === "function") {
  new ResizeObserver(() => {
    if (state.previewFocusOn) syncAnnotationLayers();
  }).observe(el.preview);
}

window.addEventListener("resize", () => {
  if (state.mode === "split" && window.innerWidth <= 760) setMode("write");
});

el.copyPush.addEventListener("click", () => {
  if (state.workspace) return;
  copy(`git add -A && git commit -m "writing update" && git push origin ${state.git?.branch || "main"}`);
});

/* --- keyboard shortcuts ------------------------------------ */

const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || "");

const KEY_LABEL = {
  mod: isMac ? "⌘" : "Ctrl",
  shift: isMac ? "⇧" : "Shift",
  alt: isMac ? "⌥" : "Alt",
  enter: "↵",
};

const SHORTCUT_GROUPS = [
  {
    title: "Documents",
    rows: [
      { keys: ["mod", "O"], label: "Quick open a note, blog post or page" },
      { keys: ["alt", "N"], label: "New private note" },
      { keys: ["alt", "J"], label: "Next document in the sidebar" },
      { keys: ["alt", "K"], label: "Previous document" },
    ],
  },
  {
    title: "Workspace",
    rows: [
      { keys: ["mod", "\\"], label: "Show or hide the sidebar" },
      { keys: ["alt", "P"], label: "Show or hide the preview" },
      { keys: ["alt", "1"], label: "Write mode" },
      { keys: ["alt", "2"], label: "Draw mode" },
      { keys: ["alt", "3"], label: "Split write and draw" },
      { keys: ["mod", "shift", "F"], label: "Fullscreen focus mode" },
      { keys: ["mod", "shift", "L"], label: "Light or dark theme" },
    ],
  },
  {
    title: "Writing",
    rows: [
      { keys: ["mod", "S"], label: "Save" },
      { keys: ["mod", "enter"], label: "Recompile the preview" },
      { keys: ["mod", "B"], label: "Bold" },
      { keys: ["mod", "I"], label: "Italic" },
      { keys: ["mod", "K"], label: "Insert a link" },
    ],
  },
  {
    title: "Finding your way",
    rows: [
      { keys: ["/"], label: "Filter the sidebar" },
      { keys: ["?"], label: "This shortcut list" },
    ],
  },
];

function claimShortcut(event) {
  event.preventDefault();
  event.stopPropagation();
}

function isTypingTarget(target) {
  const tag = target?.tagName;
  return !!target?.isContentEditable || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function anyModalOpen() {
  return !!document.querySelector(".modal-backdrop:not([hidden])");
}

const KEY_WORDS = {
  mod: "mod cmd ctrl control command",
  shift: "shift",
  alt: "alt option",
  enter: "enter return",
};

function shortcutHaystack(title, label, keys) {
  const words = keys.map((key) => `${key} ${KEY_LABEL[key] || ""} ${KEY_WORDS[key] || ""}`).join(" ");
  return `${title} ${label} ${words}`.toLowerCase();
}

function renderShortcuts(query = "") {
  const q = query.trim().toLowerCase();
  const groups = SHORTCUT_GROUPS.map(({ title, rows }) => ({
    title,
    rows: rows.filter(({ keys, label }) => !q || shortcutHaystack(title, label, keys).includes(q)),
  })).filter(({ rows }) => rows.length);

  if (!groups.length) {
    el.shortcutsList.innerHTML = `<p class="shortcut-empty">No shortcuts match “${escapeHtml(query.trim())}”.</p>`;
    return;
  }

  el.shortcutsList.innerHTML = groups
    .map(
      ({ title, rows }) => `
      <section class="shortcut-group">
        <h3>${escapeHtml(title)}</h3>
        ${rows
          .map(
            ({ keys, label }) => `
          <div class="shortcut-row">
            <span>${escapeHtml(label)}</span>
            <span class="shortcut-keys">${keys.map((key) => `<kbd>${escapeHtml(KEY_LABEL[key] || key)}</kbd>`).join("")}</span>
          </div>`
          )
          .join("")}
      </section>`
    )
    .join("");
}

let shortcutsReturnFocus = null;
let appVersionLoaded = false;

async function loadAppVersion() {
  if (appVersionLoaded) return;
  appVersionLoaded = true;
  try {
    const info = await api("/api/ping");
    if (info?.version) el.appVersion.textContent = `v${info.version}`;
  } catch {}
}

function openShortcuts() {
  shortcutsReturnFocus = document.activeElement;
  el.shortcutsSearch.value = "";
  renderShortcuts();
  el.shortcutsModal.hidden = false;
  el.shortcutsSearch.focus({ preventScroll: true });
  loadAppVersion();
}

const HELP_HINT_KEY = "writing-studio:help-hint-seen";
let helpHintTimer = null;

function hideHelpHint(remember = true) {
  if (el.helpHint.hidden) return;
  el.helpHint.hidden = true;
  clearTimeout(helpHintTimer);
  if (remember) {
    try { localStorage.setItem(HELP_HINT_KEY, "1"); } catch {}
  }
}

function showHelpHint() {
  let seen = false;
  try {
    seen = localStorage.getItem(HELP_HINT_KEY) === "1";
    if (!seen) localStorage.setItem(HELP_HINT_KEY, "1");
  } catch {}
  if (seen) return;
  el.helpHint.hidden = false;
  helpHintTimer = setTimeout(() => hideHelpHint(false), 9000);
}

function closeShortcuts() {
  if (el.shortcutsModal.hidden) return;
  el.shortcutsModal.hidden = true;
  if (shortcutsReturnFocus && document.contains(shortcutsReturnFocus)) {
    shortcutsReturnFocus.focus({ preventScroll: true });
  }
  shortcutsReturnFocus = null;
}

/* --- quick open -------------------------------------------- */

let quickItems = [];
let quickActive = 0;
let quickReturnFocus = null;

/* Mirror the sidebar order so Alt+J / Alt+K and an empty quick-open
   list step through documents the same way the list reads. */
function documentSequence() {
  const items = [];

  const walk = (node) => {
    for (const child of node.children) walk(child);
    for (const note of node.notes) {
      items.push({
        source: "note",
        key: note.path,
        title: note.title,
        kind: "Note",
        meta: note.folder || "private notes",
      });
    }
  };
  walk(buildNoteTree(state.notes?.folders || [], state.notes?.notes || []));

  for (const post of orderedLocalPosts()) {
    items.push({
      source: "local",
      key: post.slug,
      title: post.title,
      kind: "Blog",
      meta: [post.draft ? "draft" : "", post.date || "local blog"].filter(Boolean).join(" · "),
    });
  }

  const sections = state.siteSections.length ? state.siteSections : state.workspace?.sections || [];
  for (const section of sections) {
    for (const post of state.sitePosts.filter((item) => item.sectionId === section.id)) {
      items.push({
        source: "site",
        key: post.id,
        title: post.title,
        kind: "Pages",
        meta: [section.name, post.path].filter(Boolean).join(" · "),
      });
    }
  }

  return items;
}

/* Titles get a loose subsequence match so “ptf” finds “Pre-Training
   foundations”. Folder and path text only matches literally — fuzzy
   paths match almost everything on a deep vault. */
function matchScore(text, query, fuzzy = true) {
  const value = String(text || "").toLowerCase();
  if (value.startsWith(query)) return 3;
  if (value.includes(query)) return 2;
  if (!fuzzy) return -1;
  let at = 0;
  for (const char of value) {
    if (char === query[at]) at += 1;
    if (at === query.length) return 1;
  }
  return -1;
}

function scoreDocument(item, query) {
  if (!query) return 1;
  const title = matchScore(item.title, query);
  const rest = matchScore(`${item.meta} ${item.key}`, query, false);
  if (title < 0 && rest < 0) return -1;
  return Math.max(title, 0) * 3 + Math.max(rest, 0);
}

function syncQuickActive() {
  const rows = [...el.quickOpenList.querySelectorAll(".quick-open-row")];
  rows.forEach((row, index) => row.setAttribute("aria-selected", String(index === quickActive)));
  const active = rows[quickActive];
  if (active) {
    el.quickOpenInput.setAttribute("aria-activedescendant", active.id);
    active.scrollIntoView({ block: "nearest" });
  } else {
    el.quickOpenInput.removeAttribute("aria-activedescendant");
  }
}

function setQuickActive(index) {
  if (!quickItems.length) return;
  const count = quickItems.length;
  quickActive = ((index % count) + count) % count;
  syncQuickActive();
}

function renderQuickOpen(query) {
  const q = query.trim().toLowerCase();
  quickItems = documentSequence()
    .map((item) => ({ ...item, score: scoreDocument(item, q) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score);

  el.quickOpenList.innerHTML = quickItems.length
    ? quickItems
        .map(
          (item, index) => `
        <button class="quick-open-row" type="button" id="quickOpenItem-${index}" role="option" aria-selected="false" data-index="${index}">
          <span class="quick-open-kind">${escapeHtml(item.kind)}</span>
          <span class="quick-open-copy">
            <span class="quick-open-title">${escapeHtml(item.title)}</span>
            <span class="quick-open-meta">${escapeHtml(item.meta)}</span>
          </span>
        </button>`
        )
        .join("")
    : `<p class="quick-open-empty">${
        q ? `No documents match “${escapeHtml(query.trim())}”.` : "No notes, blog posts or pages yet."
      }</p>`;

  el.quickOpenCount.textContent = `${quickItems.length} ${quickItems.length === 1 ? "document" : "documents"}`;
  quickActive = 0;
  syncQuickActive();
}

function openQuickOpen() {
  closeMenu();
  quickReturnFocus = document.activeElement;
  el.quickOpenModal.hidden = false;
  el.quickOpenInput.value = "";
  renderQuickOpen("");
  el.quickOpenInput.focus({ preventScroll: true });
}

function closeQuickOpen({ restoreFocus = true } = {}) {
  if (el.quickOpenModal.hidden) return;
  el.quickOpenModal.hidden = true;
  if (restoreFocus && quickReturnFocus && document.contains(quickReturnFocus)) {
    quickReturnFocus.focus({ preventScroll: true });
  }
  quickReturnFocus = null;
}

function openQuickItem(index) {
  const item = quickItems[index];
  if (!item) return;
  closeQuickOpen({ restoreFocus: false });
  el.search.value = "";
  openPost(item.key, item.source)
    .then(() => el.editor.focus({ preventScroll: true }))
    .catch((err) => toast(err.message));
}

function documentKey() {
  if (!state.meta) return "";
  return state.meta.path || state.meta.slug || state.meta.id || "";
}

function stepDocument(direction) {
  const all = documentSequence();
  if (!all.length) return;
  const q = el.search.value.trim().toLowerCase();
  const items = q ? all.filter((item) => scoreDocument(item, q) >= 0) : all;
  if (!items.length) return;

  const key = documentKey();
  let index = items.findIndex((item) => item.source === state.source && item.key === key);
  if (index < 0) index = direction > 0 ? -1 : 0;
  const item = items[(index + direction + items.length) % items.length];

  el.search.value = "";
  openPost(item.key, item.source)
    .then(() => el.editor.focus({ preventScroll: true }))
    .catch((err) => toast(err.message));
}

function focusSidebarFilter() {
  if (!state.railOn) setRail(true);
  el.search.focus({ preventScroll: true });
  el.search.select();
}

el.quickOpenInput.addEventListener("input", () => renderQuickOpen(el.quickOpenInput.value));
el.quickOpenInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") { claimShortcut(event); setQuickActive(quickActive + 1); return; }
  if (event.key === "ArrowUp") { claimShortcut(event); setQuickActive(quickActive - 1); return; }
  if (event.key === "Home") { claimShortcut(event); setQuickActive(0); return; }
  if (event.key === "End") { claimShortcut(event); setQuickActive(quickItems.length - 1); return; }
  if (event.key === "Enter") { claimShortcut(event); openQuickItem(quickActive); return; }
  if (event.key === "Escape") { claimShortcut(event); closeQuickOpen(); }
});
el.quickOpenList.addEventListener("click", (event) => {
  const row = event.target.closest(".quick-open-row");
  if (row) openQuickItem(Number(row.dataset.index));
});
el.quickOpenModal.addEventListener("click", (event) => {
  if (event.target === el.quickOpenModal) closeQuickOpen();
});

el.search.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  if (el.search.value) {
    el.search.value = "";
    renderList();
  } else {
    el.search.blur();
  }
});

el.shortcutsBtn.addEventListener("click", () => {
  closeMenu();
  openShortcuts();
});
el.helpBtn.addEventListener("click", () => {
  hideHelpHint(false);
  openShortcuts();
});
el.helpHintClose.addEventListener("click", () => hideHelpHint());
el.shortcutsSearch.addEventListener("input", () => renderShortcuts(el.shortcutsSearch.value));
el.shortcutsModalClose.addEventListener("click", closeShortcuts);
el.shortcutsDone.addEventListener("click", closeShortcuts);
el.shortcutsModal.addEventListener("click", (event) => {
  if (event.target === el.shortcutsModal) closeShortcuts();
});

document.addEventListener("keydown", (event) => {
  /* Typing (or saving) while the link prompt is up keeps the pasted URL. */
  if (pendingLink) resolvePendingLink("plain");

  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();

  /* Ctrl/Cmd+O opens the document switcher. A second press closes it. */
  if (mod && !event.shiftKey && !event.altKey && key === "o") {
    claimShortcut(event);
    if (!el.quickOpenModal.hidden) closeQuickOpen();
    else if (!anyModalOpen()) openQuickOpen();
    return;
  }

  if (mod && key === "s") {
    event.preventDefault();
    save();
    return;
  }

  /* Overleaf's compile shortcut. */
  if (mod && event.key === "Enter") {
    event.preventDefault();
    if (!state.previewOn) setPreview(true, { render: false });
    renderPreview();
    return;
  }

  if (event.key === "Escape") {
    hideHelpHint();
    if (!el.quickOpenModal.hidden) { closeQuickOpen(); return; }
    if (!el.shortcutsModal.hidden) { closeShortcuts(); return; }
    closeMenu();
    if (state.previewFocusOn && el.noteModal.hidden && el.sectionModal.hidden) {
      /* Esc first puts the pointer away, then leaves fullscreen. */
      if (ann.tool !== "pointer") setAnnotateTool("pointer");
      else exitPreviewFocus();
    }
    if (!el.noteModal.hidden) closeNoteModal();
    else if (!el.sectionModal.hidden) closeSectionPicker();
    else if (!el.siteModal.hidden) closeSiteModal();
    else if (!el.removeModal.hidden) closeRemoveModal();
    else if (!el.publishModal.hidden) closePublishModal();
    else if (!el.aiModal.hidden) closeAiModal();
    return;
  }

  if (mod && document.activeElement === el.editor && (key === "b" || key === "i" || key === "k")) {
    event.preventDefault();
    commands[{ b: "bold", i: "italic", k: "link" }[key]]();
    return;
  }

  /* No workspace shortcut should fire behind an open dialog. */
  if (anyModalOpen()) return;

  /* Alt shortcuts read event.code because macOS turns Option+letter into
     a different character in event.key. */
  if (event.altKey && !event.ctrlKey && !event.metaKey) {
    if (event.code === "KeyN") { claimShortcut(event); startNewNote(""); return; }
    if (event.code === "KeyP") { claimShortcut(event); setPreview(!state.previewOn); return; }
    if (event.code === "KeyJ") { claimShortcut(event); stepDocument(1); return; }
    if (event.code === "KeyK") { claimShortcut(event); stepDocument(-1); return; }
    if (event.code === "Digit1") { claimShortcut(event); setMode("write"); return; }
    if (event.code === "Digit2") { claimShortcut(event); setMode("draw"); return; }
    if (event.code === "Digit3") { claimShortcut(event); setMode("split"); return; }
    return;
  }

  if (
    mod &&
    !event.shiftKey &&
    (event.code === "Backslash" || event.code === "IntlBackslash" || event.key === "\\")
  ) {
    claimShortcut(event);
    setRail(!state.railOn);
    return;
  }

  if (mod && event.shiftKey && key === "f") {
    claimShortcut(event);
    state.focusOn ? exitFocusMode() : enterFocusMode();
    return;
  }

  if (mod && event.shiftKey && key === "l") {
    claimShortcut(event);
    toggleTheme();
    return;
  }

  if (mod) return;

  if (event.key === "/" && !event.shiftKey && !event.altKey && !isTypingTarget(event.target)) {
    claimShortcut(event);
    focusSidebarFilter();
    return;
  }

  if (event.key === "?" && !isTypingTarget(event.target)) {
    claimShortcut(event);
    openShortcuts();
  }
});

window.addEventListener("beforeunload", (event) => {
  if (!state.dirty) return;
  event.preventDefault();
  event.returnValue = "";
});

/* --- theme ------------------------------------------------- */

function applyTheme(name, persist = true) {
  document.documentElement.setAttribute("data-theme", name);
  if (persist) {
    try { localStorage.setItem("theme", name); } catch (e) {}
  }
  try {
    if (el.preview?.contentDocument) {
      el.preview.contentDocument.documentElement.setAttribute("data-theme", name);
    }
  } catch (e) {}
  window.dispatchEvent(new CustomEvent("themechange", { detail: name }));
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  applyTheme(current === "dark" ? "light" : "dark", true);
}

function initTheme() {
  let saved = "light";
  try {
    saved = localStorage.getItem("theme") || "light";
  } catch (e) {}
  applyTheme(saved, false);

  if (el.themeToggle) {
    el.themeToggle.addEventListener("click", toggleTheme);
  }
}

/* --- AI Assistant Configuration --------------------------- */

const AI_CONFIG_KEY = "writing-studio:ai-config";

const AI_PROVIDERS = {
  google: {
    name: "Google AI Studio",
    models: [
      { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash (Latest, Recommended)" },
      { id: "gemini-3.8-pro", name: "Gemini 3.8 Pro (Latest Deep Reasoning)" },
      { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro" },
      { id: "gemini-1.5-flash", name: "Gemini 1.5 Flash" },
      { id: "gemini-1.5-pro", name: "Gemini 1.5 Pro" },
    ],
    hint: 'Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio ↗</a>',
    placeholder: "AIzaSy…",
    isFreeTier: true,
  },
  openrouter: {
    name: "OpenRouter",
    models: [
      { id: "google/gemini-3.8-flash", name: "Gemini 3.8 Flash (Latest)" },
      { id: "anthropic/claude-3.7-sonnet", name: "Claude 3.7 Sonnet (Latest)" },
      { id: "meta-llama/llama-3.3-70b-instruct:free", name: "Llama 3.3 70B (Free)" },
      { id: "deepseek/deepseek-chat:free", name: "DeepSeek V3 (Free)" },
      { id: "qwen/qwen-2.5-72b-instruct:free", name: "Qwen 2.5 72B (Free)" },
      { id: "openai/gpt-4o", name: "GPT-4o" },
    ],
    hint: 'Free community models & top paid models at <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">OpenRouter ↗</a>',
    placeholder: "sk-or-v1-…",
    isFreeTier: true,
  },
  groq: {
    name: "Groq",
    models: [
      { id: "qwen/qwen3.8-27b", name: "Qwen 3.8 27B (Vision, Preview)" },
      { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B (Fast & Strong)" },
      { id: "openai/gpt-oss-20b", name: "GPT-OSS 20B (Fastest)" },
    ],
    hint: 'Free API key from <a href="https://console.groq.com/keys" target="_blank" rel="noopener">Groq Console ↗</a>',
    placeholder: "gsk_…",
    isFreeTier: true,
  },
  openai: {
    name: "OpenAI",
    models: [
      { id: "gpt-4o-mini", name: "GPT-4o Mini (Fast & Cheap)" },
      { id: "gpt-4o", name: "GPT-4o (High Accuracy Multimodal)" },
      { id: "o3-mini", name: "o3-mini (Reasoning)" },
      { id: "o1", name: "o1 (Full Reasoning)" },
    ],
    hint: 'Paid API key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">OpenAI ↗</a>',
    placeholder: "sk-proj-…",
    isFreeTier: false,
  },
  anthropic: {
    name: "Anthropic",
    models: [
      { id: "claude-3-7-sonnet-latest", name: "Claude 3.7 Sonnet (Latest)" },
      { id: "claude-3-5-haiku-latest", name: "Claude 3.5 Haiku (Fast & Clean)" },
      { id: "claude-3-5-sonnet-latest", name: "Claude 3.5 Sonnet" },
    ],
    hint: 'Paid API key from <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">Anthropic ↗</a>',
    placeholder: "sk-ant-…",
    isFreeTier: false,
  },
};

function getAiConfig() {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      // Automatically migrate deprecated 2.0 models to 3.8 flash
      if (cfg.provider === "google" && (!cfg.model || cfg.model.startsWith("gemini-2.0"))) {
        cfg.model = "gemini-3.8-flash";
        saveAiConfig(cfg);
      }
      /* Keys and base URLs are kept per provider so one provider's key is
         never shown under another. Older saves held a single key, which
         belonged to whichever provider was active at the time. */
      if (!cfg.keys || typeof cfg.keys !== "object") {
        cfg.keys = cfg.apiKey ? { [cfg.provider]: cfg.apiKey } : {};
      }
      if (!cfg.baseUrls || typeof cfg.baseUrls !== "object") {
        cfg.baseUrls = cfg.baseUrl ? { [cfg.provider]: cfg.baseUrl } : {};
      }
      cfg.apiKey = cfg.keys[cfg.provider] || "";
      cfg.baseUrl = cfg.baseUrls[cfg.provider] || "";
      return cfg;
    }
  } catch {}
  return { provider: "google", apiKey: "", model: "gemini-3.8-flash", baseUrl: "", keys: {}, baseUrls: {} };
}

/* Unsaved edits per provider while the settings modal is open. */
let aiDraft = { keys: {}, baseUrls: {}, provider: "google" };

function stashAiDraft() {
  aiDraft.keys[aiDraft.provider] = $("aiApiKey")?.value?.trim() || "";
  aiDraft.baseUrls[aiDraft.provider] = $("aiBaseUrl")?.value?.trim() || "";
}

function showAiDraft(provider) {
  aiDraft.provider = provider;
  const keyInput = $("aiApiKey");
  if (keyInput) keyInput.value = aiDraft.keys[provider] || "";
  const baseUrlInput = $("aiBaseUrl");
  if (baseUrlInput) baseUrlInput.value = aiDraft.baseUrls[provider] || "";
}

function saveAiConfig(cfg) {
  try {
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
  } catch {}
  updateAiStatus();
}

function updateAiStatus() {
  const cfg = getAiConfig();
  const indicator = $("aiStatusIndicator");
  const hasKey = !!cfg.apiKey?.trim();
  if (indicator) {
    indicator.classList.toggle("is-configured", hasKey);
    indicator.title = hasKey
      ? `AI active (${AI_PROVIDERS[cfg.provider]?.name || cfg.provider} · ${cfg.model})`
      : "AI not configured";
  }
}

function openAiModal() {
  const modal = $("aiModal");
  if (!modal) return;
  modal.hidden = false;

  const cfg = getAiConfig();
  const providerCards = document.querySelectorAll(".ai-provider-card");
  const radio = document.querySelector(`input[name="aiProvider"][value="${cfg.provider}"]`);
  if (radio) radio.checked = true;

  providerCards.forEach((c) => {
    c.classList.toggle("is-selected", c.dataset.provider === cfg.provider);
  });

  updateModelOptions(cfg.provider, cfg.model);

  aiDraft = { keys: { ...cfg.keys }, baseUrls: { ...cfg.baseUrls }, provider: cfg.provider };
  showAiDraft(cfg.provider);

  const resultBox = $("aiTestResult");
  if (resultBox) {
    resultBox.hidden = true;
    resultBox.textContent = "";
  }
}

function closeAiModal() {
  const modal = $("aiModal");
  if (modal) modal.hidden = true;
}

function updateModelOptions(providerKey, selectedModel) {
  const provider = AI_PROVIDERS[providerKey] || AI_PROVIDERS.google;
  const select = $("aiModelSelect");
  const customInput = $("aiCustomModelInput");
  const hint = $("aiKeyHint");
  const keyInput = $("aiApiKey");

  if (select) {
    const isKnown = provider.models.some((m) => m.id === selectedModel);
    let options = provider.models
      .map((m) => `<option value="${m.id}" ${m.id === selectedModel ? "selected" : ""}>${m.name}</option>`)
      .join("");

    if (selectedModel && !isKnown && selectedModel !== "__custom__") {
      options += `<option value="${escapeHtml(selectedModel)}" selected>${escapeHtml(selectedModel)} (Custom)</option>`;
    }
    options += `<option value="__custom__">+ Enter custom model ID…</option>`;
    select.innerHTML = options;

    if (customInput) {
      if (selectedModel && !isKnown) {
        customInput.hidden = false;
        customInput.value = selectedModel;
      } else {
        customInput.hidden = select.value !== "__custom__";
        if (select.value === "__custom__") customInput.value = "";
      }
    }
  }
  if (hint) hint.innerHTML = provider.hint;
  if (keyInput) keyInput.placeholder = provider.placeholder;
}

function getSelectedAiModel() {
  const select = $("aiModelSelect");
  const customInput = $("aiCustomModelInput");
  const custom = customInput?.value?.trim();
  /* A previously saved custom model is shown as its own option with the
     custom input visible, so an edit there must win over the select value. */
  if (custom && (!customInput.hidden || select?.value === "__custom__")) return custom;
  if (select?.value === "__custom__") return "gemini-3.8-flash";
  return select?.value || "gemini-3.8-flash";
}

function initAiSettings() {
  const aiBtn = $("aiBtn");
  const closeBtn = $("aiModalClose");
  const testBtn = $("aiTestBtn");
  const saveBtn = $("aiSaveBtn");
  const keyVisBtn = $("aiToggleKeyVis");
  const providerCards = document.querySelectorAll(".ai-provider-card");
  const modelSelect = $("aiModelSelect");
  const customModelInput = $("aiCustomModelInput");

  updateAiStatus();

  if (aiBtn) aiBtn.addEventListener("click", openAiModal);
  if (closeBtn) closeBtn.addEventListener("click", closeAiModal);

  const modal = $("aiModal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeAiModal();
    });
  }

  if (modelSelect) {
    modelSelect.addEventListener("change", () => {
      if (customModelInput) {
        customModelInput.hidden = modelSelect.value !== "__custom__";
        if (modelSelect.value === "__custom__") customModelInput.focus();
      }
    });
  }

  providerCards.forEach((card) => {
    card.addEventListener("click", () => {
      providerCards.forEach((c) => c.classList.remove("is-selected"));
      card.classList.add("is-selected");
      const provider = card.dataset.provider;
      const radio = card.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
      stashAiDraft();
      showAiDraft(provider);
      updateModelOptions(provider);
    });
  });

  if (keyVisBtn) {
    keyVisBtn.addEventListener("click", () => {
      const input = $("aiApiKey");
      if (input) input.classList.toggle("is-masked");
    });
  }

  if (testBtn) {
    testBtn.addEventListener("click", async () => {
      const provider = document.querySelector('input[name="aiProvider"]:checked')?.value || "google";
      const model = getSelectedAiModel();
      const apiKey = $("aiApiKey")?.value?.trim() || "";
      const baseUrl = $("aiBaseUrl")?.value?.trim() || "";
      const resultBox = $("aiTestResult");

      if (!apiKey) {
        if (resultBox) {
          resultBox.hidden = false;
          resultBox.className = "ai-test-result is-error";
          resultBox.textContent = "Please enter an API key first.";
        }
        return;
      }

      testBtn.disabled = true;
      testBtn.textContent = "Testing…";
      if (resultBox) resultBox.hidden = true;

      try {
        const res = await fetch("/api/ai/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider, model, apiKey, baseUrl }),
        });
        const data = await res.json();
        testBtn.disabled = false;
        testBtn.textContent = "Test connection";

        if (resultBox) {
          resultBox.hidden = false;
          if (res.ok && data.ok) {
            resultBox.className = "ai-test-result is-success";
            resultBox.textContent = `✓ Connected to ${AI_PROVIDERS[provider]?.name || provider} (${data.model}) successfully!`;
          } else {
            resultBox.className = "ai-test-result is-error";
            resultBox.textContent = `✕ Connection failed: ${data.error || "Unknown error"}`;
          }
        }
      } catch (err) {
        testBtn.disabled = false;
        testBtn.textContent = "Test connection";
        if (resultBox) {
          resultBox.hidden = false;
          resultBox.className = "ai-test-result is-error";
          resultBox.textContent = `✕ Connection error: ${err.message}`;
        }
      }
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", () => {
      const provider = document.querySelector('input[name="aiProvider"]:checked')?.value || "google";
      const model = getSelectedAiModel();
      stashAiDraft();
      const keys = { ...aiDraft.keys };
      const baseUrls = { ...aiDraft.baseUrls };
      const apiKey = keys[provider] || "";
      const baseUrl = baseUrls[provider] || "";

      saveAiConfig({ provider, model, apiKey, baseUrl, keys, baseUrls });
      toast(apiKey ? `AI configured with ${AI_PROVIDERS[provider]?.name || provider} (${model})` : "AI settings updated");
      closeAiModal();
    });
  }
}

/* --- private notes ----------------------------------------- */

function noteError(message = "") {
  el.noteError.hidden = !message;
  el.noteError.textContent = message;
}

function folderOptions(selected = "") {
  const folders = [...(state.notes.folders || [])].sort((a, b) =>
    a.path.localeCompare(b.path, undefined, { sensitivity: "base" })
  );
  const options = [`<option value="">Private notes (root)</option>`];
  for (const folder of folders) {
    const depth = folder.path.split("/").filter(Boolean).length - 1;
    const indent = "\u00a0\u00a0".repeat(Math.max(0, depth));
    options.push(
      `<option value="${escapeHtml(folder.path)}"${folder.path === selected ? " selected" : ""}>${indent}${escapeHtml(folder.name)}</option>`
    );
  }
  return options.join("");
}

function folderDiskPath(folder = "") {
  return folder ? `data/notes/${folder}` : "data/notes";
}

function updateNoteFolderLabels() {
  const folder = el.noteFolder.value;
  el.noteFolderPath.textContent = folderDiskPath(folder);
  el.noteFolderInlineHint.textContent = `Inside ${folderDiskPath(folder)}`;
  el.noteFolderNew.textContent = folder ? "New subfolder" : "New folder";
  el.noteFolderNew.title = folder
    ? `Create a subfolder inside ${folderDiskPath(folder)}`
    : "Create a folder in data/notes";
}

function resetInlineFolder() {
  el.noteFolderInline.hidden = true;
  el.noteFolderName.value = "";
}

function showInlineFolder() {
  el.noteFolderInline.hidden = false;
  noteError("");
  updateNoteFolderLabels();
  el.noteFolderName.focus();
}

async function createInlineFolder() {
  const name = el.noteFolderName.value.trim();
  if (!name) {
    noteError("Give the folder a name.");
    el.noteFolderName.focus();
    return;
  }

  const parent = el.noteFolder.value;
  el.noteFolderCreate.disabled = true;
  noteError("");
  try {
    const data = await postJson("/api/notes/folder", { parent, name });
    if (data.parent && state.collapsedFolders.has(data.parent)) {
      state.collapsedFolders.delete(data.parent);
      persistCollapsed();
    }
    await refreshList();
    state.selectedFolder = data.path;
    expandNoteSidebarPath(data.path);
    revealNoteSidebar(`[data-folder-path="${cssEscape(data.path)}"]`);
    el.noteFolder.innerHTML = folderOptions(data.path);
    el.noteFolder.value = data.path;
    resetInlineFolder();
    updateNoteFolderLabels();
    el.noteTitle.focus();
    toast(`Private folder “${data.name}” created`);
  } catch (err) {
    noteError(err.message);
  } finally {
    el.noteFolderCreate.disabled = false;
  }
}

function openNoteModal({ mode = "note", folder = "" } = {}) {
  state.noteModalMode = mode === "folder" ? "folder" : "note";
  state.noteDraftFolder = folder || "";
  const isNote = state.noteModalMode === "note";

  el.noteCreateFields.hidden = !isNote;
  el.folderCreateFields.hidden = isNote;
  el.noteModalTitle.textContent = isNote ? "New private note" : "New folder";
  el.noteCreateBtn.textContent = isNote ? "Create note" : "Create folder";
  el.noteCreateBtn.disabled = false;
  el.noteTitle.value = "";
  el.folderName.value = "";
  resetInlineFolder();
  el.noteFolder.innerHTML = folderOptions(state.noteDraftFolder);
  el.folderParent.innerHTML = folderOptions(state.noteDraftFolder);
  el.noteFolder.value = state.noteDraftFolder;
  el.folderParent.value = state.noteDraftFolder;
  updateNoteFolderLabels();
  noteError("");
  el.noteModal.hidden = false;
  setTimeout(() => (isNote ? el.noteTitle : el.folderName).focus(), 40);
}

function closeNoteModal() {
  el.noteModal.hidden = true;
  resetInlineFolder();
  noteError("");
}

async function createNoteFromModal() {
  if (state.noteModalMode === "folder") return createFolderFromModal();

  el.noteCreateBtn.disabled = true;
  noteError("");
  try {
    const data = await postJson("/api/notes/create", {
      folder: el.noteFolder.value,
      title: el.noteTitle.value.trim(),
    });
    await refreshList();
    await openPost(data.meta.path, "note");
    expandNoteSidebarPath(data.meta.folder || "");
    revealNoteSidebar(`[data-source="note"][data-key="${cssEscape(data.meta.path)}"]`);
    closeNoteModal();
    toast("Private note created");
  } catch (err) {
    noteError(err.message);
  } finally {
    el.noteCreateBtn.disabled = false;
  }
}

async function createFolderFromModal() {
  const name = el.folderName.value.trim();
  if (!name) {
    noteError("Give the folder a name.");
    el.folderName.focus();
    return;
  }

  el.noteCreateBtn.disabled = true;
  noteError("");
  try {
    const data = await postJson("/api/notes/folder", {
      parent: el.folderParent.value,
      name,
    });
    if (data.parent && state.collapsedFolders.has(data.parent)) {
      state.collapsedFolders.delete(data.parent);
      persistCollapsed();
    }
    await refreshList();
    state.selectedFolder = data.path;
    expandNoteSidebarPath(data.path);
    revealNoteSidebar(`[data-folder-path="${cssEscape(data.path)}"]`);
    closeNoteModal();
    toast(`Folder “${data.name}” created`);
  } catch (err) {
    noteError(err.message);
  } finally {
    el.noteCreateBtn.disabled = false;
  }
}

/* --- Importing files and folders ----------------------------- */

const IMPORT_RE = /\.(?:md|markdown|mdx|txt|text)$/i;
/* A folder may also carry the pictures and files its notes link to. */
const IMPORT_FOLDER_RE =
  /\.(?:md|markdown|mdx|txt|text|png|jpe?g|gif|webp|avif|svg|ico|bmp|tiff?|pdf|mp3|wav|ogg|m4a|flac|aac|mp4|webm|mov|mkv|m4v|zip|json|csv|drawio|excalidraw|canvas)$/i;

const folderRelPath = (file) =>
  String(file.webkitRelativePath || file.name || "").replace(/\\/g, "/");

/* Browsers hand a dropped folder over as an entry tree, not as a flat
   FileList. Walk it so a whole Obsidian vault can be dropped at once. */
async function entryFile(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

async function collectEntry(entry, prefix, out, depth = 0) {
  if (!entry || depth > 24) return;
  if (entry.isFile) {
    try {
      const file = await entryFile(entry);
      if (!prefix) {
        out.push(file);
      } else {
        out.push({
          name: file.name,
          size: file.size,
          webkitRelativePath: `${prefix}${file.name}`,
          arrayBuffer: () => file.arrayBuffer(),
        });
      }
    } catch {}
    return;
  }
  if (!entry.isDirectory) return;

  const nextPrefix = `${prefix}${entry.name}/`;
  const reader = entry.createReader();
  for (;;) {
    let batch = [];
    try {
      batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    } catch {
      break;
    }
    if (!batch.length) break;
    for (const child of batch) await collectEntry(child, nextPrefix, out, depth + 1);
  }
}

async function collectDroppedEntries(entries) {
  const out = [];
  for (const entry of entries) await collectEntry(entry, "", out);
  return out;
}

function folderEntryOk(file) {
  if (!IMPORT_FOLDER_RE.test(file.name || "")) return false;
  const parts = folderRelPath(file).split("/").filter(Boolean);
  if (!parts.length) return false;
  if (parts.some((part) => part.startsWith(".") || part === "__MACOSX")) return false;
  return true;
}

function importDestinations({ notesOnly = false } = {}) {
  const groups = [`<optgroup label="Private notes">${folderOptions("")}</optgroup>`.replace(/value="([^"]*)"/g, 'value="note:$1"')];
  if (!notesOnly) {
    groups.push(`<optgroup label="Local blog"><option value="local">Local blog (as draft)</option></optgroup>`);
    if (state.workspace) {
      const sections = state.siteSections.length ? state.siteSections : state.workspace.sections || [];
      if (sections.length) {
        groups.push(
          `<optgroup label="GitHub Pages · ${escapeHtml(state.workspace.repoName)}">${sections
            .map((s) => `<option value="site:${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`)
            .join("")}</optgroup>`
        );
      }
    }
  }
  return groups.join("");
}

function importError(message = "") {
  el.importError.textContent = message;
  el.importError.hidden = !message;
}

function openImportModal(files, dest = "note:", mode = "files") {
  const picked = Array.from(files || []);
  if (!picked.length) return;
  const folder = mode === "folder";
  state.importMode = folder ? "folder" : "files";
  state.importFiles = picked;
  const shown = picked.slice(0, 200);
  const overflow = picked.length - shown.length;
  el.importFiles.innerHTML =
    shown
      .map((f) => {
        const name = folder ? folderRelPath(f) : f.name;
        const ok = folder ? folderEntryOk(f) : IMPORT_RE.test(f.name);
        return `<li class="${ok ? "" : "is-bad"}">${escapeHtml(name)}${ok ? "" : " — skipped"}</li>`;
      })
      .join("") + (overflow > 0 ? `<li class="import-more">…and ${overflow} more file${overflow === 1 ? "" : "s"}</li>` : "");
  el.importModalTitle.textContent = folder ? "Import folder or vault" : "Import files";
  el.importDest.innerHTML = importDestinations({ notesOnly: folder });
  el.importDest.value = [...el.importDest.options].some((o) => o.value === dest) ? dest : "note:";
  importError("");
  el.importConfirm.disabled = false;
  el.importConfirm.textContent = "Import";
  el.importModal.hidden = false;
}

function closeImportModal() {
  el.importModal.hidden = true;
  el.importConfirm.textContent = "Import";
  state.importFiles = [];
}

async function importFiles(files, dest) {
  const [kind, target = ""] = String(dest).split(/:(.*)/s);
  const results = [];
  const failures = [];
  for (const file of files) {
    if (!IMPORT_RE.test(file.name)) {
      failures.push(`${file.name}: unsupported type`);
      continue;
    }
    const params = new URLSearchParams({ kind });
    if (kind === "note") params.set("folder", target);
    if (kind === "site") params.set("section", target);
    try {
      results.push(
        await api(`/api/import?${params}`, {
          method: "POST",
          headers: { "x-filename": encodeURIComponent(file.name), "content-type": "application/octet-stream" },
          body: await file.arrayBuffer(),
        })
      );
    } catch (err) {
      failures.push(`${file.name}: ${err.message}`);
    }
  }
  if (kind === "note" && target && results.length) {
    state.collapsedFolders.delete(target);
    persistCollapsed();
  }
  if (results.length) await refreshList();
  return { results, failures };
}

/* A folder is uploaded file by file so the nested layout — notes and their
   assets/ — arrives in the private vault exactly as it sits on disk. */
async function importFolderFiles(files, dest) {
  const [, target = ""] = String(dest).split(/:(.*)/s);
  const accepted = files.filter(folderEntryOk);
  const skipped = files.length - accepted.length;
  const results = [];
  const failures = [];
  let sent = 0;

  for (const file of accepted) {
    sent++;
    if (sent === 1 || sent % 10 === 0 || sent === accepted.length) {
      el.importConfirm.textContent = `Importing ${sent}/${accepted.length}…`;
    }
    const relPath = folderRelPath(file);
    const params = new URLSearchParams();
    if (target) params.set("folder", target);
    try {
      results.push(
        await api(`/api/import/folder?${params}`, {
          method: "POST",
          headers: {
            "x-relpath": encodeURIComponent(relPath),
            "content-type": "application/octet-stream",
          },
          body: await file.arrayBuffer(),
        })
      );
    } catch (err) {
      failures.push(`${relPath}: ${err.message}`);
    }
  }

  /* Open the imported top-level folder in the sidebar. */
  const topFolder = target
    ? target
    : (accepted[0] ? folderRelPath(accepted[0]).split("/")[0] : "");
  if (topFolder && state.collapsedFolders.has(topFolder)) {
    state.collapsedFolders.delete(topFolder);
    persistCollapsed();
  }
  if (target) state.collapsedFolders.delete(target);
  if (results.length) await refreshList();
  el.importConfirm.textContent = "Import";
  const unchanged = results.filter((item) => item.reused).length;
  return {
    results,
    failures,
    skipped,
    unchanged,
    imported: accepted.length - failures.length - unchanged,
  };
}

async function runImport(files, dest, mode = state.importMode) {
  if (mode === "folder") {
    const { results, failures, skipped, imported, unchanged } = await importFolderFiles(files, dest);
    const notes = results.filter((item) => item.markdown);
    if (notes.length === 1 && !failures.length) await openPost(notes[0].path, "note");
    if (!results.length && !failures.length) {
      failures.push("No Markdown, text, drawing or supported media files were found in that folder or vault.");
    }
    if (imported || unchanged) {
      toast(
        (imported
          ? `Imported ${imported} file${imported === 1 ? "" : "s"}`
          : "Everything from that folder is already in your notes") +
          (unchanged && imported ? ` · ${unchanged} already present` : "") +
          (skipped ? ` · ${skipped} skipped` : "")
      );
    }
    return failures;
  }

  const { results, failures } = await importFiles(files, dest);
  if (results.length === 1 && !failures.length) {
    const only = results[0];
    await openPost(only.id, only.kind === "note" ? "note" : only.kind);
  }
  if (results.length) toast(`Imported ${results.length} file${results.length === 1 ? "" : "s"}`);
  return failures;
}

async function confirmImport() {
  el.importConfirm.disabled = true;
  importError("");
  const failures = await runImport(state.importFiles, el.importDest.value, state.importMode);
  el.importConfirm.textContent = "Import";
  if (failures.length) {
    importError(failures.join("\n"));
    el.importConfirm.disabled = false;
    return;
  }
  closeImportModal();
}

function closeImportMenu() {
  el.importMenu.hidden = true;
  el.importBtn.setAttribute("aria-expanded", "false");
}

function initImport() {
  el.importBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = el.importMenu.hidden;
    el.importMenu.hidden = !open;
    el.importBtn.setAttribute("aria-expanded", String(open));
  });
  el.importFilesChoice.addEventListener("click", () => {
    closeImportMenu();
    el.importInput.click();
  });
  el.importFolderChoice.addEventListener("click", () => {
    closeImportMenu();
    el.importFolderInput.click();
  });
  document.addEventListener("click", (event) => {
    if (!el.importMenu.hidden && !el.importMenu.contains(event.target) && event.target !== el.importBtn) {
      closeImportMenu();
    }
  });
  el.importInput.addEventListener("change", () => {
    const files = el.importInput.files;
    openImportModal(files, "note:", "files");
    el.importInput.value = "";
  });
  el.importFolderInput.addEventListener("change", () => {
    const files = el.importFolderInput.files;
    openImportModal(files, "note:", "folder");
    el.importFolderInput.value = "";
  });
  el.importModalClose.addEventListener("click", closeImportModal);
  el.importModalCancel.addEventListener("click", closeImportModal);
  el.importConfirm.addEventListener("click", confirmImport);

  const hasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes("Files");
  let dragDepth = 0;
  let hot = null;
  const setHot = (node) => {
    if (hot === node) return;
    hot?.classList.remove("drop-hot");
    hot = node;
    hot?.classList.add("drop-hot");
  };
  const inEditor = (event) => event.target instanceof Element && event.target.closest("#editor");

  window.addEventListener("dragenter", (event) => {
    if (!hasFiles(event) || inEditor(event)) return;
    dragDepth++;
    el.dropVeil.hidden = false;
  });
  window.addEventListener("dragleave", (event) => {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) {
      el.dropVeil.hidden = true;
      setHot(null);
    }
  });
  window.addEventListener("dragover", (event) => {
    if (!hasFiles(event) || inEditor(event)) return;
    event.preventDefault();
    const target = event.target instanceof Element ? event.target.closest("[data-drop]") : null;
    setHot(target);
    el.dropVeil.classList.toggle("is-targeted", !!target);
  });
  window.addEventListener("drop", async (event) => {
    if (!hasFiles(event) || inEditor(event)) return;
    event.preventDefault();
    dragDepth = 0;
    el.dropVeil.hidden = true;
    const target = event.target instanceof Element ? event.target.closest("[data-drop]") : null;
    setHot(null);
    const entries = Array.from(event.dataTransfer.items || [])
      .map((item) => item.webkitGetAsEntry?.())
      .filter(Boolean);
    const files = entries.length ? await collectDroppedEntries(entries) : Array.from(event.dataTransfer.files);
    if (!files.length) {
      toast("No files were found in that drop.");
      return;
    }
    const folderDrop = files.some((file) => String(file.webkitRelativePath || "").includes("/"));
    const drop = target?.dataset.drop || "";
    const mode = folderDrop && (!drop || drop.startsWith("note:")) ? "folder" : "files";
    if (target) {
      const failures = await runImport(files, drop, mode);
      if (failures.length) toast(failures[0]);
    } else {
      openImportModal(files, "note:", mode);
    }
  });
}

function initObsidianPreviewLinks() {
  window.addEventListener("message", (event) => {
    if (event.source !== el.preview.contentWindow) return;
    const data = event.data;
    if (!data || data.type !== "writing-studio:open-note") return;
    const target = String(data.path || "");
    if (!target) return;
    openPost(target, "note", String(data.anchor || "")).catch((err) => toast(err.message));
  });
}

function initNoteModal() {
  el.noteModalClose.addEventListener("click", closeNoteModal);
  el.noteModalCancel.addEventListener("click", closeNoteModal);
  el.noteCreateBtn.addEventListener("click", createNoteFromModal);
  el.noteFolder.addEventListener("change", updateNoteFolderLabels);
  el.noteFolderNew.addEventListener("click", showInlineFolder);
  el.noteFolderCreate.addEventListener("click", createInlineFolder);
  el.noteFolderCancel.addEventListener("click", () => {
    resetInlineFolder();
    noteError("");
    el.noteFolderNew.focus();
  });
  el.noteFolderName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      createInlineFolder();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      resetInlineFolder();
      noteError("");
      el.noteFolderNew.focus();
    }
  });
  el.noteModal.addEventListener("click", (event) => {
    if (event.target === el.noteModal) closeNoteModal();
  });
  for (const input of [el.noteTitle, el.folderName]) {
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      createNoteFromModal();
    });
  }
}

/* --- GitHub Pages connection ------------------------------- */

function siteError(message = "") {
  el.siteError.hidden = !message;
  el.siteError.textContent = message;
}

function setSiteBusy(busy, label = "") {
  state.siteBusy = busy;
  el.siteNextBtn.disabled = busy;
  el.siteBackBtn.disabled = busy;
  el.siteAddFolderBtn.disabled = busy;
  el.siteResumeBtn.disabled = busy || state.savedWorkspace?.repoExists === false;
  if (busy) el.siteNextBtn.textContent = label || "Working…";
  else syncSiteFooter();
}

function syncSiteFooter() {
  if (state.siteMode !== "wizard") return;
  const step = state.siteStep;
  el.siteBackBtn.hidden = step === 1;
  el.siteNextBtn.textContent = step === 1 ? "Scan repository" : step === 2 ? "Review & connect" : "Connect this site";
  el.siteFootNote.textContent = step === 1
    ? "Nothing is written until you connect."
    : step === 2
      ? "Only checked folders become writing sections."
      : "Git stays manual — the studio only saves files.";
}

function showSiteStep(step) {
  state.siteStep = step;
  document.querySelectorAll("[data-site-step]").forEach((panel) => {
    panel.hidden = Number(panel.dataset.siteStep) !== step;
  });
  document.querySelectorAll("[data-site-dot]").forEach((dot) => {
    const n = Number(dot.dataset.siteDot);
    dot.classList.toggle("is-active", n === step);
    dot.classList.toggle("is-done", n < step);
  });
  syncSiteFooter();
}

function openSiteWizard({ prefill = false, resume = true } = {}) {
  state.siteMode = "wizard";
  state.siteStep = 1;
  state.siteScan = null;
  state.siteSelected = new Set();
  el.siteWizard.hidden = false;
  el.siteManage.hidden = true;
  el.siteProgress.hidden = false;
  el.siteWizardFoot.hidden = false;
  el.siteManageFoot.hidden = true;
  el.siteModalKicker.textContent = "Local writing";
  el.siteModalTitle.textContent = "Connect to GitHub Pages";
  el.siteModal.hidden = false;
  siteError("");

  const saved = state.workspace || state.savedWorkspace;
  const showResume = resume && !state.workspace && !!state.savedWorkspace;
  el.siteResume.hidden = !showResume;
  el.siteResumeOr.hidden = !showResume;
  if (showResume) {
    const missing = state.savedWorkspace.repoExists === false;
    el.siteResumeName.textContent = state.savedWorkspace.repoName || "Saved site";
    el.siteResumePath.textContent = state.savedWorkspace.repoRoot || "";
    el.siteResumeNote.textContent = missing
      ? "That folder is missing. Update the path below, or scan another site."
      : "";
    el.siteResumeBtn.disabled = missing;
    el.siteResumeBtn.title = missing
      ? "The saved site folder no longer exists"
      : "Reconnect without scanning again";
  } else {
    el.siteResumeBtn.disabled = false;
    el.siteResumeNote.textContent = "";
  }

  if (saved && (prefill || showResume)) {
    el.siteRepoPath.value = saved.repoRoot || "";
    el.siteGenerator.value = saved.generator || "auto";
    el.sitePublicUrl.value = saved.siteUrl || "";
  }
  el.siteSectionList.innerHTML = "";
  showSiteStep(1);
  setTimeout(() => el.siteRepoPath.focus(), 40);
}

function closeSiteModal() {
  if (state.siteBusy) return;
  el.siteModal.hidden = true;
  siteError("");
}

function openSectionPicker(pendingMove = null) {
  const sections = connectedSections();
  if (!sections.length) return;
  state.pendingMove = pendingMove;
  el.sectionChoices.innerHTML = sections
    .map((section) => {
      const count = state.sitePosts.filter((post) => post.sectionId === section.id).length;
      return `
        <button class="section-choice" type="button" data-section-id="${escapeHtml(section.id)}">
          <span>
            <strong>${escapeHtml(section.name)}</strong>
            <small>${escapeHtml(section.root === "." ? "top-level pages" : section.root)}</small>
          </span>
          <em>${count} existing</em>
        </button>`;
    })
    .join("");
  el.sectionModal.hidden = false;
}

function closeSectionPicker() {
  el.sectionModal.hidden = true;
  state.pendingMove = null;
}

function renderSiteScan() {
  const scan = state.siteScan;
  if (!scan) return;

  const warnings = scan.warnings || [];
  el.siteScanWarnings.hidden = !warnings.length;
  el.siteScanWarnings.innerHTML = warnings
    .map((warning) => `<p>${escapeHtml(warning)}</p>`)
    .join("");

  el.siteScanSummary.innerHTML = `
    <div class="site-summary-top">
      <div>
        <strong>${escapeHtml(scan.repoName)}</strong>
        <span title="${escapeHtml(scan.repoRoot)}">${escapeHtml(scan.repoRoot)}</span>
      </div>
      <span class="site-pill">${escapeHtml(scan.generatorLabel)}</span>
    </div>
    <div class="site-summary-stats">
      <span>${scan.filesScanned} writing files scanned</span>
      <span>${scan.sections.length} writing folder${scan.sections.length === 1 ? "" : "s"} found</span>
      ${scan.siteUrl ? `<span>${escapeHtml(scan.siteUrl)}</span>` : "<span>No public URL detected</span>"}
    </div>`;

  renderSiteSections();
}

function renderSiteSections() {
  const scan = state.siteScan;
  if (!scan) return;
  const selected = state.siteSelected || new Set();

  el.siteSectionList.innerHTML = scan.sections
    .map((section) => {
      const checked = selected.has(section.id);
      const samples = (section.samples || []).slice(0, 2).map((sample) => `“${sample.title}”`).join(" · ");
      const kind = section.kind === "pages" ? "site pages" : section.kind === "drafts" ? "drafts" : "writing";
      const formats = (section.formats?.length ? section.formats : [section.format])
        .map((ext) => ext.replace(".", "").toUpperCase())
        .join(" + ");
      return `
        <div class="site-section ${checked ? "" : "is-off"}" data-site-id="${escapeHtml(section.id)}">
          <input class="site-section-check" type="checkbox" data-site-check ${checked ? "checked" : ""} aria-label="Include ${escapeHtml(section.name)}">
          <div class="site-section-main">
            <div class="site-section-title-row">
              <input class="site-section-name" data-site-name value="${escapeHtml(section.name)}" aria-label="Section name" spellcheck="false">
              <span class="site-section-kind">${kind}</span>
              <span class="site-section-badge">${escapeHtml(formats)}</span>
            </div>
            <span class="site-section-path">${escapeHtml(section.root === "." ? "site root — top-level pages" : section.root)}</span>
            <span class="site-section-reason">${escapeHtml(section.reason || "")}</span>
            ${samples ? `<span class="site-section-samples">${escapeHtml(samples)}</span>` : ""}
          </div>
        </div>`;
    })
    .join("");

  updateSiteSectionCount();
}

function updateSiteSectionCount() {
  const n = state.siteSelected?.size || 0;
  el.siteSectionCount.textContent = `${n} selected`;
}

function selectedSiteSections() {
  if (!state.siteScan) return [];
  return state.siteScan.sections
    .filter((section) => state.siteSelected.has(section.id))
    .map((section) => ({
      id: section.id,
      name: String(section.name || "").trim() || "Writing",
      root: section.root,
      kind: section.kind,
      format: section.format,
      formats: section.formats,
      defaultInclude: section.defaultInclude,
      directOnly: section.directOnly,
      nestedHtml: section.nestedHtml,
      datePrefix: section.datePrefix,
      route: section.route,
    }));
}

async function scanSiteFromWizard() {
  const repoRoot = el.siteRepoPath.value.trim();
  if (!repoRoot) {
    siteError("Enter the folder where your GitHub Pages site lives.");
    el.siteRepoPath.focus();
    return;
  }
  siteError("");
  setSiteBusy(true, "Scanning…");
  try {
    const data = await postJson("/api/workspace/scan", {
      repoRoot,
      generator: el.siteGenerator.value,
      siteUrl: el.sitePublicUrl.value.trim(),
    });
    state.siteScan = data.scan;
    if (!el.sitePublicUrl.value.trim() && data.scan.siteUrl) {
      el.sitePublicUrl.value = data.scan.siteUrl;
    }
    state.siteSelected = new Set(
      data.scan.sections.filter((section) => section.defaultInclude).map((section) => section.id)
    );
    if (!state.siteSelected.size && data.scan.sections.length) {
      state.siteSelected.add(data.scan.sections[0].id);
    }
    renderSiteScan();
    showSiteStep(2);
  } catch (err) {
    siteError(err.message);
  } finally {
    setSiteBusy(false);
  }
}

function renderSiteReview() {
  const scan = state.siteScan;
  const sections = selectedSiteSections();
  const files = sections.reduce((sum, section) => {
    const original = scan.sections.find((candidate) => candidate.id === section.id);
    return sum + (original?.count || 0);
  }, 0);
  const fm = scan.frontmatter || {};

  el.siteReviewSummary.innerHTML = `
    <div class="site-review-cell"><span>Site</span><strong>${escapeHtml(scan.repoName)}</strong></div>
    <div class="site-review-cell"><span>Generator</span><strong>${escapeHtml(scan.generatorLabel)}</strong></div>
    <div class="site-review-cell"><span>Writing sections</span><strong>${sections.length}</strong></div>
    <div class="site-review-cell"><span>Writing files</span><strong>${files}</strong></div>
    <div class="site-review-cell"><span>Public URL</span><strong>${escapeHtml(el.sitePublicUrl.value.trim() || "Not set")}</strong></div>
    <div class="site-review-cell"><span>Images</span><strong>${escapeHtml(scan.asset?.url || "/")}</strong></div>`;

  const supportsDraft = !!(fm.draft || fm.published || scan.draftFolder);
  const hasIndex = scan.sections.some((section) => section.indexed);
  el.siteNewDraft.disabled = !supportsDraft;
  el.siteNewDraft.value = scan.defaultDraft ? "draft" : "published";
  el.siteDraftHint.textContent = supportsDraft
    ? fm.draft
      ? `New drafts will use \`${fm.draft}: true\` in the frontmatter.`
      : fm.published
        ? `New drafts will use \`${fm.published}: false\` in the frontmatter.`
        : `New drafts will be placed in \`${scan.draftFolder}\`.`
    : hasIndex
      ? "New posts are added to the section's posts.json index as published. Set `draft: true` there to hide one."
      : "This site has no detected draft convention. New posts will be saved as ordinary files.";

  const conventionBits = [];
  conventionBits.push(`<p>Title from <code>${escapeHtml(fm.title || "title")}</code> · date from <code>${escapeHtml(fm.date || "date")}</code>.</p>`);
  if (fm.description) conventionBits.push(`<p>Description from <code>${escapeHtml(fm.description)}</code>.</p>`);
  if (fm.draft) conventionBits.push(`<p>Draft field: <code>${escapeHtml(fm.draft)}: true</code>.</p>`);
  else if (fm.published) conventionBits.push(`<p>Published field: <code>${escapeHtml(fm.published)}: false</code> for drafts.</p>`);
  if (scan.draftFolder) conventionBits.push(`<p>Draft folder detected: <code>${escapeHtml(scan.draftFolder)}</code>.</p>`);
  conventionBits.push(`<p>New images go under <code>${escapeHtml(scan.asset?.dir || "assets")}/writing-studio/</code> and use <code>${escapeHtml(scan.asset?.url || "/")}</code>.</p>`);
  el.siteConventions.innerHTML = conventionBits.join("");
}

async function connectSiteFromWizard() {
  const scan = state.siteScan;
  const sections = selectedSiteSections();
  if (!scan) return;
  if (!sections.length) {
    siteError("Select at least one writing section.");
    return;
  }

  if (!(await flushDirty())) return;

  siteError("");
  setSiteBusy(true, "Connecting…");
  try {
    const supportsDraft = !!(scan.frontmatter?.draft || scan.frontmatter?.published || scan.draftFolder);
    const data = await postJson("/api/workspace/connect", {
      repoRoot: scan.repoRoot,
      repoName: scan.repoName,
      generator: scan.generator,
      siteUrl: el.sitePublicUrl.value.trim(),
      sections,
      frontmatter: scan.frontmatter,
      draftFolder: scan.draftFolder,
      defaultDraftMode: scan.defaultDraftMode,
      defaultDraft: supportsDraft ? el.siteNewDraft.value === "draft" : false,
      asset: scan.asset,
      permalink: scan.permalink,
    });
    await enterWorkspace(data.workspace);
    state.siteBusy = false;
    el.siteNextBtn.disabled = false;
    closeSiteModal();
    toast(`Connected to ${data.workspace.repoName}`);
  } catch (err) {
    siteError(err.message);
  } finally {
    setSiteBusy(false);
  }
}

async function resumeSavedWorkspace() {
  if (!state.savedWorkspace) return;
  if (state.savedWorkspace.repoExists === false) {
    siteError("That site folder is missing. Update the path below and scan again.");
    return;
  }

  if (!(await flushDirty())) return;

  siteError("");
  setSiteBusy(true, "Reconnecting…");
  try {
    const data = await api("/api/workspace");
    if (!data.workspace) throw new Error("The saved site is no longer available. Scan the folder again.");
    if (data.workspace.repoExists === false) {
      throw new Error("That site folder is missing. Update the path below and scan again.");
    }
    await enterWorkspace(data.workspace);
    state.siteBusy = false;
    el.siteNextBtn.disabled = false;
    closeSiteModal();
    toast(`Reconnected to ${data.workspace.repoName}`);
  } catch (err) {
    siteError(err.message);
  } finally {
    setSiteBusy(false);
  }
}

async function enterWorkspace(workspace) {
  state.workspace = workspace;
  state.savedWorkspace = workspace;
  state.siteSections = workspace.sections || [];
  state.targetSection = workspace.sections?.[0]?.id || null;
  state.sitePosts = [];
  state.meta = null;
  state.legacy = false;
  state.tex = false;
  state.dirty = false;
  el.search.value = "";
  hideBanner();
  applyWorkspaceChrome();
  await refreshList();
  if (state.sitePosts.length) await openPost(state.sitePosts[0].id, "site");
  else resetEditor(state.targetSection, "site");
}

function showSiteManage() {
  if (!state.workspace) return;
  state.siteMode = "manage";
  el.siteWizard.hidden = true;
  el.siteManage.hidden = false;
  el.siteProgress.hidden = true;
  el.siteWizardFoot.hidden = true;
  el.siteManageFoot.hidden = false;
  el.siteModalKicker.textContent = "Connected site";
  el.siteModalTitle.textContent = "GitHub Pages";
  el.siteModal.hidden = false;

  el.siteManageName.textContent = state.workspace.repoName;
  el.siteManagePath.textContent = state.workspace.repoRoot;
  el.siteManageGenerator.textContent = state.workspace.generatorLabel || state.workspace.generator;
  el.siteManageUrl.textContent = state.workspace.siteUrl || "Not set";
  el.siteManageUrl.title = state.workspace.siteUrl || "";
  el.siteManageSections.innerHTML = state.workspace.sections
    .map(
      (section) => `
        <div class="site-manage-section">
          <strong>${escapeHtml(section.name)}</strong>
          <span>${escapeHtml(section.root === "." ? "site root" : section.root)}</span>
        </div>`
    )
    .join("");
}

async function disconnectSite() {
  if (!state.workspace) return;
  const ok = confirm(
    `Disconnect ${state.workspace.repoName}?\n\nYour writing files will stay exactly where they are. The studio will simply stop showing this site.`
  );
  if (!ok) return;
  if (!(await flushDirty())) return;
  try {
    await postJson("/api/workspace/disconnect", {});
    closeSiteModal();
    const wasSite = state.source === "site";
    state.workspace = null;
    state.savedWorkspace = null;
    state.siteSections = [];
    state.sitePosts = [];
    if (wasSite) {
      state.targetSection = null;
      state.meta = null;
      state.legacy = false;
      state.tex = false;
      state.dirty = false;
    }
    el.search.value = "";
    applyWorkspaceChrome();
    await refreshList();
    if (wasSite) {
      if (state.notes.notes[0]) await openPost(state.notes.notes[0].path, "note");
      else if (state.localPosts[0]) await openPost(state.localPosts[0].slug, "local");
      else resetEditor(null, null);
    }
    toast("Disconnected from GitHub Pages");
  } catch (err) {
    showBanner("error", `<strong>Could not disconnect.</strong> ${escapeHtml(err.message)}`);
  }
}

async function loadSavedWorkspace() {
  const data = await api("/api/workspace");
  state.savedWorkspace = data.workspace || null;
  /* A saved site is not an active connection. Every fresh studio session
     starts disconnected; the Connect dialog offers a one-click resume. */
  state.workspace = null;
  state.siteSections = [];
  state.sitePosts = [];
  state.targetSection = null;
  applyWorkspaceChrome();
}

function initSiteConnect() {
  el.connectSite.addEventListener("click", () => {
    if (state.workspace) showSiteManage();
    else openSiteWizard();
  });

  el.siteModalClose.addEventListener("click", closeSiteModal);
  el.siteManageClose.addEventListener("click", closeSiteModal);
  el.siteResumeBtn.addEventListener("click", resumeSavedWorkspace);
  el.siteBackBtn.addEventListener("click", () => {
    if (state.siteStep > 1) showSiteStep(state.siteStep - 1);
  });

  el.siteNextBtn.addEventListener("click", () => {
    if (state.siteBusy) return;
    if (state.siteStep === 1) scanSiteFromWizard();
    else if (state.siteStep === 2) {
      if (!selectedSiteSections().length) {
        siteError("Select at least one writing section.");
        return;
      }
      siteError("");
      renderSiteReview();
      showSiteStep(3);
    } else connectSiteFromWizard();
  });

  el.siteSectionList.addEventListener("change", (event) => {
    const check = event.target.closest("[data-site-check]");
    if (!check) return;
    const card = check.closest("[data-site-id]");
    const id = card?.dataset.siteId;
    if (!id) return;
    if (check.checked) state.siteSelected.add(id);
    else state.siteSelected.delete(id);
    card.classList.toggle("is-off", !check.checked);
    updateSiteSectionCount();
    siteError("");
  });

  el.siteSectionList.addEventListener("input", (event) => {
    const input = event.target.closest("[data-site-name]");
    if (!input) return;
    const card = input.closest("[data-site-id]");
    const section = state.siteScan?.sections.find((candidate) => candidate.id === card?.dataset.siteId);
    if (section) section.name = input.value;
  });

  el.siteAddFolderBtn.addEventListener("click", async () => {
    const folder = el.siteManualFolder.value.trim();
    if (!folder || !state.siteScan) return;
    setSiteBusy(true, "Adding…");
    siteError("");
    try {
      const data = await postJson("/api/workspace/inspect", {
        repoRoot: state.siteScan.repoRoot,
        folder,
      });
      const exists = state.siteScan.sections.some((section) => section.root === data.section.root);
      if (exists) {
        toast("That folder is already in the list");
      } else {
        let id = data.section.id;
        let n = 2;
        while (state.siteScan.sections.some((section) => section.id === id)) id = `${data.section.id}-${n++}`;
        data.section.id = id;
        state.siteScan.sections.push(data.section);
        state.siteSelected.add(id);
        renderSiteSections();
        el.siteManualFolder.value = "";
        toast("Writing folder added");
      }
    } catch (err) {
      siteError(err.message);
    } finally {
      setSiteBusy(false);
    }
  });

  el.siteManualFolder.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      el.siteAddFolderBtn.click();
    }
  });

  el.siteEditBtn.addEventListener("click", async () => {
    openSiteWizard({ prefill: true, resume: false });
    await scanSiteFromWizard();
  });

  el.siteDisconnectBtn.addEventListener("click", disconnectSite);

  el.siteModal.addEventListener("click", (event) => {
    if (event.target === el.siteModal) closeSiteModal();
  });

  el.sectionChoices.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-section-id]");
    if (!choice) return;
    const pending = state.pendingMove;
    closeSectionPicker();
    if (!pending) {
      resetEditor(choice.dataset.sectionId, "site");
      return;
    }
    if (pending.kind === "note") performNoteToSite(pending.key, choice.dataset.sectionId);
    else performLocalToSite(pending.key, choice.dataset.sectionId);
  });
  el.sectionModalClose.addEventListener("click", closeSectionPicker);
  el.sectionModalCancel.addEventListener("click", closeSectionPicker);
  el.sectionModal.addEventListener("click", (event) => {
    if (event.target === el.sectionModal) closeSectionPicker();
  });

  /* A disabled “Open live page” should not jump to the top of the page. */
  el.openPost.addEventListener("click", (event) => {
    if (el.openPost.getAttribute("aria-disabled") === "true") event.preventDefault();
  });
}

/* --- session lifecycle ------------------------------------- */

/* The server only exists for this page. Registering the window lets it
   shut itself down (after a short grace for reloads) once the app is
   closed, so no node process is left holding the port. */
const SESSION_ID =
  window.crypto?.randomUUID?.() || `studio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function postSession(path, { beacon = false } = {}) {
  const payload = JSON.stringify({ id: SESSION_ID });
  if (beacon && navigator.sendBeacon) {
    try {
      navigator.sendBeacon(path, new Blob([payload], { type: "application/json" }));
      return;
    } catch {
      /* fall through to fetch */
    }
  }
  try {
    fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* the server is already gone */
  }
}

postSession("/api/session/start");
window.addEventListener("pagehide", (event) => {
  /* A page parked in the back/forward cache is still open. */
  if (!event.persisted) postSession("/api/session/end", { beacon: true });
});

/* --- boot -------------------------------------------------- */

(async function boot() {
  initTheme();
  initAiSettings();
  initSiteConnect();
  initNoteModal();
  initImport();
  initObsidianPreviewLinks();
  try {
    setRail(localStorage.getItem(RAIL_KEY) !== "1", { persist: false });
  } catch {
    setRail(true, { persist: false });
  }
  try {
    const saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || "[]");
    if (Array.isArray(saved)) {
      state.collapsedFolders = new Set(saved.filter((value) => typeof value === "string"));
    }
  } catch {}
  try {
    const saved = JSON.parse(localStorage.getItem(GROUP_COLLAPSE_KEY) || "[]");
    if (Array.isArray(saved)) {
      state.collapsedGroups = new Set(saved.filter((value) => typeof value === "string"));
    }
  } catch {}

  /* below 900px the panes stack, so start on the editor and let the
     toggle switch to the preview instead of the other way round */
  setPreview(window.innerWidth > 900, { render: false });

  try {
    await loadSavedWorkspace();
    await refreshList();
    const firstNote = state.notes.notes[0];
    const firstLocal = state.localPosts[0];
    const last = lastDocument();
    if (last) await openPost(last.key, last.source);
    else if (firstNote) await openPost(firstNote.path, "note");
    else if (firstLocal) await openPost(firstLocal.slug, "local");
    else resetEditor(null, null);
  } catch (err) {
    showBanner("error", `<strong>The studio could not reach its server.</strong> ${escapeHtml(err.message)}`);
  }

  checkForUpdate();
  setTimeout(() => {
    if (!anyModalOpen()) showHelpHint();
  }, 700);
})();
