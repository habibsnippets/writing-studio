/* ============================================================
   Code blocks for the writing studio.

   One implementation for the online studio, the local studio's
   preview and the published pages. It knows the fence languages
   people actually use in notes (Python, JSON, JavaScript…), draws
   a small language header above the block, and colours the code
   without a dependency.
   ============================================================ */

const ALIASES = {
  py: "python",
  py3: "python",
  python: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  javascript: "javascript",
  node: "javascript",
  ts: "typescript",
  tsx: "typescript",
  typescript: "typescript",
  json: "json",
  jsonc: "json",
  json5: "json",
  sh: "bash",
  zsh: "bash",
  shell: "bash",
  bash: "bash",
  console: "bash",
  html: "html",
  htm: "html",
  xml: "html",
  svg: "html",
  css: "css",
  scss: "css",
  sql: "sql",
  yml: "yaml",
  yaml: "yaml",
  md: "markdown",
  markdown: "markdown",
  text: "text",
  txt: "text",
  plaintext: "text",
  "c++": "c++",
  cpp: "c++",
  "c#": "c#",
  csharp: "c#",
  java: "java",
  go: "go",
  rust: "rust",
  rs: "rust",
  rb: "ruby",
  ruby: "ruby",
  php: "php",
};

const LABELS = {
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  json: "JSON",
  bash: "Bash",
  html: "HTML",
  css: "CSS",
  sql: "SQL",
  yaml: "YAML",
  markdown: "Markdown",
  text: "Text",
  "c++": "C++",
  "c#": "C#",
  java: "Java",
  go: "Go",
  rust: "Rust",
  ruby: "Ruby",
  php: "PHP",
};

const PY_KEYWORDS = new Set(
  "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" ")
);
const PY_BUILTINS = new Set(
  "abs all any bool bytes callable chr dict dir enumerate filter float format frozenset getattr hasattr input int isinstance issubclass iter len list map max min next object open ord print range repr reversed round set setattr slice sorted str sum super tuple type zip self cls".split(" ")
);
const JS_KEYWORDS = new Set(
  "async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch throw try typeof var void while with yield".split(" ")
);
const JS_LITERALS = new Set("true false null undefined NaN Infinity this".split(" "));

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

function span(kind, text) {
  return `<span class="tok-${kind}">${escapeHtml(text)}</span>`;
}

