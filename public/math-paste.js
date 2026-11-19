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
  if (!html || !/(?:application\/x-tex|application\/x-latex|data-tex|data-latex|<math\b|\bmjx-container\b|\bkatex\b)/i.test(html)) return "";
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
      if (text) add(`\\text{${escapeTexText(text)}}`, displayOf(katex, null));
    }
  }

  if (!found.length) return "";
  return found
    .map((item) => (item.display ? `$$${item.tex}$$` : `$${item.tex}$`))
    .join(found.every((item) => !item.display) ? " " : "\n\n");
}

export function hasMathDelimiters(text) {
  return /(?:^|[^\\])\$|\\\(|\\\[/.test(String(text || ""));
}

function looksLikeLatex(text) {
  if (!text || text.length > 300) return false;
  if (/\\[a-zA-Z]+/.test(text)) return true;
  return /[\^_]/.test(text) && /[=<>+\-]/.test(text);
}

export function mathFromClipboard(data) {
  const plain = (data?.getData("text/plain") || "").trim();
  if (hasMathDelimiters(plain) || plain.length > 600) return "";
  const fromHtml = texFromMathHtml(data?.getData("text/html") || "");
  if (fromHtml) return fromHtml;
  if (looksLikeLatex(plain)) return plain.includes("\n") ? `$$${plain}$$` : `$${plain}$`;
  return "";
}
