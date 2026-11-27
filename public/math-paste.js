/* Recover LaTeX from equations copied out of a webpage.

   A browser rarely puts the original TeX on the plain-text clipboard. What
   it does copy is the rendered HTML: KaTeX's hidden MathML annotation, a
   MathJax <math> tree, a data-tex attribute, or the visual glyphs. This
   module reads those forms so the studio can paste a real equation instead
   of a line of broken symbols. */

const GREEK = {
  "α": "\\alpha", "β": "\\beta", "γ": "\\gamma", "δ": "\\delta",
  "ε": "\\epsilon", "ζ": "\\zeta", "η": "\\eta", "θ": "\\theta",
  "ι": "\\iota", "κ": "\\kappa", "λ": "\\lambda", "μ": "\\mu",
  "ν": "\\nu", "ξ": "\\xi", "π": "\\pi", "ρ": "\\rho",
  "σ": "\\sigma", "τ": "\\tau", "υ": "\\upsilon", "φ": "\\phi",
  "χ": "\\chi", "ψ": "\\psi", "ω": "\\omega",
  "Γ": "\\Gamma", "Δ": "\\Delta", "Θ": "\\Theta", "Λ": "\\Lambda",
  "Ξ": "\\Xi", "Π": "\\Pi", "Σ": "\\Sigma", "Υ": "\\Upsilon",
  "Φ": "\\Phi", "Ψ": "\\Psi", "Ω": "\\Omega",
};

const FUNCTIONS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc",
  "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh",
  "log", "ln", "exp", "lim", "max", "min", "sup", "inf",
  "det", "dim", "gcd", "ker", "deg", "arg", "hom",
]);

const OPERATORS = {
  "−": "-", "–": "-", "—": "-", "×": "\\times", "·": "\\cdot",
  "÷": "\\div", "±": "\\pm", "∓": "\\mp", "≤": "\\le", "≥": "\\ge",
  "≠": "\\ne", "≈": "\\approx", "≡": "\\equiv", "∼": "\\sim",
  "∝": "\\propto", "→": "\\to", "←": "\\leftarrow", "↔": "\\leftrightarrow",
  "⇒": "\\Rightarrow", "⇐": "\\Leftarrow", "⇔": "\\Leftrightarrow",
  "∈": "\\in", "∉": "\\notin", "⊂": "\\subset", "⊃": "\\supset",
  "⊆": "\\subseteq", "⊇": "\\supseteq", "∪": "\\cup", "∩": "\\cap",
  "∞": "\\infty", "∑": "\\sum", "∏": "\\prod", "∫": "\\int",
  "∂": "\\partial", "∇": "\\nabla", "√": "\\sqrt", "…": "\\dots",
  "⋯": "\\cdots", "∗": "*", "′": "'", "″": "''", "°": "^{\\circ}",
  "⟨": "\\langle", "⟩": "\\rangle", "‖": "\\|",
};