/** Turn a fence info string (python, .js, language-json…) into a known slug. */
export function normalizeLanguage(raw) {
  let lang = String(raw || "").trim().toLowerCase();
  if (!lang) return "";
  lang = lang.replace(/^language-/, "").replace(/^\./, "").split(/[\s,{]/)[0];
  if (!/^[a-z0-9+#._-]+$/.test(lang)) return "";
  return ALIASES[lang] || lang;
}

export function languageLabel(lang) {
  const key = normalizeLanguage(lang);
  if (!key) return "";
  if (LABELS[key]) return LABELS[key];
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** True when the position sits between an opening fence and its close. */
export function insideFence(source, position) {
  const before = String(source || "").slice(0, Math.max(0, position));
  let open = null;
  for (const line of before.split("\n")) {
    const match = line.match(/^\s*(`{3,}|~{3,})/);
    if (!match) continue;
    if (!open) open = match[1];
    else if (match[1][0] === open[0] && match[1].length >= open.length) open = null;
  }
  return !!open;
}

/** Guess the language of a copied snippet, without guessing on prose. */
export function detectLanguage(text) {
  const value = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!value) return "";

  /* JSON is unambiguous when it really parses. */
  if (/^[[{]/.test(value) && /[}\]]$/.test(value)) {
    try {
      JSON.parse(value);
      return "json";
    } catch {}
  }

  const firstLine = value.split("\n")[0];
  if (/^#!.*\b(?:ba|z|k)?sh\b/.test(firstLine)) return "bash";
  if (/^\/\/\s*@ts-(?:nocheck|check)/.test(firstLine)) return "typescript";

  if (
    /^\s*(?:async\s+)?def\s+\w+\s*\(/m.test(value) ||
    /^\s*class\s+\w+\s*(?:\([^)]*\))?\s*:/m.test(value) ||
    /^\s*(?:from\s+[\w.]+\s+)?import\s+[\w.*, ]+$/m.test(value)
  ) {
    return "python";
  }
  if (
    /^\s*(?:for|while|if|elif|else|try|except|finally|with)\b[^\n]*:\s*$/m.test(value) &&
    /^\s{2,}\S/m.test(value)
  ) {
    return "python";
  }

  if (
    /\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=/.test(value) ||
    /\bfunction\s+[A-Za-z_$][\w$]*\s*\(/.test(value) ||
    /=>\s*[{(\w]/.test(value) ||
    /\b(?:console|document|window)\.\w+/.test(value) ||
    /\b(?:export|import)\s+(?:default\s+)?[{*\w]/.test(value)
  ) {
    return /\b(?:interface|type)\s+\w+\s*[={]/.test(value) ? "typescript" : "javascript";
  }

  if (/^\s*<(!doctype|html|head|body|div|section|article|p|span|ul|table)\b/i.test(value) && /<\/[a-z][\w-]*>/i.test(value)) {
    return "html";
  }
  if (/^[^{}\n]+\[[^\]]*\]\s*\{[^}]*:[^}]*\}/m.test(value)) return "css";
  if (/^\s*(?:select|insert\s+into|update|delete\s+from|create\s+table)\b/im.test(value) && /;/.test(value)) return "sql";
  if (/^\s*(?:\$\s|sudo\s|npm\s|npx\s|pnpm\s|yarn\s|git\s|cd\s|ls\s|mkdir\s|echo\s|curl\s|docker\s|pip\s|python\s|node\s)/m.test(value)) {
    return "bash";
  }
  return "";
}

/** A copied snippet worth fencing: multi-line, or compact JSON. */
export function isCodeSnippet(text) {
  const value = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (value.length < 12) return false;
  const language = detectLanguage(value);
  if (!language) return false;
  if (value.includes("\n")) return true;
  return language === "json" || language === "html";
}

/* --- highlighter -------------------------------------------- */

function highlightPython(code) {
  const n = code.length;
  let i = 0;
  let out = "";
  let prevWord = "";

  const readQuoted = (prefixLength) => {
    const start = i;
    let j = i + prefixLength;
    const quote = code[j];
    const triple = code.startsWith(quote.repeat(3), j);
    const close = triple ? quote.repeat(3) : quote;
    j += close.length;
    while (j < n) {
      if (code[j] === "\\") {
        j += 2;
        continue;
      }
      if (code.startsWith(close, j)) {
        j += close.length;
        break;
      }
      j += 1;
    }
    i = Math.min(j, n);
    return code.slice(start, i);
  };

  while (i < n) {
    const ch = code[i];

    if (ch === "#") {
      const end = code.indexOf("\n", i);
      const stop = end === -1 ? n : end;
      out += span("com", code.slice(i, stop));
      i = stop;
      prevWord = "";
      continue;
    }

    const prefix = /^(?:[fFrRbBuU]{1,2})(?=["'])/.exec(code.slice(i));
    if (prefix) {
      out += span("str", readQuoted(prefix[0].length));
      prevWord = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      out += span("str", readQuoted(0));
      prevWord = "";
      continue;
    }

    if (/[0-9]/.test(ch) && (i === 0 || !/[\w$]/.test(code[i - 1]))) {
      const match = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?j?)/.exec(code.slice(i));
      if (match) {
        out += span("num", match[0]);
        i += match[0].length;
        prevWord = "";
        continue;
      }
    }

    const word = /^[A-Za-z_][\w]*/.exec(code.slice(i));
    if (word) {
      const name = word[0];
      i += name.length;
      const next = code.slice(i).match(/^\s*\(/);
      if (prevWord === "def" || prevWord === "class") out += span("fn", name);
      else if (PY_KEYWORDS.has(name)) out += span("kw", name);
      else if (name === "True" || name === "False" || name === "None") out += span("bool", name);
      else if (PY_BUILTINS.has(name) || next) out += span("fn", name);
      else out += escapeHtml(name);
      prevWord = name;
      continue;
    }

    out += escapeHtml(ch);
    if (!/\s/.test(ch) && ch !== "@") prevWord = "";
    i += 1;
  }
  return out;
}

function highlightJs(code) {
  const n = code.length;
  let i = 0;
  let out = "";
  let prevWord = "";

  const readQuoted = (quote) => {
    const start = i;
    let j = i + quote.length;
    while (j < n) {
      if (code[j] === "\\") {
        j += 2;
        continue;
      }
      if (code.startsWith(quote, j)) {
        j += quote.length;
        break;
      }
      j += 1;
    }
    i = Math.min(j, n);
    return code.slice(start, i);
  };

  while (i < n) {
    const ch = code[i];

    if (code.startsWith("//", i)) {
      const end = code.indexOf("\n", i);
      const stop = end === -1 ? n : end;
      out += span("com", code.slice(i, stop));
      i = stop;
      continue;
    }
    if (code.startsWith("/*", i)) {
      const end = code.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      out += span("com", code.slice(i, stop));
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      out += span("str", readQuoted(ch));
      prevWord = "";
      continue;
    }

    if (/[0-9]/.test(ch) && (i === 0 || !/[\w$]/.test(code[i - 1]))) {
      const match = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?n?)/.exec(code.slice(i));
      if (match) {
        out += span("num", match[0]);
        i += match[0].length;
        prevWord = "";
        continue;
      }
    }

    const word = /^[A-Za-z_$][\w$]*/.exec(code.slice(i));
    if (word) {
      const name = word[0];
      i += name.length;
      const next = code.slice(i).match(/^\s*\(/);
      if (prevWord === "function" || prevWord === "class" || prevWord === "new") out += span("fn", name);
      else if (JS_KEYWORDS.has(name)) out += span("kw", name);
      else if (JS_LITERALS.has(name)) out += span("bool", name);
      else if (next) out += span("fn", name);
      else out += escapeHtml(name);
      prevWord = name;
      continue;
    }

    out += escapeHtml(ch);
    if (!/\s/.test(ch)) prevWord = "";
    i += 1;
  }
  return out;
}

function highlightJson(code) {
  const n = code.length;
  let i = 0;
  let out = "";

  while (i < n) {
    const ch = code[i];
    if (ch === '"') {
      const start = i;
      let j = i + 1;
      while (j < n) {
        if (code[j] === "\\") {
          j += 2;
          continue;
        }
        if (code[j] === '"') {
          j += 1;
          break;
        }
        j += 1;
      }
      const text = code.slice(start, Math.min(j, n));
      i = Math.min(j, n);
      out += span(code.slice(i).match(/^\s*:/) ? "prop" : "str", text);
      continue;
    }
    const literal = /^(?:true|false|null)\b/.exec(code.slice(i));
    if (literal) {
      out += span("bool", literal[0]);
      i += literal[0].length;
      continue;
    }
    const number = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(code.slice(i));
    if (number && (i === 0 || !/[\w$]/.test(code[i - 1]))) {
      out += span("num", number[0]);
      i += number[0].length;
      continue;
    }
    out += escapeHtml(ch);
    i += 1;
  }
  return out;
}

export function highlightCode(code, language) {
  const lang = normalizeLanguage(language);
  const text = String(code ?? "");
  try {
    if (lang === "python") return highlightPython(text);
    if (lang === "javascript" || lang === "typescript") return highlightJs(text);
    if (lang === "json") return highlightJson(text);
  } catch {
    /* Never let a colouring bug lose the code itself. */
  }
  return escapeHtml(text);
}

/* Single backticks are inline code, but people (and the inline-code
   button) sometimes wrap a whole snippet in them. An inline span cannot
   cross a line break in practice, so a lone backtick whose partner sits
   on a later line and whose contents read as code is a code block.
   `lines` is the whole document; `start` is the line to inspect. */
export function loneCodeBlockAt(lines, start) {
  const line = lines[start];
  if (typeof line !== "string" || !line.includes("`")) return null;

  const runsIn = (value) => {
    const found = [];
    const re = /`+/g;
    let match;
    while ((match = re.exec(value))) {
      if (match[0].length <= 2) found.push({ index: match.index, length: match[0].length });
    }
    return found;
  };

  const runs = runsIn(line);
  for (let k = 0; k < runs.length; k += 1) {
    const run = runs[k];
    const partner = runs[k + 1];
    if (partner && partner.length === run.length) {
      k += 1;
      continue;
    }
    for (let j = start + 1; j < lines.length; j += 1) {
      const close = runsIn(lines[j]).find((r) => r.length === run.length);
      if (!close) continue;
      const code = [
        line.slice(run.index + run.length),
        ...lines.slice(start + 1, j),
        lines[j].slice(0, close.index),
      ]
        .join("\n")
        .replace(/^\n+|\n+$/g, "");
      const language = detectLanguage(code);
      if (!language) break;
      return {
        end: j,
        language,
        code,
        prefix: line.slice(0, run.index).replace(/\s+$/, ""),
        suffix: lines[j].slice(close.index + close.length).replace(/^\s+/, ""),
      };
    }
  }
  return null;
}

/** The shared markup for a fenced block, used by both Markdown renderers. */
export function renderCodeBlock(code, language = "", attrs = "") {
  const lang = normalizeLanguage(language);
  const label = languageLabel(lang);
  const codeClass = lang ? ` class="language-${escapeHtml(lang)}"` : "";
  const dataLang = lang ? ` data-lang="${escapeHtml(lang)}"` : "";
  const head = label
    ? `<div class="code-block-head"><span class="code-block-lang">${escapeHtml(label)}</span></div>`
    : "";
  return `<div class="code-block"${dataLang}${attrs}>${head}<pre><code${codeClass}>${highlightCode(code, lang)}</code></pre></div>`;
}