export function escapeTexText(text) {
  return String(text || "").replace(/[\\{}$%&#_^~]/g, (ch) => `\\${ch}`);
}

function compact(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function texIdentifier(value) {
  const text = compact(value);
  if (!text) return "";
  if (GREEK[text]) return GREEK[text];
  if (/^[A-Za-z]$/.test(text)) return text;
  if (/^[A-Za-z]{2,}$/.test(text)) {
    const name = text.toLowerCase();
    if (FUNCTIONS.has(name)) return `\\${name}`;
    return `\\operatorname{${escapeTexText(text)}}`;
  }
  return escapeTexText(text);
}

function texOperator(value) {
  const text = compact(value);
  if (!text) return "";
  return OPERATORS[text] ?? escapeTexText(text);
}

function texChildren(node, separator = " ") {
  const out = [];
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      const text = compact(child.textContent);
      if (text) out.push(escapeTexText(text));
    } else if (child.nodeType === 1) {
      const tex = texNode(child);
      if (tex) out.push(tex);
    }
  }
  return out.join(separator);
}

function firstElement(node) {
  return Array.from(node.children || []).find((child) => child.localName !== "annotation" && child.localName !== "annotation-xml") || null;
}

function texNode(node) {
  if (!node) return "";
  if (node.nodeType === 3) return escapeTexText(compact(node.textContent));
  if (node.nodeType !== 1) return "";
  const tag = (node.localName || "").toLowerCase();
  const children = Array.from(node.children || []);

  switch (tag) {
    case "math":
    case "mrow":
    case "mstyle":
    case "mpadded":
    case "mphantom":
    case "maction":
      return tag === "mphantom" ? `\\phantom{${texChildren(node)}}` : texChildren(node);
    case "semantics":
      return firstElement(node) ? texNode(firstElement(node)) : "";
    case "annotation":
    case "annotation-xml":
      return "";
    case "mi":
      return texIdentifier(node.textContent);
    case "mn":
      return compact(node.textContent).replace(/\s+/g, "");
    case "mo":
      return texOperator(node.textContent);
    case "mtext":
    case "ms": {
      const text = compact(node.textContent);
      return text ? `\\text{${escapeTexText(text)}}` : "";
    }
    case "mspace":
      return "\\,";
    case "msup":
      return children[1] ? `{${texNode(children[0])}}^{${texNode(children[1])}}` : texChildren(node);
    case "msub":
      return children[1] ? `{${texNode(children[0])}}_{${texNode(children[1])}}` : texChildren(node);
    case "msubsup":
      return children[2]
        ? `{${texNode(children[0])}}_{${texNode(children[1])}}^{${texNode(children[2])}}`
        : texChildren(node);
    case "mfrac":
      return children[1] ? `\\frac{${texNode(children[0])}}{${texNode(children[1])}}` : texChildren(node);
    case "msqrt":
      return `\\sqrt{${texChildren(node)}}`;
    case "mroot":
      return children[1] ? `\\sqrt[${texNode(children[1])}]{${texNode(children[0])}}` : texChildren(node);
    case "mover": {
      if (!children[1]) return texChildren(node);
      const accent = compact(children[1].textContent);
      const base = texNode(children[0]);
      const accentTex = {
        "^": "\\hat", "‾": "\\overline", "¯": "\\overline", "→": "\\vec",
        "˙": "\\dot", "¨": "\\ddot", "~": "\\tilde", "˜": "\\tilde",
      }[accent];
      return accentTex ? `${accentTex}{${base}}` : `\\overset{${texNode(children[1])}}{${base}}`;
    }
    case "munder":
      return children[1] ? `\\underset{${texNode(children[1])}}{${texNode(children[0])}}` : texChildren(node);
    case "munderover":
      return children[2]
        ? `\\underset{${texNode(children[1])}}{\\overset{${texNode(children[2])}}{${texNode(children[0])}}}`
        : texChildren(node);
    case "mtable": {
      const rows = children.filter((child) => child.localName === "mtr").map((row) => {
        const cells = Array.from(row.children)
          .filter((cell) => cell.localName === "mtd")
          .map((cell) => texChildren(cell));
        return cells.join(" & ");
      });
      return `\\begin{matrix}${rows.join(" \\\\ ")}\\end{matrix}`;
    }
    case "mtr":
    case "mtd":
      return texChildren(node);
    case "mfenced": {
      const open = node.getAttribute("open") || "(";
      const close = node.getAttribute("close") || ")";
      const body = texChildren(node, node.getAttribute("separators") || ", ");
      return `\\left${open === "{" ? "\\{" : open === "}" ? "\\}" : open}${body}\\right${close === "{" ? "\\{" : close === "}" ? "\\}" : close}`;
    }
    case "menclose": {
      const notation = (node.getAttribute("notation") || "").toLowerCase();
      if (notation.includes("box")) return `\\boxed{${texChildren(node)}}`;
      if (notation.includes("top")) return `\\overline{${texChildren(node)}}`;
      return texChildren(node);
    }
    case "merror": {
      const text = compact(node.textContent);
      return text ? `\\text{${escapeTexText(text)}}` : "";
    }
    case "mglyph":
      return escapeTexText(node.getAttribute("alt") || "");
    default:
      return texChildren(node);
  }
}

function displayOf(node, math) {
  return !!node.closest(".katex-display, .math-block, [display=\"true\"]") ||
    math?.getAttribute("display") === "block" ||
    math?.getAttribute("mode") === "display";
}

export function texFromMathHtml(html) {
  if (!html || !/(?:application\/x-tex|application\/x-latex|math\/tex|data-tex|data-latex|<math\b|\bmjx-container\b|\bkatex\b|\\displaystyle|\\begin\{|\bmwe-math|\bdata-math)/i.test(html)) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  const found = [];
  const seen = new Set();
  const add = (tex, display) => {
    tex = String(tex || "").trim();
    if (!tex) return;
    const key = `${display ? "block" : "inline"}\u0000${tex}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ tex, display });
  };

  /* Our own previews add data-tex, so copying them always round-trips the
     exact source even when the browser drops KaTeX's hidden MathML. */
  for (const node of doc.querySelectorAll("[data-tex], [data-latex]")) {
    const tex = node.getAttribute("data-tex") || node.getAttribute("data-latex");
    add(tex, displayOf(node, node.closest("math")));
  }

  /* MathJax 2 keeps the source in a <script type="math/tex"> beside the output. */
  for (const node of doc.querySelectorAll('script[type^="math/tex"]')) {
    add(node.textContent, /mode=display/i.test(node.getAttribute("type") || ""));
  }

  /* Wikipedia and many wikis render equations as images whose alt text is
     the source: {\displaystyle E=mc^{2}}. */
  for (const img of doc.querySelectorAll("img[alt]")) {
    const alt = (img.getAttribute("alt") || "").trim();
    const m = alt.match(/^\{\\(display|text)style\s+([\s\S]*)\}$/);
    if (m) add(m[2], !!img.closest(".mwe-math-element-block, .mwe-math-fallback-image-display"));
    else if (img.matches(".tex, .latex, .math, [class*='math-fallback']") && /[\\^_=]/.test(alt)) add(alt, false);
  }

  for (const node of doc.querySelectorAll('annotation[encoding="application/x-tex"], annotation[encoding="application/x-latex"]')) {
    add(node.textContent, displayOf(node, node.closest("math")));
  }

  if (!found.length) {
    for (const math of doc.querySelectorAll("math[alttext]")) {
      add(math.getAttribute("alttext"), math.getAttribute("display") === "block");
    }
  }

  if (!found.length) {
    for (const math of doc.querySelectorAll("math")) {
      const tex = texNode(math).trim();
      if (tex) add(tex, math.getAttribute("display") === "block");
    }
  }

  /* Last resort for KaTeX output that was rendered without MathML. The
     structure is gone, but the visible glyphs still make a readable paste. */
  if (!found.length) {
    for (const katex of doc.querySelectorAll(".katex")) {
      const text = compact(katex.querySelector(".katex-html")?.textContent || katex.textContent);
      if (!text) continue;
      /* If the source annotation was stripped, recover subscripts from the
         visible symbols before falling back to plain text. */
      add(plainMathToTex(text) || `\\text{${escapeTexText(text)}}`, displayOf(katex, null));
    }
  }

  if (!found.length) return "";
  return found
    .map((item) => (item.display ? `$$${item.tex}$$` : `$${item.tex}$`))
    .join(found.every((item) => !item.display) ? " " : "\n\n");
}

/* --- mixed prose and maths ---------------------------------- */

/* One rendered equation, however the page marked it up. The walk replaces
   the whole container with its TeX because KaTeX writes the same maths
   several times: hidden MathML, visible glyphs, and an annotation. */
const MATH_CONTAINERS = [
  ".katex", ".katex-display", "mjx-container", ".mwe-math-element",
  "math", "[data-tex]", "[data-latex]", "img.tex", "img.latex", ".MathJax",
].join(",");

function isMathContainer(node) {
  if (node.nodeType !== 1) return false;
  if (node.matches?.(MATH_CONTAINERS)) return true;
  return node.localName === "script" && /^math\/tex/i.test(node.getAttribute("type") || "");
}

function texForMathNode(node) {
  if (!node) return null;
  if (node.localName === "script") {
    const tex = String(node.textContent || "").trim();
    return tex ? { tex, display: /mode=display/i.test(node.getAttribute("type") || "") } : null;
  }

  /* MathJax 2 keeps the rendered glyphs in a span beside the source script.
     The script is emitted on its own, so the duplicate span is dropped. */
  if (node.matches?.(".MathJax") && node.localName !== "mjx-container") {
    const siblings = [node.previousElementSibling, node.nextElementSibling];
    if (siblings.some((sib) => sib?.localName === "script" && /^math\/tex/i.test(sib.getAttribute("type") || ""))) return null;
  }

  const math = node.localName === "math" ? node : node.querySelector?.("math") || null;
  const display = displayOf(node, math) || !!node.matches?.(".mwe-math-element-block");

  /* Our own previews tag the outer .katex span; KaTeX pages put the source
     in the MathML annotation instead. */
  const tagged = node.getAttribute?.("data-tex") || node.getAttribute?.("data-latex")
    ? node
    : node.querySelector?.("[data-tex], [data-latex]");
  const taggedTex = tagged?.getAttribute?.("data-tex") || tagged?.getAttribute?.("data-latex");
  if (taggedTex) return { tex: taggedTex.trim(), display };

  let tex = "";
  const annotation = node.querySelector?.('annotation[encoding="application/x-tex"], annotation[encoding="application/x-latex"]');
  if (annotation) tex = annotation.textContent;
  if (!tex && math) tex = math.getAttribute("alttext") || "";
  if (!tex && node.localName === "img") {
    const alt = (node.getAttribute("alt") || "").trim();
    const styled = alt.match(/^\{\\(?:display|text)style\s+([\s\S]*)\}$/);
    tex = styled ? styled[1] : alt;
  }
  if (!tex && math) tex = texNode(math);
  if (!tex) {
    const visible = node.querySelector?.(".katex-html")?.textContent || node.textContent || "";
    const text = compact(visible);
    if (text) tex = plainMathToTex(text) || `\\text{${escapeTexText(text)}}`;
  }
  tex = String(tex || "").trim();
  return tex ? { tex, display } : null;
}

const BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "dd", "div", "dl", "dt", "figcaption",
  "figure", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li",
  "main", "nav", "ol", "p", "section", "table", "tbody", "td", "tfoot", "th",
  "thead", "tr", "ul",
]);

/* A paste from a chat answer or a rendered preview carries the prose *and*
   the equations in its text/html. Rebuilding the whole thing as Markdown is
   what keeps the explanation around the maths, instead of returning the
   equations alone. */
function markdownFromMathHtml(html) {
  if (!html) return "";
  let doc;
  try {
    doc = new DOMParser().parseFromString(html, "text/html");
  } catch {
    return "";
  }
  const body = doc.body || doc.documentElement;
  if (!body) return "";

  let out = "";
  let maths = 0;

  const append = (text) => {
    if (!text) return;
    let value = text.replace(/[ \t]+/g, " ");
    if (!out || out.endsWith(" ") || out.endsWith("\n")) value = value.replace(/^ +/, "");
    out += value;
  };

  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        append(child.nodeValue.replace(/\s+/g, " "));
        continue;
      }
      if (child.nodeType !== 1) continue;
      const tag = (child.localName || "").toLowerCase();
      if (tag === "style" || tag === "noscript" || tag === "template") continue;

      if (isMathContainer(child)) {
        const math = texForMathNode(child);
        if (!math) continue;
        maths += 1;
        append(math.display ? `\n\n$$${math.tex}$$\n\n` : `$${math.tex}$`);
        continue;
      }

      if (tag === "br") {
        append("\n");
        continue;
      }
      if (tag === "img") continue;
      if (tag === "pre") {
        const text = String(child.textContent || "").replace(/\r\n?/g, "\n").replace(/\s+$/, "");
        if (text.trim()) append(`\n\n\`\`\`\n${text}\n\`\`\`\n\n`);
        continue;
      }
      if (tag === "code" || tag === "kbd" || tag === "samp") {
        const text = String(child.textContent || "").replace(/\s+/g, " ");
        append(text.trim() && !text.includes("`") ? `\`${text}\`` : text);
        continue;
      }

      const block = BLOCK_TAGS.has(tag);
      if (block && out && !out.endsWith("\n")) append("\n");
      if (tag === "li") append("- ");

      if (tag === "strong" || tag === "b") {
        append("**");
        walk(child);
        append("**");
      } else if (tag === "em" || tag === "i") {
        append("*");
        walk(child);
        append("*");
      } else if (tag === "a") {
        const start = out.length;
        walk(child);
        const href = (child.getAttribute("href") || "").trim();
        const label = out.slice(start).trim();
        if (/^https?:/i.test(href) && label && !label.includes("\n")) {
          out = `${out.slice(0, start)}[${label}](${href})`;
        }
      } else {
        walk(child);
      }

      if (block && out && !out.endsWith("\n")) append("\n");
    }
  };

  walk(body);
  if (!maths) return "";

  const markdown = out
    .replace(/[ \t]+\n/g, "\n")
    .replace(/ {2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  /* Equations alone (or a label or two) belong on the equation paths below;
     only a genuine explanation around the maths needs the rebuild. */
  const prose = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$[^$\n]*\$/g, " ")
    .replace(/\]\([^)]*\)/g, " ");
  const words = prose.match(/[A-Za-z\u00c0-\u024f]{2,}/g) || [];
  return words.length && markdown ? markdown : "";
}

export function hasMathDelimiters(text) {
  return /(?:^|[^\\])\$|\\\(|\\\[/.test(String(text || ""));
}

/* A whole clipboard string may be one equation with its delimiters still on
   it, especially when copied from a chat answer or a markdown editor. */
function wholeMath(text) {
  const value = String(text || "").trim();
  let match = value.match(/^\$\$([\s\S]*?)\$\$$/);
  if (match && !match[1].includes("$$")) {
    const tex = match[1].trim();
    if (tex) return { tex, display: true };
  }
  match = value.match(/^\\\[([\s\S]*?)\\\]$/);
  if (match) {
    const tex = match[1].trim();
    if (tex) return { tex, display: true };
  }
  match = value.match(/^\$([^$\n]+?)\$$/);
  if (match) {
    const tex = match[1].trim();
    if (tex) return { tex, display: false };
  }
  match = value.match(/^\\\(([\s\S]*?)\\\)$/);
  if (match) {
    const tex = match[1].trim();
    if (tex) return { tex, display: false };
  }
  return null;
}

function looksLikeLatex(text) {
  if (!text || text.length > 600) return false;
  if (/\\[a-zA-Z]+/.test(text)) return true;
  return /[\^_]/.test(text) && /[=<>+\-]/.test(text);
}

const STOPWORDS = new Set([
  "a", "an", "and", "any", "are", "as", "at", "be", "both", "but", "by",
  "can", "could", "do", "does", "each", "etc", "for", "from", "has", "have",
  "he", "her", "here", "his", "how", "if", "in", "into", "is", "it", "its",
  "just", "let", "may", "might", "more", "most", "must", "no", "not", "of",
  "on", "only", "or", "other", "our", "out", "per", "same", "she", "should",
  "so", "some", "such", "than", "that", "the", "their", "them", "then", "there",
  "these", "they", "this", "those", "through", "to", "too", "under", "up", "us",
  "very", "via", "was", "we", "were", "what", "when", "where", "which", "while",
  "who", "why", "will", "with", "without", "would", "yes", "you", "your",
]);

/* Words that start a sentence rather than name a variable. "At" is omitted
   because it is a common symbol pair in equations copied from papers. */
const SENTENCE_WORDS = new Set([
  "if", "then", "let", "when", "where", "suppose", "assume", "given", "since",
  "because", "but", "and", "or", "the", "this", "that", "these", "those", "we",
  "you", "note",
]);

/* Plain text from a PDF has no MathML and often no delimiters. Keep this
   deliberately conservative: a line with a relation and only short symbol
   tokens is an equation, while prose that happens to contain "=" is not. */
function looksLikePlainMath(text) {
  const value = compact(text).replace(/[.。]$/, "");
  if (!value || value.length > 300 || /[\r\n]/.test(value)) return false;
  if (!/[=<>≤≥≠≈≡]/.test(value)) {
    /* No relation sign: still math when it is short and carries symbols that
       prose never has (Greek letters, sums, roots, super/subscripts). */
    if (value.length > 80 || !/[α-ωΑ-Ω∑∏∫√∂∇∞±×÷⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ₀₁₂₃₄₅₆₇₈₉ᵢⱼ]/.test(value)) return false;
    const loose = value.match(/[A-Za-z]{2,}/g) || [];
    return !loose.some((w) => STOPWORDS.has(w.toLowerCase()) || SENTENCE_WORDS.has(w.toLowerCase()) || (w.length > 3 && !FUNCTIONS.has(w.toLowerCase())));
  }

  const words = value.match(/[A-Za-z]{2,}/g) || [];
  if (words.some((word) => word === word.toLowerCase() && STOPWORDS.has(word))) return false;
  if (words.some((word) => SENTENCE_WORDS.has(word.toLowerCase()))) return false;
  const longWords = value.match(/[A-Za-z]{4,}/g) || [];
  if (longWords.some((word) => !FUNCTIONS.has(word.toLowerCase()))) return false;

  if (/[−–—×÷±∓≤≥≠≈≡∼∝→←↔⇒⇐⇔∈∉⊂⊃⊆⊇∪∩∞∑∏∫∂∇√…⋯∗^_+\-*/=<>]/.test(value)) return true;
  return words.every((word) => word.length <= 3) && /(?:^|[^A-Za-z])[A-Za-z](?:[^A-Za-z]|$)/.test(value);
}

const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼ⁿⁱ";
const SUPER_TO = "0123456789+-=ni";
const SUB = "₀₁₂₃₄₅₆₇₈₉₊₋₌ₐₑₒₓₙᵢⱼₜ";
const SUB_TO = "0123456789+-=aeoxnijt";

/* x² -> x^{2}, aᵢ -> a_{i}. Runs before NFKC, which would flatten them. */
function scriptsToTex(text) {
  const run = (set, to, mark) => (value) =>
    value.replace(new RegExp(`[${set}]+`, "g"), (chunk) =>
      `${mark}{${[...chunk].map((ch) => to[set.indexOf(ch)]).join("")}}`);
  return run(SUB, SUB_TO, "_")(run(SUPER, SUPER_TO, "^")(String(text || "")));
}

function normalizePlainMath(text) {
  let value = scriptsToTex(text).normalize("NFKC");
  value = value.replace(/[\u00a0\u200b-\u200d\u2060\ufeff]/g, " ");
  value = value.replace(/[−–—]/g, "-");
  for (const [char, tex] of Object.entries(OPERATORS)) {
    if (char === "−" || !value.includes(char)) continue;
    value = value.split(char).join(` ${tex} `);
  }
  for (const [char, tex] of Object.entries(GREEK)) {
    if (value.includes(char)) value = value.split(char).join(` ${tex} `);
  }
  return compact(value);
}

/* Turn PDF-style linear text such as "St = St-1At + Bt" into
   "S_{t} = S_{t-1} A_{t} + B_{t}". This is a best effort: PDF copying has
   already thrown away the original font/subscript information. */
function plainMathToTex(text) {
  const source = String(text || "").trim();
  if (!looksLikePlainMath(source) && !looksLikePlainMath(normalizePlainMath(source))) return "";
  let value = normalizePlainMath(source).replace(/[.。]$/, "");

  const stashed = [];
  const stash = (tex) => `\u0000${stashed.push(tex) - 1}\u0000`;

  value = value.replace(/\b(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|exp|lim|max|min|sup|inf|det|dim|gcd|ker|deg|arg|hom)\b/g,
    (name) => stash(`\\${name}`));
  value = value.replace(/\b([A-Z])([a-z]+)-(\d+)(?![0-9])/g,
    (_, base, sub, index) => stash(`${base}_{${sub}-${index}}`));
  value = value.replace(/\b([A-Z])([a-z]+)\b/g,
    (_, base, sub) => stash(`${base}_{${sub}}`));
  value = value.replace(/\b([A-Za-z])(\d+)\b/g, (_, base, index) => stash(`${base}^{${index}}`));
  value = value.replace(/\s*([=+\-*/<>])\s*/g, " $1 ");
  value = compact(value).replace(/\u0000(\d+)\u0000/g, (_, index) => stashed[Number(index)]);
  value = value.replace(/\}(?=[A-Za-z\\])/g, "} ");
  value = value.replace(/\s*\\(times|cdot|div|pm|mp|le|ge|ne|approx|equiv|sim|propto|to|leftarrow|rightarrow|leftrightarrow|Rightarrow|Leftarrow|Leftrightarrow|in|notin|subset|supset|subseteq|supseteq|cup|cap|infty|sum|prod|int|partial|nabla|dots|cdots|circ)\s*/g, " \\$1 ");
  return compact(value);
}

function cleanClipboardText(text) {
  let value = String(text || "")
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/\u00a0/g, " ")
    .trim();
  /* Chat answers and code editors sometimes copy the equation inside a
     fenced block or a pair of backticks. */
  const fence = value.match(/^```(?:latex|tex|math)?[ \t]*\r?\n([\s\S]*?)\r?\n?```$/i);
  if (fence) value = fence[1].trim();
  const inline = value.match(/^`([^`\n]+)`$/);
  if (inline) value = inline[1].trim();
  return value;
}

export function mathFromClipboard(data) {
  const plain = cleanClipboardText(data?.getData("text/plain") || "");
  if (!plain) return "";

  /* Prose pasted around equations keeps its words: the clipboard HTML is
     rebuilt as Markdown with $…$ maths. Equation-only copies fall through
     to the extraction below. */
  const rich = markdownFromMathHtml(data?.getData("text/html") || "");
  if (rich) return rich;

  if (plain.length > 600) return "";

  /* \begin{equation} … \end{equation} (and align, matrix…) pasted bare. */
  if (/^\\begin\{[a-z*]+\}[\s\S]*\\end\{[a-z*]+\}$/i.test(plain)) {
    /* KaTeX has no equation environment; the $$ block already is one. */
    const body = plain.replace(/^\\begin\{equation\*?\}\s*|\s*\\end\{equation\*?\}$/g, "")
      .replace(/^\\begin\{align\*?\}/, "\\begin{aligned}").replace(/\\end\{align\*?\}$/, "\\end{aligned}");
    return `$$${body}$$`;
  }

  const delimited = wholeMath(plain);
  if (delimited) return `${delimited.display ? "$$" : "$"}${delimited.tex}${delimited.display ? "$$" : "$"}`;

  const fromHtml = texFromMathHtml(data?.getData("text/html") || "");
  if (fromHtml) return fromHtml;

  /* Do not reinterpret ordinary clipboard text that merely contains a dollar
     sign (prices, shell snippets, mixed prose). Whole equations were handled
     above. */
  if (plain.includes("$")) return "";

  if (looksLikeLatex(plain)) return plain.includes("\n") ? `$$${plain}$$` : `$${plain}$`;
  const plainTex = plainMathToTex(plain);
  if (plainTex) return `$$${plainTex}$$`;
  return "";
}
