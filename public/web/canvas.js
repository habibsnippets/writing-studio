/* ============================================================
   Diagram canvas for the writing studio.

   A deliberately small, dependency-free drawing surface in the
   spirit of Excalidraw: basic geometry, text, selection, resize,
   styling, undo, pan/zoom, and a screenshot-style export that
   saves a PNG into the post's asset folder.

   The scene is saved in the browser per note, so a drawing is
   still there after a reload and can be changed again. The PNG
   is the artifact that goes into the article.
   ============================================================ */

import { STICKERS, STICKER_CATEGORIES, stickerDataUrl } from "../stickers.js";
import { mathFromClipboard } from "../math-paste.js?v=20261127";
import { currentTheme, normalizeThemeOrigin, paintForTheme, themedColor, themedStroke } from "../theme-colors.js";
import { kvGet, kvSet, kvRemove, putImageBlob, getImageBlob } from "./store.js";

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 4;
/* One full dotted-dash cycle. Kept slow enough to read as flow direction
   rather than as a loading spinner. */
const FLOW_PERIOD = 1200;
const GRID = 24;
const HANDLE = 8;
/* Eraser brush radius in screen pixels; scaled by zoom when hit-testing. */
const ERASE_RADIUS = 10;
/* The laser pointer trail cools off and disappears over this many ms. */
const LASER_LIFETIME = 1600;
/* Minimum screen distance between recorded trail points. */
const LASER_MIN_STEP = 1.5;
const STORE_PREFIX = "writing-studio:canvas:";
const TOOLS_COLLAPSE_KEY = "writing-studio:draw-tools:collapsed";
const STYLE_PANEL_KEY = "writing-studio:draw-tools:panel";
const STICKER_PREFS_KEY = "writing-studio:stickers";
const IMAGE_DB_PREFIX = "idb:";
const STICKER_DRAG_TYPE = "application/x-writing-studio-sticker";

/* The vendored build/ files are the PDF.js "legacy" build: same version with polyfills. The modern build needs
   features such as Math.sumPrecise that older browsers lack; without
   them a PDF's embedded fonts fail to load and other fonts are used. */
const PDF_JS_ROOT = "/web/vendor/pdfjs/";
const PDF_MAX_PAGES = 20;
/* Papers over this size are fetched in pieces and imported at reduced quality. */
const PDF_SMALL_BYTES = 4 * 1024 * 1024;
const PDF_COMPRESSED_SCALE = 0.6;
const PDF_COMPRESSED_QUALITY = 0.72;
/* PDF pages are shown at up to 660 CSS px wide. Render them at 2x that
   width so the page stays crisp on Retina screens and in 2x exports without
   rasterising and PNG-encoding tens of megapixels per page, which used to
   freeze the tab when a document had more than a few pages. */
const PDF_DISPLAY_WIDTH = 660;
const PDF_RENDER_WIDTH = PDF_DISPLAY_WIDTH * 2;
const PDF_RENDER_MAX_EDGE = 2600;
const HIGHLIGHT_COLOR = "#ffe066";
const BINDABLE_TYPES = ["rect", "diamond", "ellipse", "image"];
/* Tools that draw closed shapes. With one of these active the rim of an
   existing shape previews a selection, and pressing that rim edits the shape
   instead of drawing on top of it. The interior stays a drawing surface. */
const SHAPE_TOOLS = new Set(["rect", "diamond", "ellipse"]);
/* How far from a shape outline the shape tools grab it, in screen pixels. */
const SHAPE_GRAB = 7;
/* Connection points are the four corners and the four edge midpoints,
   the same idea as Excalidraw's shape anchors. */
const BIND_ANCHORS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const ANCHOR_SNAP = 18;
const CORNER_ROUND_RATIO = 0.25;
const MAX_CORNER_RADIUS = 32;
/* Curved edges bow out from their straight chord. The bulge is derived
   from the two endpoints, so a curve needs no extra stored state. */
const CURVE_BOW = 0.22;
/* Connectors can be drawn three ways, like Excalidraw's line types:
   sharp keeps the points as they were drawn, curved smooths through
   them, and elbow turns every diagonal step into right angles — the
   routing system-design flowcharts are drawn with. */
const PATH_STYLES = ["sharp", "curved", "elbow"];
const ARROWHEADS = ["none", "arrow", "triangle", "bar", "dot"];
/* How far an elbowed connector leaves a shape before it turns, and how
   round the right-angle corners are. */
const ELBOW_STUB = 22;
const ELBOW_CORNER = 10;
/* Elements whose stroke can carry a dash pattern and therefore flow. */
const FLOW_TYPES = new Set(["line", "arrow", "rect", "diamond", "ellipse", "pen"]);
const FLOW_STROKES = new Set(["dashed", "dotted"]);

const STROKE_COLORS = [
  "#1e1e1e", "#f3f3f6", "#5c5f66", "#e03131", "#2f9e44", "#1971c2",
  "#f08c00", "#6741d9", "#0c8599", "#c2255c",
];
const FILL_COLORS = [
  "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99",
  "#d0bfff", "#ffd8a8", "#ced4da", "#f8f9fa",
];

const FONTS = {
  sans: '"Satoshi", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',
  serif: 'Georgia, "Times New Roman", serif',
  hand: '"Virgil", "Comic Sans MS", "Segoe Print", cursive',
};

const TOOL_KEYS = {
  v: "select", h: "hand",
  r: "rect", d: "diamond", o: "ellipse",
  l: "line", a: "arrow", p: "pen", t: "text",
  e: "eraser", k: "laser",
  x: "ai",
  q: "quote",
};

/* Which style groups each element type (and the tool that draws it) can
   edit. The style panel only shows the groups that apply, so picking the
   pen does not offer fill options it cannot use. */
const STYLE_GROUPS = {
  rect: ["stroke", "fill", "filltype", "width", "line", "flow", "edges", "sketch", "opacity"],
  diamond: ["stroke", "fill", "filltype", "width", "line", "flow", "edges", "sketch", "opacity"],
  ellipse: ["stroke", "fill", "filltype", "width", "line", "flow", "edges", "sketch", "opacity"],
  line: ["stroke", "width", "line", "flow", "path", "start", "end", "opacity"],
  arrow: ["stroke", "width", "line", "flow", "path", "start", "end", "opacity"],
  pen: ["stroke", "width", "line", "flow", "opacity"],
  highlight: ["stroke", "width", "opacity"],
  text: ["stroke", "font", "opacity"],
  image: ["opacity"],
};

const STYLE_LABELS = {
  rect: "Rectangle", diamond: "Diamond", ellipse: "Ellipse",
  line: "Line", arrow: "Arrow", pen: "Pen", highlight: "Highlighter",
  text: "Text", image: "Image",
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const uid = () => `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const isNum = (n) => typeof n === "number" && Number.isFinite(n);

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* Deterministic pseudo-random. Each element carries a seed, so a
   sketchy shape does not shimmer every time it is redrawn. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const measureCanvas = document.createElement("canvas");
const measureCtx = measureCanvas.getContext("2d");

/* Use this for every canvas whose pixels are read back (imported PDF pages,
   exports, resized images). willReadFrequently keeps the bitmap in ordinary
   memory instead of on the GPU. Some GPU paths, such as Chrome with Vulkan
   turned on, lose a fill that covers the whole canvas before the pixels are
   read, which turned white pages and paper backgrounds black. */
function readbackContext(canvas, opts = {}) {
  return canvas.getContext("2d", { ...opts, willReadFrequently: true });
}

const fontFor = (el) => FONTS[el.fontFamily] || FONTS.sans;
const fontSpec = (el) => `${el.fontSize}px ${fontFor(el)}`;
const lineHeight = (el) => el.fontSize * 1.25;

function wrapText(text, width, el) {
  measureCtx.font = fontSpec(el);
  const paragraphs = String(text ?? "").split("\n");
  /* Text has no fixed box: it grows with its content and only breaks
     where the writer pressed Enter. */
  if (!el.wrap) return paragraphs;
  const max = Math.max(16, width);
  const out = [];

  for (const paragraph of paragraphs) {
    if (!paragraph) { out.push(""); continue; }
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (!line || measureCtx.measureText(next).width <= max) {
        line = next;
      } else {
        out.push(line);
        line = word;
      }
      /* A single long token (URL, identifier) still has to wrap. */
      while (line && measureCtx.measureText(line).width > max) {
        let cut = line.length - 1;
        while (cut > 1 && measureCtx.measureText(line.slice(0, cut)).width > max) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    out.push(line);
  }
  return out.length ? out : [""];
}

function textMetrics(el) {
  const lines = wrapText(el.text || "", el.w, el);
  measureCtx.font = fontSpec(el);
  let width = 0;
  for (const line of lines) width = Math.max(width, measureCtx.measureText(line).width);
  return { lines, width, height: Math.max(1, lines.length) * lineHeight(el) };
}

/* Auto-width, auto-height: the glyphs decide the size of the element,
   not a predefined rectangle. */
function refreshTextSize(el) {
  /* Rich text (pasted "Copy for draw" output) is sized by its rendered
     bitmap, not by measuring plain glyphs. */
  if (el.rich) return;
  const m = textMetrics(el);
  el.w = el.wrap ? Math.max(m.width, 16) : Math.max(m.width, el.fontSize * 0.55);
  el.h = m.height;
}

/* --- geometry ---------------------------------------------- */

function boundsOf(el) {
  if (el.type === "line" || el.type === "arrow" || el.type === "pen" || el.type === "highlight") {
    const pts = el.points || [];
    if (!pts.length) return { x: el.x, y: el.y, w: el.w, h: el.h };
    /* Curved and elbowed connectors bow or bend away from their stored
       anchor points, so the visible route is what has a bounding box. */
    const drawn = el.type === "line" || el.type === "arrow"
      ? visualPoints(el)
      : absPoints(el);
    const xs = drawn.map((p) => p.x);
    const ys = drawn.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  return { x: el.x, y: el.y, w: el.w, h: el.h };
}

function absPoints(el) {
  return (el.points || []).map((p) => ({ x: el.x + p.x, y: el.y + p.y }));
}

function curveControlPoint(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    x: (a.x + b.x) / 2 - dy * CURVE_BOW,
    y: (a.y + b.y) / 2 + dx * CURVE_BOW,
  };
}

function quadraticPoints(a, control, b, count = 18) {
  const out = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const mt = 1 - t;
    out.push({
      x: mt * mt * a.x + 2 * mt * t * control.x + t * t * b.x,
      y: mt * mt * a.y + 2 * mt * t * control.y + t * t * b.y,
    });
  }
  return out;
}

function pathStyleOf(item) {
  if (item && PATH_STYLES.includes(item.pathStyle)) return item.pathStyle;
  return item?.curve ? "curved" : "sharp";
}

/* Dashed and dotted strokes flow unless the writer explicitly turned Flow
   off. Missing `flow` is the default, so older drawings animate too. */
function isFlowAnimated(item) {
  return !!item
    && FLOW_TYPES.has(item.type)
    && FLOW_STROKES.has(item.strokeStyle)
    && item.flow !== false;
}

function flowDashPeriod(item) {
  const sw = Math.max(1, item.strokeWidth);
  return item.strokeStyle === "dashed"
    ? sw * 7 + 7
    : 0.5 + sw * 2.4 + 3;
}

/* Which end marks a connector carries. Stored per element; old scenes
   fall back to the plain arrowhead the type used to imply. */
function arrowheadOf(item, side) {
  const stored = side === "start" ? item?.startArrowhead : item?.endArrowhead;
  if (ARROWHEADS.includes(stored)) return stored;
  if (side === "start") return "none";
  return item?.type === "arrow" ? "arrow" : "none";
}

/* An anchor name says which way a connector should leave its shape:
   a side anchor has one obvious normal, a corner has two choices, and
   the one pointing towards the other end wins. */
const ANCHOR_SIDES = {
  n: ["n"], s: ["s"], e: ["e"], w: ["w"],
  nw: ["n", "w"], ne: ["n", "e"], se: ["s", "e"], sw: ["s", "w"],
};

function outwardSide(anchor, from, toward) {
  const sides = ANCHOR_SIDES[anchor];
  if (!sides) return null;
  if (sides.length === 1) return sides[0];
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  let best = sides[0];
  let bestScore = -Infinity;
  for (const side of sides) {
    const score = side === "e" ? dx : side === "w" ? -dx : side === "s" ? dy : -dy;
    if (score > bestScore) {
      bestScore = score;
      best = side;
    }
  }
  return best;
}

function sideOffset(point, side, distance) {
  if (side === "n") return { x: point.x, y: point.y - distance };
  if (side === "s") return { x: point.x, y: point.y + distance };
  if (side === "e") return { x: point.x + distance, y: point.y };
  if (side === "w") return { x: point.x - distance, y: point.y };
  return { ...point };
}

/* Right-angle route between two points. With known sides the turns are
   placed so the line leaves and enters the shapes straight on; without
   them the longer axis decides where the bend sits. */
function orthoJoin(a, b, aSide, bSide) {
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  const horizontal = (side) => side === "e" || side === "w";
  if (aSide && bSide) {
    if (horizontal(aSide) && horizontal(bSide)) {
      return [{ x: midX, y: a.y }, { x: midX, y: b.y }];
    }
    if (!horizontal(aSide) && !horizontal(bSide)) {
      return [{ x: a.x, y: midY }, { x: b.x, y: midY }];
    }
    return [horizontal(aSide) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }];
  }
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
    return [{ x: midX, y: a.y }, { x: midX, y: b.y }];
  }
  return [{ x: a.x, y: midY }, { x: b.x, y: midY }];
}

function elbowSegment(a, b, aSide, bSide) {
  const out = [{ ...a }];
  const start = aSide ? sideOffset(a, aSide, ELBOW_STUB) : { ...a };
  const end = bSide ? sideOffset(b, bSide, ELBOW_STUB) : { ...b };
  if (aSide) out.push(start);
  out.push(...orthoJoin(start, end, aSide, bSide), end);
  if (bSide) out.push({ ...b });
  return out;
}

/* Drop duplicate points and collinear middles so the handle set on an
   elbowed connector only shows the corners that matter. */
function cleanRoute(points) {
  const out = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 0.5) continue;
    out.push(point);
  }
  if (out.length < 3) return out;
  const result = [out[0]];
  for (let i = 1; i < out.length - 1; i++) {
    const a = result[result.length - 1];
    const b = out[i];
    const c = out[i + 1];
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const straightX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
    const straightY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
    if (Math.abs(cross) < 0.5 && (straightX || straightY)) continue;
    result.push(b);
  }
  result.push(out[out.length - 1]);
  return result;
}

/* An elbowed route is derived, not stored: the element keeps the points
   the writer placed (or the two anchors it is bound to), and the right
   angles are computed from them each time it is drawn. */
function elbowRoute(item, points) {
  const first = points[0];
  const last = points[points.length - 1];
  const startSide = item.startBinding?.anchor
    ? outwardSide(item.startBinding.anchor, first, last)
    : null;
  const endSide = item.endBinding?.anchor
    ? outwardSide(item.endBinding.anchor, last, first)
    : null;
  const route = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segment = elbowSegment(
      a, b,
      i === 0 ? startSide : null,
      i === points.length - 2 ? endSide : null
    );
    if (i) route.push(...segment.slice(1));
    else route.push(...segment);
  }
  return cleanRoute(route);
}

/* Smooth a multi-point connector through the midpoints of its segments,
   the way a hand-drawn curve would pass through its waypoints. */
function smoothPoints(points, steps = 8) {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    const start = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const end = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      out.push({
        x: mt * mt * start.x + 2 * mt * t * b.x + t * t * end.x,
        y: mt * mt * start.y + 2 * mt * t * b.y + t * t * end.y,
      });
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/* What the eye sees: the routed path rather than the anchor points that
   get stored. Used for drawing, hit testing and bounds alike. */
function visualPoints(item) {
  const pts = absPoints(item);
  if (pts.length < 2) return pts;
  const style = pathStyleOf(item);
  if (style === "curved") {
    if (pts.length === 2) {
      return quadraticPoints(pts[0], curveControlPoint(pts[0], pts[1]), pts[1]);
    }
    return smoothPoints(pts);
  }
  if (style === "elbow") return elbowRoute(item, pts);
  return pts;
}

function centerOf(item) {
  const b = boundsOf(item);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/* Where a connector should touch an element, looking from its centre
   towards the other end. Works for rectangles, images, diamonds and
   ellipses; everything else is treated as a rectangle. */
function outlinePoint(item, toward) {
  const b = boundsOf(item);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const rx = Math.max(1, b.w / 2);
  const ry = Math.max(1, b.h / 2);
  let t;
  if (item.type === "ellipse") {
    t = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
  } else if (item.type === "diamond") {
    t = 1 / (Math.abs(dx) / rx + Math.abs(dy) / ry);
  } else {
    t = Math.min(dx ? rx / Math.abs(dx) : Infinity, dy ? ry / Math.abs(dy) : Infinity);
  }
  return { x: cx + dx * t, y: cy + dy * t };
}

/* --- shape corners and connection anchors ------------------- */

function boxVertices(item) {
  const { x, y, w, h } = item;
  if (item.type === "diamond") {
    return [
      { x: x + w / 2, y },
      { x: x + w, y: y + h / 2 },
      { x: x + w / 2, y: y + h },
      { x, y: y + h / 2 },
    ];
  }
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

function cornerRadius(item) {
  if (!item.roundness || (item.type !== "rect" && item.type !== "diamond")) return 0;
  const w = Math.abs(item.w || 0);
  const h = Math.abs(item.h || 0);
  return Math.min(MAX_CORNER_RADIUS, Math.min(w, h) * CORNER_ROUND_RATIO);
}

/* Each corner of a polygon is replaced by a quadratic bend. The returned
   entry/exit points also make it easy to put an anchor on the bend itself. */
function roundedCorners(vertices, radius) {
  const n = vertices.length;
  return vertices.map((point, i) => {
    const prev = vertices[(i - 1 + n) % n];
    const next = vertices[(i + 1) % n];
    const inLen = Math.max(1e-6, Math.hypot(point.x - prev.x, point.y - prev.y));
    const outLen = Math.max(1e-6, Math.hypot(next.x - point.x, next.y - point.y));
    const r = Math.max(0, Math.min(radius, inLen / 2, outLen / 2));
    if (r < 0.01) {
      return { point, entry: { ...point }, exit: { ...point }, r: 0 };
    }
    return {
      point,
      entry: {
        x: point.x + ((prev.x - point.x) / inLen) * r,
        y: point.y + ((prev.y - point.y) / inLen) * r,
      },
      exit: {
        x: point.x + ((next.x - point.x) / outLen) * r,
        y: point.y + ((next.y - point.y) / outLen) * r,
      },
      r,
    };
  });
}

function traceRoundedPolygon(g, vertices, radius) {
  g.beginPath();
  if (radius < 0.01) {
    g.moveTo(vertices[0].x, vertices[0].y);
    for (let i = 1; i < vertices.length; i++) g.lineTo(vertices[i].x, vertices[i].y);
    g.closePath();
    return;
  }
  const corners = roundedCorners(vertices, radius);
  g.moveTo(corners[0].entry.x, corners[0].entry.y);
  for (let i = 0; i < corners.length; i++) {
    if (i > 0) g.lineTo(corners[i].entry.x, corners[i].entry.y);
    g.quadraticCurveTo(
      corners[i].point.x, corners[i].point.y,
      corners[i].exit.x, corners[i].exit.y
    );
  }
  g.closePath();
}

/* Sampled outline used by the sketchy stroke pass, so rounded corners
   stay rounded even when the hand-drawn roughness is active. */
function roundedPolygonPoints(vertices, radius, stepsPerCorner = 6) {
  if (radius < 0.01) return vertices.map((point) => ({ ...point }));
  const corners = roundedCorners(vertices, radius);
  const points = [];
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    points.push({ ...c.entry });
    for (let s = 1; s <= stepsPerCorner; s++) {
      const t = s / stepsPerCorner;
      const mt = 1 - t;
      points.push({
        x: mt * mt * c.entry.x + 2 * mt * t * c.point.x + t * t * c.exit.x,
        y: mt * mt * c.entry.y + 2 * mt * t * c.point.y + t * t * c.exit.y,
      });
    }
  }
  return points;
}

/* Eight fixed connection points per shape: four corners and four edge
   midpoints. Rounded corners put their anchor on the bend itself. */
function connectionAnchors(item) {
  const b = boundsOf(item);
  if (item.type === "ellipse") {
    const angles = {
      e: 0, se: Math.PI / 4, s: Math.PI / 2, sw: (3 * Math.PI) / 4,
      w: Math.PI, nw: (5 * Math.PI) / 4, n: (3 * Math.PI) / 2, ne: (7 * Math.PI) / 4,
    };
    return BIND_ANCHORS.map((name) => ({
      name,
      x: b.x + b.w / 2 + Math.cos(angles[name]) * (b.w / 2),
      y: b.y + b.h / 2 + Math.sin(angles[name]) * (b.h / 2),
    }));
  }
  if (!["rect", "diamond", "image"].includes(item.type)) return [];

  const corners = roundedCorners(boxVertices(item), cornerRadius(item));
  const cornerNames = item.type === "diamond"
    ? ["n", "e", "s", "w"]
    : ["nw", "ne", "se", "sw"];
  const edgeNames = item.type === "diamond"
    ? ["ne", "se", "sw", "nw"]
    : ["n", "e", "s", "w"];
  const anchors = [];
  corners.forEach((c, i) => {
    anchors.push({
      name: cornerNames[i],
      x: (c.entry.x + 2 * c.point.x + c.exit.x) / 4,
      y: (c.entry.y + 2 * c.point.y + c.exit.y) / 4,
    });
  });
  corners.forEach((c, i) => {
    const next = corners[(i + 1) % corners.length];
    anchors.push({
      name: edgeNames[i],
      x: (c.exit.x + next.entry.x) / 2,
      y: (c.exit.y + next.entry.y) / 2,
    });
  });
  return anchors;
}

function anchorPoint(item, name) {
  const anchor = connectionAnchors(item).find((candidate) => candidate.name === name);
  return anchor ? { x: anchor.x, y: anchor.y } : null;
}

function nearestAnchor(item, x, y, maxDistance = Infinity) {
  let best = null;
  let bestDistance = maxDistance;
  for (const anchor of connectionAnchors(item)) {
    const distance = Math.hypot(anchor.x - x, anchor.y - y);
    if (distance <= bestDistance) {
      best = anchor;
      bestDistance = distance;
    }
  }
  return best;
}

/* Normalise a point list into x/y + relative points, preserving order
   so an arrow always keeps pointing at its last point. */
function setLinePoints(el, points) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  el.x = x;
  el.y = y;
  el.points = points.map((p) => ({ x: p.x - x, y: p.y - y }));
  el.w = Math.max(...xs) - x;
  el.h = Math.max(...ys) - y;
}

function unionBounds(els) {
  const bs = els.map(boundsOf);
  const x = Math.min(...bs.map((b) => b.x));
  const y = Math.min(...bs.map((b) => b.y));
  const r = Math.max(...bs.map((b) => b.x + b.w));
  const b = Math.max(...bs.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: b - y };
}

function rectsOverlap(a, b) {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
}

function rectContains(outer, inner) {
  return inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function distanceToPolyline(px, py, pts) {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) {
    d = Math.min(d, distanceToSegment(px, py, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
  }
  return d;
}

function snapLine(start, end, enabled) {
  if (!enabled) return end;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4;
  const snapped = Math.round(angle / step) * step;
  const len = Math.hypot(dx, dy);
  return { x: start.x + Math.cos(snapped) * len, y: start.y + Math.sin(snapped) * len };
}

function hitTest(el, x, y, tol) {
  const b = boundsOf(el);
  if (el.type === "line" || el.type === "arrow" || el.type === "pen" || el.type === "highlight") {
    const pts = visualPoints(el);
    const reach = el.type === "highlight" ? Math.max(8, el.strokeWidth * 3) : el.strokeWidth / 2;
    if (pts.length === 1) {
      return Math.hypot(x - pts[0].x, y - pts[0].y) <= tol + reach;
    }
    return distanceToPolyline(x, y, pts) <= tol + reach;
  }
  if (x < b.x - tol || x > b.x + b.w + tol || y < b.y - tol || y > b.y + b.h + tol) return false;
  if (el.type === "ellipse") {
    const nx = (x - (b.x + b.w / 2)) / (b.w / 2 + tol);
    const ny = (y - (b.y + b.h / 2)) / (b.h / 2 + tol);
    return nx * nx + ny * ny <= 1;
  }
  if (el.type === "diamond") {
    const nx = Math.abs(x - (b.x + b.w / 2)) / (b.w / 2 + tol);
    const ny = Math.abs(y - (b.y + b.h / 2)) / (b.h / 2 + tol);
    return nx + ny <= 1;
  }
  return true;
}

/* True when the point is within `tol` of a closed shape's outline. Shrinking
   the shape by the same tolerance leaves the interior free, so a shape can
   still be drawn inside another one. */
function nearOutline(el, x, y, tol) {
  const b = boundsOf(el);
  const inner = { ...el, x: b.x + tol, y: b.y + tol, w: b.w - tol * 2, h: b.h - tol * 2 };
  if (inner.w <= 0 || inner.h <= 0) return true;
  return hitTest(el, x, y, tol) && !hitTest(inner, x, y, 0);
}

function handlesFor(el) {
  const b = boundsOf(el);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  if (el.type === "line" || el.type === "arrow") {
    /* Every waypoint of a multi-point connector can be dragged, so a
       route can be tuned without redrawing the whole thing. */
    return absPoints(el).map((point, i) => ({ name: `p${i}`, x: point.x, y: point.y }));
  }
  if (el.type === "text") {
    /* Corner handles scale the text: dragging changes its font size. */
    return [
      { name: "nw", x: b.x, y: b.y },
      { name: "ne", x: b.x + b.w, y: b.y },
      { name: "se", x: b.x + b.w, y: b.y + b.h },
      { name: "sw", x: b.x, y: b.y + b.h },
    ];
  }
  return [
    { name: "nw", x: b.x, y: b.y },
    { name: "n", x: cx, y: b.y },
    { name: "ne", x: b.x + b.w, y: b.y },
    { name: "e", x: b.x + b.w, y: cy },
    { name: "se", x: b.x + b.w, y: b.y + b.h },
    { name: "s", x: cx, y: b.y + b.h },
    { name: "sw", x: b.x, y: b.y + b.h },
    { name: "w", x: b.x, y: cy },
  ];
}

/* --- element factories ------------------------------------- */

function blankElement(type, x, y, w = 0, h = 0, style = {}) {
  const el = {
    id: uid(),
    type,
    x, y, w, h,
    stroke: style.stroke,
    fill: style.fill,
    strokeTheme: normalizeThemeOrigin(style.strokeTheme),
    fillTheme: normalizeThemeOrigin(style.fillTheme),
    fillStyle: style.fillStyle,
    strokeWidth: style.strokeWidth,
    strokeStyle: style.strokeStyle,
    opacity: style.opacity,
    roughness: style.roughness,
    roundness: style.roundness,
    seed: (Math.random() * 2147483647) | 0,
    fontSize: style.fontSize,
    fontFamily: style.fontFamily,
    textAlign: style.textAlign,
  };
  if (type === "text") {
    el.w = 0;
    el.h = 0;
    el.text = "";
    el.wrap = false;
    refreshTextSize(el);
  }
  if (type === "line" || type === "arrow") {
    el.points = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
    el.pathStyle = PATH_STYLES.includes(style.pathStyle)
      ? style.pathStyle
      : style.curve ? "curved" : "sharp";
    el.curve = el.pathStyle === "curved";
    /* New arrows end in an arrowhead; new lines stay plain until one is
       picked in the Ends row. */
    el.startArrowhead = ARROWHEADS.includes(style.startArrowhead) ? style.startArrowhead : "none";
    const defaultEnd = type === "arrow" ? "arrow" : "none";
    el.endArrowhead =
      ARROWHEADS.includes(style.endArrowhead) && (type === "arrow" || style.endArrowheadTouched)
        ? style.endArrowhead
        : defaultEnd;
    el.startBinding = null;
    el.endBinding = null;
  }
  el.flow = style.flow !== false;
  if (type === "pen" || type === "highlight") {
    el.points = [{ x: 0, y: 0 }];
  }
  return el;
}

/* --- mount ------------------------------------------------- */

export function mountCanvas(opts = {}) {
  const root = opts.root;
  if (!root) throw new Error("mountCanvas needs a root element");

  const $ = (id) => root.querySelector(`#${id}`);
  const canvas = $("drawCanvas");
  const stage = $("drawStage");
  const ctx = canvas.getContext("2d");
  /* The laser lives on its own transparent layer so a fading trail never
     forces the whole diagram to repaint. */
  const laserCanvas = $("drawLaser");
  const laserCtx = laserCanvas ? laserCanvas.getContext("2d") : null;
  /* Dotted flow arrows live on their own transparent layer, like the laser,
     so only a few moving paths repaint on each animation frame. */
  const flowCanvas = $("drawFlow");
  const flowCtx = flowCanvas ? flowCanvas.getContext("2d") : null;
  /* The paired tablet's pointer lives here too: moving it should never
     repaint the diagram underneath. */
  const padCursorCanvas = $("drawPadCursor");
  const padCursorCtx = padCursorCanvas ? padCursorCanvas.getContext("2d") : null;
  /* The paired tablet's in-progress pen stroke is painted here. Repainting
     only this layer keeps writing smooth even when the diagram underneath
     is large. */
  const padInkCanvas = $("drawPadInk");
  const padInkCtx = padInkCanvas ? padInkCanvas.getContext("2d") : null;

  /* Where the style panel was left, and whether it is folded down to its
     header. Kept per browser alongside the toolbar preference. */
  const panelPrefs = { x: null, y: null, minimized: false };

  const el = {
    empty: $("drawEmpty"),
    hint: $("drawHint"),
    toolsToggle: $("drawToolsToggle"),
    styles: $("drawStyles"),
    stylePanelTitle: $("stylePanelTitle"),
    stylePanelHead: $("stylePanelHead"),
    stylePanelMin: $("stylePanelMin"),
    textEditor: $("drawTextEditor"),
    merge: $("drawMerge"),
    unmerge: $("drawUnmerge"),
    undo: $("drawUndo"),
    redo: $("drawRedo"),
    export: $("drawExport"),
    exportScene: $("drawExportScene"),
    strokeSwatches: $("strokeSwatches"),
    fillSwatches: $("fillSwatches"),
    strokeCustom: $("strokeCustom"),
    fillCustom: $("fillCustom"),
    fillStyles: $("fillStyles"),
    strokeWidths: $("strokeWidths"),
    strokeStyles: $("strokeStyles"),
    flowToggle: $("flowToggle"),
    pathStyles: $("pathStyles"),
    startHeads: $("startHeads"),
    endHeads: $("endHeads"),
    edgeStyles: $("edgeStyles"),
    roughness: $("roughness"),
    opacity: $("opacity"),
    opacityValue: $("opacityValue"),
    fontFamily: $("fontFamily"),
    fontSize: $("fontSize"),
    textAlign: $("textAlign"),
    count: $("drawCount"),
    status: $("drawStatus"),
    zoomLabel: $("drawZoomLabel"),
    zoomOut: $("drawZoomOut"),
    zoomIn: $("drawZoomIn"),
    zoomFit: $("drawFit"),
    exportPanel: $("exportPanel"),
    exportThumb: $("exportThumb"),
    exportTitle: $("exportTitle"),
    exportSnippet: $("exportSnippet"),
    exportSave: $("exportSave"),
    exportCopy: $("exportCopy"),
    exportCopySvg: $("exportCopySvg"),
    exportDownload: $("exportDownload"),
    exportSaveSvg: $("exportSaveSvg"),
    exportDownloadSvg: $("exportDownloadSvg"),
    exportInsert: $("exportInsert"),
    exportRetake: $("exportRetake"),
    exportCancel: $("exportCancel"),
    sceneExportPanel: $("sceneExportPanel"),
    sceneExportThumb: $("sceneExportThumb"),
    sceneExportTitle: $("sceneExportTitle"),
    sceneExportMeta: $("sceneExportMeta"),
    sceneExportFormats: $("sceneExportFormats"),
    sceneExportScales: $("sceneExportScales"),
    sceneExportBackgrounds: $("sceneExportBackgrounds"),
    sceneExportDownload: $("sceneExportDownload"),
    sceneExportCopy: $("sceneExportCopy"),
    sceneExportCancel: $("sceneExportCancel"),
    imageTrigger: $("drawImage"),
    imageInput: $("imageInput"),
    stickers: $("drawStickers"),
    stickersBtn: $("drawStickersBtn"),
    stickersClose: $("stickersClose"),
    stickersGrid: $("stickersGrid"),
    stickersCount: $("stickersCount"),
    stickersEmpty: $("stickersEmpty"),
    stickerCategory: $("stickerCategory"),
    stickerSearch: $("stickerSearch"),
    stickersRecent: $("stickersRecent"),
    stickersRecentList: $("stickersRecentList"),
    stickersUpload: $("stickersUpload"),
    stickersFile: $("stickersFile"),
    stickersMine: $("stickersMine"),
    stickersMineList: $("stickersMineList"),
    pdfTrigger: $("drawPdf"),
    pdfInput: $("pdfInput"),
    pdfPanel: $("pdfPanel"),
    pdfName: $("pdfName"),
    pdfMeta: $("pdfMeta"),
    pdfPages: $("pdfPages"),
    pdfNote: $("pdfNote"),
    pdfImport: $("pdfImport"),
    pdfCancel: $("pdfCancel"),
    pdfUrlRow: $("pdfUrlRow"),
    pdfUrlInput: $("pdfUrlInput"),
    pdfUrlSubmit: $("pdfUrlSubmit"),
    pdfFilePickBtn: $("pdfFilePickBtn"),
    pdfExtractRow: $("pdfExtractRow"),
    pdfChoiceAll: $("pdfChoiceAll"),
    pdfChoiceSome: $("pdfChoiceSome"),
    pdfFieldWrap: $("pdfFieldWrap"),
    aiExplainCard: $("aiExplainCard"),
    aiCardClose: $("aiCardClose"),
    aiCardModel: $("aiCardModel"),
    aiCardQuoteText: $("aiCardQuoteText"),
    aiCardLoading: $("aiCardLoading"),
    aiCardResponse: $("aiCardResponse"),
    aiCardQaInput: $("aiCardQaInput"),
    aiCardQaSubmit: $("aiCardQaSubmit"),
    aiCardCopyBtn: $("aiCardCopyBtn"),
    aiCardInsertBtn: $("aiCardInsertBtn"),
    aiCardPinBtn: $("aiCardPinBtn"),
    aiSelToolbar: $("aiSelToolbar"),
    aiSelWriteBtn: $("aiSelWriteBtn"),
    aiSelDrawBtn: $("aiSelDrawBtn"),
  };

  /* Set only while the paired tablet's pen is down; the in-progress item is
     painted on its own layer instead of repainting the whole diagram. */
  let padLiveItem = null;
  let padLiveDrawn = 0;
  let padCursorDrawn = null;
  let padRenderRaf = 0;
  let padInkRaf = 0;
  let padCursorRaf = 0;
  let padCursorTimer = 0;

  const state = {
    elements: [],
    selected: new Set(),
    tool: "select",
    style: {
      stroke: "#1e1e1e",
      fill: "#a5d8ff",
      /* The default ink is a light-theme colour. Keeping its origin fixed
         means it paints white when the studio is dark. */
      strokeTheme: "light",
      fillTheme: "light",
      fillStyle: "none",
      pathStyle: "sharp",
      curve: false,
      startArrowhead: "none",
      endArrowhead: "arrow",
      /* The default above belongs to the arrow tool. A plain line stays
         plain until an End mark is picked in the style panel. */
      endArrowheadTouched: false,
      strokeWidth: 2,
      strokeStyle: "solid",
      flow: true,
      opacity: 1,
      roughness: 1,
      roundness: 0,
      fontSize: 20,
      fontFamily: "sans",
      textAlign: "left",
    },
    view: { x: 0, y: 0, zoom: 1 },
    isOpen: false,
    slug: null,
    key: null,
    action: null,
    draft: null,
    pending: null,
    bindHover: null,
    bindAnchor: null,
    marquee: null,
    exportMode: false,
    exportRect: null,
    exportMarkdown: "",
    editingId: null,
    editingNew: false,
    panelPress: false,
    clipboard: [],
    pasteHandled: false,
    space: false,
    lastPointer: null,
    history: [],
    historyIndex: -1,
    saveTimer: null,
    dpr: 1,
    flow: { raf: 0, dpr: 1 },
    laser: { points: [], active: false, pressed: false, stroke: 0, pointer: null, raf: 0, dpr: 1 },
  };

  const keyFor = (slug) => `${STORE_PREFIX}${slug || "scratch"}`;
  const selected = () => state.elements.filter((e) => state.selected.has(e.id));
  const firstSelected = () => selected()[0] || null;

  /* Elements that share a group id are one merged entity. Selecting any of
     them selects the whole group, so move, copy, delete and styles always
     apply to the group as a single unit. */
  const groupMembers = (id) => state.elements.filter((item) => item.group === id);

  function withGroups(ids) {
    const out = new Set(ids);
    const groups = new Set();
    for (const item of state.elements) {
      if (item.group && out.has(item.id)) groups.add(item.group);
    }
    if (groups.size) {
      for (const item of state.elements) {
        if (item.group && groups.has(item.group)) out.add(item.id);
      }
    }
    return out;
  }

  function isMergedSelection(items) {
    if (items.length < 2) return false;
    const id = items[0].group;
    return !!id
      && items.every((item) => item.group === id)
      && groupMembers(id).length === items.length;
  }

  function notify(message, ms) {
    if (typeof opts.notify === "function") opts.notify(message, ms);
  }

  function setStatus(text, tone = "saved") {
    el.status.textContent = text;
    el.status.dataset.state = tone;
  }

  /* --- pasted screenshots ---------------------------------- */

  const IMAGE_MAX = 1600;
  const IMAGE_MAX_BYTES = 2_500_000;
  const imageCache = new Map();

  /* Imported page bitmaps go to the browser store (see store.js) and the
     scene keeps only an "idb:" token, so a saved drawing still has its pages
     after a reload. */

  function imageEntry(src) {
    let entry = imageCache.get(src);
    if (entry) return entry;
    const img = new Image();
    let settle = () => {};
    const ready = new Promise((resolve) => { settle = resolve; });
    entry = { img, ready };
    imageCache.set(src, entry);
    img.onload = () => {
      if (state.isOpen) render();
      settle();
    };
    img.onerror = () => settle();
    if (src.startsWith(IMAGE_DB_PREFIX)) {
      getImageBlob(src.slice(IMAGE_DB_PREFIX.length))
        .then((blob) => {
          if (!blob) throw new Error("missing image");
          img.src = URL.createObjectURL(blob);
        })
        .catch(() => settle());
    } else {
      img.src = src;
    }
    return entry;
  }

  function drawableImage(src) {
    const { img } = imageEntry(src);
    return img.complete && img.naturalWidth ? img : null;
  }

  /* An earlier PDF import could save pages with a black background. Those
     bitmaps cannot be repaired, so remove them once so the user can import
     the PDF again with the fixed renderer. Pages from the fixed renderer
     carry pdfMeta.cpuRendered and are never touched: if one of those is
     dark, the PDF itself is dark (a slide deck, for example). */
  function looksLikeBlackPdfPage(img) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return false;
    try {
      const size = 32;
      const probe = document.createElement("canvas");
      probe.width = size;
      probe.height = size;
      const g = readbackContext(probe);
      g.drawImage(img, 0, 0, size, size);
      const data = g.getImageData(0, 0, size, size).data;
      let dark = 0;
      let bright = 0;
      const total = size * size;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const gg = data[i + 1];
        const b = data[i + 2];
        if (r < 28 && gg < 28 && b < 28) dark++;
        else if (r > 215 && gg > 215 && b > 215) bright++;
      }
      return dark / total > 0.6 && bright / total < 0.08;
    } catch {
      return false;
    }
  }

  async function repairDarkPdfPages() {
    const suspect = (item) => item.type === "image" && item.pdfMeta && !item.pdfMeta.cpuRendered && item.src;
    const pages = state.elements.filter(suspect);
    if (pages.length < 2) return;
    const sceneKey = state.key;
    const checks = await Promise.all(pages.map(async (item) => {
      const { img, ready } = imageEntry(item.src);
      await Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 3000))]);
      return state.key === sceneKey && looksLikeBlackPdfPage(img) ? item.id : null;
    }));
    if (state.key !== sceneKey) return;
    const live = new Set(state.elements.filter(suspect).map((item) => item.id));
    const hits = checks.filter((id) => id && live.has(id));
    if (hits.length < 2 || hits.length < live.size * 0.6) return;
    const drop = new Set(hits);
    state.elements = state.elements.filter((item) => !drop.has(item.id));
    for (const id of drop) state.selected.delete(id);
    resetHistory();
    syncStyleUI();
    updateUI();
    render();
    scheduleSave();
    notify(`Removed ${drop.size} dark PDF page${drop.size === 1 ? "" : "s"} from an earlier import. Import the PDF again to get clean pages.`, 7000);
  }

  function readClipboardImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result || "");
        const img = new Image();
        img.onload = () => {
          const naturalW = img.naturalWidth || img.width;
          const naturalH = img.naturalHeight || img.height;
          if (!naturalW || !naturalH) {
            reject(new Error("That image has no size"));
            return;
          }
          const scale = Math.min(1, IMAGE_MAX / Math.max(naturalW, naturalH));
          if (scale === 1 && src.length <= IMAGE_MAX_BYTES) {
            resolve({ src, naturalW, naturalH });
            return;
          }
          /* Screenshots are often bigger than localStorage can hold, so
             keep a high-resolution but sane copy of the bitmap. */
          const w = Math.max(1, Math.round(naturalW * scale));
          const h = Math.max(1, Math.round(naturalH * scale));
          const copy = document.createElement("canvas");
          copy.width = w;
          copy.height = h;
          const g = readbackContext(copy);
          g.imageSmoothingQuality = "high";
          g.drawImage(img, 0, 0, w, h);
          let out = src;
          try {
            out = copy.toDataURL(/^data:image\/jpe?g/i.test(src) ? "image/jpeg" : "image/png", 0.92);
          } catch {}
          resolve({ src: out, naturalW, naturalH });
        };
        img.onerror = () => reject(new Error("That image could not be decoded"));
        img.src = src;
      };
      reader.onerror = () => reject(new Error("Could not read the pasted image"));
      reader.readAsDataURL(file);
    });
  }

  function addImage(src, naturalW, naturalH, at = null, note = null) {
    if (state.editingId) commitText();
    const { w: vw, h: vh } = stageSize();
    const maxW = Math.max(160, Math.min(720, vw - 80));
    const maxH = Math.max(120, Math.min(560, vh - 80));
    const fit = Math.min(1, maxW / naturalW, maxH / naturalH);
    const w = Math.max(40, Math.round(naturalW * fit));
    const h = Math.max(30, Math.round(naturalH * fit));
    /* Dropped images land under the cursor; pasted ones sit in the middle. */
    const cx = at ? at.x : wx(vw / 2);
    const cy = at ? at.y : wy(vh / 2);
    const item = {
      id: uid(),
      type: "image",
      src,
      x: cx - w / 2,
      y: cy - h / 2,
      w,
      h,
      opacity: 1,
      seed: (Math.random() * 2147483647) | 0,
    };
    state.elements.push(item);
    state.selected = new Set([item.id]);
    state.tool = "select";
    syncToolUI();
    syncStyleUI();
    commitHistory();
    updateUI();
    render();
    scheduleSave();
    notify(note || `Image added · ${naturalW} × ${naturalH}`);
  }

  /* --- stickers -------------------------------------------- */

  const STICKER_BY_ID = new Map(STICKERS.map((sticker) => [sticker.id, sticker]));
  const STICKER_BY_LABEL = new Map(STICKERS.map((sticker) => [sticker.label, sticker]));
  let stickerCascade = 0;

  /* Uploaded stickers live for the life of the tab, like the rest of the
     online studio's content. */
  const customStickers = [];
  let customStickerSeq = 0;

  function loadStickerSource(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("That image could not be read"));
      img.src = url;
    });
  }

  /* Fits any uploaded picture onto a square card with the same paper-white
     frame as the built-in stickers, so it sits beside them in a diagram. */
  async function imageToSticker(file) {
    if (!file || !file.type.startsWith("image/")) throw new Error("Choose an image file");
    if (file.size > 12 * 1024 * 1024) throw new Error("That image is over 12 MB");
    const url = URL.createObjectURL(file);
    try {
      const img = await loadStickerSource(url);
      if (!img.naturalWidth || !img.naturalHeight) throw new Error("That image has no visible pixels");
      const SIDE = 512;
      const PAD = 38;
      const out = document.createElement("canvas");
      out.width = SIDE;
      out.height = SIDE;
      const c2d = readbackContext(out);
      if (!c2d) throw new Error("This browser cannot build stickers");
      c2d.beginPath();
      if (typeof c2d.roundRect === "function") {
        c2d.roundRect(1.5, 1.5, SIDE - 3, SIDE - 3, 46);
      } else {
        const r = 46;
        const x = 1.5;
        const y = 1.5;
        const w = SIDE - 3;
        const h = SIDE - 3;
        c2d.moveTo(x + r, y);
        c2d.arcTo(x + w, y, x + w, y + h, r);
        c2d.arcTo(x + w, y + h, x, y + h, r);
        c2d.arcTo(x, y + h, x, y, r);
        c2d.arcTo(x, y, x + w, y, r);
        c2d.closePath();
      }
      c2d.fillStyle = "#fffdf7";
      c2d.fill();
      c2d.lineWidth = 2.5;
      c2d.strokeStyle = "#ddd5c4";
      c2d.stroke();
      const inner = SIDE - PAD * 2;
      const scale = Math.min(inner / img.naturalWidth, inner / img.naturalHeight);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      c2d.imageSmoothingQuality = "high";
      c2d.drawImage(img, Math.round((SIDE - w) / 2), Math.round((SIDE - h) / 2), w, h);
      return out.toDataURL("image/png");
    } catch (error) {
      if (error && error.name === "SecurityError") throw new Error("That image cannot be converted");
      throw error;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function addCustomSticker(file) {
    try {
      const src = await imageToSticker(file);
      const label =
        (file.name || "Uploaded sticker")
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ")
          .trim()
          .slice(0, 28) || "Uploaded sticker";
      const def = { id: `custom-${customStickerSeq++}`, label, w: 180, h: 180, src };
      customStickers.unshift(def);
      renderMine();
      notify(`Sticker created: ${label}`);
    } catch (error) {
      notify(error && error.message ? error.message : "Could not make a sticker from that image");
    }
  }

  function renderMine() {
    if (!el.stickersMine || !el.stickersMineList) return;
    const frag = document.createDocumentFragment();
    for (const def of customStickers) {
      const chip = document.createElement("div");
      chip.className = "sticker-chip";
      chip.appendChild(makeStickerButton(def, " is-custom"));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "sticker-remove";
      remove.title = `Remove ${def.label}`;
      remove.setAttribute("aria-label", `Remove ${def.label} sticker`);
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        const index = customStickers.indexOf(def);
        if (index >= 0) customStickers.splice(index, 1);
        renderMine();
        notify(`${def.label} sticker removed`);
      });
      chip.appendChild(remove);
      frag.appendChild(chip);
    }
    el.stickersMineList.replaceChildren(frag);
    el.stickersMine.hidden = customStickers.length === 0;
  }

  /* Category and recently used stickers survive a reload. Recents store the
     sticker's stable id; older entries saved as labels still resolve. */
  function readStickerPrefs() {
    const prefs = { category: "aws", recent: [] };
    try {
      const parsed = JSON.parse(localStorage.getItem(STICKER_PREFS_KEY) || "null");
      if (parsed && typeof parsed.category === "string") prefs.category = parsed.category;
      if (parsed && Array.isArray(parsed.recent)) {
        prefs.recent = parsed.recent.filter((label) => typeof label === "string").slice(0, 12);
      }
    } catch {}
    return prefs;
  }

  function saveStickerPrefs() {
    try {
      localStorage.setItem(STICKER_PREFS_KEY, JSON.stringify(stickerPrefs));
    } catch {}
  }

  const stickerPrefs = readStickerPrefs();

  function rememberSticker(def) {
    /* Uploaded stickers already have their own row, and their ids are not
       resolvable after a reload, so only library stickers are remembered. */
    if (!STICKER_BY_ID.has(def.id)) return;
    stickerPrefs.recent = [def.id, ...stickerPrefs.recent.filter((ref) => ref !== def.id)].slice(0, 12);
    saveStickerPrefs();
    renderRecents();
  }

  function makeStickerButton(def, extraClass = "", onPick = null) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `sticker-item${def.wide ? " is-wide" : ""}${extraClass}`;
    button.draggable = true;
    button.dataset.sticker = def.id;
    const suffix = def.categoryLabel ? ` (${def.categoryLabel})` : "";
    button.title = `${def.label}${suffix} — click to place, or drag onto the canvas`;
    button.setAttribute("aria-label", `Add ${def.label} sticker${suffix}`);
    const img = document.createElement("img");
    img.src = def.src || stickerDataUrl(def);
    img.alt = "";
    img.width = def.w;
    img.height = def.h;
    img.draggable = false;
    img.loading = "lazy";
    button.appendChild(img);
    button.addEventListener("click", () => (onPick ? onPick(def) : addSticker(def)));
    button.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData(STICKER_DRAG_TYPE, def.id);
      event.dataTransfer.setData("text/plain", def.label);
      event.dataTransfer.effectAllowed = "copy";
    });
    return button;
  }

  /* Brands with a real mark ship two stickers: logo + name, and the mark
     alone. The grid shows one card per brand and the card opens a small
     picker, so the catalogue is not doubled. */
  function stickerGroupKey(def) {
    const base = def.variant === "logo" ? def.label.replace(/ logo$/, "") : def.label;
    return `${def.category}:${base}`;
  }

  function groupStickers(defs) {
    const groups = new Map();
    for (const def of defs) {
      const key = stickerGroupKey(def);
      const group = groups.get(key);
      if (group) group.push(def);
      else groups.set(key, [def]);
    }
    return [...groups.values()];
  }

  let stickerPicker = null;

  function closeStickerPicker() {
    if (!stickerPicker) return;
    stickerPicker.remove();
    stickerPicker = null;
    document.removeEventListener("pointerdown", onPickerOutside, true);
    document.removeEventListener("keydown", onPickerKey, true);
  }

  function onPickerOutside(event) {
    if (stickerPicker && !stickerPicker.contains(event.target)) closeStickerPicker();
  }

  function onPickerKey(event) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    closeStickerPicker();
  }

  function openStickerPicker(group, anchor) {
    closeStickerPicker();
    const primary = group.find((def) => def.variant !== "logo") || group[0];
    const box = document.createElement("div");
    box.className = "sticker-picker";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", `Choose ${primary.label} sticker`);
    for (const def of group) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = `sticker-picker-option${def.wide ? " is-wide" : ""}`;
      const img = document.createElement("img");
      img.src = def.src || stickerDataUrl(def);
      img.alt = "";
      img.width = def.w;
      img.height = def.h;
      img.draggable = false;
      const caption = document.createElement("span");
      caption.textContent = def.variant === "logo" ? "Logo only" : "Logo + name";
      option.append(img, caption);
      option.addEventListener("click", () => {
        closeStickerPicker();
        addSticker(def);
      });
      box.appendChild(option);
    }
    document.body.appendChild(box);
    /* Open over the canvas, flipping sides when there is no room. */
    const rect = anchor.getBoundingClientRect();
    const margin = 8;
    let left = rect.left - box.offsetWidth - margin;
    if (left < margin) {
      left = Math.min(rect.right + margin, window.innerWidth - box.offsetWidth - margin);
    }
    let top = rect.top;
    if (top + box.offsetHeight > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - box.offsetHeight - margin);
    }
    box.style.left = `${Math.max(margin, left)}px`;
    box.style.top = `${top}px`;
    stickerPicker = box;
    document.addEventListener("pointerdown", onPickerOutside, true);
    document.addEventListener("keydown", onPickerKey, true);
    box.querySelector("button")?.focus({ preventScroll: true });
  }

  function makeStickerGroupButton(group) {
    const primary = group.find((def) => def.variant !== "logo") || group[0];
    const button = makeStickerButton(primary, " has-pair", () => openStickerPicker(group, button));
    const suffix = primary.categoryLabel ? ` (${primary.categoryLabel})` : "";
    button.title = `${primary.label}${suffix} — click to choose the logo or the logo with its name`;
    button.setAttribute("aria-label", `Add ${primary.label} sticker${suffix} — choose logo or logo with name`);
    button.setAttribute("aria-haspopup", "dialog");
    return button;
  }

  function renderRecents() {
    if (!el.stickersRecent || !el.stickersRecentList) return;
    const items = stickerPrefs.recent
      .map((ref) => STICKER_BY_ID.get(ref) || STICKER_BY_LABEL.get(ref))
      .filter(Boolean);
    const frag = document.createDocumentFragment();
    for (const def of items) frag.appendChild(makeStickerButton(def, " is-recent"));
    el.stickersRecentList.replaceChildren(frag);
    el.stickersRecent.hidden = items.length === 0;
  }

  function addSticker(def, at = null) {
    if (!def) return;
    /* Clicked stickers cascade from the middle of the view so a row of them
       does not land on one pixel; dropped ones land under the cursor. */
    let spot = at;
    if (!spot) {
      const { w, h } = stageSize();
      const shift = (stickerCascade % 6) * 14;
      spot = { x: wx(w / 2) + shift, y: wy(h / 2) + shift };
    }
    stickerCascade += 1;
    addImage(def.src || stickerDataUrl(def), def.w, def.h, spot, `${def.label} sticker added`);
    rememberSticker(def);
  }

  function renderStickers() {
    if (!el.stickersGrid) return;
    closeStickerPicker();
    const query = (el.stickerSearch?.value || "").trim().toLowerCase();
    const category = query ? "all" : el.stickerCategory?.value || "aws";
    const matches = STICKERS.filter((sticker) => {
      if (category === "logos") return sticker.variant === "logo";
      if (category !== "all" && sticker.category !== category) return false;
      if (!query) return true;
      return `${sticker.label} ${sticker.categoryLabel}`.toLowerCase().includes(query);
    });
    /* Fill the grid lazily per category, and cap wide searches. */
    const groups = groupStickers(matches).slice(0, 200);
    const frag = document.createDocumentFragment();
    for (const group of groups) {
      frag.appendChild(group.length > 1 ? makeStickerGroupButton(group) : makeStickerButton(group[0]));
    }
    el.stickersGrid.replaceChildren(frag);
    if (el.stickersEmpty) el.stickersEmpty.hidden = groups.length > 0;
    if (el.stickersCount) {
      el.stickersCount.textContent = `${groups.length}`;
    }
  }

  function setStickersOpen(open) {
    if (!el.stickers) return;
    el.stickers.hidden = !open;
    el.stickersBtn?.setAttribute("aria-expanded", open ? "true" : "false");
    if (!open) closeStickerPicker();
    if (open) {
      renderStickers();
      el.stickerSearch?.focus({ preventScroll: true });
    }
  }

  function initStickers() {
    if (!el.stickers) return;
    if (el.stickerCategory) {
      const logoCount = STICKERS.filter((sticker) => sticker.variant === "logo").length;
      /* Counts describe cards: a brand's two versions share one card. */
      const cardCount = (id) =>
        STICKERS.filter(
          (sticker) => (id === "all" || sticker.category === id) && sticker.variant !== "logo",
        ).length;
      const choices = [
        { id: "all", label: "All stickers", count: cardCount("all") },
        { id: "logos", label: "Logos only", count: logoCount },
        ...STICKER_CATEGORIES.map((category) => ({ ...category, count: cardCount(category.id) })),
      ];
      for (const category of choices) {
        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = `${category.label} (${category.count})`;
        el.stickerCategory.appendChild(option);
      }
      const known =
        stickerPrefs.category === "all" ||
        choices.some((category) => category.id === stickerPrefs.category);
      el.stickerCategory.value = known ? stickerPrefs.category : "aws";
      stickerPrefs.category = el.stickerCategory.value;
      el.stickerCategory.addEventListener("change", () => {
        stickerPrefs.category = el.stickerCategory.value;
        saveStickerPrefs();
        renderStickers();
      });
    }
    el.stickerSearch?.addEventListener("input", renderStickers);
    el.stickersUpload?.addEventListener("click", () => el.stickersFile?.click());
    el.stickersFile?.addEventListener("change", () => {
      const file = el.stickersFile.files && el.stickersFile.files[0];
      el.stickersFile.value = "";
      if (file) addCustomSticker(file);
    });
    el.stickersBtn?.addEventListener("click", () => setStickersOpen(el.stickers.hidden));
    el.stickersClose?.addEventListener("click", () => setStickersOpen(false));
    el.stickers.addEventListener("keydown", (event) => {
      if (event.key === "Escape") setStickersOpen(false);
    });
    renderStickers();
    renderRecents();
    renderMine();
  }

  /* --- pasted equations -------------------------------------- */

  const MATH_RE = /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?:^|[^\\$])\$(?![\s$])[^\n$]+?(?<![\s\\])\$(?![\d$])/;

  /* "Copy for draw" tags the clipboard with this custom type so a later
     paste onto the canvas is recognised as canvas-ready output, even when
     the selection contained no maths at all. */
  const DRAW_PASTE_MARK = "writing-studio-draw";
  let lastDrawCopy = "";
  /* Remembers the stack Alt-click is cycling through, so repeated presses at
     the same spot reach every overlapping element, not just the top two. */
  let altCycle = null;
  /* Marker written to the system clipboard when canvas elements are copied. */
  let elementClipToken = "";
  let elementClipOnSystem = false;
  const normalizeClip = (t) => String(t || "").replace(/\s+/g, " ").trim();
  let katexCssPromise = null;

  /* KaTeX's stylesheet with its fonts inlined, so an SVG image can use it. */
  function katexInlineCss() {
    katexCssPromise ||= (async () => {
      const base = "/vendor/katex/";
      let css = await (await fetch(`${base}katex.min.css`)).text();
      const names = [...new Set([...css.matchAll(/url\(fonts\/([^)]+?\.woff2)\)/g)].map((m) => m[1]))];
      const fonts = new Map();
      await Promise.all(names.map(async (name) => {
        const buf = new Uint8Array(await (await fetch(`${base}fonts/${name}`)).arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        fonts.set(name, `data:font/woff2;base64,${btoa(bin)}`);
      }));
      css = css.replace(
        /src:url\(fonts\/([^)]+?\.woff2)\) format\("woff2"\)[^}]*/g,
        (_, name) => `src:url(${fonts.get(name)}) format("woff2")`
      );
      return css;
    })().catch((err) => {
      katexCssPromise = null;
      throw err;
    });
    return katexCssPromise;
  }

  /* Render text containing $…$ maths to a crisp bitmap.

     The online studio has no Node backend behind it, so the page supplies
     its own markdown/KaTeX renderer. The server endpoint remains the local
     app's path. */
  async function mathTextToImage(text, color, fmt = {}) {
    let html;
    if (typeof opts.renderMathHtml === "function") {
      html = opts.renderMathHtml(text);
    } else {
      const res = await fetch("/api/ai/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || `Could not render the equation (HTTP ${res.status})`);
      html = data.html;
    }
    const css = await katexInlineCss();

    const box = document.createElement("div");
    box.className = "math-paste-box";
    box.style.cssText =
      "position:fixed;left:-10000px;top:0;display:inline-block;max-width:520px;padding:6px 8px;" +
      `font:${fmt.fontSize || 18}px/1.5 ${fmt.fontFamily ? FONTS[fmt.fontFamily] || FONTS.sans : "system-ui,sans-serif"};visibility:hidden;`;
    box.innerHTML = html;
    box.querySelectorAll("p,ul,ol").forEach((n) => (n.style.margin = "0 0 0.5em"));
    box.querySelectorAll(".math-block,.katex-display").forEach((n) => (n.style.margin = "0.3em 0"));
    document.body.appendChild(box);
    await document.fonts.ready;
    const w = Math.ceil(box.offsetWidth);
    const h = Math.ceil(box.offsetHeight);
    /* The off-screen parking position must not travel into the SVG, or the
       content is drawn outside the image and the result is blank. */
    box.style.position = "static";
    box.style.left = "";
    box.style.top = "";
    box.style.visibility = "visible";
    box.style.color = color;
    const markup = new XMLSerializer().serializeToString(box);
    box.remove();

    const scale = 2;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}">` +
      `<foreignObject x="0" y="0" width="${w}" height="${h}"><style>${css}</style>${markup}</foreignObject></svg>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();

    const out = document.createElement("canvas");
    out.width = w * scale;
    out.height = h * scale;
    const g = readbackContext(out);
    g.drawImage(img, 0, 0);
    /* inlined fonts can finish decoding just after the first paint */
    await new Promise((r) => setTimeout(r, 80));
    g.clearRect(0, 0, out.width, out.height);
    g.drawImage(img, 0, 0);
    return { src: out.toDataURL("image/png"), naturalW: w, naturalH: h };
  }

  async function pasteMathText(text) {
    try {
      notify("Rendering equation…");
      /* Pasted output becomes a rich *text* element, not a flat picture:
         double-click edits the markdown/maths source, and the font, size
         and colour controls re-render it. */
      const fontSize = state.style?.fontSize || 20;
      const fontFamily = state.style?.fontFamily || "sans";
      const stroke = state.style?.stroke || "#1e1e1e";
      const paintStroke = themedColor(stroke, state.style?.strokeTheme);
      const { src, naturalW, naturalH } = await mathTextToImage(text, paintStroke, { fontSize, fontFamily });
      if (state.editingId) commitText();
      const { w: vw, h: vh } = stageSize();
      const item = blankElement("text", wx(vw / 2) - naturalW / 2, wy(vh / 2) - naturalH / 2, 0, 0, state.style);
      item.rich = true;
      item.text = text;
      item.w = naturalW;
      item.h = naturalH;
      item.stroke = stroke;
      item.fontSize = fontSize;
      item.fontFamily = fontFamily;
      const img = new Image();
      img.onload = () => render();
      img.src = src;
      richCache.set(item.id, { key: richKey(item), img, src });
      state.elements.push(item);
      state.selected = new Set([item.id]);
      state.tool = "select";
      syncToolUI();
      syncStyleUI();
      commitHistory();
      updateUI();
      render();
      scheduleSave();
      notify("Equation added · double-click to edit its text");
    } catch (err) {
      notify(err.message || "Could not render the equation");
    }
  }

  /* Ctrl+C in the AI answer yields markdown ($…$ maths, **bold**, headings). */
  function onAiAnswerCopy(event) {
    const md = aiSelectionMarkdown();
    if (!md) return;
    event.clipboardData.setData("text/plain", md);
    event.preventDefault();
  }

  async function insertImageFile(file, at = null) {
    try {
      const { src, naturalW, naturalH } = await readClipboardImage(file);
      addImage(src, naturalW, naturalH, at);
    } catch (err) {
      notify(err.message || "Could not add the image");
    }
  }

  async function insertImageFiles(files, at = null) {
    for (const [i, file] of files.entries()) {
      const point = at ? { x: at.x + i * 24, y: at.y + i * 24 } : null;
      await insertImageFile(file, point);
    }
  }

  async function ensureImages() {
    await Promise.all(
      state.elements
        .filter((item) => item.type === "image" && item.src)
        .map((item) => imageEntry(item.src).ready)
    );
  }

  /* --- PDF pages -------------------------------------------- */

  let pdfjsPromise = null;
  const pdf = { file: null, doc: null, at: null, busy: false, fetchController: null, choice: "all", compress: false };

  function loadPdfjs() {
    if (!pdfjsPromise) {
      pdfjsPromise = import(`${PDF_JS_ROOT}build/pdf.min.mjs`)
        .then((lib) => {
          lib.GlobalWorkerOptions.workerSrc = `${PDF_JS_ROOT}build/pdf.worker.min.mjs`;
          return lib;
        })
        .catch((err) => {
          pdfjsPromise = null;
          throw new Error(`PDF support could not be loaded — check your connection and try again. (${err.message})`);
        });
    }
    return pdfjsPromise;
  }

  function setPdfNote(text, tone = "") {
    el.pdfNote.textContent = text;
    el.pdfNote.dataset.tone = tone;
  }

  function isPdfUrl(str) {
    if (!str || typeof str !== "string") return false;
    const s = str.trim();
    if (!/^https?:\/\//i.test(s) && !/^(?:www\.)?arxiv\.org\//i.test(s)) return false;
    return (
      /arxiv\.org\/(?:pdf|abs)\//i.test(s) ||
      /\.pdf(?:[?#]|$)/i.test(s) ||
      /\/pdf(?:\/|[?#]|$)/i.test(s) ||
      /openreview\.net\/pdf/i.test(s) ||
      /(?:biorxiv|medrxiv)\.org\/content\/.*\.pdf/i.test(s)
    );
  }

  function closePdfPanel({ focus = true } = {}) {
    if (pdf.busy) return;
    if (pdf.fetchController) {
      try { pdf.fetchController.abort(); } catch {}
      pdf.fetchController = null;
    }
    const wasOpen = !el.pdfPanel.hidden;
    el.pdfPanel.hidden = true;
    el.pdfNote.dataset.tone = "";
    el.pdfPages.value = "";
    el.pdfPages.disabled = true;
    el.pdfImport.disabled = true;
    el.pdfCancel.disabled = false;
    if (el.pdfUrlRow) el.pdfUrlRow.hidden = true;
    if (el.pdfUrlInput) el.pdfUrlInput.value = "";
    if (el.pdfExtractRow) el.pdfExtractRow.hidden = true;
    if (el.pdfFieldWrap) el.pdfFieldWrap.hidden = false;
    pdf.file = null;
    pdf.at = null;
    pdf.compress = false;
    pdf.choice = "all";
    const doc = pdf.doc;
    pdf.doc = null;
    if (doc) doc.destroy?.();
    /* Hand the keyboard back so tool shortcuts work right after an import. */
    if (wasOpen && focus && state.isOpen) canvas.focus({ preventScroll: true });
  }

  function promptPdfImport() {
    if (!state.isOpen) return;
    if (pdf.busy) {
      notify("Hold on — still importing the previous PDF");
      return;
    }
    if (state.editingId) commitText();
    if (state.exportMode) cancelExport();
    closePdfPanel({ focus: false });
    /* Warm up pdf.js while the visitor types a link or picks a file, so the
       first import does not stall on a cold 1.7 MB download. */
    loadPdfjs().catch(() => {});

    el.pdfPanel.hidden = false;
    el.pdfUrlRow.hidden = false;
    el.pdfExtractRow.hidden = true;
    el.pdfFieldWrap.hidden = true;
    el.pdfName.textContent = "Import a PDF";
    el.pdfMeta.textContent = "";
    el.pdfImport.hidden = true;
    el.pdfImport.disabled = true;
    el.pdfCancel.disabled = false;
    setPdfNote("Choose a PDF from your computer — the pages are added to your drawing.");
    el.pdfUrlInput.value = "";
    el.pdfUrlInput.focus({ preventScroll: true });
  }

  async function importPdfFromUrl(urlStr, at = null) {
    if (!state.isOpen || !urlStr) return;
    if (pdf.busy) {
      notify("Hold on — still importing the previous PDF");
      return;
    }
    if (state.editingId) commitText();
    if (state.exportMode) cancelExport();
    closePdfPanel({ focus: false });

    let url = urlStr.trim();
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    url = url
      .replace(/arxiv\.org\/abs\/([0-9.]+)(?:v\d+)?(?:\.pdf)?/i, "arxiv.org/pdf/$1.pdf")
      .replace(/arxiv\.org\/pdf\/([0-9.]+)(?:v\d+)?(?!\.pdf)$/i, "arxiv.org/pdf/$1.pdf");

    // Display title derived from URL
    let displayName = "paper.pdf";
    try {
      const parsed = new URL(url);
      displayName = parsed.pathname.split("/").filter(Boolean).pop() || "paper.pdf";
      if (!/\.pdf$/i.test(displayName)) displayName += ".pdf";
    } catch {}

    el.pdfPanel.hidden = false;
    el.pdfUrlRow.hidden = true;
    el.pdfExtractRow.hidden = true;
    el.pdfFieldWrap.hidden = true;
    el.pdfName.textContent = displayName;
    el.pdfMeta.textContent = "downloading…";
    el.pdfPages.value = "";
    el.pdfPages.disabled = true;
    el.pdfImport.hidden = false;
    el.pdfImport.disabled = true;
    el.pdfCancel.disabled = false;
    setPdfNote("Fetching PDF paper from link…");

    const controller = new AbortController();
    pdf.fetchController = controller;
    pdf.at = at;
    /* The proxy gives up on slow hosts; stop the spinner here too so a
       stalled download never leaves the panel saying "Fetching…". */
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 45000);

    try {
      /* The host caps each response near 4 MB, so fetch in pieces and
         stitch them back together. */
      const parts = [];
      let received = 0;
      let totalSize = 0;
      do {
        const res = await fetch(`/api/proxy-pdf?url=${encodeURIComponent(url)}&start=${received}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `HTTP ${res.status}: Failed to download PDF`);
        }
        const xFilename = res.headers.get("x-filename");
        if (xFilename && !parts.length) {
          try {
            displayName = decodeURIComponent(xFilename);
          } catch {}
        }
        totalSize = Number(res.headers.get("x-total-size")) || 0;
        const part = await res.blob();
        if (!part.size) throw new Error("The download stopped early");
        parts.push(part);
        received += part.size;
        if (totalSize > PDF_SMALL_BYTES) {
          el.pdfMeta.textContent = `downloading… ${Math.min(100, Math.round((received / totalSize) * 100))}%`;
        }
      } while (received < totalSize);
      const blob = new Blob(parts, { type: "application/pdf" });
      clearTimeout(timeout);
      if (controller.signal.aborted) return;
      pdf.fetchController = null;

      const file = new File([blob], displayName, { type: "application/pdf" });
      await openPdfDoc(file, at);
    } catch (err) {
      clearTimeout(timeout);
      if (err.name === "AbortError") {
        if (!timedOut) return;
        pdf.fetchController = null;
        pdf.file = null;
        el.pdfMeta.textContent = "failed";
        setPdfNote("That link took too long to download. Try the PDF's direct link, or pick the file from your computer.", "error");
        return;
      }
      pdf.fetchController = null;
      pdf.file = null;
      el.pdfMeta.textContent = "failed";
      setPdfNote(err.message || "Could not download that PDF paper.", "error");
    }
  }

  function setPdfChoice(choice, focusInput = true) {
    pdf.choice = choice;
    const doc = pdf.doc;
    const total = doc?.numPages || 1;
    const first = Math.min(total, PDF_MAX_PAGES);

    el.pdfChoiceAll.classList.toggle("is-active", choice === "all");
    el.pdfChoiceSome.classList.toggle("is-active", choice === "some");

    if (choice === "all") {
      el.pdfPages.value = first === 1 ? "1" : `1-${first}`;
      setPdfNote(
        total > PDF_MAX_PAGES
          ? `All pages selected (first ${PDF_MAX_PAGES} of ${total}) · choose 'Some pages' to specify.`
          : `All ${total} pages selected · click 'Some pages' if you only need certain pages.`
      );
    } else {
      setPdfNote(`Enter page numbers (e.g. 1-3, 5) up to ${total}.`);
      if (focusInput) {
        el.pdfPages.focus({ preventScroll: true });
        el.pdfPages.select();
      }
    }
  }

  async function openPdfDoc(file, at = null) {
    pdf.file = file;
    pdf.compress = file.size > PDF_SMALL_BYTES;
    pdf.at = at;
    el.pdfPanel.hidden = false;
    el.pdfUrlRow.hidden = true;
    el.pdfExtractRow.hidden = true;
    el.pdfFieldWrap.hidden = false;
    el.pdfName.textContent = file.name || "document.pdf";
    el.pdfMeta.textContent = "";
    el.pdfPages.value = "";
    el.pdfPages.disabled = true;
    el.pdfImport.hidden = false;
    el.pdfImport.disabled = true;
    el.pdfCancel.disabled = false;
    setPdfNote("Opening the document…");

    try {
      const data = await file.arrayBuffer();
      const pdfjs = await loadPdfjs();
      const doc = await pdfjs.getDocument({
        data,
        cMapUrl: `${PDF_JS_ROOT}cmaps/`,
        cMapPacked: true,
        iccUrl: `${PDF_JS_ROOT}iccs/`,
        standardFontDataUrl: `${PDF_JS_ROOT}standard_fonts/`,
        wasmUrl: `${PDF_JS_ROOT}wasm/`,
      }).promise;

      /* The panel may have been closed while the document loaded. */
      if (pdf.file !== file) {
        doc.destroy?.();
        return;
      }

      pdf.doc = doc;
      const total = doc.numPages;
      const first = Math.min(total, PDF_MAX_PAGES);
      el.pdfMeta.textContent = `${total} page${total === 1 ? "" : "s"}`;
      el.pdfPages.value = first === 1 ? "1" : `1-${first}`;
      el.pdfPages.disabled = false;
      el.pdfImport.disabled = false;

      el.pdfExtractRow.hidden = false;
      setPdfChoice("all", false);

      el.pdfPages.focus({ preventScroll: true });
      el.pdfPages.select();
    } catch (err) {
      pdf.file = null;
      el.pdfMeta.textContent = "could not open";
      setPdfNote(err.message || "That PDF could not be opened.", "error");
    }
  }

  async function openPdfPanel(file, at = null) {
    if (!state.isOpen || !file) return;
    if (pdf.busy) {
      notify("Hold on — still importing the previous PDF");
      return;
    }
    if (state.editingId) commitText();
    if (state.exportMode) cancelExport();
    closePdfPanel({ focus: false });
    await openPdfDoc(file, at);
  }

  function parsePageRange(text, total) {
    const pages = [];
    for (const part of String(text || "").split(/[,;\s]+/).filter(Boolean)) {
      const match = part.match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
      if (!match) return [];
      const from = Number(match[1]);
      const to = match[2] ? Number(match[2]) : from;
      if (from < 1 || to < from || to > total) return [];
      for (let p = from; p <= to; p++) if (!pages.includes(p)) pages.push(p);
    }
    return pages;
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode that page"));
      }, type, quality);
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read that page"));
      reader.readAsDataURL(blob);
    });
  }

  async function importPdfPages() {
    const doc = pdf.doc;
    if (!doc || pdf.busy) return;
    const total = doc.numPages;
    const pages = parsePageRange(el.pdfPages.value, total);
    if (!pages.length) {
      setPdfNote(`Use page numbers from 1 to ${total}, like 1-3 or 2, 5.`, "error");
      el.pdfPages.focus({ preventScroll: true });
      return;
    }
    if (pages.length > PDF_MAX_PAGES) {
      setPdfNote(`That is ${pages.length} pages — import at most ${PDF_MAX_PAGES} at once.`, "error");
      return;
    }

    pdf.busy = true;
    el.pdfPages.disabled = true;
    el.pdfImport.disabled = true;
    el.pdfCancel.disabled = true;

    const made = [];
    let inlineFallback = false;
    try {
      for (const [index, num] of pages.entries()) {
        setPdfNote(`Rendering page ${num} · ${index + 1} of ${pages.length}…`);
        const page = await doc.getPage(num);
        try {
          const base = page.getViewport({ scale: 1 });
          const shrink = pdf.compress ? PDF_COMPRESSED_SCALE : 1;
          const widthScale = (PDF_RENDER_WIDTH * shrink) / Math.max(1, base.width);
          const edgeScale = (PDF_RENDER_MAX_EDGE * shrink) / Math.max(base.width, base.height);
          const scale = clamp(Math.min(widthScale, edgeScale), 0.5, 8);
          const viewport = page.getViewport({ scale });
          const bitmap = document.createElement("canvas");
          bitmap.width = Math.max(1, Math.round(viewport.width));
          bitmap.height = Math.max(1, Math.round(viewport.height));
          const g = readbackContext(bitmap, { alpha: false });
          g.fillStyle = "#ffffff";
          g.fillRect(0, 0, bitmap.width, bitmap.height);
          await page.render({ canvasContext: g, viewport }).promise;

          let textItems = [];
          try {
            const textContent = await page.getTextContent();
            for (const item of textContent.items) {
              if (!item.str || !item.str.trim()) continue;
              const tx = item.transform[4];
              const ty = item.transform[5];
              const fontHeight = Math.hypot(item.transform[2], item.transform[3]) || 12;
              const itemWidth = item.width || 0;
              /* PDF.js v6 removed convertToViewportRectangle(); map the two
                 corners separately so text can still be selected on the page. */
              const [x1, y1] = viewport.convertToViewportPoint(tx, ty);
              const [x2, y2] = viewport.convertToViewportPoint(tx + itemWidth, ty + fontHeight);
              const rx = Math.min(x1, x2) / viewport.width;
              const ry = Math.min(y1, y2) / viewport.height;
              const rw = Math.abs(x2 - x1) / viewport.width;
              const rh = Math.abs(y2 - y1) / viewport.height;
              textItems.push({
                text: item.str,
                rx, ry, rw, rh,
              });
            }
          } catch (e) {
            console.warn("Could not extract text items:", e);
          }

          /* PNG keeps PDF text and fine rules sharp. JPEG's block
             compression was visibly smearing glyph edges, especially
             once the bitmap was scaled for display. */
          const blob = pdf.compress
            ? await canvasToBlob(bitmap, "image/jpeg", PDF_COMPRESSED_QUALITY)
            : await canvasToBlob(bitmap, "image/png");
          let src;
          try {
            const id = `pdf-${Date.now().toString(36)}-${num}-${Math.random().toString(36).slice(2, 7)}`;
            await putImageBlob(id, blob);
            src = `${IMAGE_DB_PREFIX}${id}`;
          } catch {
            src = await blobToDataUrl(blob);
            inlineFallback = true;
          }
          made.push({ src, w: bitmap.width, h: bitmap.height, textItems, pageNum: num });
        } finally {
          page.cleanup();
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    } catch (err) {
      pdf.busy = false;
      el.pdfPages.disabled = false;
      el.pdfImport.disabled = false;
      el.pdfCancel.disabled = false;
      setPdfNote(err.message || "Could not render that PDF.", "error");
      return;
    }

    pdf.busy = false;
    const at = pdf.at;
    const compressed = pdf.compress;
    closePdfPanel();
    if (!made.length) {
      notify("No pages were rendered");
      return;
    }
    addPdfPages(made, at);
    if (compressed) {
      notify("The PDF size was > 4MB, compressed for easy import. Download and import for the original quality.", 6000);
      return;
    }
    notify(
      inlineFallback
        ? `${made.length} page${made.length === 1 ? "" : "s"} added · browser storage was full, kept inline`
        : `${made.length} page${made.length === 1 ? "" : "s"} added · draw on top, then export the area`
    );
  }

  function addPdfPages(pages, at = null) {
    const { w: vw, h: vh } = stageSize();
    const width = Math.max(240, Math.min(PDF_DISPLAY_WIDTH, vw - 120));
    const gap = 28;
    const firstH = Math.round(width * (pages[0].h / pages[0].w));
    const cx = at ? at.x : wx(vw / 2);
    const cy = at ? at.y : wy(vh / 2);
    const x = Math.round(cx - width / 2);
    let y = Math.round(cy - firstH / 2);

    const items = pages.map((page) => {
      const h = Math.max(1, Math.round(width * (page.h / page.w)));
      const item = {
        id: uid(),
        type: "image",
        src: page.src,
        x,
        y,
        w: width,
        h,
        opacity: 1,
        seed: (Math.random() * 2147483647) | 0,
        pdfMeta: {
          pageNum: page.pageNum,
          textItems: page.textItems || [],
          fileName: pdf.file?.name || "document.pdf",
          cpuRendered: true,
        },
      };
      y += h + gap;
      return item;
    });

    /* Pages go underneath existing strokes so annotations stay on top. */
    state.elements = [...items, ...state.elements];
    state.selected = new Set(items.map((item) => item.id));
    state.tool = "select";
    syncToolUI();
    syncStyleUI();
    commitHistory();
    updateUI();
    render();
    scheduleSave();
    revealBounds(boundsOf(items[0]));
  }

  function revealBounds(b) {
    const { w } = stageSize();
    if (w < 2) return;
    const pad = 40;
    const z = clamp(Math.min(state.view.zoom, (w - pad * 2) / Math.max(1, b.w)), MIN_ZOOM, MAX_ZOOM);
    state.view.zoom = z;
    state.view.x = b.x - pad / z;
    state.view.y = b.y - pad / z;
    updateZoomLabel();
    render();
    scheduleSave();
  }

  /* --- persistence ----------------------------------------- */

  /* Scenes are written to the browser store (IndexedDB), so a note keeps its
     drawing after the tab is closed. */
  async function writeScene() {
    if (!state.key || !sceneReady) return;
    const key = state.key;
    try {
      const data = JSON.stringify({
        elements: state.elements,
        view: state.view,
        style: state.style,
        savedAt: Date.now(),
      });
      await kvSet(key, data);
      if (state.key === key) setStatus("saved", "saved");
    } catch {
      setStatus("not saved", "error");
    }
  }

  function scheduleSave(delay = 400) {
    setStatus("saving…", "dirty");
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => { writeScene(); }, delay);
  }

  function flushScene() {
    clearTimeout(state.saveTimer);
    writeScene();
  }

  async function readScene(key) {
    try {
      const raw = await kvGet(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function applyScene(data) {
    state.elements = Array.isArray(data?.elements) ? data.elements : [];
    /* Scenes saved before auto-sizing may carry a fixed text width, and
       connectors used to know only "curved or not" plus a single implied
       arrowhead. Bring both shapes of old data up to date. */
    for (const item of state.elements) {
      item.strokeTheme = normalizeThemeOrigin(item.strokeTheme);
      item.fillTheme = normalizeThemeOrigin(item.fillTheme);
      if (item.type === "text") markMathText(item);
      if (item.type === "line" || item.type === "arrow") {
        item.pathStyle = pathStyleOf(item);
        if (!ARROWHEADS.includes(item.startArrowhead)) item.startArrowhead = "none";
        if (!ARROWHEADS.includes(item.endArrowhead)) {
          item.endArrowhead = item.type === "arrow" ? "arrow" : "none";
        }
      }
    }
    routeBoundArrows();
    const v = data?.view;
    state.view = v && isNum(v.x) && isNum(v.y) && isNum(v.zoom)
      ? { x: v.x, y: v.y, zoom: clamp(v.zoom, MIN_ZOOM, MAX_ZOOM) }
      : { x: 0, y: 0, zoom: 1 };
    if (data?.style) state.style = { ...state.style, ...data.style };
    state.style.strokeTheme = normalizeThemeOrigin(state.style.strokeTheme);
    state.style.fillTheme = normalizeThemeOrigin(state.style.fillTheme);

    state.selected.clear();
    state.action = null;
    state.draft = null;
    state.pending = null;
    state.bindHover = null;
    state.bindAnchor = null;
    state.marquee = null;
    state.exportMode = false;
    state.exportRect = null;
    state.exportMarkdown = "";
    el.exportPanel.hidden = true;
    el.sceneExportPanel.hidden = true;
    closeTextEditor();
    resetHistory();
    syncStyleUI();
    updateUI();
    setStatus(data ? "saved" : "new drawing", data ? "saved" : "dirty");
    render();
    repairDarkPdfPages();
  }

  /* Switching notes is asynchronous because the scene comes from IndexedDB.
     `sceneLoad` tracks the newest request so a slower read for the previous
     note cannot overwrite the one now on screen. */
  let sceneLoad = Promise.resolve();
  let sceneToken = 0;
  /* A save must not land before the stored scene has been read, or an empty
     canvas would overwrite the drawing that is still loading. */
  let sceneReady = true;

  function setSlug(slug, { migrate = false, reset = false } = {}) {
    const next = slug || null;
    const nextKey = keyFor(next);
    if (nextKey === state.key && !reset) return sceneLoad;

    const oldKey = state.key;
    if (oldKey) flushScene();
    if (!el.pdfPanel.hidden) closePdfPanel({ focus: false });

    if (reset) {
      sceneToken += 1;
      sceneReady = true;
      kvRemove(nextKey).catch(() => {});
      state.elements = [];
      state.selected.clear();
      state.view = { x: 0, y: 0, zoom: 1 };
      state.action = null;
      state.draft = null;
      state.marquee = null;
      state.exportMode = false;
      state.exportRect = null;
      state.exportMarkdown = "";
      el.exportPanel.hidden = true;
      el.sceneExportPanel.hidden = true;
      closeTextEditor();
      state.slug = next;
      state.key = nextKey;
      resetHistory();
      syncStyleUI();
      updateUI();
      setStatus("new drawing", "dirty");
      render();
      scheduleSave();
      return sceneLoad;
    }

    /* First save of a brand-new note: move the scratch scene to the real
       key. Keep the in-memory state (and any open export panel) because the
       scene itself did not change. */
    if (migrate && !state.slug && next) {
      sceneToken += 1;
      sceneReady = true;
      sceneLoad = (async () => {
        const data = await kvGet(oldKey);
        if (data && !(await kvGet(nextKey))) {
          await kvSet(nextKey, data);
          await kvRemove(oldKey);
        }
      })().catch(() => {});
      state.slug = next;
      state.key = nextKey;
      scheduleSave();
      return sceneLoad;
    }

    state.slug = next;
    state.key = nextKey;
    const token = ++sceneToken;
    const key = nextKey;
    sceneReady = false;
    sceneLoad = (async () => {
      try {
        const data = await readScene(key);
        if (token !== sceneToken || state.key !== key) return;
        applyScene(data);
        if (state.isOpen) requestAnimationFrame(resize);
      } finally {
        if (token === sceneToken) sceneReady = true;
      }
    })().catch(() => {});
    return sceneLoad;
  }

  /* Deleting a note removes its drawing from the browser store too. */
  function dropScene(slug) {
    return kvRemove(keyFor(slug)).catch(() => {});
  }

  function resetHistory() {
    state.history = [JSON.stringify(state.elements)];
    state.historyIndex = 0;
    updateUndoRedo();
  }

  function commitHistory() {
    const snap = JSON.stringify(state.elements);
    if (snap === state.history[state.historyIndex]) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snap);
    if (state.history.length > 100) state.history.shift();
    state.historyIndex = state.history.length - 1;
    updateUndoRedo();
    scheduleSave();
  }

  /* One undo step for a single element just added on top. Serialising the
     whole scene includes every embedded PDF page and screenshot, which is
     far too slow to repeat after each letter written on the tablet. */
  function commitAppended(item) {
    const last = state.history[state.historyIndex];
    if (typeof last !== "string" || !last.endsWith("]")
      || state.elements[state.elements.length - 1] !== item) {
      commitHistory();
      return;
    }
    const head = last.slice(0, -1);
    const snap = `${head}${head === "[" ? "" : ","}${JSON.stringify(item)}]`;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snap);
    if (state.history.length > 100) state.history.shift();
    state.historyIndex = state.history.length - 1;
    updateUndoRedo();
  }

  function restoreSnapshot(index) {
    if (index < 0 || index >= state.history.length) return;
    state.historyIndex = index;
    state.elements = JSON.parse(state.history[index]);
    routeBoundArrows();
    state.selected.clear();
    state.action = null;
    state.draft = null;
    state.marquee = null;
    closeTextEditor();
    syncStyleUI();
    updateUI();
    render();
    scheduleSave();
  }

  function undo() {
    if (state.historyIndex <= 0) return;
    restoreSnapshot(state.historyIndex - 1);
  }

  function redo() {
    if (state.historyIndex >= state.history.length - 1) return;
    restoreSnapshot(state.historyIndex + 1);
  }

  /* --- sizing and coordinates ------------------------------ */

  function stageSize() {
    const r = stage.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const pw = Math.max(1, Math.round(r.width * dpr));
    const ph = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    if (laserCanvas) {
      if (laserCanvas.width !== pw || laserCanvas.height !== ph) {
        laserCanvas.width = pw;
        laserCanvas.height = ph;
      }
      state.laser.dpr = dpr;
    }
    if (flowCanvas) {
      if (flowCanvas.width !== pw || flowCanvas.height !== ph) {
        flowCanvas.width = pw;
        flowCanvas.height = ph;
      }
      state.flow.dpr = dpr;
    }
    if (padCursorCanvas) {
      if (padCursorCanvas.width !== pw || padCursorCanvas.height !== ph) {
        padCursorCanvas.width = pw;
        padCursorCanvas.height = ph;
        padCursorDrawn = null;
      }
    }
    if (padInkCanvas) {
      if (padInkCanvas.width !== pw || padInkCanvas.height !== ph) {
        padInkCanvas.width = pw;
        padInkCanvas.height = ph;
      }
    }
    state.dpr = dpr;
    render();
    drawPadCursor();

    if (el.aiExplainCard && !el.aiExplainCard.hidden) {
      if (aiCardUserMoved) {
        const left = parseFloat(el.aiExplainCard.style.left) || 0;
        const top = parseFloat(el.aiExplainCard.style.top) || 0;
        const pos = clampAiCard(left, top);
        el.aiExplainCard.style.left = `${pos.left}px`;
        el.aiExplainCard.style.top = `${pos.top}px`;
      } else if (activeAiHighlight) {
        positionAiExplainCard(activeAiHighlight.bounds);
      }
    }
  }

  const sx = (wx) => (wx - state.view.x) * state.view.zoom;
  const sy = (wy) => (wy - state.view.y) * state.view.zoom;
  const wx = (px) => px / state.view.zoom + state.view.x;
  const wy = (py) => py / state.view.zoom + state.view.y;

  function pointerPos(event) {
    const r = canvas.getBoundingClientRect();
    const px = event.clientX - r.left;
    const py = event.clientY - r.top;
    return { px, py, x: wx(px), y: wy(py) };
  }

  /* --- laser pointer --------------------------------------- */

  /* Each trail point cools off on its own clock, so the line fades from
     the tail while the newest part stays bright. */
  function drawLaser(now = performance.now()) {
    if (!laserCtx) return;
    const live = state.laser;
    const dpr = live.dpr || state.dpr || 1;
    const w = laserCanvas.width / dpr;
    const h = laserCanvas.height / dpr;
    if (!w || !h) return;

    laserCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    laserCtx.clearRect(0, 0, w, h);
    if (live.points.length) {
      live.points = live.points.filter((p) => now - p.t <= LASER_LIFETIME);
    }

    laserCtx.save();
    laserCtx.lineCap = "round";
    laserCtx.lineJoin = "round";
    for (let i = 1; i < live.points.length; i++) {
      const a = live.points[i - 1];
      const b = live.points[i];
      /* Never join a new press to a trail left by an earlier one. */
      if (a.stroke !== b.stroke) continue;
      const fade = clamp(1 - (now - b.t) / LASER_LIFETIME, 0, 1);
      if (fade <= 0) continue;
      const ax = sx(a.x);
      const ay = sy(a.y);
      const bx = sx(b.x);
      const by = sy(b.y);
      if (Math.hypot(bx - ax, by - ay) < 0.4) continue;

      laserCtx.strokeStyle = `rgba(255, 45, 35, ${0.22 * fade})`;
      laserCtx.lineWidth = 13 * (0.35 + 0.65 * fade);
      laserCtx.beginPath();
      laserCtx.moveTo(ax, ay);
      laserCtx.lineTo(bx, by);
      laserCtx.stroke();

      laserCtx.strokeStyle = `rgba(255, 96, 78, ${0.95 * fade})`;
      laserCtx.lineWidth = 2.6;
      laserCtx.beginPath();
      laserCtx.moveTo(ax, ay);
      laserCtx.lineTo(bx, by);
      laserCtx.stroke();
    }

    if (live.active && !live.pressed && live.pointer && now - live.pointer.t >= LASER_LIFETIME) {
      live.active = false;
      live.pointer = null;
    }
    if (live.active && live.pointer) {
      const px = live.pointer.px;
      const py = live.pointer.py;
      /* A held pointer stays lit even when the hand stops moving. */
      const fade = live.pressed ? 1 : clamp(1 - (now - live.pointer.t) / LASER_LIFETIME, 0, 1);
      const halo = laserCtx.createRadialGradient(px, py, 0, px, py, 17);
      halo.addColorStop(0, `rgba(255, 255, 255, ${0.95 * fade})`);
      halo.addColorStop(0.16, `rgba(255, 96, 78, ${0.92 * fade})`);
      halo.addColorStop(0.5, `rgba(255, 45, 35, ${0.32 * fade})`);
      halo.addColorStop(1, "rgba(255, 45, 35, 0)");
      laserCtx.fillStyle = halo;
      laserCtx.beginPath();
      laserCtx.arc(px, py, 17, 0, Math.PI * 2);
      laserCtx.fill();
      laserCtx.fillStyle = `rgba(255, 255, 255, ${fade})`;
      laserCtx.beginPath();
      laserCtx.arc(px, py, 2.3, 0, Math.PI * 2);
      laserCtx.fill();
    }
    laserCtx.restore();
  }

  function laserFrame(now) {
    state.laser.raf = 0;
    drawLaser(now);
    if (state.laser.points.length || state.laser.active) startLaserLoop();
  }

  function startLaserLoop() {
    if (!laserCtx || state.laser.raf) return;
    state.laser.raf = requestAnimationFrame(laserFrame);
  }

  function addLaserPoint(x, y, px, py) {
    const live = state.laser;
    if (!live.pressed) return;
    const now = performance.now();
    const last = live.points[live.points.length - 1];
    const step = LASER_MIN_STEP / state.view.zoom;
    if (!last || Math.hypot(x - last.x, y - last.y) >= step) {
      live.points.push({ x, y, t: now, stroke: live.stroke });
      if (live.points.length > 300) live.points.shift();
    }
    live.active = true;
    live.pointer = { px, py, t: now };
    /* The loop paints before the next frame; drawing here as well would
       repaint the trail once per sample. */
    startLaserLoop();
  }

  /* Letting go stops the pointer where it is and starts the fade from that
     moment, so the dot and the trail cool off together instead of blinking
     out. */
  function releaseLaser() {
    const live = state.laser;
    if (!live.pressed) return;
    live.pressed = false;
    if (live.pointer) live.pointer.t = performance.now();
    drawLaser();
    if (live.points.length || live.active) startLaserLoop();
  }

  function clearLaser() {
    const live = state.laser;
    live.points = [];
    live.active = false;
    live.pressed = false;
    live.pointer = null;
    if (live.raf) cancelAnimationFrame(live.raf);
    live.raf = 0;
    drawLaser();
  }

  /* --- dotted flow ----------------------------------------- */

  function hasFlowItems() {
    return state.elements.some(isFlowAnimated);
  }

  function flowActive() {
    return !!flowCtx
      && state.isOpen
      && !state.exportMode
      && document.visibilityState !== "hidden"
      && hasFlowItems();
  }

  /* Only the dotted strokes are painted here. Their arrowheads stay on the
     main canvas, so every frame touches a handful of paths, not the scene. */
  function drawFlow(now = performance.now()) {
    if (!flowCtx) return;
    const dpr = state.flow.dpr || state.dpr || 1;
    const w = flowCanvas.width / dpr;
    const h = flowCanvas.height / dpr;
    flowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flowCtx.clearRect(0, 0, w, h);
    if (!flowActive()) return;

    const z = state.view.zoom;
    const cycle = (now % FLOW_PERIOD) / FLOW_PERIOD;
    flowCtx.save();
    flowCtx.translate(-state.view.x * z, -state.view.y * z);
    flowCtx.scale(z, z);
    for (const item of state.elements) {
      if (!isFlowAnimated(item)) continue;
      drawElement(flowCtx, item, {
        strokeOnly: true,
        phase: -cycle * flowDashPeriod(item),
      });
    }
    flowCtx.restore();
  }

  function flowFrame(now) {
    state.flow.raf = 0;
    drawFlow(now);
    if (flowActive()) state.flow.raf = requestAnimationFrame(flowFrame);
  }

  function syncFlowLoop() {
    if (!flowActive()) {
      if (state.flow.raf) cancelAnimationFrame(state.flow.raf);
      state.flow.raf = 0;
      drawFlow();
      return;
    }
    if (!state.flow.raf) state.flow.raf = requestAnimationFrame(flowFrame);
  }

  function stopFlowLoop() {
    if (state.flow.raf) cancelAnimationFrame(state.flow.raf);
    state.flow.raf = 0;
    drawFlow();
  }

  /* --- drawing primitives ---------------------------------- */

  function traceBox(g, item) {
    const { x, y, w, h } = item;
    if (item.type === "rect") {
      const r = cornerRadius(item);
      if (r > 0.01) {
        traceRoundedPolygon(g, boxVertices(item), r);
      } else {
        g.beginPath();
        g.rect(x, y, w, h);
      }
    } else if (item.type === "diamond") {
      traceRoundedPolygon(g, boxVertices(item), cornerRadius(item));
    } else {
      g.beginPath();
      g.ellipse(
        x + w / 2, y + h / 2,
        Math.max(0.01, w / 2), Math.max(0.01, h / 2),
        0, 0, Math.PI * 2
      );
    }
  }

  function applyStroke(g, item, phase = 0) {
    g.strokeStyle = item.stroke;
    g.lineWidth = Math.max(0.5, item.strokeWidth);
    g.lineJoin = "round";
    g.lineCap = "round";
    g.lineDashOffset = phase;
    const sw = Math.max(1, item.strokeWidth);
    if (item.strokeStyle === "dashed") g.setLineDash([sw * 4 + 4, sw * 3 + 3]);
    else if (item.strokeStyle === "dotted") g.setLineDash([0.5, sw * 2.4 + 3]);
    else g.setLineDash([]);
  }

  function fillBox(g, item) {
    if (!item.fill || item.fillStyle === "none") return;
    if (item.fillStyle === "solid") {
      g.fillStyle = item.fill;
      traceBox(g, item);
      g.fill();
      return;
    }
    /* Hachure: diagonal lines clipped to the shape. */
    const b = boundsOf(item);
    g.save();
    traceBox(g, item);
    g.clip();
    g.strokeStyle = item.fill;
    g.lineWidth = 1;
    g.setLineDash([]);
    g.globalAlpha *= 0.6;
    for (let i = -b.h; i < b.w + b.h; i += 7) {
      g.beginPath();
      g.moveTo(b.x + i, b.y);
      g.lineTo(b.x + i - b.h, b.y + b.h);
      g.stroke();
    }
    g.restore();
  }

  function outlinePoints(item, ellipseSteps = 40) {
    const { x, y, w, h } = item;
    if (item.type === "rect" || item.type === "diamond") {
      return roundedPolygonPoints(boxVertices(item), cornerRadius(item), 8);
    }
    const pts = [];
    const cx = x + w / 2;
    const cy = y + h / 2;
    for (let i = 0; i < ellipseSteps; i++) {
      const a = (i / ellipseSteps) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * (w / 2), y: cy + Math.sin(a) * (h / 2) });
    }
    return pts;
  }

  function roughStroke(g, item, pts, closed, phase = 0) {
    const rand = mulberry32((item.seed || 1) >>> 0);
    const amp = item.roughness > 1 ? 1.9 : 1.2;
    const passes = item.roughness > 1 ? 3 : 2;
    const list = closed ? [...pts, pts[0]] : pts;
    g.save();
    applyStroke(g, item, phase);
    for (let pass = 0; pass < passes; pass++) {
      g.beginPath();
      for (let i = 0; i < list.length - 1; i++) {
        const a = list[i];
        const b = list[i + 1];
        const ax = a.x + (rand() - 0.5) * amp;
        const ay = a.y + (rand() - 0.5) * amp;
        const bx = b.x + (rand() - 0.5) * amp;
        const by = b.y + (rand() - 0.5) * amp;
        const mx = (ax + bx) / 2 + (rand() - 0.5) * amp * 2;
        const my = (ay + by) / 2 + (rand() - 0.5) * amp * 2;
        if (i === 0) g.moveTo(ax, ay);
        g.quadraticCurveTo(mx, my, bx, by);
      }
      g.stroke();
    }
    g.restore();
  }

  function drawBox(g, item, { skipStroke = false, strokeOnly = false, phase = 0 } = {}) {
    if (item.w <= 0 || item.h <= 0) return;
    if (!strokeOnly) fillBox(g, item);
    if (skipStroke) return;
    if (item.roughness > 0) {
      roughStroke(g, item, outlinePoints(item), true, phase);
    } else {
      applyStroke(g, item, phase);
      traceBox(g, item);
      g.stroke();
    }
  }

  /* End marks. Excalidraw offers the same small family of arrowheads and
   architects use all of them: open arrows for flow, filled triangles
   for direction, bars for "and then", dots for junctions. */
  function drawArrowHead(g, item, tip, from, kind) {
    if (!kind || kind === "none" || !from) return;
    const angle = Math.atan2(from.y - tip.y, from.x - tip.x);
    const len = 9 + item.strokeWidth * 2.2;
    applyStroke(g, item);
    if (kind === "bar") {
      const half = len * 0.5;
      g.beginPath();
      g.moveTo(tip.x + Math.cos(angle + Math.PI / 2) * half, tip.y + Math.sin(angle + Math.PI / 2) * half);
      g.lineTo(tip.x + Math.cos(angle - Math.PI / 2) * half, tip.y + Math.sin(angle - Math.PI / 2) * half);
      g.stroke();
      return;
    }
    if (kind === "dot") {
      g.fillStyle = item.stroke;
      g.beginPath();
      g.arc(tip.x, tip.y, Math.max(2, len * 0.32), 0, Math.PI * 2);
      g.fill();
      return;
    }
    if (kind === "triangle") {
      const spread = 0.44;
      g.fillStyle = item.stroke;
      g.beginPath();
      g.moveTo(tip.x, tip.y);
      g.lineTo(tip.x + Math.cos(angle - spread) * len, tip.y + Math.sin(angle - spread) * len);
      g.lineTo(tip.x + Math.cos(angle + spread) * len, tip.y + Math.sin(angle + spread) * len);
      g.closePath();
      g.fill();
      return;
    }
    const spread = 0.42;
    g.beginPath();
    g.moveTo(tip.x + Math.cos(angle - spread) * len, tip.y + Math.sin(angle - spread) * len);
    g.lineTo(tip.x, tip.y);
    g.lineTo(tip.x + Math.cos(angle + spread) * len, tip.y + Math.sin(angle + spread) * len);
    g.stroke();
  }

  function traceRoundedPolyline(g, pts, radius) {
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    if (pts.length < 3 || radius < 0.5) {
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      return;
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const next = pts[i + 1];
      const inLen = Math.hypot(cur.x - prev.x, cur.y - prev.y) || 1;
      const outLen = Math.hypot(next.x - cur.x, next.y - cur.y) || 1;
      const r = Math.min(radius, inLen / 2, outLen / 2);
      /* A rounded corner on a point that does not actually turn would
         bulge the line, so straight-through points stay square. */
      const turn = (cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x);
      if (Math.abs(turn) < 0.5 || r < 0.5) {
        g.lineTo(cur.x, cur.y);
        continue;
      }
      g.lineTo(cur.x + ((prev.x - cur.x) / inLen) * r, cur.y + ((prev.y - cur.y) / inLen) * r);
      g.quadraticCurveTo(
        cur.x, cur.y,
        cur.x + ((next.x - cur.x) / outLen) * r, cur.y + ((next.y - cur.y) / outLen) * r
      );
    }
    g.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }

  /* Sampled version of the same rounded path, for the sketchy stroke. */
  function roundedPolylinePoints(pts, radius) {
    if (pts.length < 3 || radius < 0.5) return pts; 
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const next = pts[i + 1];
      const inLen = Math.hypot(cur.x - prev.x, cur.y - prev.y) || 1;
      const outLen = Math.hypot(next.x - cur.x, next.y - cur.y) || 1;
      const r = Math.min(radius, inLen / 2, outLen / 2);
      const turn = (cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x);
      if (Math.abs(turn) < 0.5 || r < 0.5) {
        out.push({ ...cur });
        continue;
      }
      const entry = {
        x: cur.x + ((prev.x - cur.x) / inLen) * r,
        y: cur.y + ((prev.y - cur.y) / inLen) * r,
      };
      const exit = {
        x: cur.x + ((next.x - cur.x) / outLen) * r,
        y: cur.y + ((next.y - cur.y) / outLen) * r,
      };
      out.push(entry);
      out.push(...quadraticPoints(entry, cur, exit, 5).slice(1));
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  function drawPen(g, item, { skipStroke = false, phase = 0 } = {}) {
    const pts = absPoints(item);
    if (!pts.length || skipStroke) return;
    applyStroke(g, item, phase);

    /* A click with the pen is a dot, not an invisible zero-length path. */
    if (pts.length === 1) {
      g.fillStyle = item.stroke;
      g.beginPath();
      g.arc(pts[0].x, pts[0].y, Math.max(1, item.strokeWidth / 2), 0, Math.PI * 2);
      g.fill();
      return;
    }

    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      g.lineTo(pts[1].x, pts[1].y);
    } else {
      /* Quadratic smoothing through the midpoint of each segment —
         keeps the stroke soft without needing the full point list. */
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        g.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      g.lineTo(last.x, last.y);
    }
    g.stroke();
  }

  function drawLinear(g, item, { skipStroke = false, strokeOnly = false, phase = 0 } = {}) {
    const pts = absPoints(item);
    if (pts.length < 2) return;
    const style = pathStyleOf(item);
    const path = visualPoints(item);
    if (path.length < 2) return;

    if (!skipStroke) {
      if (item.roughness > 0) {
        roughStroke(
          g, item,
          style === "elbow" ? roundedPolylinePoints(path, ELBOW_CORNER) : path,
          false,
          phase
        );
      } else {
        applyStroke(g, item, phase);
        if (style === "elbow") traceRoundedPolyline(g, path, ELBOW_CORNER);
        else {
          g.beginPath();
          g.moveTo(path[0].x, path[0].y);
          for (let i = 1; i < path.length; i++) g.lineTo(path[i].x, path[i].y);
        }
        g.stroke();
      }
    }

    if (strokeOnly) return;

    /* Both ends can carry a mark, and the head follows the routed path's
       tangent rather than the chord of the element's anchor points. */
    const endKind = arrowheadOf(item, "end");
    const startKind = arrowheadOf(item, "start");
    if (endKind !== "none") {
      drawArrowHead(g, item, path[path.length - 1], path[path.length - 2], endKind);
    }
    if (startKind !== "none") {
      drawArrowHead(g, item, path[0], path[1], startKind);
    }
  }

  function drawHighlight(g, item) {
    const pts = absPoints(item);
    if (!pts.length) return;
    g.save();
    g.globalAlpha *= 0.42;
    /* Multiply keeps whatever is underneath readable, which is exactly
       what a marker over a PDF page or a screenshot should do. */
    g.globalCompositeOperation = "multiply";
    g.strokeStyle = item.stroke;
    g.lineWidth = Math.max(8, Math.max(1, item.strokeWidth) * 5);
    g.lineJoin = "round";
    g.lineCap = "butt";
    g.setLineDash([]);

    if (pts.length === 1) {
      g.beginPath();
      g.arc(pts[0].x, pts[0].y, g.lineWidth / 2, 0, Math.PI * 2);
      g.fillStyle = item.stroke;
      g.fill();
      g.restore();
      return;
    }

    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      g.lineTo(pts[1].x, pts[1].y);
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        g.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      g.lineTo(last.x, last.y);
    }
    g.stroke();
    g.restore();
  }

  /* Rendered bitmaps of rich text, keyed by element id. A bitmap is only
     valid for the text/size/font/colour it was made from; when any of
     those change it is re-rendered in the background. */
  const richCache = new Map();
  const richPending = new Map();
  const richKey = (item) => [item.text, item.fontSize, item.fontFamily, themedStroke(item)].join("\u0001");

  /* Text typed into the canvas takes the same rich path as a pasted
     equation when it carries $…$ or $$…$$ maths: markMathText flips the
     element to a rendered bitmap, and flips it back to plain glyphs when
     the delimiters are removed again. */
  function markMathText(item) {
    const hasMath = MATH_RE.test(item.text || "");
    if (hasMath && !item.rich) item.rich = true;
    if (!hasMath && item.rich) {
      item.rich = false;
      richCache.delete(item.id);
      richPending.delete(item.id);
    }
    if (item.rich) ensureRichRender(item);
    else refreshTextSize(item);
  }

  function ensureRichRender(item) {
    const key = richKey(item);
    if (richCache.get(item.id)?.key === key) return;
    if (richPending.get(item.id) === key) return;
    richPending.set(item.id, key);
    mathTextToImage(item.text, item.stroke, { fontSize: item.fontSize, fontFamily: item.fontFamily })
      .then(async ({ src, naturalW, naturalH }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const live = state.elements.find((e) => e.id === item.id);
        if (!live || richKey(live) !== key) return;
        richCache.set(item.id, { key, img, src });
        live.w = naturalW;
        live.h = naturalH;
        render();
        scheduleSave();
      })
      .catch((err) => {
        /* A bitmap of older text must not keep standing in for what the
           writer just typed; fall back to the source until a retry works. */
        if (richCache.get(item.id)?.key !== key) richCache.delete(item.id);
        notify(err.message || "Could not render the equation");
        render();
      });
  }

  function drawRichText(g, item) {
    const entry = richCache.get(item.id);
    const resizing = state.action?.kind === "resize" && state.action.item === item;
    if ((!entry || entry.key !== richKey(item)) && !resizing) ensureRichRender(item);
    /* Keep showing the previous bitmap until the new one is ready. Before
       the first one exists (or if rendering failed) the source text is
       still more useful than an empty gap. */
    if (!entry?.img || !entry.img.complete || !entry.img.naturalWidth) {
      drawPlainText(g, item);
      return;
    }
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(entry.img, item.x, item.y, item.w, item.h);
  }

  function drawPlainText(g, item) {
    const { lines } = textMetrics(item);
    g.font = fontSpec(item);
    g.fillStyle = item.stroke;
    g.textBaseline = "top";
    g.textAlign = item.textAlign === "center" ? "center" : item.textAlign === "right" ? "right" : "left";
    const x = item.x + (item.textAlign === "center" ? item.w / 2 : item.textAlign === "right" ? item.w : 0);
    const lh = lineHeight(item);
    for (let i = 0; i < lines.length; i++) {
      g.fillText(lines[i], x, item.y + i * lh);
    }
  }

  function drawText(g, item) {
    if (!item.text) return;
    if (item.rich) return drawRichText(g, item);
    drawPlainText(g, item);
  }

  function drawImageElement(g, item) {
    const img = item.src ? drawableImage(item.src) : null;
    if (!img) return;
    /* PDF pages and screenshots are usually downscaled to fit the
       canvas. High-quality resampling keeps their text from turning
       soft when they are drawn at display size. */
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, item.x, item.y, item.w, item.h);
  }

  function drawElement(g, item, opts = {}) {
    /* Resolve the theme colours on a copy. Every primitive below still reads
       stroke/fill, but the saved scene keeps the authored values. */
    const paint = paintForTheme(item, opts.theme);
    g.save();
    g.globalAlpha = clamp(paint.opacity ?? 1, 0, 1);
    if (paint.type === "text") drawText(g, paint);
    else if (paint.type === "image") drawImageElement(g, paint);
    else if (paint.type === "pen") drawPen(g, paint, opts);
    else if (paint.type === "highlight") drawHighlight(g, paint);
    else if (paint.type === "line" || paint.type === "arrow") drawLinear(g, paint, opts);
    else drawBox(g, paint, opts);
    g.restore();
  }

  const isDarkTheme = () => document.documentElement.getAttribute("data-theme") === "dark";

  function drawGrid(w, h) {
    const z = state.view.zoom;
    let step = GRID * z;
    while (step < 11) step *= 2;
    const startX = ((-state.view.x * z) % step + step) % step;
    const startY = ((-state.view.y * z) % step + step) % step;
    ctx.fillStyle = isDarkTheme() ? "rgba(255, 255, 255, 0.08)" : "rgba(72, 58, 34, 0.14)";
    for (let x = startX; x < w; x += step) {
      for (let y = startY; y < h; y += step) ctx.fillRect(x, y, 1, 1);
    }
  }

  function drawHandle(px, py) {
    const half = HANDLE / 2;
    ctx.fillStyle = isDarkTheme() ? "#191924" : "#fffdf7";
    ctx.strokeStyle = isDarkTheme() ? "#38bdf8" : "#0b62c4";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.rect(px - half, py - half, HANDLE, HANDLE);
    ctx.fill();
    ctx.stroke();
  }

  function drawSelection() {
    if (state.exportMode || state.editingId) return;
    const items = selected();
    if (!items.length) return;

    const z = state.view.zoom;
    ctx.save();
    ctx.strokeStyle = isDarkTheme() ? "#38bdf8" : "#0b62c4";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);

    if (items.length === 1) {
      const b = boundsOf(items[0]);
      ctx.strokeRect(sx(b.x) - 2, sy(b.y) - 2, b.w * z + 4, b.h * z + 4);
      ctx.setLineDash([]);
      for (const h of handlesFor(items[0])) drawHandle(sx(h.x), sy(h.y));
    } else {
      const b = unionBounds(items);
      ctx.strokeRect(sx(b.x) - 2, sy(b.y) - 2, b.w * z + 4, b.h * z + 4);
    }
    ctx.restore();
  }

  function drawBindHover() {
    if (!state.bindHover) return;
    const item = bindingById(state.bindHover);
    if (!item) return;
    const z = state.view.zoom;
    const dark = isDarkTheme();
    ctx.save();
    ctx.strokeStyle = "#0b62c4";
    ctx.lineWidth = 2 / z;
    ctx.setLineDash([]);
    ctx.translate(-state.view.x * z, -state.view.y * z);
    ctx.scale(z, z);
    if (item.type === "image") {
      ctx.beginPath();
      ctx.rect(item.x, item.y, item.w, item.h);
    } else {
      traceBox(ctx, item);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    /* Corner and edge anchors stay visible while a connector is hovering
       the shape; the one closest to the cursor fills in. */
    for (const anchor of connectionAnchors(item)) {
      const active = anchor.name === state.bindAnchor;
      ctx.beginPath();
      ctx.arc(sx(anchor.x), sy(anchor.y), active ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = active ? "#0b62c4" : dark ? "#191924" : "#fffdf7";
      ctx.strokeStyle = dark ? "#7dd3fc" : "#0b62c4";
      ctx.lineWidth = active ? 2.4 : 1.6;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMarquee() {
    if (state.action?.kind !== "marquee") return;
    const a = state.action.start;
    const b = state.action.current;
    const x = sx(Math.min(a.x, b.x));
    const y = sy(Math.min(a.y, b.y));
    const w = Math.abs(b.x - a.x) * state.view.zoom;
    const h = Math.abs(b.y - a.y) * state.view.zoom;
    ctx.save();
    ctx.fillStyle = "rgba(11, 98, 196, 0.07)";
    ctx.strokeStyle = "#0b62c4";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawExportOverlay() {
    if (!state.exportMode || !state.exportRect) return;
    const r = state.exportRect;
    const x = sx(r.x);
    const y = sy(r.y);
    const w = r.w * state.view.zoom;
    const h = r.h * state.view.zoom;
    const cw = canvas.width / state.dpr;
    const ch = canvas.height / state.dpr;

    ctx.save();
    ctx.fillStyle = "rgba(34, 29, 21, 0.11)";
    ctx.fillRect(0, 0, cw, y);
    ctx.fillRect(0, y + h, cw, ch - (y + h));
    ctx.fillRect(0, y, x, h);
    ctx.fillRect(x + w, y, cw - (x + w), h);
    ctx.strokeStyle = "#0b62c4";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawAiSelectOverlay() {
    if (state.action?.kind !== "ai-select") return;
    const a = state.action.start;
    const b = state.action.current;
    const x = sx(Math.min(a.x, b.x));
    const y = sy(Math.min(a.y, b.y));
    const w = Math.abs(b.x - a.x) * state.view.zoom;
    const h = Math.abs(b.y - a.y) * state.view.zoom;
    ctx.save();
    ctx.fillStyle = "rgba(124, 58, 237, 0.12)";
    ctx.strokeStyle = "#8b5cf6";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function render() {
    const dpr = state.dpr || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    if (!w || !h) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawGrid(w, h);

    const z = state.view.zoom;
    ctx.save();
    ctx.translate(-state.view.x * z, -state.view.y * z);
    ctx.scale(z, z);
    const splitFlow = !!flowCtx && !state.exportMode;
    for (const item of state.elements) {
      if (item.id === state.editingId || item === padLiveItem) continue;
      drawElement(ctx, item, { skipStroke: splitFlow && isFlowAnimated(item) });
    }
    if (state.draft) drawElement(ctx, state.draft);
    ctx.restore();

    drawBindHover();
    drawSelection();
    drawMarquee();
    drawExportOverlay();
    drawAiSelectOverlay();
    drawPadRegion();
    drawFlow();
    syncFlowLoop();
    drawLaser();
    drawPadInk();
  }

  /* Pad samples arrive in bursts. Apply every point immediately, but paint
     at most once per frame so a fast pen cannot queue up dozens of full
     diagram repaints. */
  function requestPadRender() {
    if (padRenderRaf) return;
    padRenderRaf = requestAnimationFrame(() => {
      padRenderRaf = 0;
      render();
    });
  }

  function cancelPadRender() {
    if (padRenderRaf) {
      cancelAnimationFrame(padRenderRaf);
      padRenderRaf = 0;
    }
  }

  /* Same idea for the overlays: the live stroke and the tablet's mark. */
  function requestPadInk() {
    if (padInkRaf) return;
    padInkRaf = requestAnimationFrame(() => {
      padInkRaf = 0;
      drawPadInk();
    });
  }

  function requestPadCursor() {
    if (padCursorRaf) return;
    padCursorRaf = requestAnimationFrame(() => {
      padCursorRaf = 0;
      drawPadCursor();
    });
  }

  /* --- chrome ---------------------------------------------- */

  function updateUndoRedo() {
    el.undo.disabled = state.historyIndex <= 0;
    el.redo.disabled = state.historyIndex >= state.history.length - 1;
  }

  function updateCount() {
    const n = state.elements.length;
    el.count.textContent = `${n} element${n === 1 ? "" : "s"}`;
    el.empty.hidden = n > 0 || !!state.editingId || state.exportMode || !!state.draft;
  }

  function updateZoomLabel() {
    el.zoomLabel.textContent = `${Math.round(state.view.zoom * 100)}%`;
  }

  function updateHint() {
    let text = "Drag to draw · Drop or paste an image or PDF · Space to pan · V R D O L A P K T E ⇧H X pick a tool · Alt-click overlapping elements";
    if (state.pending) {
      text = "Click to place the far end · drop it on a shape to connect · Esc to cancel";
    } else if (state.tool === "quote") {
      text = "Drag over the paper text you want to quote — it is copied, then paste it into the write pane · Esc to cancel";
    } else if (state.tool === "ai") {
      text = "Drag a box over lines, equations or figures to explain with AI · Esc to cancel";
    } else if (state.exportMode) {
      text = state.exportRect
        ? "Save to post, or copy/download the PNG · Esc to cancel"
        : "Drag a box around the diagram · Esc to cancel";
    } else if (state.tool === "text") {
      text = "Click to place text · Esc to finish";
    } else if (state.editingId) {
      text = "Type to write · font, size and colour are in the style panel · click elsewhere or Esc to finish";
    } else if (state.tool === "pen") {
      text = "Drag to draw freehand · V to select · Esc to finish";
    } else if (state.tool === "eraser") {
      text = "Drag over elements to erase them · one stroke is one undo · V to select";
    } else if (state.tool === "highlight") {
      text = "Drag over the page to highlight in a straight line (hold Alt for freehand) · pick a colour above · V to select";
    } else if (state.tool === "arrow" || state.tool === "line") {
      text = "Drag between shapes · ends snap to edges · Path \"elbow\" for right-angle flowcharts · Shift locks 45°";
    } else if (state.tool === "laser") {
      text = "Press and hold to point · the trail fades after you release · V to select";
    } else if (state.tool === "hand") {
      text = "Drag to pan · scroll to move";
    } else if (state.selected.size) {
      const picked = selected();
      const connector = picked.length === 1
        && (picked[0].type === "line" || picked[0].type === "arrow");
      text = connector
        ? "Drag an end to reconnect · double-click a straight/curved line to add a waypoint · Start/End marks above"
        : picked.length > 1
          ? "Drag to move · Merge in the style panel treats the selection as one element · Alt-click a member to reach it alone"
          : picked[0].group
            ? "Drag to move · Alt-click to reach one element inside the merged group"
            : "Drag to move · handles resize · double-click text to edit";
    }
    el.hint.textContent = text;
  }

  function updateUI() {
    updateUndoRedo();
    updateCount();
    updateZoomLabel();
    updateHint();
    el.export.disabled = state.elements.length === 0;
    el.export.setAttribute("aria-pressed", String(state.exportMode));
    if (el.exportScene) el.exportScene.disabled = state.elements.length === 0;
  }

  /* Excalidraw-style: the shortcut sits in the corner of each tool button. */
  function addToolKeyBadges() {
    root.querySelectorAll(".draw-tool[aria-keyshortcuts]").forEach((b) => {
      if (b.querySelector(".tool-key")) return;
      const key = (b.getAttribute("aria-keyshortcuts") || "").replace("Shift+", "⇧");
      const badge = document.createElement("span");
      badge.className = "tool-key";
      badge.textContent = key;
      badge.setAttribute("aria-hidden", "true");
      b.appendChild(badge);
    });
  }
  addToolKeyBadges();

  function syncToolUI() {
    root.querySelectorAll("[data-tool]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.tool === state.tool);
    });
    stage.classList.toggle("is-select", state.tool === "select");
    stage.classList.toggle("is-text", state.tool === "text");
    syncStylePanel();
  }

  /* The tools row folds away under the toolbar's chevron so the canvas can
     use the height; the choice is remembered for the next visit. */
  function setToolsCollapsed(collapsed, { persist = true } = {}) {
    root.classList.toggle("is-tools-collapsed", collapsed);
    if (el.toolsToggle) {
      el.toolsToggle.setAttribute("aria-expanded", String(!collapsed));
      el.toolsToggle.title = collapsed ? "Show drawing tools" : "Hide drawing tools";
    }
    if (!persist) return;
    try { localStorage.setItem(TOOLS_COLLAPSE_KEY, collapsed ? "1" : "0"); } catch {}
  }

  /* --- style panel placement -------------------------------- */

  function savePanelPrefs() {
    try { localStorage.setItem(STYLE_PANEL_KEY, JSON.stringify(panelPrefs)); } catch {}
  }

  /* Keep the card inside the drawing surface, whatever the window size. */
  function placeStylePanel(x, y) {
    if (!el.styles) return;
    const surface = root.getBoundingClientRect();
    const area = stage.getBoundingClientRect();
    const box = el.styles.getBoundingClientRect();
    /* Stay on the canvas itself, clear of the toolbar above and the status
       bar below. */
    const minX = area.left - surface.left + 6;
    const minY = area.top - surface.top + 6;
    const maxX = Math.max(minX, area.right - surface.left - box.width - 6);
    const maxY = Math.max(minY, area.bottom - surface.top - box.height - 6);
    panelPrefs.x = clamp(x, minX, maxX);
    panelPrefs.y = clamp(y, minY, maxY);
    el.styles.style.left = `${panelPrefs.x}px`;
    el.styles.style.top = `${panelPrefs.y}px`;
    el.styles.style.transform = "none";
  }

  function setStylePanelMinimized(minimized, { persist = true } = {}) {
    if (!el.styles) return;
    panelPrefs.minimized = minimized;
    el.styles.classList.toggle("is-minimized", minimized);
    if (el.stylePanelMin) {
      el.stylePanelMin.setAttribute("aria-expanded", String(!minimized));
      el.stylePanelMin.title = minimized ? "Expand style panel" : "Minimise style panel";
    }
    if (persist) savePanelPrefs();
  }

  function restorePanelPrefs() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STYLE_PANEL_KEY) || "null"); } catch {}
    if (!saved || typeof saved !== "object") return;
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      panelPrefs.x = saved.x;
      panelPrefs.y = saved.y;
      el.styles.style.left = `${saved.x}px`;
      el.styles.style.top = `${saved.y}px`;
      el.styles.style.transform = "none";
    }
    setStylePanelMinimized(Boolean(saved.minimized), { persist: false });
  }

  function initStylePanelDrag() {
    if (!el.stylePanelHead) return;
    el.stylePanelHead.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const surface = root.getBoundingClientRect();
      const box = el.styles.getBoundingClientRect();
      const start = { x: event.clientX, y: event.clientY };
      const origin = { x: box.left - surface.left, y: box.top - surface.top };
      const move = (e) => {
        placeStylePanel(origin.x + e.clientX - start.x, origin.y + e.clientY - start.y);
      };
      const end = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        el.stylePanelHead.classList.remove("is-dragging");
        savePanelPrefs();
      };
      el.stylePanelHead.classList.add("is-dragging");
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      event.preventDefault();
    });

    el.stylePanelMin?.addEventListener("click", () => {
      setStylePanelMinimized(!el.styles.classList.contains("is-minimized"));
    });

    window.addEventListener("resize", () => {
      if (panelPrefs.x !== null) placeStylePanel(panelPrefs.x, panelPrefs.y);
    });
  }

  function cursorForHandle(name) {
    return {
      nw: "nwse-resize", se: "nwse-resize",
      ne: "nesw-resize", sw: "nesw-resize",
      n: "ns-resize", s: "ns-resize",
      e: "ew-resize", w: "ew-resize",
      p0: "crosshair", p1: "crosshair",
    }[name] || (name.startsWith("p") ? "crosshair" : "default");
  }

  function handleAt(px, py) {
    const items = selected();
    if (items.length !== 1) return null;
    for (const h of handlesFor(items[0])) {
      if (Math.abs(px - sx(h.x)) <= HANDLE / 2 + 3 && Math.abs(py - sy(h.y)) <= HANDLE / 2 + 3) {
        return h.name;
      }
    }
    return null;
  }

  /* Elements that paint their whole box, hiding whatever sits beneath them
     at this point. Only a fully opaque solid fill hides its contents; a
     hachure fill is full of gaps and a reduced-opacity fill lets the
     elements inside show through, so clicks pass down to them. */
  function paintsOver(item) {
    if (item.type === "image") return true;
    return SHAPE_TOOLS.has(item.type)
      && !!item.fill
      && item.fillStyle === "solid"
      && clamp(item.opacity ?? 1, 0, 1) >= 1;
  }

  /* A label is picked by its glyph box, never by the tolerance ring around
     it, and the box is tucked in a hair so a frame drawn flush against the
     glyphs can still be grabbed on its own rim. */
  function textHit(item, x, y) {
    const b = boundsOf(item);
    const inset = Math.min(2 / state.view.zoom, b.w / 4, b.h / 4);
    return (
      x >= b.x + inset && x <= b.x + b.w - inset &&
      y >= b.y + inset && y <= b.y + b.h - inset
    );
  }

  /* Text wins over anything drawn around it. A transparent frame also lets
     clicks through to the elements inside it; its rim stays pickable, and
     the frame itself is the fallback when the interior is empty. This is
     what makes a small shape or label inside a larger box selectable even
     when the box was drawn afterwards. An opaque shape or image keeps the
     click because it hides whatever sits beneath it. */
  function hitElementAt(x, y) {
    const tol = 6 / state.view.zoom;
    let fallback = null;
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const item = state.elements[i];
      const isText = item.type === "text";
      if (!(isText ? textHit(item, x, y) : hitTest(item, x, y, tol))) continue;
      if (isText) return item;
      if (paintsOver(item)) return item;
      if (!SHAPE_TOOLS.has(item.type) || nearOutline(item, x, y, tol)) return item;
      /* Nested transparent frames: the smallest one is the most specific. */
      if (!fallback || boundsOf(item).w * boundsOf(item).h < boundsOf(fallback).w * boundsOf(fallback).h) {
        fallback = item;
      }
    }
    return fallback;
  }

  /* Every element under the point, topmost first. Alt-click uses this to
     reach an element that is completely covered by another one. */
  function hitStackAt(x, y) {
    const tol = 6 / state.view.zoom;
    const hits = [];
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const item = state.elements[i];
      if (item.type === "text" ? textHit(item, x, y) : hitTest(item, x, y, tol)) hits.push(item);
    }
    return hits;
  }

  /* Like hitElementAt, but only shapes and only their rim, which is what the
     shape tools grab: clicking inside a shape keeps drawing a new shape. */
  function outlineElementAt(x, y) {
    const tol = SHAPE_GRAB / state.view.zoom;
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const item = state.elements[i];
      if (SHAPE_TOOLS.has(item.type) && nearOutline(item, x, y, tol)) return item;
    }
    return null;
  }

  /* --- connector binding ----------------------------------- */

  function bindingById(id) {
    return id ? state.elements.find((item) => item.id === id) || null : null;
  }

  /* The element an arrow/line would attach to at this point: anything
     under the cursor, or within a comfortable ring around a shape edge. */
  function bindableAt(x, y, excludeId = null) {
    const tol = 10 / state.view.zoom;
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const item = state.elements[i];
      if (item.id === excludeId || !BINDABLE_TYPES.includes(item.type)) continue;
      if (hitTest(item, x, y, tol)) return item;
    }
    return null;
  }

  /* Like bindableAt, but also reports the nearest corner or edge anchor
     when the cursor is close to one. This is what makes a specific corner
     clickable rather than only the middle of a side. */
  function bindingTargetAt(x, y, excludeId = null) {
    const direct = bindableAt(x, y, excludeId);
    if (direct) {
      const anchor = nearestAnchor(direct, x, y, ANCHOR_SNAP / state.view.zoom);
      return { item: direct, anchor: anchor ? anchor.name : null };
    }

    /* Just outside a shape, a corner dot is still a valid target. Prefer
       the closest anchor among the topmost candidates. */
    const snap = ANCHOR_SNAP / state.view.zoom;
    let best = null;
    let bestDistance = snap;
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const item = state.elements[i];
      if (item.id === excludeId || !BINDABLE_TYPES.includes(item.type)) continue;
      const anchor = nearestAnchor(item, x, y, snap);
      if (!anchor) continue;
      const distance = Math.hypot(anchor.x - x, anchor.y - y);
      if (distance <= bestDistance) {
        best = { item, anchor: anchor.name };
        bestDistance = distance;
      }
    }
    return best;
  }

  function bindingEndpoint(binding, item, toward) {
    const anchored = binding?.anchor ? anchorPoint(item, binding.anchor) : null;
    if (anchored) return anchored;
    /* An auto-bound end still resolves to one of the eight anchors, so a
       connector drawn between two shapes lands on a corner or edge rather
       than at an arbitrary point on the bounding box. */
    const nearest = nearestAnchor(item, toward.x, toward.y);
    return nearest ? { x: nearest.x, y: nearest.y } : outlinePoint(item, toward);
  }

  /* Re-route a connector so its endpoints sit on the edges of whatever it
     is bound to. A corner/edge anchor stays fixed; auto-bound ends slide
     along the outline towards the other end. */
  function routeLinear(item, startAt = null, endAt = null) {
    const pts = absPoints(item);
    if (!pts.length) return;
    let start = startAt || pts[0];
    let end = endAt || pts[pts.length - 1];
    const s = bindingById(item.startBinding?.id);
    const e = bindingById(item.endBinding?.id);
    if (s && e) {
      start = bindingEndpoint(item.startBinding, s, centerOf(e));
      end = bindingEndpoint(item.endBinding, e, centerOf(s));
    } else if (s) {
      start = bindingEndpoint(item.startBinding, s, end);
    } else if (e) {
      end = bindingEndpoint(item.endBinding, e, start);
    }
    /* Waypoints in the middle belong to the writer: only the ends move
       when a shape they are tied to moves. */
    const middle = pts.slice(1, -1);
    setLinePoints(item, [start, ...middle, end]);
  }

  function routeBoundArrows() {
    for (const item of state.elements) {
      if ((item.type === "line" || item.type === "arrow") && (item.startBinding || item.endBinding)) {
        routeLinear(item);
      }
    }
  }

  /* A copied group stays merged, but under a fresh id so the copy is a
     separate entity from the original. */
  function remapGroups(copies, sources) {
    const map = new Map();
    for (const source of sources) {
      if (source.group && !map.has(source.group)) map.set(source.group, `group-${uid()}`);
    }
    for (const copy of copies) {
      if (copy.group) copy.group = map.get(copy.group) || copy.group;
    }
  }

  /* Copies keep their links only when both ends were copied together. */
  function remapBindings(copies, sources) {
    const map = new Map(sources.map((source, i) => [source.id, copies[i].id]));
    for (const copy of copies) {
      for (const side of ["startBinding", "endBinding"]) {
        const id = copy[side]?.id;
        if (!id) continue;
        copy[side] = map.has(id) ? { ...copy[side], id: map.get(id) } : null;
      }
    }
  }

  function updateCursor() {
    if (state.action?.kind === "pan") {
      stage.style.cursor = "grabbing";
      return;
    }
    if (state.space || state.tool === "hand") {
      stage.style.cursor = "grab";
      return;
    }
    if (state.exportMode) {
      stage.style.cursor = "crosshair";
      return;
    }
    if (state.tool === "laser") {
      stage.style.cursor = "crosshair";
      return;
    }
    if (state.tool === "text") {
      stage.style.cursor = "text";
      return;
    }
    if (SHAPE_TOOLS.has(state.tool) && state.lastPointer) {
      /* On the rim of an existing shape the drawing tool turns into a
         selection preview, so it is obvious that a press there grabs the
         shape. Inside the shape the crosshair stays: that area draws. */
      const p = state.lastPointer;
      if (outlineElementAt(p.x, p.y)) {
        stage.style.cursor = "move";
        return;
      }
    }
    if (state.tool !== "select") {
      stage.style.cursor = "crosshair";
      return;
    }
    const p = state.lastPointer;
    if (p) {
      const h = handleAt(p.px, p.py);
      if (h) { stage.style.cursor = cursorForHandle(h); return; }
      /* Only an already-selected element is draggable. An unselected
         shape keeps the normal pointer so the first click selects it
         (and a double-click can open its text). */
      const hovered = hitElementAt(p.x, p.y);
      if (hovered && state.selected.has(hovered.id)) {
        stage.style.cursor = "move";
        return;
      }
    }
    stage.style.cursor = "default";
  }

  function setTool(tool) {
    if (!["select", "hand", "rect", "diamond", "ellipse", "line", "arrow", "pen", "highlight", "eraser", "text", "laser", "ai", "quote"].includes(tool)) return;
    if (state.editingId) commitText();
    if (state.pending) cancelPendingDraw();
    if (tool !== "laser") clearLaser();
    if (tool === "ai") {
      const aiCfg = typeof opts.getAiConfig === "function" ? opts.getAiConfig() : null;
      if (!aiCfg || !aiCfg.apiKey?.trim()) {
        if (typeof opts.openAiSettings === "function") opts.openAiSettings();
        notify("Please enter your AI API key in Settings first");
        return;
      }
    }
    /* A highlighter that draws in the current ink colour is not much of a
       highlighter, so pick a marker yellow unless a colour was chosen. */
    if (tool === "highlight" && state.tool !== "highlight" && state.style.stroke === "#1e1e1e") {
      state.style.stroke = HIGHLIGHT_COLOR;
      syncStyleUI();
    }
    state.tool = tool;
    state.bindHover = null;
    state.bindAnchor = null;
    if (tool !== "select" && tool !== "hand") {
      state.selected.clear();
      syncStyleUI();
    }
    syncToolUI();
    updateHint();
    updateCursor();
    render();
  }

  function selectOnly(item) {
    state.selected = withGroups([item.id]);
    syncStyleUI();
    updateHint();
  }

  /* --- drawing --------------------------------------------- */

  function updateDraft(p, event) {
    const a = state.action;
    if (!a || !state.draft) return;
    const item = state.draft;
    const start = a.start;

    if (item.type === "highlight" && !event.altKey) {
      /* Highlights snap to a straight horizontal bar, like a marker run
         along a line of text. Hold Alt to highlight freehand instead. */
      item.points = [{ x: 0, y: 0 }, { x: p.x - start.x, y: 0 }];
      render();
      return;
    }

    if (item.type === "pen" || item.type === "highlight") {
      const last = item.points[item.points.length - 1];
      const step = 1.5 / state.view.zoom;
      if (!last || Math.hypot(p.x - start.x - last.x, p.y - start.y - last.y) >= step) {
        item.points.push({ x: p.x - start.x, y: p.y - start.y });
      }
      render();
      return;
    }

    if (item.type === "line" || item.type === "arrow") {
      const free = event.shiftKey
        ? snapLine({ x: start.x, y: start.y }, { x: p.x, y: p.y }, true)
        : { x: p.x, y: p.y };
      /* Snap the far end onto a shape as soon as the cursor is over one,
         and outline that shape so the connection is obvious. */
      const target = bindingTargetAt(p.x, p.y, item.startBinding?.id || null);
      item.endBinding = target ? { id: target.item.id, anchor: target.anchor } : null;
      state.bindHover = target ? target.item.id : null;
      state.bindAnchor = target ? target.anchor : null;
      routeLinear(item, { x: start.x, y: start.y }, free);
      render();
      return;
    } else {
      let x1 = start.x;
      let y1 = start.y;
      let x2 = p.x;
      let y2 = p.y;
      if (event.shiftKey) {
        const size = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
        x2 = x1 + (x2 < x1 ? -size : size);
        y2 = y1 + (y2 < y1 ? -size : size);
      }
      if (event.altKey) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        x1 = start.x - dx;
        y1 = start.y - dy;
      }
      item.x = Math.min(x1, x2);
      item.y = Math.min(y1, y2);
      item.w = Math.abs(x2 - x1);
      item.h = Math.abs(y2 - y1);
    }
    render();
  }

  function finishDraw() {
    const item = state.draft;
    state.draft = null;
    if (!item) return;

    if (item.type === "pen" || item.type === "highlight") {
      setLinePoints(item, absPoints(item));
    } else if (item.type === "line" || item.type === "arrow") {
      if (item.w < 2 && item.h < 2) {
        item.startBinding = null;
        item.endBinding = null;
        setLinePoints(item, [{ x: item.x, y: item.y }, { x: item.x + 180, y: item.y }]);
      } else {
        routeLinear(item);
      }
      state.bindHover = null;
      state.bindAnchor = null;
    } else {
      if (item.w < 4) item.w = 160;
      if (item.h < 4) item.h = 100;
    }

    state.elements.push(item);

    /* Do not leave a new shape selected, and keep the drawing tool active
       so several shapes can be drawn in a row — the tool only changes when
       the user picks another one or presses Esc. The move cursor/handles
       appear once the shape is clicked with the select tool. */
    state.selected.clear();

    commitHistory();
    syncStyleUI();
    updateUI();
    updateCursor();
    render();
    scheduleSave();
  }

  /* --- click, then click again ----------------------------- */

  /* A connector started with a click (rather than a drag) follows the
     cursor until the next click, like Excalidraw's two-point arrows. */
  function startPendingDraw(action) {
    state.pending = { item: action.item, start: { x: action.start.x, y: action.start.y } };
    state.draft = action.item;
    state.bindHover = null;
    state.bindAnchor = null;
    updateHint();
    render();
  }

  function cancelPendingDraw() {
    if (!state.pending) return;
    state.pending = null;
    state.draft = null;
    state.bindHover = null;
    state.bindAnchor = null;
    updateHint();
    updateUI();
    render();
  }

  /* Esc abandons whatever gesture is in flight — an unfinished box or
     arrow, a drag, a resize, a marquee or a pan — and returns to the
     normal pointer. The draft is discarded rather than committed. */
  function abortGesture() {
    const a = state.action;
    const active = !!a || !!state.pending || !!state.draft;
    if (!active) return false;

    if (a?.kind === "move") {
      for (const original of a.items) {
        const item = state.elements.find((e) => e.id === original.id);
        if (!item) continue;
        item.x = original.x;
        item.y = original.y;
      }
    } else if (a?.kind === "resize") {
      const item = a.item;
      if (item) {
        item.x = a.start.x;
        item.y = a.start.y;
        item.w = a.start.w;
        item.h = a.start.h;
        if (a.points) item.points = a.points.map((p) => ({ ...p }));
        if (item.type === "text") {
          if (a.start.fontSize) item.fontSize = a.start.fontSize;
          refreshTextSize(item);
        }
      }
    } else if (a?.kind === "pan") {
      state.view = { ...a.view };
    } else if (a?.kind === "erase" && a.snapshot) {
      state.elements = JSON.parse(a.snapshot);
    }

    state.action = null;
    state.draft = null;
    state.pending = null;
    state.bindHover = null;
    state.bindAnchor = null;
    state.tool = "select";
    syncToolUI();
    routeBoundArrows();
    updateHint();
    updateUI();
    updateCursor();
    render();
    return true;
  }

  function finishPendingDraw(p) {
    const pending = state.pending;
    if (!pending) return;
    state.pending = null;
    state.draft = pending.item;
    const target = bindingTargetAt(p.x, p.y, pending.item.startBinding?.id || null);
    pending.item.endBinding = target ? { id: target.item.id, anchor: target.anchor } : null;
    state.bindHover = null;
    state.bindAnchor = null;
    routeLinear(pending.item, pending.start, { x: p.x, y: p.y });
    finishDraw();
  }

  /* --- moving / resizing ----------------------------------- */

  function beginMove(start) {
    state.action = {
      kind: "move",
      start,
      items: selected().map((item) => ({ id: item.id, x: item.x, y: item.y })),
      moved: false,
    };
    stage.style.cursor = "move";
  }

  function updateMove(p, shift) {
    const a = state.action;
    let dx = p.x - a.start.x;
    let dy = p.y - a.start.y;
    /* A few pixels of slack before anything actually moves, so the two
       clicks of a double-click never nudge a shape out of place. */
    if (!a.moved && Math.hypot(dx, dy) * state.view.zoom < 3) return;
    if (shift) {
      if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    /* Dragging a connector itself detaches it; otherwise re-routing would
       pin it in place and the drag would feel broken. A plain click does
       not move it, so its links survive selecting the arrow. */
    if (!a.detached && Math.abs(dx) + Math.abs(dy) > 0.5) {
      a.detached = true;
      for (const original of a.items) {
        const item = state.elements.find((e) => e.id === original.id);
        if (item && (item.type === "line" || item.type === "arrow")) {
          item.startBinding = null;
          item.endBinding = null;
        }
      }
    }
    for (const original of a.items) {
      const item = state.elements.find((e) => e.id === original.id);
      if (!item) continue;
      item.x = original.x + dx;
      item.y = original.y + dy;
    }
    if (Math.abs(dx) + Math.abs(dy) > 0.5) a.moved = true;
    routeBoundArrows();
    render();
  }

  function beginResize(item, handle) {
    state.action = {
      kind: "resize",
      item,
      handle,
      start: { x: item.x, y: item.y, w: item.w, h: item.h, fontSize: item.fontSize },
      points: item.points ? item.points.map((p) => ({ ...p })) : null,
      moved: false,
    };
    stage.style.cursor = cursorForHandle(handle);
  }

  function bindDraggedEnd(item, handle) {
    const pts = absPoints(item);
    const index = handle.startsWith("p") ? Number(handle.slice(1)) : -1;
    /* Only the two ends can attach to a shape; waypoints stay free. */
    if (index !== 0 && index !== pts.length - 1) return;
    const point = pts[index];
    const other = index === 0 ? item.endBinding?.id : item.startBinding?.id;
    const target = bindingTargetAt(point.x, point.y, other || null);
    if (!target) return;
    if (index === 0) item.startBinding = { id: target.item.id, anchor: target.anchor };
    else item.endBinding = { id: target.item.id, anchor: target.anchor };
    routeLinear(item);
  }

  function updateResize(p, event) {
    const a = state.action;
    const item = a.item;
    const b = a.start;
    const shift = event.shiftKey;

    if (item.type === "line" || item.type === "arrow") {
      const abs = a.points.map((pt) => ({ x: b.x + pt.x, y: b.y + pt.y }));
      const index = a.handle.startsWith("p") ? Number(a.handle.slice(1)) : abs.length - 1;
      const atStart = index === 0;
      const atEnd = index === abs.length - 1;
      /* Pulling an end away detaches that side; releasing it over another
         shape re-binds there, which is handled in onPointerUp. Moving a
         middle waypoint leaves both bindings alone. */
      if (atStart) item.startBinding = null;
      else if (atEnd) item.endBinding = null;
      const anchor = atEnd ? abs[Math.max(0, abs.length - 2)] : abs[Math.min(abs.length - 1, 1)];
      const moving = shift ? snapLine(anchor, p, true) : { x: p.x, y: p.y };
      abs[index] = moving;
      setLinePoints(item, abs);
      routeLinear(item);
      a.moved = true;
      render();
      return;
    }

    if (item.type === "text") {
      /* Scale from the opposite corner, which stays put. */
      const ox = a.handle.includes("w") ? b.x + b.w : b.x;
      const oy = a.handle.includes("n") ? b.y + b.h : b.y;
      const raw = Math.max(Math.abs(p.x - ox) / Math.max(1, b.w), Math.abs(p.y - oy) / Math.max(1, b.h));
      const startSize = b.fontSize || item.fontSize;
      const size = clamp(Math.round(startSize * raw * 10) / 10, 8, 400);
      const scale = size / startSize;
      item.fontSize = size;
      if (item.rich) {
        /* The bitmap is stretched while dragging and re-rendered crisply
           at the new size on release. */
        item.w = b.w * scale;
        item.h = b.h * scale;
      } else {
        refreshTextSize(item);
      }
      item.x = a.handle.includes("w") ? ox - item.w : ox;
      item.y = a.handle.includes("n") ? oy - item.h : oy;
      a.moved = true;
      render();
      return;
    }

    let left = b.x;
    let right = b.x + b.w;
    let top = b.y;
    let bottom = b.y + b.h;
    if (a.handle.includes("w")) left = p.x;
    if (a.handle.includes("e")) right = p.x;
    if (a.handle.includes("n")) top = p.y;
    if (a.handle.includes("s")) bottom = p.y;

    const MIN = 6;
    if (right - left < MIN) {
      if (a.handle.includes("w")) left = right - MIN;
      else right = left + MIN;
    }
    if (bottom - top < MIN) {
      if (a.handle.includes("n")) top = bottom - MIN;
      else bottom = top + MIN;
    }

    if (shift && a.handle.length === 2) {
      const ratio = b.w / Math.max(1, b.h);
      const w = right - left;
      const h = bottom - top;
      if (w / Math.max(1, h) > ratio) {
        const nh = w / ratio;
        if (a.handle.includes("n")) top = bottom - nh;
        else bottom = top + nh;
      } else {
        const nw = h * ratio;
        if (a.handle.includes("w")) left = right - nw;
        else right = left + nw;
      }
    }

    /* Images keep their aspect ratio; otherwise a screenshot turns
       into a squashed rectangle the moment you resize it. */
    if (item.type === "image" && b.w > 0 && b.h > 0) {
      const ratio = b.w / b.h;
      let w = right - left;
      let h = bottom - top;
      if (w / Math.max(1, h) > ratio) w = h * ratio;
      else h = w / ratio;
      if (a.handle.includes("w")) left = right - w;
      else right = left + w;
      if (a.handle.includes("n")) top = bottom - h;
      else bottom = top + h;
    }

    if (item.type === "pen" || item.type === "highlight") {
      const nextW = Math.max(1, right - left);
      const nextH = Math.max(1, bottom - top);
      const scaleX = b.w > 0 ? nextW / b.w : 1;
      const scaleY = b.h > 0 ? nextH / b.h : 1;
      item.points = a.points.map((pt) => ({ x: pt.x * scaleX, y: pt.y * scaleY }));
    }

    item.x = left;
    item.y = top;
    item.w = Math.max(1, right - left);
    item.h = Math.max(1, bottom - top);
    if (item.type === "text") refreshTextSize(item);
    routeBoundArrows();
    a.moved = true;
    render();
  }

  /* --- marquee --------------------------------------------- */

  function finishMarquee(a) {
    const r = {
      x: Math.min(a.start.x, a.current.x),
      y: Math.min(a.start.y, a.current.y),
      w: Math.abs(a.current.x - a.start.x),
      h: Math.abs(a.current.y - a.start.y),
    };
    if (r.w < 2 && r.h < 2) {
      render();
      return;
    }
    const hits = state.elements.filter((item) => {
      const b = boundsOf(item);
      if (!rectsOverlap(r, b)) return false;
      /* A marquee drawn wholly inside a see-through frame or a PDF page
         picks what is inside it, not the container itself, so nested
         elements can be selected, copied and edited on their own. */
      const container = item.type === "image" || (SHAPE_TOOLS.has(item.type) && !paintsOver(item));
      return !(container && rectContains(b, r));
    });
    state.selected = withGroups([...a.base, ...hits.map((item) => item.id)]);
    syncStyleUI();
    updateHint();
    render();
  }

  /* --- in-place text --------------------------------------- */

  function positionTextEditor(item) {
    const z = state.view.zoom;
    const ta = el.textEditor;
    ta.style.left = `${sx(item.x)}px`;
    ta.style.top = `${sy(item.y)}px`;
    ta.style.font = `${item.fontSize * z}px ${fontFor(item)}`;
    ta.style.lineHeight = "1.25";
    ta.style.color = themedStroke(item);
    ta.style.textAlign = item.textAlign || "left";
    autoGrowText();
  }

  function autoGrowText() {
    const ta = el.textEditor;
    if (ta.hidden) return;
    const item = state.elements.find((e) => e.id === state.editingId);
    const z = state.view.zoom;
    const size = item ? item.fontSize : 20;
    ta.style.height = "auto";
    ta.style.height = `${Math.max(size * z * 1.25, ta.scrollHeight)}px`;
    /* The editor grows sideways with the longest line, so typing feels
       like writing on the canvas rather than filling a text box. */
    if (item) {
      measureCtx.font = fontSpec(item);
      let width = 0;
      for (const line of String(ta.value || "").split("\n")) {
        width = Math.max(width, measureCtx.measureText(line).width);
      }
      ta.style.width = `${Math.max(size * 0.55, width) * z + 2}px`;
    }
  }

  function startNewTextAt(p) {
    const item = blankElement("text", p.x, p.y, 0, 0, state.style);
    state.elements.push(item);
    state.selected = new Set([item.id]);
    startTextEdit(item, true);
    updateUI();
    render();
  }

  function startTextEdit(item, isNew) {
    if (state.editingId) commitText();
    state.editingId = item.id;
    state.editingNew = !!isNew;
    state.selected = new Set([item.id]);
    syncToolUI();
    syncStyleUI();

    const ta = el.textEditor;
    ta.value = item.text || "";
    ta.hidden = false;
    positionTextEditor(item);
    updateUI();
    render();
    ta.focus({ preventScroll: true });
    if (!isNew) ta.select();
  }

  function closeTextEditor() {
    state.editingId = null;
    state.editingNew = false;
    if (el.textEditor) {
      el.textEditor.hidden = true;
      el.textEditor.value = "";
    }
  }

  function commitText() {
    if (!state.editingId) return;
    const item = state.elements.find((e) => e.id === state.editingId);
    const ta = el.textEditor;
    const value = ta.value.replace(/\r/g, "");
    const wasNew = state.editingNew;

    state.editingId = null;
    state.editingNew = false;
    ta.hidden = true;

    if (!item) {
      updateUI();
      render();
      return;
    }

    if (!value.trim()) {
      state.elements = state.elements.filter((e) => e !== item);
      state.selected.delete(item.id);
      pruneEmptyGroups();
      if (!wasNew) commitHistory();
      syncStyleUI();
      updateUI();
      render();
      scheduleSave();
      return;
    }

    item.text = value;
    markMathText(item);
    /* Keep a freshly typed label selected. Clicking the style panel blurs
       the editor and commits the text before the click reaches the panel,
       so without the selection the panel would close and its buttons would
       restyle nothing. Any click on the canvas clears it straight after. */
    if (wasNew) state.selected.add(item.id);
    /* Editing a label inside a merged group leaves the whole group
       selected, so the next drag still moves the entity as one. */
    else if (item.group) state.selected = withGroups([item.id]);
    commitHistory();
    syncStyleUI();
    updateUI();
    render();
    scheduleSave();
  }

  /* Text height depends on the font that actually loaded. The hand
     font arrives after first paint, so re-measure once it is ready. */
  function recomputeTextHeights() {
    let changed = false;
    for (const item of state.elements) {
      if (item.type !== "text") continue;
      const beforeW = item.w;
      const beforeH = item.h;
      refreshTextSize(item);
      if (Math.abs(item.h - beforeH) > 0.01 || Math.abs(item.w - beforeW) > 0.01) changed = true;
    }
    if (state.editingId) {
      const item = state.elements.find((e) => e.id === state.editingId);
      if (item) positionTextEditor(item);
    }
    if (changed) scheduleSave();
    if (state.isOpen) render();
  }

  /* --- selection helpers ----------------------------------- */

  /* A group needs at least two elements to mean anything; losing one half
     leaves the survivor as a normal element. */
  function pruneEmptyGroups() {
    const counts = new Map();
    for (const item of state.elements) {
      if (item.group) counts.set(item.group, (counts.get(item.group) || 0) + 1);
    }
    for (const item of state.elements) {
      if (item.group && counts.get(item.group) < 2) delete item.group;
    }
  }

  /* Drop elements and any connector ends that pointed at them. */
  function removeElements(removed) {
    if (!removed.size) return;
    state.elements = state.elements.filter((item) => !removed.has(item.id));
    for (const item of state.elements) {
      if (item.startBinding && removed.has(item.startBinding.id)) item.startBinding = null;
      if (item.endBinding && removed.has(item.endBinding.id)) item.endBinding = null;
    }
    for (const id of removed) state.selected.delete(id);
    pruneEmptyGroups();
  }

  function deleteSelected() {
    if (!state.selected.size) return;
    removeElements(withGroups(state.selected));
    commitHistory();
    syncStyleUI();
    updateUI();
    render();
  }

  /* Merge turns every selected element into one entity. Unmerge releases
     the groups touched by the selection back into individual elements. */
  function mergeSelected() {
    const items = selected();
    if (items.length < 2) return;
    const group = `group-${uid()}`;
    for (const item of items) item.group = group;
    pruneEmptyGroups();
    commitHistory();
    syncStyleUI();
    updateHint();
    render();
    notify(`Merged ${items.length} elements · they now move and copy as one`);
  }

  function unmergeSelected() {
    const groups = new Set();
    for (const item of selected()) {
      if (item.group) groups.add(item.group);
    }
    if (!groups.size) return;
    for (const item of state.elements) {
      if (item.group && groups.has(item.group)) delete item.group;
    }
    commitHistory();
    syncStyleUI();
    updateHint();
    render();
    notify(groups.size > 1 ? "Unmerged the selected groups" : "Unmerged the selected group");
  }

  /* --- eraser ---------------------------------------------- */

  /* The eraser removes whole elements under the brush, so a drag across the
     canvas clears a run of strokes. The sweep is one history step. */
  function eraseAtPoint(x, y) {
    const tol = ERASE_RADIUS / state.view.zoom;
    const hits = state.elements.filter((item) => hitTest(item, x, y, tol));
    if (!hits.length) return false;
    removeElements(withGroups(hits.map((item) => item.id)));
    return true;
  }

  /* Sample along the pointer's path, so quick drags do not skip elements
     between two pointer events. */
  function eraseAlong(from, to) {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const step = Math.max(2, ERASE_RADIUS / state.view.zoom / 2);
    const steps = Math.max(1, Math.ceil(distance / step));
    let erased = false;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (eraseAtPoint(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) erased = true;
    }
    return erased;
  }

  function copySelected() {
    const items = selected();
    if (!items.length) return;
    state.clipboard = JSON.parse(JSON.stringify(items));
    /* The element clipboard lives only in memory, so the system clipboard
       would still hold whatever was copied before (an old equation). Put a
       unique token there to overwrite it, and remember it so a later paste
       knows the elements are the newest thing copied. */
    lastDrawCopy = "";
    elementClipToken = `writing-studio-elements:${uid()}`;
    elementClipOnSystem = false;
    const token = elementClipToken;
    navigator.clipboard?.writeText?.(token).then(
      () => { if (elementClipToken === token) elementClipOnSystem = true; },
      () => {},
    );
    notify(`Copied ${items.length} element${items.length === 1 ? "" : "s"}`);
  }

  function pasteClipboard() {
    if (!state.clipboard.length) return;
    const source = JSON.parse(JSON.stringify(state.clipboard));
    const b = unionBounds(source);
    const target = state.lastPointer;
    const dx = target ? target.x - b.x : 24;
    const dy = target ? target.y - b.y : 24;
    const copies = source.map((item) => ({
      ...item,
      id: uid(),
      seed: (Math.random() * 2147483647) | 0,
      x: item.x + dx,
      y: item.y + dy,
    }));
    remapBindings(copies, source);
    remapGroups(copies, source);
    state.elements.push(...copies);
    /* A partly copied group has no siblings, so it stays individual. */
    pruneEmptyGroups();
    routeBoundArrows();
    state.selected = new Set(copies.map((item) => item.id));
    commitHistory();
    syncStyleUI();
    updateUI();
    render();
  }

  function duplicateSelected() {
    const items = selected();
    if (!items.length) return;
    const copies = JSON.parse(JSON.stringify(items)).map((item) => ({
      ...item,
      id: uid(),
      seed: (Math.random() * 2147483647) | 0,
      x: item.x + 22,
      y: item.y + 22,
    }));
    remapBindings(copies, items);
    remapGroups(copies, items);
    state.elements.push(...copies);
    pruneEmptyGroups();
    routeBoundArrows();
    state.selected = new Set(copies.map((item) => item.id));
    commitHistory();
    syncStyleUI();
    updateUI();
    render();
  }

  /* --- export ---------------------------------------------- */

  /* The crop is redrawn from the scene at export time, so the PNG's detail
     is just output pixels per world unit. These bounds keep that number
     high enough to stay sharp when the image is zoomed in a post, while
     the pixel budget keeps the bitmap small enough to encode quickly. */
  const EXPORT_MIN_SCALE = 3;
  const EXPORT_MAX_SCALE = 6;
  const EXPORT_MAX_PIXELS = 24_000_000;
  const EXPORT_MAX_EDGE = 8192;

  function cropScaleFor(rect, desired) {
    let s = desired;
    const area = Math.max(1, rect.w * rect.h);
    if (area * s * s > EXPORT_MAX_PIXELS) s = Math.sqrt(EXPORT_MAX_PIXELS / area);
    s = Math.min(s, EXPORT_MAX_EDGE / Math.max(1, rect.w), EXPORT_MAX_EDGE / Math.max(1, rect.h));
    return Math.max(0.2, s);
  }

  function renderCrop(rect, scale = EXPORT_MIN_SCALE, opts = {}) {
    const s = cropScaleFor(rect, scale);

    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(rect.w * s));
    out.height = Math.max(1, Math.round(rect.h * s));
    const g = readbackContext(out);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.setTransform(s, 0, 0, s, -rect.x * s, -rect.y * s);
    if (opts.background) {
      g.fillStyle = opts.background;
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    for (const item of state.elements) {
      drawElement(g, item, {
        skipStroke: !!opts.skipFlow && isFlowAnimated(item),
      });
    }
    return out;
  }

  function rectHasFlow(rect) {
    return state.elements.some((item) => isFlowAnimated(item) && rectsOverlap(boundsOf(item), rect));
  }

  /* How many output pixels a world unit deserves. A fixed 2x was less detail
     than the screen showed at any zoom above 200%, so a zoomed-in export
     looked soft next to the drawing it came from. The export now follows the
     density the drawing is being viewed at (CSS zoom times device pixels),
     and a bitmap in the crop still asks for its own density so a PDF page is
     not flattened back to a fraction of what was rendered. renderCrop keeps
     the total pixel budget in check. */
  function exportScaleFor(rect) {
    const onScreen = Math.max(1, state.view?.zoom || 1) * Math.max(1, state.dpr || 1);
    let density = 0;
    for (const item of state.elements) {
      if (item.type !== "image" || !item.src || item.w <= 0) continue;
      if (!rectsOverlap(boundsOf(item), rect)) continue;
      const img = drawableImage(item.src);
      const natural = img?.naturalWidth || 0;
      if (natural > 0) density = Math.max(density, natural / item.w);
    }
    return clamp(Math.max(EXPORT_MIN_SCALE, onScreen, density), EXPORT_MIN_SCALE, EXPORT_MAX_SCALE);
  }

  /* --- whole-canvas export ---------------------------------- */

  /* Excalidraw-style image export: the entire drawing, not a dragged box.
     The scene is re-rendered from scratch at the chosen density, so nothing
     is upscaled from a screenshot and lines and text stay sharp. */
  const SCENE_EXPORT_PADDING = 24;
  const sceneExport = { format: "png", scale: 2, background: "paper" };

  function paperColor() {
    const css = getComputedStyle(document.documentElement).getPropertyValue("--panel-hi").trim();
    return css || (isDarkTheme() ? "#121218" : "#fffdf7");
  }

  function sceneRect() {
    if (!state.elements.length) return null;
    const b = unionBounds(state.elements);
    return {
      x: b.x - SCENE_EXPORT_PADDING,
      y: b.y - SCENE_EXPORT_PADDING,
      w: b.w + SCENE_EXPORT_PADDING * 2,
      h: b.h + SCENE_EXPORT_PADDING * 2,
    };
  }

  /* Screen density is irrelevant here: the canvas is redrawn, so the chosen
     multiplier is output pixels per drawing unit. Imported images still ask
     for their own density so a PDF page is never flattened below its source. */
  function sceneExportScale(rect) {
    let density = 0;
    for (const item of state.elements) {
      if (item.type !== "image" || !item.src || item.w <= 0) continue;
      const img = drawableImage(item.src);
      const natural = img?.naturalWidth || 0;
      if (natural > 0) density = Math.max(density, natural / item.w);
    }
    return clamp(Math.max(sceneExport.scale, density), 1, EXPORT_MAX_SCALE);
  }

  function sceneExportSize(rect) {
    const s = cropScaleFor(rect, sceneExportScale(rect));
    return { w: Math.max(1, Math.round(rect.w * s)), h: Math.max(1, Math.round(rect.h * s)) };
  }

  function sceneExportBlob(format = sceneExport.format) {
    const rect = sceneRect();
    if (!rect) return Promise.reject(new Error("Draw something first"));
    return Promise.all([ensureExportFonts(), ensureImages()]).then(() => {
      const jpg = format === "jpg";
      /* JPEG has no alpha channel, so it always gets the paper colour. */
      const background = jpg || sceneExport.background === "paper" ? paperColor() : null;
      const out = renderCrop(rect, sceneExportScale(rect), { background });
      return new Promise((resolve, reject) => {
        out.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Could not render the image"));
        }, jpg ? "image/jpeg" : "image/png", jpg ? 0.95 : undefined);
      });
    });
  }

  function updateSceneExportUI() {
    const rect = sceneRect();
    const png = sceneExport.format === "png";
    /* Transparency is a PNG feature here; picking JPG falls back to paper. */
    if (!png) sceneExport.background = "paper";

    el.sceneExportFormats.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.format === sceneExport.format);
    });
    el.sceneExportScales.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.scale) === sceneExport.scale);
    });
    el.sceneExportBackgrounds.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.bg === sceneExport.background);
      b.disabled = b.dataset.bg === "transparent" && !png;
    });
    el.sceneExportDownload.textContent = png ? "Download PNG" : "Download JPG";
    if (!rect) return;

    const thumbScale = Math.min(1, 150 / Math.max(1, rect.w), 110 / Math.max(1, rect.h));
    el.sceneExportThumb.src = renderCrop(rect, thumbScale, {
      background: png && sceneExport.background === "transparent" ? null : paperColor(),
    }).toDataURL("image/png");
    const size = sceneExportSize(rect);
    el.sceneExportMeta.textContent = `${size.w} × ${size.h} px · ${png ? "PNG (lossless)" : "JPG (95%)"}`;
  }

  async function openSceneExport() {
    if (!state.elements.length) {
      notify("Draw something first");
      return;
    }
    if (state.editingId) commitText();
    if (state.exportMode) cancelExport();
    el.exportPanel.hidden = true;
    updateSceneExportUI();
    el.sceneExportPanel.hidden = false;
    updateHint();
    /* The preview and the export both need the diagram fonts and decoded
       images, so the thumbnail is refreshed once they are ready. */
    try { await Promise.all([ensureExportFonts(), ensureImages()]); } catch {}
    if (!el.sceneExportPanel.hidden) updateSceneExportUI();
  }

  function closeSceneExport() {
    if (el.sceneExportPanel.hidden) return;
    el.sceneExportPanel.hidden = true;
    updateHint();
    canvas.focus({ preventScroll: true });
  }

  async function downloadSceneExport() {
    el.sceneExportDownload.disabled = true;
    try {
      const blob = await sceneExportBlob();
      const jpg = sceneExport.format === "jpg";
      const d = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `canvas-${stamp}.${jpg ? "jpg" : "png"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify(`${jpg ? "JPG" : "PNG"} downloaded · ${el.sceneExportMeta.textContent}`);
    } catch (err) {
      notify(err.message || "Could not export the canvas");
    } finally {
      el.sceneExportDownload.disabled = false;
    }
  }

  async function copySceneExport() {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("This browser cannot copy images — use Download instead");
      }
      /* The clipboard always gets the lossless version. */
      const blob = await sceneExportBlob("png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      notify("Canvas PNG copied to the clipboard");
    } catch (err) {
      notify(err.message || "Could not copy the image");
    }
  }

  function cropBlob() {
    const rect = state.exportRect;
    if (!rect) return Promise.reject(new Error("Select an area first"));

    /* Wait for the diagram fonts (including Virgil) before rasterising,
       otherwise a text element can fall back to a different face. */
    return Promise.all([ensureExportFonts(), ensureImages()]).then(() => {
      const out = renderCrop(rect, exportScaleFor(rect));
      return new Promise((resolve, reject) => {
        out.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Could not render the PNG"));
        }, "image/png");
      });
    });
  }

  function svgPathData(item, rect) {
    /* Coordinates are in the crop's world box, not screen pixels. */
    const fx = (p) => Math.round((p.x - rect.x) * 100) / 100;
    const fy = (p) => Math.round((p.y - rect.y) * 100) / 100;
    const polyline = (pts, closed = false) => {
      if (pts.length < 2) return "";
      let d = `M${fx(pts[0])} ${fy(pts[0])}`;
      for (let i = 1; i < pts.length; i++) d += ` L${fx(pts[i])} ${fy(pts[i])}`;
      return closed ? `${d} Z` : d;
    };

    if (item.type === "rect" || item.type === "diamond" || item.type === "ellipse") {
      return polyline(outlinePoints(item, 96), true);
    }
    if (item.type === "pen") {
      const pts = absPoints(item);
      if (pts.length < 2) return "";
      let d = `M${fx(pts[0])} ${fy(pts[0])}`;
      if (pts.length === 2) {
        d += ` L${fx(pts[1])} ${fy(pts[1])}`;
        return d;
      }
      /* Match drawPen's quadratic smoothing through segment midpoints. */
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        d += ` Q${fx(pts[i])} ${fy(pts[i])} ${fx({ x: mx, y: my })} ${fy({ x: mx, y: my })}`;
      }
      const last = pts[pts.length - 1];
      return `${d} L${fx(last)} ${fy(last)}`;
    }

    const style = pathStyleOf(item);
    const pts = style === "elbow"
      ? roundedPolylinePoints(visualPoints(item), ELBOW_CORNER)
      : visualPoints(item);
    return polyline(pts);
  }

  function flowDashArray(item) {
    const sw = Math.max(1, item.strokeWidth);
    return item.strokeStyle === "dashed"
      ? `${sw * 4 + 4} ${sw * 3 + 3}`
      : `0.5 ${sw * 2.4 + 3}`;
  }

  function flowSvgMarkup(rect, imageHref) {
    const items = state.elements.filter((item) =>
      isFlowAnimated(item) && rectsOverlap(boundsOf(item), rect)
    );
    const styles = [];
    const paths = [];
    items.forEach((item, index) => {
      const period = flowDashPeriod(item);
      const keyframes = `flow${index}`;
      const common = `class="flow-line" fill="none" stroke="${escapeHtml(themedStroke(item) || "#1e1e1e")}" ` +
        `stroke-width="${Math.max(0.5, item.strokeWidth)}" stroke-linecap="round" ` +
        `stroke-linejoin="round" stroke-dasharray="${flowDashArray(item)}" opacity="${clamp(item.opacity ?? 1, 0, 1)}" ` +
        `style="animation:${keyframes} ${FLOW_PERIOD}ms linear infinite"`;
      let shape = "";
      if (item.type === "ellipse") {
        /* A native ellipse keeps the dash pattern evenly spaced around the
           whole outline; the sampled path is only needed for irregular
           shapes and can leave a visibly frozen seam on some browsers. */
        const cx = Math.round((item.x + item.w / 2 - rect.x) * 100) / 100;
        const cy = Math.round((item.y + item.h / 2 - rect.y) * 100) / 100;
        const rx = Math.round(Math.max(0.01, item.w / 2) * 100) / 100;
        const ry = Math.round(Math.max(0.01, item.h / 2) * 100) / 100;
        shape = `<ellipse ${common} cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
      } else {
        const d = svgPathData(item, rect);
        if (!d) return;
        shape = `<path ${common} d="${d}"/>`;
      }
      styles.push(`@keyframes ${keyframes}{to{stroke-dashoffset:-${period.toFixed(2)}}}`);
      paths.push(shape);
    });

    const w = Math.max(1, rect.w);
    const h = Math.max(1, rect.h);
    return `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n` +
      `<title>Animated flow diagram</title>\n` +
      `<style>${styles.join("\n")}\n` +
      `.flow-line{animation-timing-function:linear;animation-iteration-count:infinite}\n` +
      `@media (prefers-reduced-motion:reduce){.flow-line{animation:none !important}}\n` +
      `</style>\n` +
      `<image href="${escapeHtml(imageHref)}" x="0" y="0" width="${w}" height="${h}"/>\n` +
      `${paths.join("\n")}\n` +
      `</svg>\n`;
  }

  function flowSvgBlob() {
    const rect = state.exportRect;
    if (!rect) return Promise.reject(new Error("Select an area first"));
    return Promise.all([ensureExportFonts(), ensureImages()]).then(() => {
      const png = renderCrop(rect, exportScaleFor(rect), { skipFlow: true }).toDataURL("image/png");
      return new Blob([flowSvgMarkup(rect, png)], { type: "image/svg+xml" });
    });
  }

  async function ensureExportFonts() {
    if (!document.fonts?.load) return;
    const specs = new Set(['20px "Virgil"']);
    for (const item of state.elements) {
      if (item.type === "text") specs.add(fontSpec(item));
    }
    await Promise.all([...specs].map((spec) => document.fonts.load(spec).catch(() => {})));
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }
  }

  function beginExport() {
    if (!state.elements.length) {
      notify("Draw something first");
      return;
    }
    if (state.exportMode) {
      cancelExport();
      return;
    }
    if (state.editingId) commitText();
    el.sceneExportPanel.hidden = true;
    state.exportMode = true;
    state.exportRect = null;
    state.exportMarkdown = "";
    state.selected.clear();
    el.exportPanel.hidden = true;
    el.exportInsert.hidden = true;
    syncStyleUI();
    updateUI();
    render();
    notify("Drag a box around the area to export");
  }

  function cancelExport() {
    state.exportMode = false;
    state.exportRect = null;
    state.exportMarkdown = "";
    el.exportPanel.hidden = true;
    updateUI();
    render();
  }

  function retakeExport() {
    el.exportPanel.hidden = true;
    state.exportRect = null;
    state.exportMarkdown = "";
    el.exportInsert.hidden = true;
    updateHint();
    render();
  }

  async function showExportPanel() {
    const r = state.exportRect;
    if (!r) return;
    await Promise.all([ensureExportFonts(), ensureImages()]);
    if (state.exportRect !== r) return;
    const thumbScale = Math.min(1, 150 / Math.max(1, r.w), 110 / Math.max(1, r.h));
    el.exportThumb.src = renderCrop(r, thumbScale).toDataURL("image/png");
    el.exportTitle.textContent = `Selection · ${Math.round(r.w)} × ${Math.round(r.h)}`;
    el.exportSnippet.textContent = state.exportMarkdown || "Save to post to get the markdown path.";
    el.exportSave.disabled = false;
    el.exportSave.textContent = "Save to post";
    const animated = rectHasFlow(r);
    el.exportSaveSvg.hidden = !animated || el.exportSave.hidden;
    el.exportSaveSvg.disabled = !animated;
    el.exportCopySvg.hidden = !animated;
    el.exportCopySvg.disabled = !animated;
    el.exportDownloadSvg.hidden = !animated;
    el.exportDownloadSvg.disabled = !animated;
    el.exportInsert.hidden = !state.exportMarkdown;
    el.exportInsert.disabled = !state.exportMarkdown;
    el.exportPanel.hidden = false;
    updateHint();
  }

  async function uploadExportBlob(blob, name, slug, type) {
    if (typeof opts.uploadImage === "function") return opts.uploadImage(blob, name);
    const res = await fetch(`/api/upload?slug=${encodeURIComponent(slug)}`, {
      method: "POST",
      headers: {
        "content-type": blob.type || type,
        "x-filename": encodeURIComponent(name),
      },
      body: blob,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Upload failed");
    return data;
  }

  async function saveExport() {
    if (!state.exportRect) return;
    el.exportSave.disabled = true;
    el.exportSave.textContent = "Saving…";
    try {
      let slug;
      if (typeof opts.ensureSlug === "function") slug = await opts.ensureSlug();
      else slug = opts.getSlug?.() || null;
      if (!slug) {
        notify("Add a title first — then the diagram can be saved next to the post");
        return;
      }

      const blob = await cropBlob();
      const d = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
      const name = `diagram-${stamp}.png`;

      const data = await uploadExportBlob(blob, name, slug, "image/png");

      const markdown = `![diagram](${data.path})`;
      state.exportMarkdown = markdown;
      el.exportSnippet.textContent = markdown;
      el.exportTitle.textContent = `Selection · ${Math.round(state.exportRect.w)} × ${Math.round(state.exportRect.h)} · saved`;
      el.exportInsert.hidden = false;
      el.exportInsert.disabled = false;

      const copied = await copyText(markdown);
      notify(copied ? "Saved · markdown copied — paste it into the post" : "Saved · copy the markdown from the panel");
    } catch (err) {
      notify(err.message || "Could not save the diagram");
    } finally {
      el.exportSave.disabled = false;
      el.exportSave.textContent = "Save to post";
    }
  }

  async function saveExportSvg() {
    if (!state.exportRect) return;
    el.exportSaveSvg.disabled = true;
    el.exportSaveSvg.textContent = "Saving…";
    try {
      let slug;
      if (typeof opts.ensureSlug === "function") slug = await opts.ensureSlug();
      else slug = opts.getSlug?.() || null;
      if (!slug) {
        notify("Add a title first — then the diagram can be saved next to the post");
        return;
      }

      const blob = await flowSvgBlob();
      const d = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
      const data = await uploadExportBlob(blob, `diagram-${stamp}.svg`, slug, "image/svg+xml");
      const markdown = `![diagram](${data.path})`;
      state.exportMarkdown = markdown;
      el.exportSnippet.textContent = markdown;
      el.exportTitle.textContent = `Selection · ${Math.round(state.exportRect.w)} × ${Math.round(state.exportRect.h)} · animated SVG saved`;
      el.exportInsert.hidden = false;
      el.exportInsert.disabled = false;

      const copied = await copyText(markdown);
      notify(copied ? "Animated SVG saved · markdown copied" : "Animated SVG saved · copy the markdown from the panel");
    } catch (err) {
      notify(err.message || "Could not save the animated SVG");
    } finally {
      el.exportSaveSvg.disabled = false;
      el.exportSaveSvg.textContent = "Save SVG";
    }
  }

  async function copyExportImage() {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("This browser cannot copy images — use Download instead");
      }
      const blob = await cropBlob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      notify("PNG copied to the clipboard");
    } catch (err) {
      notify(err.message || "Could not copy the image");
    }
  }

  async function copyExportSvg() {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("This browser cannot copy SVG — use Download SVG instead");
      }
      const blob = await flowSvgBlob();
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read the SVG"));
        reader.readAsDataURL(blob);
      });
      const plain = `![diagram](${dataUrl})`;
      const html = `<img src="${dataUrl}" alt="diagram">`;
      const parts = {
        "text/plain": new Blob([plain], { type: "text/plain" }),
        "text/html": new Blob([html], { type: "text/html" }),
      };
      if (!ClipboardItem.supports || ClipboardItem.supports("image/svg+xml")) {
        parts["image/svg+xml"] = blob;
      }
      try {
        await navigator.clipboard.write([new ClipboardItem(parts)]);
        notify("Animated SVG copied — paste it into the note");
      } catch {
        const copied = await copyText(plain);
        if (!copied) throw new Error("Could not copy the SVG");
        notify("SVG Markdown copied — paste it into the note");
      }
    } catch (err) {
      notify(err.message || "Could not copy the SVG");
    }
  }

  async function downloadExport() {
    try {
      const blob = await cropBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "diagram.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify("PNG downloaded");
    } catch (err) {
      notify(err.message || "Could not download the image");
    }
  }

  async function downloadExportSvg() {
    try {
      const blob = await flowSvgBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "diagram.svg";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify("Animated SVG downloaded");
    } catch (err) {
      notify(err.message || "Could not download the animated SVG");
    }
  }

  function insertExport() {
    if (!state.exportMarkdown) return;
    if (typeof opts.insertMarkdown === "function") opts.insertMarkdown(state.exportMarkdown);
    notify("Inserted into the post");
    cancelExport();
  }

  /* --- AI Line Explainer ----------------------------------- */

  let activeAiHighlight = null;
  let currentAiExplanation = "";

  const AI_PROVIDER_NAMES = {
    google: "Google",
    openai: "OpenAI",
    anthropic: "Anthropic",
    openrouter: "OpenRouter",
    groq: "Groq",
  };

  /* Copy the text under a dragged box as a markdown quote, so a passage from
     an imported paper can be pasted straight into the write pane. */
  async function quotePdfText(rect) {
    const { text } = extractPdfTextInBounds(rect) || {};
    const clean = String(text || "")
      .replace(/(\w)-\n(\w)/g, "$1$2")
      .replace(/\s*\n\s*/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (!clean) {
      notify("No selectable text there — drag over text on a PDF page");
      return;
    }
    const copied = await copyText(`> ${clean}`);
    notify(copied ? "Quote copied — paste it into the write pane" : "Could not copy the quote");
  }

  function extractPdfTextInBounds(rawBounds) {
    if (!rawBounds) return null;
    const padY = Math.max(16, (rawBounds.h < 12 ? 16 : 6));
    const padX = Math.max(12, (rawBounds.w < 12 ? 12 : 6));
    const bounds = {
      x: rawBounds.x - padX,
      y: rawBounds.y - padY,
      w: Math.max(rawBounds.w + padX * 2, 28),
      h: Math.max(rawBounds.h + padY * 2, 28),
    };

    for (const item of state.elements) {
      if (item.type !== "image") continue;
      const pb = boundsOf(item);
      if (!rectsOverlap(bounds, pb)) continue;

      if (item.pdfMeta?.textItems?.length) {
        const rx1 = (bounds.x - item.x) / item.w;
        const ry1 = (bounds.y - item.y) / item.h;
        const rx2 = (bounds.x + bounds.w - item.x) / item.w;
        const ry2 = (bounds.y + bounds.h - item.y) / item.h;

        const hits = [];
        for (const t of item.pdfMeta.textItems) {
          const itemX2 = t.rx + t.rw;
          const itemY2 = t.ry + t.rh;
          const overlaps = !(rx2 < t.rx || rx1 > itemX2 || ry2 < t.ry || ry1 > itemY2);
          if (overlaps) hits.push(t);
        }

        if (hits.length) {
          hits.sort((a, b) => {
            if (Math.abs(a.ry - b.ry) < 0.012) return a.rx - b.rx;
            return a.ry - b.ry;
          });

          let text = "";
          let lastRy = null;
          for (const hit of hits) {
            if (lastRy !== null && Math.abs(hit.ry - lastRy) >= 0.012) {
              text += "\n" + hit.text;
            } else {
              text += (text ? " " : "") + hit.text;
            }
            lastRy = hit.ry;
          }

          text = text.replace(/ +/g, " ").trim();
          return { page: item, text, bounds };
        }
      }

      return { page: item, text: "", bounds };
    }

    return { page: null, text: "", bounds };
  }

  let aiCardDrag = null;
  let aiCardUserMoved = false;

  function clampAiCard(left, top, cardW = el.aiExplainCard?.offsetWidth || 440, cardH = el.aiExplainCard?.offsetHeight || 360) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    return {
      left: clamp(left, margin, Math.max(margin, vw - cardW - margin)),
      top: clamp(top, margin, Math.max(margin, vh - cardH - margin)),
    };
  }

  function positionAiExplainCard(bounds) {
    if (!el.aiExplainCard || !bounds) return;
    const stageRect = stage.getBoundingClientRect();
    const cardW = el.aiExplainCard.offsetWidth || 440;
    const cardH = el.aiExplainCard.offsetHeight || 360;
    const targetX = stageRect.left + sx(bounds.x + bounds.w + 14);
    const targetY = stageRect.top + sy(bounds.y);

    let left = targetX;
    if (left + cardW + 12 > window.innerWidth) {
      left = stageRect.left + sx(bounds.x) - cardW - 14;
    }
    if (left < 10) left = Math.max(12, (window.innerWidth - cardW) / 2);

    const top = clamp(targetY, 12, Math.max(12, window.innerHeight - cardH - 12));
    const pos = clampAiCard(left, top, cardW, cardH);

    el.aiExplainCard.style.left = `${Math.round(pos.left)}px`;
    el.aiExplainCard.style.top = `${Math.round(pos.top)}px`;
  }

  function startAiCardDrag(event) {
    if (!el.aiExplainCard || el.aiExplainCard.hidden) return;
    if (event.button !== 0) return;
    if (event.target.closest("button, input, textarea, select, a")) return;

    event.preventDefault();
    const cardRect = el.aiExplainCard.getBoundingClientRect();
    aiCardDrag = {
      pointerId: event.pointerId,
      offsetX: event.clientX - cardRect.left,
      offsetY: event.clientY - cardRect.top,
      cardW: el.aiExplainCard.offsetWidth,
      cardH: el.aiExplainCard.offsetHeight,
    };
    aiCardUserMoved = true;
    el.aiExplainCard.classList.add("is-dragging");
    try { el.aiExplainCard.setPointerCapture(event.pointerId); } catch {}
    window.addEventListener("pointermove", onAiCardDragMove);
    window.addEventListener("pointerup", stopAiCardDrag);
    window.addEventListener("pointercancel", stopAiCardDrag);
  }

  function onAiCardDragMove(event) {
    if (!aiCardDrag || !el.aiExplainCard) return;
    const left = event.clientX - aiCardDrag.offsetX;
    const top = event.clientY - aiCardDrag.offsetY;
    const pos = clampAiCard(left, top, aiCardDrag.cardW, aiCardDrag.cardH);

    /* Keep the card under the pointer without snapping to whole pixels. */
    el.aiExplainCard.style.left = `${pos.left}px`;
    el.aiExplainCard.style.top = `${pos.top}px`;
  }

  function stopAiCardDrag() {
    if (!aiCardDrag) return;
    try {
      if (el.aiExplainCard?.hasPointerCapture(aiCardDrag.pointerId)) {
        el.aiExplainCard.releasePointerCapture(aiCardDrag.pointerId);
      }
    } catch {}
    aiCardDrag = null;
    el.aiExplainCard?.classList.remove("is-dragging");
    window.removeEventListener("pointermove", onAiCardDragMove);
    window.removeEventListener("pointerup", stopAiCardDrag);
    window.removeEventListener("pointercancel", stopAiCardDrag);
  }

  function closeAiExplainCard() {
    stopAiCardDrag();
    aiCardUserMoved = false;
    hideAiSelToolbar();
    if (el.aiExplainCard) el.aiExplainCard.hidden = true;
    currentAiExplanation = "";
  }

  function formatAiMarkdown(text) {
    if (!text) return "";
    return escapeHtml(text)
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\n\n+/g, "<br><br>")
      .replace(/\n/g, "<br>");
  }

  async function triggerAiExplain(question = null) {
    if (!activeAiHighlight) return;

    const aiCfg = typeof opts.getAiConfig === "function" ? opts.getAiConfig() : null;
    if (!aiCfg || !aiCfg.apiKey?.trim()) {
      if (typeof opts.openAiSettings === "function") opts.openAiSettings();
      notify("Please configure your AI API key in Settings first");
      return;
    }

    const b = activeAiHighlight.bounds;
    el.aiExplainCard.hidden = false;
    if (!aiCardUserMoved) positionAiExplainCard(b);

    const pageNum = activeAiHighlight.page?.pdfMeta?.pageNum || 1;
    const fileName = activeAiHighlight.page?.pdfMeta?.fileName || "Paper";
    el.aiCardModel.textContent = `${AI_PROVIDER_NAMES[aiCfg.provider] || aiCfg.provider} · ${aiCfg.model}`;
    el.aiCardQuoteText.textContent = activeAiHighlight.text || `Visual excerpt from page ${pageNum}`;

    if (!question) {
      el.aiCardLoading.hidden = false;
      el.aiCardResponse.innerHTML = "";
      currentAiExplanation = "";
    } else {
      const qDiv = document.createElement("div");
      qDiv.style.margin = "8px 0 4px";
      qDiv.style.fontWeight = "600";
      qDiv.style.color = "var(--sky)";
      qDiv.textContent = `Q: ${question}`;
      el.aiCardResponse.appendChild(qDiv);

      const loadDiv = document.createElement("div");
      loadDiv.className = "ai-card-loading";
      loadDiv.innerHTML = `<div class="ai-spinner"></div><span>Thinking…</span>`;
      el.aiCardResponse.appendChild(loadDiv);
    }

    const pad = 18;
    const cropRect = {
      x: b.x - pad,
      y: b.y - pad,
      w: b.w + pad * 2,
      h: b.h + pad * 2,
    };
    let imageBase64 = null;
    try {
      /* PDF pages load from IndexedDB asynchronously; without this the
         visual excerpt can be blank if the page has not finished decoding. */
      await ensureImages();
      const cropCanvas = renderCrop(cropRect, 2);
      imageBase64 = cropCanvas.toDataURL("image/png");
    } catch (e) {
      console.warn("Could not render crop for AI:", e);
    }

    try {
      const res = await fetch("/api/ai/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: aiCfg.provider,
          apiKey: aiCfg.apiKey,
          model: aiCfg.model,
          baseUrl: aiCfg.baseUrl,
          text: activeAiHighlight.text,
          imageBase64,
          question,
          paperTitle: `${fileName} (Page ${pageNum})`,
        }),
      });

      if (res.status === 404 || res.status === 405) {
        throw new Error("AI Explain is not available in the online studio yet.");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "AI explanation failed");

      el.aiCardLoading.hidden = true;
      const loaders = el.aiCardResponse.querySelectorAll(".ai-card-loading");
      loaders.forEach((l) => l.remove());

      currentAiExplanation = data.explanation;

      const answerDiv = document.createElement("div");
      answerDiv.className = "ai-answer-content";
      answerDiv.innerHTML = data.html || formatAiMarkdown(data.explanation);
      el.aiCardResponse.appendChild(answerDiv);
      el.aiCardResponse.scrollTop = el.aiCardResponse.scrollHeight;
    } catch (err) {
      el.aiCardLoading.hidden = true;
      const loaders = el.aiCardResponse.querySelectorAll(".ai-card-loading");
      loaders.forEach((l) => l.remove());

      const errDiv = document.createElement("div");
      errDiv.className = "ai-test-result is-error";
      errDiv.style.margin = "8px 0";
      errDiv.textContent = `✕ ${err.message}`;
      el.aiCardResponse.appendChild(errDiv);
    }
  }

  /* --- AI answer selection ---------------------------------- */

  /* A selection inside the AI answer box offers two copies: "for write"
     keeps the full markdown ($…$ maths, bold, headings) so pasting into
     the write editor preserves the syntax the preview will render, while
     "for draw" copies canvas-ready output that the canvas renders as an
     actual equation/image when pasted. */

  const AI_BLOCK_TAGS = new Set(["P", "DIV", "FIGURE", "FIGCAPTION", "TABLE", "THEAD", "TBODY", "SECTION", "DETAILS"]);

  function aiNodeToMarkdown(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement?.closest("pre")) return node.textContent;
      return node.textContent.replace(/\s+/g, " ");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    /* Rendered KaTeX goes back to its LaTeX source, kept in $…$ / $$…$$
       markdown so the write editor's preview shows a real equation. */
    if (node.classList?.contains("katex")) {
      const tex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
      if (tex == null) return node.textContent;
      return node.closest(".katex-display, .math-block") ? `$$${tex.trim()}$$` : `$${tex.trim()}$`;
    }

    const inner = [...node.childNodes].map(aiNodeToMarkdown).join("");

    switch (node.tagName) {
      case "STRONG": case "B": {
        const t = inner.trim();
        return t ? `**${t}**` : inner;
      }
      case "EM": case "I": {
        const t = inner.trim();
        return t ? `*${t}*` : inner;
      }
      case "CODE": {
        const t = inner.trim();
        return t ? `\`${t}\`` : inner;
      }
      case "PRE":
        return `\`\`\`\n${node.textContent.replace(/\n+$/, "")}\n\`\`\`\n\n`;
      case "A": {
        const t = inner.trim();
        const href = node.getAttribute("href") || "";
        return t ? `[${t}](${href})` : t;
      }
      case "BR":
        return "\n";
      case "H1": case "H2": case "H3": case "H4": case "H5": case "H6": {
        const t = inner.trim();
        return t ? `${"#".repeat(Number(node.tagName[1]))} ${t}\n\n` : inner;
      }
      case "LI": {
        const t = inner.trim();
        return t ? `- ${t.replace(/\n+/g, " ")}\n` : inner;
      }
      case "UL": case "OL":
        return `${inner.trimEnd()}\n\n`;
      case "BLOCKQUOTE": {
        const t = inner.trim();
        return t ? `> ${t.replace(/\n+/g, "\n> ")}\n\n` : inner;
      }
      case "HR":
        return "---\n\n";
      case "IMG": {
        const alt = node.getAttribute("alt") || "";
        const src = node.getAttribute("src") || "";
        return `![${alt}](${src})`;
      }
      default:
        return AI_BLOCK_TAGS.has(node.tagName) ? `${inner}${inner.trim() ? "\n\n" : ""}` : inner;
    }
  }

  function captureAiSelection() {
    const sel = window.getSelection();
    if (el.aiExplainCard?.hidden || !sel || sel.isCollapsed || !sel.rangeCount) return null;

    const response = el.aiCardResponse;
    if (!response) return null;

    let inside = false;
    for (let i = 0; i < sel.rangeCount; i++) {
      if (sel.getRangeAt(i).intersectsNode(response)) {
        inside = true;
        break;
      }
    }
    if (!inside) return null;

    const holder = document.createElement("div");
    for (let i = 0; i < sel.rangeCount; i++) holder.appendChild(wholeMathRange(sel.getRangeAt(i)).cloneContents());
    return holder;
  }

  /* A selection that starts or ends inside a rendered equation would clone
     only half of it (often without its LaTeX annotation), so widen the range
     to take the whole equation. */
  function wholeMathRange(range) {
    const r = range.cloneRange();
    const outer = (node) => {
      const start = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      return start?.closest(".math-block, .katex-display") || start?.closest(".katex") || null;
    };
    const a = outer(range.startContainer);
    const b = outer(range.endContainer);
    if (a) r.setStartBefore(a);
    if (b) r.setEndAfter(b);
    return r;
  }

  function aiSelectionMarkdown() {
    const holder = captureAiSelection();
    if (!holder) return "";
    /* Whitespace-only text nodes between block elements would otherwise
       leave stray leading spaces on the copied lines. */
    [...holder.childNodes].forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE && !n.textContent.trim()) n.remove();
    });
    const md = [...holder.childNodes].map(aiNodeToMarkdown).join("");
    return md
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  async function copyAiSelectionForWrite() {
    const md = aiSelectionMarkdown();
    if (!md) return false;
    const ok = await copyText(md);
    if (ok) notify("Copied as markdown — paste into the write editor");
    return ok;
  }

  async function copyAiSelectionForDraw() {
    /* The canvas renders markdown + maths itself (headings, bold, lists,
       $…$ equations), so the full markdown is sent, not a stripped copy. */
    const md = aiSelectionMarkdown();
    if (!md) return false;
    lastDrawCopy = md;
    elementClipToken = "";
    const html = `<meta name="${DRAW_PASTE_MARK}"><pre>${escapeHtml(md)}</pre>`;
    let ok = false;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([md], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }),
        }),
      ]);
      ok = true;
    } catch {
      ok = await copyText(md);
    }
    if (ok) notify("Copied for draw — paste on the canvas to render it");
    return ok;
  }

  function hideAiSelToolbar() {
    if (el.aiSelToolbar) el.aiSelToolbar.hidden = true;
  }

  function positionAiSelToolbar() {
    if (!el.aiSelToolbar || el.aiSelToolbar.hidden) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      hideAiSelToolbar();
      return;
    }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) {
      hideAiSelToolbar();
      return;
    }
    const w = el.aiSelToolbar.offsetWidth || 210;
    const h = el.aiSelToolbar.offsetHeight || 34;
    const left = clamp(rect.left, 8, Math.max(8, window.innerWidth - w - 8));
    let top = rect.top - h - 6;
    if (top < 8) top = rect.bottom + 6;
    top = clamp(top, 8, Math.max(8, window.innerHeight - h - 8));
    el.aiSelToolbar.style.left = `${Math.round(left)}px`;
    el.aiSelToolbar.style.top = `${Math.round(top)}px`;
  }

  function updateAiSelToolbar() {
    if (!el.aiSelToolbar || el.aiExplainCard?.hidden) {
      hideAiSelToolbar();
      return;
    }
    if (!aiSelectionMarkdown()) {
      hideAiSelToolbar();
      return;
    }
    el.aiSelToolbar.hidden = false;
    positionAiSelToolbar();
  }

  /* Lives on <body> so no transformed ancestor can offset its fixed position. */
  if (el.aiSelToolbar && el.aiSelToolbar.parentElement !== document.body) document.body.appendChild(el.aiSelToolbar);
  /* A click on the toolbar must not collapse the selection it copies. */
  el.aiSelToolbar?.addEventListener("pointerdown", (event) => event.preventDefault());
  el.aiSelWriteBtn?.addEventListener("click", copyAiSelectionForWrite);
  el.aiSelDrawBtn?.addEventListener("click", copyAiSelectionForDraw);
  document.addEventListener("selectionchange", () => {
    if (el.aiExplainCard?.hidden) {
      hideAiSelToolbar();
      return;
    }
    updateAiSelToolbar();
  });
  el.aiCardResponse?.addEventListener("scroll", positionAiSelToolbar);

  /* --- zoom ------------------------------------------------- */

  function zoomAt(factor, px, py) {
    const z0 = state.view.zoom;
    const z = clamp(z0 * factor, MIN_ZOOM, MAX_ZOOM);
    if (z === z0) return;
    const worldX = px / z0 + state.view.x;
    const worldY = py / z0 + state.view.y;
    state.view.zoom = z;
    state.view.x = worldX - px / z;
    state.view.y = worldY - py / z;
    updateZoomLabel();
    updateCursor();
    render();
    scheduleSave();
  }

  function zoomBy(factor) {
    const { w, h } = stageSize();
    zoomAt(factor, w / 2, h / 2);
  }

  function resetZoom() {
    const { w, h } = stageSize();
    zoomAt(1 / state.view.zoom, w / 2, h / 2);
  }

  function fitView() {
    if (!state.elements.length) {
      state.view = { x: 0, y: 0, zoom: 1 };
      updateZoomLabel();
      render();
      scheduleSave();
      return;
    }
    const { w, h } = stageSize();
    if (w < 2 || h < 2) return;
    const b = unionBounds(state.elements);
    const pad = 56;
    const z = clamp(
      Math.min((w - pad * 2) / Math.max(1, b.w), (h - pad * 2) / Math.max(1, b.h)),
      MIN_ZOOM,
      1.6
    );
    state.view.zoom = z;
    state.view.x = b.x + b.w / 2 - w / (2 * z);
    state.view.y = b.y + b.h / 2 - h / (2 * z);
    updateZoomLabel();
    render();
    scheduleSave();
  }

  /* --- pointer --------------------------------------------- */

  function onPointerDown(event) {
    if (!state.isOpen) return;
    if (event.button === 2) return;
    if (state.editingId) commitText();

    const p = pointerPos(event);
    state.lastPointer = p;

    const wantsPan = event.button === 1 || state.space || state.tool === "hand";
    if (wantsPan) {
      event.preventDefault();
      if (state.tool === "laser") releaseLaser();
      try { canvas.setPointerCapture(event.pointerId); } catch {}
      state.action = {
        kind: "pan",
        start: { px: p.px, py: p.py },
        view: { ...state.view },
      };
      stage.style.cursor = "grabbing";
      render();
      return;
    }

    if (event.button !== 0) return;
    event.preventDefault();
    try { canvas.setPointerCapture(event.pointerId); } catch {}

    if (state.pending) {
      finishPendingDraw(p);
      return;
    }

    if (state.exportMode) {
      el.exportPanel.hidden = true;
      state.exportMarkdown = "";
      el.exportInsert.hidden = true;
      state.exportRect = null;
      state.action = {
        kind: "export",
        start: { x: p.x, y: p.y },
        current: { x: p.x, y: p.y },
      };
      updateHint();
      render();
      return;
    }

    if (state.tool === "laser") {
      state.laser.pressed = true;
      state.laser.stroke += 1;
      state.action = { kind: "laser" };
      addLaserPoint(p.x, p.y, p.px, p.py);
      return;
    }

    if (state.tool === "text") {
      startNewTextAt(p);
      /* One label per pick, like a double-click: the cursor tool comes
         back so the next click finishes the text instead of starting
         another one under it. */
      state.tool = "select";
      syncToolUI();
      updateHint();
      updateCursor();
      return;
    }

    if (state.tool === "ai" || state.tool === "quote") {
      state.action = {
        kind: "ai-select",
        quote: state.tool === "quote",
        start: { x: p.x, y: p.y },
        current: { x: p.x, y: p.y },
      };
      updateHint();
      render();
      return;
    }

    if (state.tool === "eraser") {
      /* The snapshot lets Esc cancel a swipe that already erased something. */
      state.action = {
        kind: "erase",
        last: { x: p.x, y: p.y },
        snapshot: JSON.stringify(state.elements),
        erased: eraseAtPoint(p.x, p.y),
      };
      updateCount();
      render();
      return;
    }

    /* Pressing the rim of an existing shape with a shape tool drops into the
       select tool for that shape: its style opens in the side panel and it
       can be dragged or resized. Pressing inside it still draws. */
    if (SHAPE_TOOLS.has(state.tool)) {
      const hit = outlineElementAt(p.x, p.y);
      if (hit) {
        setTool("select");
        selectOnly(hit);
        beginMove(p);
        updateHint();
        render();
        return;
      }
    }

    if (state.tool !== "select") {
      state.draft = blankElement(state.tool, p.x, p.y, 0, 0, state.style);
      /* Starting a connector on a shape attaches this end to it. */
      if (state.tool === "arrow" || state.tool === "line") {
        const target = bindingTargetAt(p.x, p.y);
        if (target) state.draft.startBinding = { id: target.item.id, anchor: target.anchor };
      }
      state.action = {
        kind: "draw",
        start: { x: p.x, y: p.y },
        item: state.draft,
      };
      updateCount();
      render();
      return;
    }

    const handle = handleAt(p.px, p.py);
    if (handle) {
      beginResize(selected()[0], handle);
      return;
    }

    let hit = hitElementAt(p.x, p.y);
    if (hit && event.altKey && !event.shiftKey) {
      const hits = hitStackAt(p.x, p.y);
      const same = altCycle
        && altCycle.ids.length === hits.length
        && altCycle.ids.every((id, i) => id === hits[i].id)
        && Math.hypot(altCycle.x - p.x, altCycle.y - p.y) <= 4 / state.view.zoom;
      const at = hits.length
        ? (same ? (altCycle.index + 1) % hits.length : (hits.length > 1 ? 1 : 0))
        : 0;
      hit = hits[at] || hit;
      altCycle = { ids: hits.map((item) => item.id), index: at, x: p.x, y: p.y };
    } else {
      altCycle = null;
    }
    if (hit) {
      if (event.shiftKey) {
        /* A merged group is added or removed as a whole, never piecemeal. */
        const ids = withGroups([hit.id]);
        const allSelected = [...ids].every((id) => state.selected.has(id));
        for (const id of ids) {
          if (allSelected) state.selected.delete(id);
          else state.selected.add(id);
        }
        syncStyleUI();
        updateHint();
        render();
        return;
      }
      /* Alt reaches one element inside a merged group so it can be edited,
         copied or restyled on its own; a plain click still takes the whole
         group. */
      if (event.altKey && hit.group) {
        state.selected = new Set([hit.id]);
        syncStyleUI();
        updateHint();
      } else if (!state.selected.has(hit.id)) {
        selectOnly(hit);
      }
      beginMove(p);
      return;
    }

    if (!event.shiftKey) {
      state.selected.clear();
      syncStyleUI();
    }
    state.action = {
      kind: "marquee",
      start: { x: p.x, y: p.y },
      current: { x: p.x, y: p.y },
      base: new Set(state.selected),
    };
    updateHint();
    render();
  }

  function onPointerMove(event) {
    if (!state.isOpen) return;
    const p = pointerPos(event);
    state.lastPointer = p;

    if (state.tool === "laser" && state.laser.pressed && !state.exportMode && !state.space && state.action?.kind === "laser") {
      addLaserPoint(p.x, p.y, p.px, p.py);
      return;
    }

    if (state.pending) {
      const item = state.pending.item;
      const target = bindingTargetAt(p.x, p.y, item.startBinding?.id || null);
      item.endBinding = target ? { id: target.item.id, anchor: target.anchor } : null;
      state.bindHover = target ? target.item.id : null;
      state.bindAnchor = target ? target.anchor : null;
      routeLinear(item, state.pending.start, { x: p.x, y: p.y });
      render();
      return;
    }

    const a = state.action;
    if (!a) {
      /* With a connector tool, outline whatever a click would attach to. */
      if (state.tool === "arrow" || state.tool === "line") {
        const target = bindingTargetAt(p.x, p.y);
        const id = target ? target.item.id : null;
        const anchor = target ? target.anchor : null;
        if (state.bindHover !== id || state.bindAnchor !== anchor) {
          state.bindHover = id;
          state.bindAnchor = anchor;
          render();
        }
      } else if (state.bindHover || state.bindAnchor) {
        state.bindHover = null;
        state.bindAnchor = null;
        render();
      }
      updateCursor();
      return;
    }

    if (a.kind === "pan") {
      state.view.x = a.view.x - (p.px - a.start.px) / state.view.zoom;
      state.view.y = a.view.y - (p.py - a.start.py) / state.view.zoom;
      render();
      if (activeAiHighlight && !aiCardUserMoved && el.aiExplainCard && !el.aiExplainCard.hidden) {
        positionAiExplainCard(activeAiHighlight.bounds);
      }
      return;
    }

    if (a.kind === "draw") {
      updateDraft(p, event);
      return;
    }

    if (a.kind === "erase") {
      if (eraseAlong(a.last, { x: p.x, y: p.y })) a.erased = true;
      a.last = { x: p.x, y: p.y };
      updateCount();
      render();
      return;
    }

    if (a.kind === "move") {
      updateMove(p, event.shiftKey);
      return;
    }

    if (a.kind === "resize") {
      updateResize(p, event);
      return;
    }

    if (a.kind === "marquee") {
      a.current = { x: p.x, y: p.y };
      render();
      return;
    }

    if (a.kind === "ai-select") {
      a.current = { x: p.x, y: p.y };
      render();
      return;
    }

    if (a.kind === "export") {
      a.current = { x: p.x, y: p.y };
      const w = Math.abs(p.x - a.start.x);
      const h = Math.abs(p.y - a.start.y);
      state.exportRect = w > 2 && h > 2
        ? {
            x: Math.min(a.start.x, p.x),
            y: Math.min(a.start.y, p.y),
            w,
            h,
          }
        : null;
      render();
    }
  }

  function onPointerUp(event) {
    if (!state.isOpen) return;
    try {
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    } catch {}

    const a = state.action;
    state.action = null;

    if (a?.kind === "draw") {
      const p = pointerPos(event);
      const tiny = Math.hypot(p.x - a.start.x, p.y - a.start.y) < 5 / state.view.zoom;
      if (tiny && (a.item.type === "arrow" || a.item.type === "line")) {
        startPendingDraw(a);
      } else {
        finishDraw();
      }
    } else if (a?.kind === "laser") {
      releaseLaser();
    } else if (a?.kind === "erase") {
      if (a.erased) {
        commitHistory();
        scheduleSave();
        updateCount();
      }
    } else if ((a?.kind === "move" || a?.kind === "resize") && a.moved) {
      if (a.kind === "resize" && (a.item.type === "arrow" || a.item.type === "line")) {
        bindDraggedEnd(a.item, a.handle);
      }
      commitHistory();
      scheduleSave();
      syncStyleUI();
      if (a.kind === "resize" && a.item.type === "text") render();
    } else if (a?.kind === "marquee") {
      finishMarquee(a);
    } else if (a?.kind === "ai-select") {
      const w = Math.abs(a.current.x - a.start.x);
      const h = Math.abs(a.current.y - a.start.y);
      let rect = {
        x: Math.min(a.start.x, a.current.x),
        y: Math.min(a.start.y, a.current.y),
        w: Math.max(w, 24),
        h: Math.max(h, 24),
      };
      if (w < 8 && h < 8) {
        const hit = hitElementAt(a.start.x, a.start.y);
        if (hit) {
          const hb = boundsOf(hit);
          rect = { x: hb.x, y: hb.y, w: hb.w, h: hb.h };
        }
      }
      if (a.quote) {
        quotePdfText(rect);
        setTool("select");
      } else {
        activeAiHighlight = extractPdfTextInBounds(rect) || { bounds: rect, text: "", page: null };
        triggerAiExplain();
        setTool("select");
      }
    } else if (a?.kind === "export") {
      if (state.exportRect && state.exportRect.w >= 8 && state.exportRect.h >= 8) {
        showExportPanel();
      } else {
        state.exportRect = null;
        updateHint();
      }
    } else if (a?.kind === "pan") {
      scheduleSave();
    }

    updateUI();
    updateCursor();
    render();
  }

  function onPointerCancel() {
    state.draft = null;
    state.pending = null;
    state.bindHover = null;
    state.bindAnchor = null;
    state.action = null;
    releaseLaser();
    updateUI();
    updateCursor();
    render();
  }

  function onWheel(event) {
    if (!state.isOpen) return;
    if (state.editingId) commitText();
    event.preventDefault();

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;

    if (event.ctrlKey || event.metaKey) {
      const p = pointerPos(event);
      const factor = Math.exp(-dy * 0.0022);
      zoomAt(factor, p.px, p.py);
      return;
    }

    const px = event.shiftKey ? dy : dx;
    const py = event.shiftKey ? 0 : dy;
    state.view.x += px / state.view.zoom;
    state.view.y += py / state.view.zoom;
    updateCursor();
    render();
    scheduleSave();
    if (activeAiHighlight && !aiCardUserMoved && el.aiExplainCard && !el.aiExplainCard.hidden) {
      positionAiExplainCard(activeAiHighlight.bounds);
    }
  }

  function onDoubleClick(event) {
    if (state.exportMode || state.tool === "laser") return;
    const p = pointerPos(event);
    const hit = hitElementAt(p.x, p.y);
    if (state.tool !== "select" && !hit) return;
    event.preventDefault();

    /* Double-clicking a selected connector adds a waypoint there, the
       gesture Excalidraw uses to bend an arrow after drawing it. */
    if (hit && (hit.type === "line" || hit.type === "arrow") && state.selected.has(hit.id)) {
      if (pathStyleOf(hit) === "elbow") {
        notify("Elbow routes are automatic — pick straight or curved to place waypoints");
        return;
      }
      addWaypoint(hit, p);
      return;
    }

    if (hit?.type === "text") {
      startTextEdit(hit, false);
      return;
    }
    /* Double-clicking a shape opens a caret at that point, so a box can
       be labelled without switching tools or creating a separate frame.
       Lines and freehand strokes have no interior, so they are skipped. */
    if (hit && (hit.type === "line" || hit.type === "arrow" || hit.type === "pen" || hit.type === "highlight")) {
      return;
    }
    startNewTextAt(p);
  }

  function addWaypoint(item, p) {
    const pts = absPoints(item);
    let at = pts.length - 1;
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distanceToSegment(p.x, p.y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      if (d < best) {
        best = d;
        at = i + 1;
      }
    }
    pts.splice(at, 0, { x: p.x, y: p.y });
    setLinePoints(item, pts);
    commitHistory();
    syncStyleUI();
    updateHint();
    render();
    scheduleSave();
    notify("Waypoint added · drag it to shape the route");
  }

  /* --- keyboard -------------------------------------------- */

  function nudge(dx, dy) {
    if (!state.selected.size) return;
    for (const item of selected()) {
      item.x += dx;
      item.y += dy;
    }
    routeBoundArrows();
    commitHistory();
    render();
  }

  function onKeyDown(event) {
    if (!state.isOpen) return;
    if (!el.pdfPanel.hidden && event.key === "Escape" && !pdf.busy) {
      event.preventDefault();
      closePdfPanel();
      return;
    }
    const tag = (event.target?.tagName || "").toLowerCase();
    const inputType = String(event.target?.type || "").toLowerCase();
    const typing =
      !!event.target?.isContentEditable || tag === "input" || tag === "textarea" || tag === "select";
    /* Sliders and colour pickers can keep focus after a change, but they do
       not consume letters — tool shortcuts should still work there. */
    const toolTyping =
      !!event.target?.isContentEditable ||
      tag === "textarea" ||
      tag === "select" ||
      (tag === "input" && !["range", "color", "checkbox", "radio", "button", "submit"].includes(inputType));

    if (event.key === " " && !typing) {
      if (!event.repeat) {
        state.space = true;
        updateCursor();
      }
      event.preventDefault();
      return;
    }
    if (typing && toolTyping) return;

    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    /* Text selected inside the AI answer: leave Ctrl+C / Ctrl+A to the
       browser so the answer's own copy handler runs, not the canvas's. */
    if (mod && (key === "c" || key === "a") && el.aiExplainCard && !el.aiExplainCard.hidden) {
      const sel = window.getSelection();
      const anchor = sel?.anchorNode;
      if (sel && !sel.isCollapsed && anchor && el.aiExplainCard.contains(anchor.nodeType === 1 ? anchor : anchor.parentElement)) return;
    }

    if (typing) {
      if (!mod && event.shiftKey && key === "h") {
        event.preventDefault();
        setTool("highlight");
      } else if (!mod && TOOL_KEYS[key]) {
        event.preventDefault();
        setTool(TOOL_KEYS[key]);
      }
      return;
    }

    if (mod) {
      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (key === "y") { event.preventDefault(); redo(); return; }
      if (key === "a") {
        event.preventDefault();
        state.selected = new Set(state.elements.map((item) => item.id));
        syncStyleUI();
        updateHint();
        render();
        return;
      }
      if (key === "c") { event.preventDefault(); copySelected(); return; }
      if (key === "v") {
        /* Let the browser fire a paste event first so a screenshot on the
           clipboard wins; fall back to the in-memory element clipboard
           when no paste event arrives. */
        state.pasteHandled = false;
        if (state.clipboard.length) {
          setTimeout(() => {
            if (!state.pasteHandled && state.isOpen) pasteClipboard();
          }, 0);
        }
        return;
      }
      if (key === "d") { event.preventDefault(); duplicateSelected(); return; }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      if (el.aiExplainCard && !el.aiExplainCard.hidden) {
        closeAiExplainCard();
      } else if (!el.sceneExportPanel.hidden) {
        closeSceneExport();
      } else if (abortGesture()) {
        /* The in-flight shape/arrow is gone and the select tool is back. */
      } else if (state.tool === "ai" || state.tool === "quote") {
        setTool("select");
      } else if (state.exportMode) {
        cancelExport();
      } else if (state.selected.size) {
        state.selected.clear();
        syncStyleUI();
        updateHint();
        updateCursor();
        render();
      } else if (state.tool !== "select") {
        setTool("select");
      }
      return;
    }

    if (event.key === "Delete" || event.key === "Backspace") {
      if (state.selected.size) {
        event.preventDefault();
        deleteSelected();
      }
      return;
    }

    if (event.key === "Enter") {
      const items = selected();
      if (items.length === 1 && items[0].type === "text") {
        event.preventDefault();
        startTextEdit(items[0], false);
      }
      return;
    }

    const arrow = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    }[event.key];
    if (arrow && state.selected.size) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      nudge(arrow[0] * step, arrow[1] * step);
      return;
    }

    if (event.shiftKey && key === "h") setTool("highlight");
    else if (TOOL_KEYS[key]) setTool(TOOL_KEYS[key]);
  }

  function onKeyUp(event) {
    if (event.key === " ") {
      state.space = false;
      updateCursor();
    }
  }

  function clipboardImageFile(data) {
    if (!data) return null;
    for (const item of Array.from(data.items || [])) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
    return Array.from(data.files || []).find((file) => file.type.startsWith("image/")) || null;
  }

  function onPaste(event) {
    if (!state.isOpen) return;
    state.pasteHandled = true;

    const target = event.target;
    const tag = (target?.tagName || "").toLowerCase();
    const inputType = String(target?.type || "").toLowerCase();
    const textTarget =
      !!target?.isContentEditable ||
      tag === "textarea" ||
      tag === "select" ||
      (tag === "input" && !["range", "color", "checkbox", "radio", "button", "submit"].includes(inputType));
    if (state.editingId || textTarget) return;

    const file = clipboardImageFile(event.clipboardData);
    if (file) {
      event.preventDefault();
      insertImageFile(file);
      return;
    }

    /* "Copy for draw" content renders as actual output (readable equation
       image) instead of pasting the markdown syntax. */
    const plain = event.clipboardData?.getData("text/plain")?.trim();
    const html = event.clipboardData?.getData("text/html") || "";

    /* Elements copied on the canvas are the newest copy when the system
       clipboard holds our token (or we could not write it, so nothing
       newer was recorded). Never fall through to an older equation. */
    if (state.clipboard.length && elementClipToken &&
        (plain === elementClipToken || (!elementClipOnSystem && !plain && !html))) {
      event.preventDefault();
      pasteClipboard();
      return;
    }

    if (plain && (html.includes(DRAW_PASTE_MARK) || normalizeClip(plain) === normalizeClip(lastDrawCopy))) {
      event.preventDefault();
      pasteMathText(plain);
      return;
    }

    const text = event.clipboardData?.getData("text/plain")?.trim();
    if (text && isPdfUrl(text)) {
      event.preventDefault();
      importPdfFromUrl(text);
      return;
    }

    const mathText = mathFromClipboard(event.clipboardData);
    if (mathText) {
      event.preventDefault();
      pasteMathText(mathText);
      return;
    }

    if (text && MATH_RE.test(text)) {
      event.preventDefault();
      pasteMathText(text);
      return;
    }

    /* Any other text becomes a text element, so pasting never silently does
       nothing. */
    if (text) {
      event.preventDefault();
      pasteTextElement(text);
      return;
    }

    if (state.clipboard.length) {
      event.preventDefault();
      pasteClipboard();
    }
  }

  function pasteTextElement(text) {
    if (state.editingId) commitText();
    const { w: vw, h: vh } = stageSize();
    const item = blankElement("text", wx(vw / 2), wy(vh / 2), 0, 0, state.style);
    item.text = text.replace(/\r/g, "").slice(0, 5000);
    refreshTextSize(item);
    item.x -= item.w / 2;
    item.y -= item.h / 2;
    state.elements.push(item);
    state.selected = new Set([item.id]);
    state.tool = "select";
    syncToolUI();
    syncStyleUI();
    commitHistory();
    updateUI();
    render();
    scheduleSave();
    notify("Text pasted");
  }

  /* --- dropped images -------------------------------------- */

  function onDragOver(event) {
    if (!state.isOpen) return;
    const types = Array.from(event.dataTransfer?.types || []);
    if (!types.includes("Files") && !types.includes("text/plain") && !types.includes(STICKER_DRAG_TYPE)) return;
    /* Without this the browser navigates away to the dropped file. */
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    stage.classList.add("is-drop-target");
  }

  function onDragLeave(event) {
    if (!stage.contains(event.relatedTarget)) stage.classList.remove("is-drop-target");
  }

  function onDrop(event) {
    if (!state.isOpen) return;
    stage.classList.remove("is-drop-target");

    const stickerId = event.dataTransfer?.getData(STICKER_DRAG_TYPE) || "";
    const sticker = STICKER_BY_ID.get(stickerId) || customStickers.find((item) => item.id === stickerId);
    if (sticker) {
      event.preventDefault();
      addSticker(sticker, pointerPos(event));
      return;
    }

    const files = Array.from(event.dataTransfer?.files || []);

    const uriList = (event.dataTransfer?.getData("text/uri-list") || "").trim();
    const plainText = (event.dataTransfer?.getData("text/plain") || "").trim();
    const droppedUrl = uriList || plainText;

    if (!files.length && droppedUrl && isPdfUrl(droppedUrl)) {
      event.preventDefault();
      const at = pointerPos(event);
      importPdfFromUrl(droppedUrl, at);
      return;
    }

    if (!files.length) return;

    event.preventDefault();
    const images = files.filter((file) => file.type.startsWith("image/"));
    const pdfFile = files.find(
      (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")
    );
    if (!images.length && !pdfFile) {
      notify("Drop an image or a PDF");
      return;
    }
    const at = pointerPos(event);
    if (images.length) insertImageFiles(images, at);
    if (pdfFile) openPdfPanel(pdfFile, at);
  }

  /* --- style panel ----------------------------------------- */

  function buildSwatches(container, colors, onPick) {
    for (const color of colors) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.dataset.color = color;
      b.title = color === "transparent" ? "No fill" : color;
      b.setAttribute("aria-label", b.title);
      if (color !== "transparent") b.style.background = color;
      b.addEventListener("click", () => onPick(color));
      container.appendChild(b);
    }
  }

  function normalizeHex(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value || "")) ? value : null;
  }

  function setActive(container, key, value) {
    container.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset[key] === String(value));
    });
  }

  /* The style panel is a floating card over the canvas. It appears only
     while the active tool, or the current selection, has styles to edit,
     so drawing mode opens with just the toolbar. */
  function styleTargets() {
    /* A label opened by double-click is still being written even when the
       click that reached the panel moved the selection, so the panel keeps
       showing the text styles for the whole edit. */
    const editing = state.editingId
      ? state.elements.find((item) => item.id === state.editingId)
      : null;
    if (editing) {
      return { types: new Set([editing.type]), label: STYLE_LABELS[editing.type] || "Text" };
    }
    const items = selected();
    if (items.length) {
      const types = new Set(items.map((item) => item.type));
      const label = items.length > 1
        ? isMergedSelection(items)
          ? `Merged · ${items.length} elements`
          : `${items.length} selected`
        : STYLE_LABELS[items[0].type] || "Selection";
      return { types, label };
    }
    if (STYLE_GROUPS[state.tool]) {
      return { types: new Set([state.tool]), label: STYLE_LABELS[state.tool] };
    }
    return { types: new Set(), label: "" };
  }

  function syncStylePanel() {
    if (!el.styles) return;
    const { types, label } = styleTargets();
    const groups = new Set();
    for (const type of types) {
      for (const group of STYLE_GROUPS[type] || []) groups.add(group);
    }
    el.styles.hidden = groups.size === 0;
    if (label && el.stylePanelTitle) el.stylePanelTitle.textContent = label;
    const target = firstSelected() || state.style;
    el.styles.querySelectorAll("[data-style]").forEach((group) => {
      const visible = groups.has(group.dataset.style);
      /* Flow only means something for dashed or dotted strokes, so the row
         appears exactly when the Line control is on Dashed or Dotted. */
      group.hidden = group.dataset.style === "flow"
        ? !visible || !FLOW_STROKES.has(target.strokeStyle)
        : !visible;
    });
    /* Merge and Unmerge are selection actions rather than styles, so they
       sit in their own row and appear only when they can do something. */
    const mergeGroup = el.styles.querySelector('[data-style="merge"]');
    if (mergeGroup) {
      const items = selected();
      const canMerge = items.length > 1 && !isMergedSelection(items);
      const canUnmerge = items.some((item) => !!item.group);
      mergeGroup.hidden = !canMerge && !canUnmerge;
      if (el.merge) el.merge.hidden = !canMerge;
      if (el.unmerge) el.unmerge.hidden = !canUnmerge;
    }
    /* A dragged card is measured again after every change, so it stays
       inside the canvas when a taller tool is picked or the window is
       resized. */
    if (!el.styles.hidden && panelPrefs.x !== null) {
      placeStylePanel(panelPrefs.x, panelPrefs.y);
    }
  }

  function syncStyleUI() {
    const item = firstSelected();
    const idle = state.tool === "line" && !state.style.endArrowheadTouched
      ? { ...state.style, endArrowhead: "none" }
      : state.style;
    const s = item || idle;
    const fillStyle = s.fillStyle || "none";
    const fill = s.fill || state.style.fill;
    const stroke = s.stroke || state.style.stroke;

    el.strokeSwatches.querySelectorAll(".swatch").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.color === stroke);
    });
    el.fillSwatches.querySelectorAll(".swatch").forEach((b) => {
      const target = fillStyle === "none" ? "transparent" : fill;
      b.classList.toggle("is-active", b.dataset.color === target);
    });

    const strokeHex = normalizeHex(stroke);
    if (strokeHex) el.strokeCustom.value = strokeHex;
    const fillHex = normalizeHex(fill);
    if (fillHex) el.fillCustom.value = fillHex;

    setActive(el.fillStyles, "fill", fillStyle);
    setActive(el.strokeWidths, "width", s.strokeWidth);
    setActive(el.strokeStyles, "stroke", s.strokeStyle || "solid");
    if (el.flowToggle) {
      const flowOn = s.flow !== false;
      el.flowToggle.classList.toggle("is-active", flowOn);
      el.flowToggle.setAttribute("aria-pressed", String(flowOn));
    }
    setActive(el.pathStyles, "path", pathStyleOf(s));
    setActive(el.startHeads, "head", arrowheadOf(s, "start"));
    setActive(el.endHeads, "head", arrowheadOf(s, "end"));
    setActive(el.edgeStyles, "edge", s.roundness ? "round" : "sharp");
    setActive(el.roughness, "rough", s.roughness ?? 1);
    setActive(el.textAlign, "align", s.textAlign || "left");

    const opacity = Math.round(clamp(s.opacity ?? 1, 0.1, 1) * 100);
    el.opacity.value = String(opacity);
    el.opacityValue.textContent = `${opacity}%`;

    el.fontFamily.value = s.fontFamily || "sans";
    el.fontSize.value = String(s.fontSize || 20);

    syncStylePanel();
  }

  function applyStyle(patch, { commit = true, live = false } = {}) {
    const origin = currentTheme();
    Object.assign(state.style, patch);
    if ("stroke" in patch) state.style.strokeTheme = origin;
    if ("fill" in patch) state.style.fillTheme = origin;
    if ("opacity" in patch) state.style.opacity = clamp(patch.opacity, 0.1, 1);

    const items = selected();
    for (const item of items) {
      if ("stroke" in patch) {
        item.stroke = patch.stroke;
        item.strokeTheme = origin;
      }
      if ("fill" in patch) {
        item.fill = patch.fill;
        item.fillTheme = origin;
      }
      if ("fillStyle" in patch) item.fillStyle = patch.fillStyle;
      if ("strokeWidth" in patch) item.strokeWidth = patch.strokeWidth;
      if ("strokeStyle" in patch) item.strokeStyle = patch.strokeStyle;
      if ("flow" in patch) item.flow = patch.flow;
      if ("pathStyle" in patch) {
        item.pathStyle = patch.pathStyle;
        item.curve = patch.pathStyle === "curved";
      }
      if ("startArrowhead" in patch) item.startArrowhead = patch.startArrowhead;
      if ("endArrowhead" in patch) item.endArrowhead = patch.endArrowhead;
      if ("roundness" in patch) item.roundness = patch.roundness;
      if ("opacity" in patch) item.opacity = clamp(patch.opacity, 0.1, 1);
      if ("roughness" in patch) item.roughness = patch.roughness;
      if ("fontSize" in patch) {
        item.fontSize = patch.fontSize;
        if (item.type === "text") refreshTextSize(item);
      }
      if ("fontFamily" in patch) {
        item.fontFamily = patch.fontFamily;
        if (item.type === "text") refreshTextSize(item);
      }
      if ("textAlign" in patch) item.textAlign = patch.textAlign;
    }

    if (state.editingId) {
      const editing = state.elements.find((item) => item.id === state.editingId);
      if (editing) positionTextEditor(editing);
    }

    /* Rounded corners move their anchors, so linked connectors have to
       follow immediately rather than waiting for the next drag. */
    routeBoundArrows();
    render();
    syncStyleUI();
    if (items.length && commit && !live) commitHistory();
    else scheduleSave();
  }

  function commitStyleChange() {
    if (selected().length) commitHistory();
    scheduleSave();
  }

  function initStyleUI() {
    buildSwatches(el.strokeSwatches, STROKE_COLORS, (color) => {
      applyStyle({ stroke: color });
    });
    buildSwatches(el.fillSwatches, ["transparent", ...FILL_COLORS], (color) => {
      if (color === "transparent") {
        applyStyle({ fillStyle: "none" });
        return;
      }
      const current = firstSelected() || state.style;
      applyStyle({
        fill: color,
        fillStyle: current.fillStyle === "none" ? "solid" : current.fillStyle,
      });
    });

    el.strokeCustom.addEventListener("input", (event) => {
      applyStyle({ stroke: event.target.value }, { commit: false, live: true });
    });
    el.strokeCustom.addEventListener("change", commitStyleChange);

    el.fillCustom.addEventListener("input", (event) => {
      const current = firstSelected() || state.style;
      applyStyle({
        fill: event.target.value,
        fillStyle: current.fillStyle === "none" ? "solid" : current.fillStyle,
      }, { commit: false, live: true });
    });
    el.fillCustom.addEventListener("change", commitStyleChange);

    el.fillStyles.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => applyStyle({ fillStyle: b.dataset.fill }));
    });
    el.strokeWidths.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => applyStyle({ strokeWidth: Number(b.dataset.width) }));
    });
    el.strokeStyles.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => applyStyle({ strokeStyle: b.dataset.stroke }));
    });
    el.flowToggle?.addEventListener("click", () => {
      const current = (firstSelected() || state.style).flow !== false;
      applyStyle({ flow: !current });
    });
    el.pathStyles.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => applyStyle({ pathStyle: b.dataset.path }));
    });
    for (const [container, key] of [[el.startHeads, "startArrowhead"], [el.endHeads, "endArrowhead"]]) {
      container.querySelectorAll("button").forEach((b) => {
        b.addEventListener("click", () => {
          /* Remember that the End mark was chosen on purpose, so the line
             tool stops inheriting the arrow default. */
          if (key === "endArrowhead") state.style.endArrowheadTouched = true;
          applyStyle({ [key]: b.dataset.head });
        });
      });
    }
    el.edgeStyles.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => applyStyle({ roundness: b.dataset.edge === "round" ? 1 : 0 }));
    });
    el.roughness.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => applyStyle({ roughness: Number(b.dataset.rough) }));
    });
    el.textAlign.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => applyStyle({ textAlign: b.dataset.align }));
    });
    el.merge?.addEventListener("click", mergeSelected);
    el.unmerge?.addEventListener("click", unmergeSelected);

    el.opacity.addEventListener("input", (event) => {
      const value = Number(event.target.value) / 100;
      el.opacityValue.textContent = `${event.target.value}%`;
      applyStyle({ opacity: value }, { commit: false, live: true });
    });
    el.opacity.addEventListener("change", commitStyleChange);

    el.fontFamily.addEventListener("change", (event) => {
      applyStyle({ fontFamily: event.target.value });
      canvas.focus({ preventScroll: true });
    });
    el.fontSize.addEventListener("change", (event) => {
      applyStyle({ fontSize: Number(event.target.value) });
      canvas.focus({ preventScroll: true });
    });

    /* Reaching for a font or colour while writing in place is part of the
       edit, not the end of it. A press on the panel is marked so the blur
       it causes does not commit (and discard) a label that is still blank;
       the caret is handed back after the control is used. */
    if (el.styles) {
      el.styles.addEventListener("pointerdown", () => {
        state.panelPress = true;
        setTimeout(() => { state.panelPress = false; }, 0);
      }, true);
      el.styles.addEventListener("click", (event) => {
        if (!state.editingId) return;
        /* A select needs its own focus to open; it gives the caret back on
           change instead. */
        if (event.target.closest("select, input[type=color]")) return;
        el.textEditor.focus({ preventScroll: true });
      });
      el.styles.addEventListener("change", () => {
        if (state.editingId) el.textEditor.focus({ preventScroll: true });
      });
    }

    syncStyleUI();
  }

  /* --- events ---------------------------------------------- */

  function initEvents() {
    root.querySelectorAll("[data-tool]").forEach((b) => {
      b.addEventListener("click", () => setTool(b.dataset.tool));
    });

    initStylePanelDrag();
    restorePanelPrefs();

    if (el.toolsToggle) {
      el.toolsToggle.addEventListener("click", () => {
        setToolsCollapsed(!root.classList.contains("is-tools-collapsed"));
      });
      let collapsed = false;
      try { collapsed = localStorage.getItem(TOOLS_COLLAPSE_KEY) === "1"; } catch {}
      setToolsCollapsed(collapsed, { persist: false });
    }

    el.undo.addEventListener("click", undo);
    el.redo.addEventListener("click", redo);
    el.export.addEventListener("click", beginExport);
    el.exportScene.addEventListener("click", openSceneExport);
    el.sceneExportFormats.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        sceneExport.format = b.dataset.format;
        updateSceneExportUI();
      });
    });
    el.sceneExportScales.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        sceneExport.scale = Number(b.dataset.scale);
        updateSceneExportUI();
      });
    });
    el.sceneExportBackgrounds.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        sceneExport.background = b.dataset.bg;
        updateSceneExportUI();
      });
    });
    el.sceneExportDownload.addEventListener("click", downloadSceneExport);
    el.sceneExportCopy.addEventListener("click", copySceneExport);
    el.sceneExportCancel.addEventListener("click", closeSceneExport);

    el.zoomOut.addEventListener("click", () => zoomBy(1 / 1.2));
    el.zoomIn.addEventListener("click", () => zoomBy(1.2));
    el.zoomLabel.addEventListener("click", resetZoom);
    el.zoomFit.addEventListener("click", fitView);

    el.exportSave.addEventListener("click", saveExport);
    el.exportSaveSvg.addEventListener("click", saveExportSvg);
    el.exportCopy.addEventListener("click", copyExportImage);
    el.exportCopySvg.addEventListener("click", copyExportSvg);
    el.exportDownload.addEventListener("click", downloadExport);
    el.exportDownloadSvg.addEventListener("click", downloadExportSvg);
    el.exportInsert.addEventListener("click", insertExport);
    el.exportRetake.addEventListener("click", retakeExport);
    el.exportCancel.addEventListener("click", cancelExport);
    window.addEventListener("themechange", () => {
      const editing = state.elements.find((item) => item.id === state.editingId);
      if (editing) positionTextEditor(editing);
      if (el.sceneExportPanel && !el.sceneExportPanel.hidden) updateSceneExportUI();
      render();
    });
    document.addEventListener("visibilitychange", () => {
      if (!state.isOpen) return;
      if (document.visibilityState === "visible") render();
      else stopFlowLoop();
    });

    el.imageTrigger.addEventListener("click", async () => {
      if (!state.isOpen) return;
      if (state.editingId) commitText();
      if (state.exportMode) cancelExport();
      el.imageInput.click();
    });
    el.imageInput.addEventListener("change", async () => {
      const file = el.imageInput.files?.[0];
      el.imageInput.value = "";
      if (!file) return;
      await insertImageFile(file);
      canvas.focus({ preventScroll: true });
    });

    el.pdfTrigger.addEventListener("click", promptPdfImport);
    el.pdfUrlSubmit.addEventListener("click", () => {
      const url = el.pdfUrlInput.value.trim();
      if (!url) {
        setPdfNote("Please paste a PDF or arXiv URL first.", "error");
        el.pdfUrlInput.focus();
        return;
      }
      importPdfFromUrl(url);
    });
    el.pdfUrlInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        const url = el.pdfUrlInput.value.trim();
        if (url) importPdfFromUrl(url);
      }
    });
    el.pdfFilePickBtn.addEventListener("click", () => el.pdfInput.click());
    el.pdfChoiceAll.addEventListener("click", () => setPdfChoice("all"));
    el.pdfChoiceSome.addEventListener("click", () => setPdfChoice("some"));
    el.pdfPages.addEventListener("input", () => {
      const doc = pdf.doc;
      if (!doc) return;
      const total = doc.numPages;
      const first = Math.min(total, PDF_MAX_PAGES);
      const allVal = first === 1 ? "1" : `1-${first}`;
      const isAll = el.pdfPages.value.trim() === allVal;
      el.pdfChoiceAll.classList.toggle("is-active", isAll);
      el.pdfChoiceSome.classList.toggle("is-active", !isAll);
    });
    el.pdfInput.addEventListener("change", () => {
      const file = el.pdfInput.files?.[0];
      el.pdfInput.value = "";
      if (file) openPdfPanel(file);
    });
    el.pdfImport.addEventListener("click", importPdfPages);
    el.pdfCancel.addEventListener("click", closePdfPanel);
    el.pdfPages.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        importPdfPages();
      }
    });
    el.exportSnippet.addEventListener("click", () => {
      if (state.exportMarkdown) copyText(state.exportMarkdown).then((ok) => {
        if (ok) notify("Markdown copied");
      });
    });

    el.aiExplainCard?.querySelector(".ai-card-head")?.addEventListener("pointerdown", startAiCardDrag);
    if (el.aiCardClose) {
      el.aiCardClose.addEventListener("click", closeAiExplainCard);
    }
    if (el.aiCardCopyBtn) {
      el.aiCardCopyBtn.addEventListener("click", () => {
        if (!currentAiExplanation) return;
        const text = activeAiHighlight?.text
          ? `> ${activeAiHighlight.text}\n\n${currentAiExplanation}`
          : currentAiExplanation;
        copyText(text).then((ok) => {
          if (ok) notify("Explanation copied to clipboard");
        });
      });
    }
    if (el.aiCardInsertBtn) {
      el.aiCardInsertBtn.addEventListener("click", () => {
        if (!currentAiExplanation) return;
        const pageNum = activeAiHighlight?.page?.pdfMeta?.pageNum || 1;
        const passage = activeAiHighlight?.text
          ? `> "${activeAiHighlight.text}"\n> — *(Page ${pageNum})*\n\n`
          : "";
        const snippet = `${passage}**AI Explanation**:\n${currentAiExplanation}\n`;
        if (typeof opts.insertMarkdown === "function") {
          opts.insertMarkdown(snippet);
          notify("Inserted AI explanation into post");
        }
      });
    }
    if (el.aiCardPinBtn) {
      el.aiCardPinBtn.addEventListener("click", () => {
        if (!currentAiExplanation || !activeAiHighlight) return;
        const p = activeAiHighlight.page;
        const b = activeAiHighlight.bounds;
        const targetX = p ? p.x + p.w + 24 : b.x + b.w + 24;
        const targetY = b.y;

        const note = blankElement("text", targetX, targetY, 280, 100, {
          stroke: "#1e1e1e",
          fontSize: 16,
          fontFamily: "sans",
        });
        const header = activeAiHighlight.text ? `Note on: "${activeAiHighlight.text.slice(0, 50)}…"\n\n` : "";
        note.text = `${header}${currentAiExplanation.slice(0, 400)}${currentAiExplanation.length > 400 ? "…" : ""}`;
        refreshTextSize(note);
        state.elements.push(note);
        commitHistory();
        render();
        scheduleSave();
        notify("Pinned AI note to canvas");
        closeAiExplainCard();
      });
    }
    if (el.aiCardQaSubmit) {
      el.aiCardQaSubmit.addEventListener("click", () => {
        const q = el.aiCardQaInput?.value?.trim();
        if (q) {
          el.aiCardQaInput.value = "";
          triggerAiExplain(q);
        }
      });
    }
    if (el.aiCardQaInput) {
      el.aiCardQaInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const q = el.aiCardQaInput.value.trim();
          if (q) {
            el.aiCardQaInput.value = "";
            triggerAiExplain(q);
          }
        }
      });
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("dblclick", onDoubleClick);
    canvas.addEventListener("pointerleave", () => {
      if (state.tool === "laser") releaseLaser();
      if ((state.bindHover || state.bindAnchor) && !state.pending && state.action?.kind !== "draw") {
        state.bindHover = null;
        state.bindAnchor = null;
        render();
      }
    });
    stage.addEventListener("dragover", onDragOver);
    stage.addEventListener("dragleave", onDragLeave);
    stage.addEventListener("drop", onDrop);
    document.addEventListener("paste", onPaste);
    el.aiCardResponse?.addEventListener("copy", onAiAnswerCopy);

    el.textEditor.addEventListener("blur", () => {
      if (state.panelPress && state.editingId) return;
      commitText();
    });
    el.textEditor.addEventListener("input", autoGrowText);
    el.textEditor.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        commitText();
      }
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        commitText();
      }
    });

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", () => {
      state.space = false;
      updateCursor();
    });
    window.addEventListener("pagehide", flushScene);

    const observer = new ResizeObserver(() => {
      if (state.isOpen) resize();
    });
    observer.observe(stage);

    if (document.fonts) {
      document.fonts.load('20px "Virgil"').catch(() => {});
      document.fonts.ready.then(recomputeTextHeights).catch(() => {});
      document.fonts.addEventListener?.("loadingdone", recomputeTextHeights);
    }
  }

  /* --- tablet pad link --------------------------------------

     A paired tablet sends gestures as normalised coordinates over the
     visible canvas. They arrive here as the same scene elements a local
     pointer would create, so the pad can use every drawing tool and the
     result is saved, undoable and exportable like any other ink. */

  const PAD_TOOLS = new Set([
    "select", "hand", "pen", "highlight", "eraser", "laser", "text",
    "rect", "diamond", "ellipse", "line", "arrow",
  ]);
  const PAD_DRAW_TOOLS = new Set([
    "pen", "highlight", "rect", "diamond", "ellipse", "line", "arrow",
  ]);
  const pad = { gesture: null, aspect: null, cursor: null, trail: [] };
  /* How long the path of a hovering pen stays visible. */
  const PAD_TRAIL_MS = 900;
  const PAD_TRAIL_MAX = 400;

  /* The tablet's surface is fitted into the visible canvas at its own aspect
     ratio, so a circle drawn on the pad is a circle on the screen even when
     the two screens have different shapes. The margins stay empty. */
  function padRegion() {
    /* Read the backing size rather than clientWidth/clientHeight: this is
       called for every incoming pen point, and forcing layout there makes
       the remote stroke stutter. */
    const dpr = state.dpr || 1;
    const width = Math.max(1, canvas.width / dpr);
    const height = Math.max(1, canvas.height / dpr);
    const aspect = Number(pad.aspect) > 0 ? Number(pad.aspect) : width / height;
    let w = width;
    let h = w / aspect;
    if (h > height) {
      h = height;
      w = h * aspect;
    }
    return { x: (width - w) / 2, y: (height - h) / 2, w, h };
  }

  function padPoint(nx, ny, r = padRegion()) {
    const px = r.x + clamp(Number(nx), 0, 1) * r.w;
    const py = r.y + clamp(Number(ny), 0, 1) * r.h;
    return { px, py, x: wx(px), y: wy(py) };
  }

  function setPadAspect(value) {
    const aspect = Number(value);
    const next = Number.isFinite(aspect) && aspect > 0 ? aspect : null;
    if (next === pad.aspect) return;
    pad.aspect = next;
    if (state.isOpen) render();
    drawPadCursor();
  }

  function drawPadRegion() {
    if (!pad.aspect || !state.isOpen || state.exportMode) return;
    const r = padRegion();
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = isDarkTheme() ? "rgba(255, 255, 255, 0.13)" : "rgba(72, 58, 34, 0.17)";
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, Math.max(0, r.w - 1), Math.max(0, r.h - 1));
    ctx.restore();
  }

  const PAD_CURSOR_LABELS = {
    select: "SELECT", hand: "PAN", pen: "PEN", highlight: "HIGHLIGHT",
    eraser: "ERASE", laser: "LASER", text: "TEXT", rect: "RECTANGLE",
    diamond: "DIAMOND", ellipse: "ELLIPSE", line: "LINE", arrow: "ARROW",
  };

  function padCursorColor(cursor) {
    if (cursor.tool === "eraser") return isDarkTheme() ? "#ffb066" : "#c2410c";
    if (cursor.tool === "laser") return "#ff4b3e";
    if (cursor.tool === "select") return isDarkTheme() ? "#91c9ff" : "#0b62c4";
    if (cursor.tool === "hand") return isDarkTheme() ? "#7ce3c6" : "#0b8a6a";
    return cursor.stroke;
  }

  /* Pick a halo that contrasts with the ink, so a white pen is visible on
     paper and a black pen is visible on a dark canvas. */
  function padCursorHalo(hex) {
    let value = String(hex).replace("#", "");
    if (value.length === 3) value = value.split("").map((c) => c + c).join("");
    if (!/^[0-9a-f]{6}/i.test(value)) return "rgba(255, 253, 247, 0.9)";
    const n = parseInt(value.slice(0, 6), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance > 0.6 ? "rgba(16, 15, 13, 0.62)" : "rgba(255, 253, 247, 0.9)";
  }

  /* Does this stroke grow by appending, or is it repainted whole? */
  function padInkAppends(item) {
    return item?.type === "pen" && Number(item.opacity) >= 0.999 && item.strokeStyle === "solid";
  }

  function drawPadInk() {
    if (!padInkCtx || !padInkCanvas) return;
    const dpr = state.dpr || 1;
    const w = padInkCanvas.width / dpr;
    const h = padInkCanvas.height / dpr;
    padInkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    padInkCtx.clearRect(0, 0, w, h);
    padLiveDrawn = 0;
    if (!padLiveItem || !state.isOpen || state.exportMode) return;
    if (padInkAppends(padLiveItem)) {
      appendPadInk(padLiveItem);
      return;
    }

    const z = state.view.zoom;
    padInkCtx.save();
    padInkCtx.translate(-state.view.x * z, -state.view.y * z);
    padInkCtx.scale(z, z);
    drawElement(padInkCtx, padLiveItem);
    padInkCtx.restore();
  }

  /* Paint only what arrived since the last call, using the same midpoint
     curves as the finished stroke so nothing shifts when the pen lifts.
     The curve stops at the last midpoint; drawPadTail() bridges from there
     to the tip on the cursor layer, where it can be erased again. */
  function appendPadInk(item) {
    if (!padInkCtx || !padLiveItem || item !== padLiveItem) return;
    const points = item.points;
    if (!padLiveDrawn) {
      /* A touch-down shows at once, before the pen has moved. */
      padInkCtx.save();
      padInkCtx.fillStyle = item.stroke;
      padInkCtx.beginPath();
      padInkCtx.arc(
        sx(item.x + points[0].x), sy(item.y + points[0].y),
        Math.max(0.5, item.strokeWidth / 2) * state.view.zoom, 0, Math.PI * 2,
      );
      padInkCtx.fill();
      padInkCtx.restore();
      padLiveDrawn = 1;
    }
    /* padLiveDrawn is the next control point; each needs a point after it. */
    if (padLiveDrawn >= points.length - 1) return;

    const X = (i) => sx(item.x + points[i].x);
    const Y = (i) => sy(item.y + points[i].y);
    padInkCtx.save();
    padInkCtx.lineCap = "round";
    padInkCtx.lineJoin = "round";
    padInkCtx.strokeStyle = item.stroke;
    padInkCtx.lineWidth = Math.max(0.5, item.strokeWidth) * state.view.zoom;
    padInkCtx.beginPath();
    const from = padLiveDrawn;
    if (from === 1) padInkCtx.moveTo(X(0), Y(0));
    else padInkCtx.moveTo((X(from - 1) + X(from)) / 2, (Y(from - 1) + Y(from)) / 2);
    for (let i = from; i < points.length - 1; i += 1) {
      padInkCtx.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
    }
    padInkCtx.stroke();
    padInkCtx.restore();
    padLiveDrawn = points.length - 1;
  }

  /* Returns the painted box so the next frame knows what to clear. */
  function drawPadTail(tip) {
    const item = padLiveItem;
    if (!padInkAppends(item) || !tip) return null;
    const points = item.points;
    const last = points.length - 1;
    const lx = sx(item.x + points[last].x);
    const ly = sy(item.y + points[last].y);
    const mx = last > 0 ? (lx + sx(item.x + points[last - 1].x)) / 2 : lx;
    const my = last > 0 ? (ly + sy(item.y + points[last - 1].y)) / 2 : ly;
    const width = Math.max(0.5, item.strokeWidth) * state.view.zoom;
    padCursorCtx.save();
    padCursorCtx.lineCap = "round";
    padCursorCtx.lineJoin = "round";
    padCursorCtx.strokeStyle = item.stroke;
    padCursorCtx.lineWidth = width;
    padCursorCtx.beginPath();
    padCursorCtx.moveTo(mx, my);
    padCursorCtx.lineTo(lx, ly);
    padCursorCtx.lineTo(tip.px, tip.py);
    padCursorCtx.stroke();
    padCursorCtx.restore();
    const reach = width / 2 + 2;
    const x = Math.min(mx, lx, tip.px) - reach;
    const y = Math.min(my, ly, tip.py) - reach;
    return {
      x, y,
      w: Math.max(mx, lx, tip.px) + reach - x,
      h: Math.max(my, ly, tip.py) + reach - y,
    };
  }

  /* The tablet's mark on the big screen. Three looks:
     - hover: a ring with cross ticks and the tool's name, at the spot the
       next mark will land. The dot inside is the real ink, at real size.
     - down: a small ring riding the tip of the growing stroke.
     - rest: a faint ring where the pen was last lifted, for tablets that
       cannot sense a hovering pen. */
  function drawPadCursor() {
    if (!padCursorCtx || !padCursorCanvas) return;
    if (padCursorRaf) {
      cancelAnimationFrame(padCursorRaf);
      padCursorRaf = 0;
    }
    const dpr = state.dpr || 1;
    const w = padCursorCanvas.width / dpr;
    const h = padCursorCanvas.height / dpr;
    padCursorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* Only the old footprint needs clearing. Clearing the whole overlay
       sixty times a second competes with the ink for frame time. */
    const previous = padCursorDrawn;
    padCursorDrawn = null;
    if (previous) padCursorCtx.clearRect(previous.x, previous.y, previous.w, previous.h);
    else padCursorCtx.clearRect(0, 0, w, h);

    if (!state.isOpen || state.exportMode) return;
    const trail = drawPadTrail();
    const cursor = pad.cursor;
    if (!cursor) {
      padCursorDrawn = trail;
      return;
    }

    const { px, py } = padPoint(cursor.x, cursor.y);
    const tail = cursor.mode === "down" ? drawPadTail({ px, py }) : null;
    const zoom = state.view.zoom || 1;
    const color = padCursorColor(cursor);
    const halo = padCursorHalo(color);
    const hover = cursor.mode === "hover";
    const inkTool = PAD_DRAW_TOOLS.has(cursor.tool);
    const inkWidth = cursor.tool === "highlight"
      ? Math.max(8, cursor.width * 5) * zoom
      : cursor.width * zoom;
    let radius;
    if (cursor.tool === "eraser") radius = ERASE_RADIUS;
    else if (!inkTool) radius = 7;
    else radius = clamp(inkWidth / 2 + 5, hover ? 9 : 6, 40);

    const g = padCursorCtx;
    g.save();
    g.lineCap = "round";
    g.lineJoin = "round";
    g.globalAlpha = cursor.mode === "rest" ? 0.45 : 1;

    const path = new Path2D();
    path.arc(px, py, radius, 0, Math.PI * 2);
    if (hover) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        path.moveTo(px + dx * (radius + 4), py + dy * (radius + 4));
        path.lineTo(px + dx * (radius + 10), py + dy * (radius + 10));
      }
    }
    g.setLineDash(cursor.tool === "eraser" ? [4, 4] : []);
    g.strokeStyle = halo;
    g.lineWidth = 4.6;
    g.stroke(path);
    g.strokeStyle = color;
    g.lineWidth = hover ? 1.8 : 1.4;
    g.stroke(path);
    g.setLineDash([]);

    /* While writing, the ink itself marks the exact point. */
    if (cursor.mode !== "down" || !inkTool) {
      const dot = inkTool ? clamp(inkWidth / 2, 1.6, 34) : 2;
      g.beginPath();
      g.arc(px, py, dot + 1.3, 0, Math.PI * 2);
      g.fillStyle = halo;
      g.fill();
      g.beginPath();
      g.arc(px, py, dot, 0, Math.PI * 2);
      g.fillStyle = color;
      if (cursor.tool === "highlight") g.globalAlpha *= 0.42;
      g.fill();
      if (cursor.tool === "highlight") g.globalAlpha /= 0.42;
    }

    const reach = radius + 14;
    let left = px - reach;
    let top = py - reach;
    let right = px + reach;
    let bottom = py + reach;

    const label = hover ? PAD_CURSOR_LABELS[cursor.tool] || "" : "";
    if (label) {
      g.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      const boxWidth = g.measureText(label).width + 12;
      const boxHeight = 18;
      let bx = px + radius + 10;
      let by = py + radius + 8;
      if (bx + boxWidth > w - 4) bx = px - radius - 10 - boxWidth;
      if (by + boxHeight > h - 4) by = py - radius - 8 - boxHeight;
      bx = clamp(bx, 4, Math.max(4, w - boxWidth - 4));
      by = clamp(by, 4, Math.max(4, h - boxHeight - 4));
      g.beginPath();
      if (typeof g.roundRect === "function") g.roundRect(bx, by, boxWidth, boxHeight, 5);
      else g.rect(bx, by, boxWidth, boxHeight);
      g.fillStyle = isDarkTheme() ? "rgba(22, 21, 18, 0.84)" : "rgba(255, 253, 247, 0.92)";
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = isDarkTheme() ? "rgba(255, 255, 255, 0.16)" : "rgba(30, 24, 16, 0.13)";
      g.stroke();
      g.fillStyle = isDarkTheme() ? "#f6f0e4" : "#1e1e1e";
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(label, bx + 6, by + boxHeight / 2 + 0.5);
      left = Math.min(left, bx - 2);
      top = Math.min(top, by - 2);
      right = Math.max(right, bx + boxWidth + 2);
      bottom = Math.max(bottom, by + boxHeight + 2);
    }
    g.restore();

    if (tail) {
      left = Math.min(left, tail.x);
      top = Math.min(top, tail.y);
      right = Math.max(right, tail.x + tail.w);
      bottom = Math.max(bottom, tail.y + tail.h);
    }
    if (trail) {
      left = Math.min(left, trail.x);
      top = Math.min(top, trail.y);
      right = Math.max(right, trail.x + trail.w);
      bottom = Math.max(bottom, trail.y + trail.h);
    }
    /* Whole pixels, so clearing never leaves an antialiased fringe. */
    left = Math.floor(left);
    top = Math.floor(top);
    padCursorDrawn = { x: left, y: top, w: Math.ceil(right) - left, h: Math.ceil(bottom) - top };
  }

  /* The path a hovering pen has just taken: a thin line that fades out, so
     the movement can be followed and never mistaken for ink. Keeps itself
     repainting until it is gone. Returns the painted box. */
  function drawPadTrail() {
    const now = performance.now();
    const trail = pad.trail;
    let expired = 0;
    while (expired < trail.length && now - trail[expired].t > PAD_TRAIL_MS) expired += 1;
    if (expired) trail.splice(0, expired);
    if (!trail.length) return null;
    requestPadCursor();
    if (trail.length < 2) return null;

    const g = padCursorCtx;
    const region = padRegion();
    const points = trail.map((p) => padPoint(p.x, p.y, region));
    let x1 = Infinity;
    let y1 = Infinity;
    let x2 = -Infinity;
    let y2 = -Infinity;
    for (const { px, py } of points) {
      x1 = Math.min(x1, px);
      y1 = Math.min(y1, py);
      x2 = Math.max(x2, px);
      y2 = Math.max(y2, py);
    }
    const color = padCursorColor(trail[trail.length - 1]);
    const halo = padCursorHalo(color);
    g.save();
    g.lineCap = "butt";
    g.lineJoin = "round";
    for (let i = 1; i < points.length; i += 1) {
      /* A pen that left and came back somewhere else starts a new path. */
      if (trail[i].start) continue;
      const fade = clamp(1 - (now - trail[i].t) / PAD_TRAIL_MS, 0, 1);
      const a = points[i - 1];
      const b = points[i];
      const c = points[i + 1] && !trail[i + 1].start ? points[i + 1] : null;
      g.beginPath();
      if (i === 1 || trail[i - 1].start) g.moveTo(a.px, a.py);
      else g.moveTo((a.px + b.px) / 2, (a.py + b.py) / 2);
      if (c) g.quadraticCurveTo(b.px, b.py, (b.px + c.px) / 2, (b.py + c.py) / 2);
      else g.lineTo(b.px, b.py);
      g.strokeStyle = halo;
      g.globalAlpha = 0.5 * fade;
      g.lineWidth = 4.5;
      g.stroke();
      g.strokeStyle = color;
      g.globalAlpha = 0.75 * fade;
      g.lineWidth = 1 + 1.4 * fade;
      g.stroke();
    }
    g.restore();
    const x = Math.floor(x1 - 5);
    const y = Math.floor(y1 - 5);
    return { x, y, w: Math.ceil(x2 + 5) - x, h: Math.ceil(y2 + 5) - y };
  }

  function growPadTrail(msg, cursor) {
    const pts = Array.isArray(msg.pts) && msg.pts.length >= 2 ? msg.pts : [cursor.x, cursor.y];
    const now = performance.now();
    const last = pad.trail[pad.trail.length - 1];
    let start = !last || now - last.t > 300 || pad.cursor?.mode !== "hover";
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const x = Number(pts[i]);
      const y = Number(pts[i + 1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      pad.trail.push({
        x: clamp(x, 0, 1), y: clamp(y, 0, 1), t: now, start,
        tool: cursor.tool, stroke: cursor.stroke,
      });
      start = false;
    }
    if (pad.trail.length > PAD_TRAIL_MAX) pad.trail.splice(0, pad.trail.length - PAD_TRAIL_MAX);
  }

  /* The tip of a running gesture doubles as the mark's position, so the
     tablet does not have to send it twice. */
  function movePadMark(x, y) {
    const cursor = pad.cursor;
    if (!cursor) return;
    cursor.x = clamp(Number(x) || 0, 0, 1);
    cursor.y = clamp(Number(y) || 0, 0, 1);
    requestPadCursor();
  }

  function restPadMark() {
    if (pad.cursor?.mode !== "down") return;
    pad.cursor.mode = "rest";
    requestPadCursor();
    expirePadCursor(6000);
  }

  function expirePadCursor(delay) {
    clearTimeout(padCursorTimer);
    padCursorTimer = setTimeout(clearPadCursor, delay);
  }

  function clearPadCursor({ redraw = true } = {}) {
    /* Always repaint the overlay, even when the cursor is already null: a
       mode switch may have dropped the cursor before the layer was cleared. */
    clearTimeout(padCursorTimer);
    pad.cursor = null;
    pad.trail.length = 0;
    if (redraw) drawPadCursor();
  }

  function padCursor(msg) {
    if (!state.isOpen || state.exportMode) {
      clearPadCursor();
      return false;
    }
    if (!msg || msg.visible === false) {
      if (!pad.gesture) {
        /* The mark goes, the last of the path fades out by itself. */
        clearTimeout(padCursorTimer);
        pad.cursor = null;
        requestPadCursor();
      }
      return true;
    }
    const x = Number(msg.x);
    const y = Number(msg.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      clearPadCursor();
      return false;
    }
    const tool = PAD_TOOLS.has(msg.tool) ? msg.tool : "pen";
    const stroke = typeof msg.stroke === "string" && /^#[0-9a-f]{3,8}$/i.test(msg.stroke)
      ? msg.stroke
      : state.style.stroke;
    /* A hover sample that was overtaken by the pen touching down. */
    if (pad.gesture) return true;
    const next = {
      x: clamp(x, 0, 1),
      y: clamp(y, 0, 1),
      tool,
      stroke,
      width: clamp(Number(msg.width) || 2, 1, 48),
      mode: msg.mode === "rest" ? "rest" : "hover",
    };
    if (next.mode === "hover") growPadTrail(msg, next);
    pad.cursor = next;
    requestPadCursor();
    /* In case the tablet went to sleep without saying the pen left. */
    expirePadCursor(8000);
    return true;
  }

  /* The pad only ever gets paint values the canvas already understands;
     anything malformed falls back to the studio's current style. */
  function padStyle(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const color = (value, fallback) =>
      typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;
    const number = (value, fallback) =>
      Number.isFinite(Number(value)) ? Number(value) : fallback;
    return {
      ...state.style,
      stroke: color(src.stroke, state.style.stroke),
      fill: color(src.fill, state.style.fill),
      fillStyle: ["none", "solid", "hachure"].includes(src.fillStyle) ? src.fillStyle : "none",
      strokeWidth: clamp(number(src.strokeWidth, state.style.strokeWidth), 1, 48),
      strokeStyle: ["solid", "dashed", "dotted"].includes(src.strokeStyle)
        ? src.strokeStyle
        : "solid",
      opacity: clamp(number(src.opacity, 1), 0.05, 1),
      roughness: clamp(number(src.roughness, 1), 0, 2),
      fontSize: clamp(number(src.fontSize, state.style.fontSize), 8, 96),
      fontFamily: ["sans", "mono", "serif", "hand"].includes(src.fontFamily)
        ? src.fontFamily
        : state.style.fontFamily,
      strokeTheme: currentTheme(),
      fillTheme: currentTheme(),
    };
  }

  function padPoints(pts, region = padRegion()) {
    const out = [];
    if (!Array.isArray(pts)) return out;
    for (let i = 0; i + 1 < pts.length; i += 2) {
      out.push(padPoint(pts[i], pts[i + 1], region));
    }
    return out;
  }

  function padBegin(msg) {
    if (!state.isOpen || state.exportMode) return false;
    const tool = msg?.tool;
    if (!PAD_TOOLS.has(tool)) return false;
    cancelPadRender();
    if (state.editingId) commitText();
    if (state.pending) cancelPendingDraw();
    finishPadGesture();

    const p = padPoint(msg.x, msg.y);

    if (tool === "text") return padText(msg, p);

    clearTimeout(padCursorTimer);
    const markStyle = padStyle(msg.style);
    pad.cursor = tool === "laser" ? null : {
      x: clamp(Number(msg.x) || 0, 0, 1),
      y: clamp(Number(msg.y) || 0, 0, 1),
      tool,
      stroke: markStyle.stroke,
      width: markStyle.strokeWidth,
      mode: "down",
    };
    requestPadCursor();

    if (tool === "laser") {
      state.laser.pressed = true;
      state.laser.stroke += 1;
      pad.gesture = { kind: "laser", id: String(msg.id ?? "") };
      addLaserPoint(p.x, p.y, p.px, p.py);
      return true;
    }

    if (tool === "eraser") {
      pad.gesture = {
        kind: "erase",
        id: String(msg.id ?? ""),
        last: p,
        erased: eraseAtPoint(p.x, p.y),
      };
      updateCount();
      render();
      return true;
    }

    if (tool === "select") {
      const hit = hitElementAt(p.x, p.y);
      if (hit) {
        if (!state.selected.has(hit.id)) selectOnly(hit);
        pad.gesture = {
          kind: "move",
          id: String(msg.id ?? ""),
          start: p,
          items: selected().map((item) => ({ id: item.id, x: item.x, y: item.y })),
          moved: false,
        };
        updateHint();
        render();
      } else {
        state.selected.clear();
        syncStyleUI();
        updateHint();
        render();
        pad.gesture = { kind: "select-empty", id: String(msg.id ?? "") };
      }
      return true;
    }

    if (tool === "hand") {
      pad.gesture = {
        kind: "pan",
        id: String(msg.id ?? ""),
        start: p,
        view: { ...state.view },
      };
      return true;
    }

    if (!PAD_DRAW_TOOLS.has(tool)) return false;

    const style = markStyle;
    const hadSelection = state.selected.size > 0;
    const item = blankElement(tool, p.x, p.y, 0, 0, style);
    state.elements.push(item);
    state.selected.clear();
    pad.gesture = { kind: "draw", id: String(msg.id ?? ""), tool, item, start: p };
    /* Every tool previews on the overlay, so the diagram underneath is not
       repainted for each sample. */
    padLiveItem = padInkCtx ? item : null;
    padLiveDrawn = 0;
    updateCount();
    if (padLiveItem) {
      /* Only a previous selection needs the base repainted once; otherwise
         the layer already on screen is still a valid background. */
      if (hadSelection) render();
      else drawPadInk();
    } else {
      render();
    }
    return true;
  }

  function padMove(msg) {
    const g = pad.gesture;
    if (!g || g.id !== String(msg?.id ?? "")) return false;
    const raw = Array.isArray(msg.pts) ? msg.pts : [];
    if (raw.length >= 2) movePadMark(raw[raw.length - 2], raw[raw.length - 1]);

    if (g.kind === "laser") {
      for (const p of padPoints(msg.pts)) addLaserPoint(p.x, p.y, p.px, p.py);
      return true;
    }

    if (g.kind === "erase") {
      let changed = false;
      for (const p of padPoints(msg.pts)) {
        if (eraseAlong(g.last, p)) changed = true;
        g.last = p;
      }
      if (changed) g.erased = true;
      updateCount();
      requestPadRender();
      return true;
    }

    if (g.kind === "pan") {
      const pts = padPoints(msg.pts);
      const p = pts[pts.length - 1];
      if (!p) return true;
      state.view.x = g.view.x - (p.px - g.start.px) / state.view.zoom;
      state.view.y = g.view.y - (p.py - g.start.py) / state.view.zoom;
      requestPadRender();
      return true;
    }

    if (g.kind === "move") {
      const pts = padPoints(msg.pts);
      const p = pts[pts.length - 1];
      if (!p) return true;
      let dx = p.x - g.start.x;
      let dy = p.y - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) * state.view.zoom < 3) return true;
      for (const original of g.items) {
        const item = state.elements.find((e) => e.id === original.id);
        if (!item) continue;
        item.x = original.x + dx;
        item.y = original.y + dy;
        if ((item.type === "line" || item.type === "arrow") && Math.abs(dx) + Math.abs(dy) > 0.5) {
          item.startBinding = null;
          item.endBinding = null;
        }
      }
      g.moved = true;
      routeBoundArrows();
      requestPadRender();
      return true;
    }

    if (g.kind === "draw") {
      if (!state.elements.includes(g.item)) {
        pad.gesture = null;
        return false;
      }
      const pts = padPoints(msg.pts);
      if (!pts.length) return true;
      const p = pts[pts.length - 1];
      const item = g.item;

      if (item.type === "pen" || item.type === "highlight") {
        const start = g.start;
        const step = 1.5 / state.view.zoom;
        for (const next of pts) {
          const x = next.x - start.x;
          const y = next.y - start.y;
          const last = item.points[item.points.length - 1];
          if (!last || Math.hypot(x - last.x, y - last.y) >= step) item.points.push({ x, y });
        }
      } else if (item.type === "line" || item.type === "arrow") {
        setLinePoints(item, [g.start, p]);
      } else {
        item.x = Math.min(g.start.x, p.x);
        item.y = Math.min(g.start.y, p.y);
        item.w = Math.abs(p.x - g.start.x);
        item.h = Math.abs(p.y - g.start.y);
      }
      if (item !== padLiveItem) requestPadRender();
      else if (padInkAppends(item)) appendPadInk(item);
      else requestPadInk();
      return true;
    }

    return false;
  }

  /* Finalise whatever the tablet started: keep partial ink when a connection
     drops, and make sure a completed stroke becomes one undo step. */
  function finishPadGesture({ commit = true } = {}) {
    cancelPadRender();
    const g = pad.gesture;
    const live = padLiveItem;
    pad.gesture = null;
    padLiveItem = null;
    padLiveDrawn = 0;
    if (padInkRaf) {
      cancelAnimationFrame(padInkRaf);
      padInkRaf = 0;
    }
    if (live) drawPadInk();
    if (!g) return;
    restPadMark();

    if (g.kind === "draw") {
      const item = g.item;
      if (!state.elements.includes(item)) return;
      if (item.type === "pen" || item.type === "highlight") {
        setLinePoints(item, absPoints(item));
      } else if (item.type === "line" || item.type === "arrow") {
        const pts = absPoints(item);
        const start = pts[0];
        const end = pts[pts.length - 1];
        if (!start || !end || Math.hypot(end.x - start.x, end.y - start.y) < 4) {
          setLinePoints(item, [start || g.start, { x: (start || g.start).x + 180, y: (start || g.start).y }]);
        } else {
          setLinePoints(item, [start, end]);
        }
      } else {
        if (item.w < 4) item.w = 160;
        if (item.h < 4) item.h = 100;
      }
      const onTop = state.elements[state.elements.length - 1] === item;
      const hadSelection = state.selected.size > 0;
      state.selected.clear();
      if (commit) commitAppended(item);
      /* Wait for a real pause: saving serialises the whole scene. */
      scheduleSave(1200);
      updateUI();
      /* Everything below the new element is already on screen, so add it
         instead of repainting the diagram after every letter. */
      if (live && onTop && !hadSelection && !state.draft && !state.action
        && !state.exportMode && !isFlowAnimated(item)) {
        const z = state.view.zoom;
        const dpr = state.dpr || 1;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.save();
        ctx.translate(-state.view.x * z, -state.view.y * z);
        ctx.scale(z, z);
        drawElement(ctx, item);
        ctx.restore();
        return;
      }
    } else if (g.kind === "erase") {
      if (g.erased && commit) commitHistory();
      if (g.erased) scheduleSave();
    } else if (g.kind === "laser") {
      releaseLaser();
      return;
    } else if (g.kind === "move") {
      if (g.moved && commit) commitHistory();
      if (g.moved) scheduleSave();
    } else if (g.kind === "pan") {
      scheduleSave();
    }

    updateCount();
    updateUI();
    render();
  }

  /* The tablet decided the touch was a palm: the mark never happened. */
  function padCancel(msg) {
    const g = pad.gesture;
    if (!g || g.id !== String(msg?.id ?? "")) return false;
    if (g.kind !== "draw") {
      finishPadGesture();
    } else {
      state.elements = state.elements.filter((item) => item !== g.item);
      finishPadGesture({ commit: false });
      updateUI();
      render();
    }
    clearPadCursor();
    return true;
  }

  function padEnd(msg) {
    const g = pad.gesture;
    if (!g || g.id !== String(msg?.id ?? "")) return false;
    finishPadGesture();
    return true;
  }

  function padText(msg, point = null) {
    if (!state.isOpen || state.exportMode) return false;
    const text = String(msg?.text ?? "")
      .replace(/\r/g, "")
      .slice(0, 5000)
      .trim();
    if (!text) return false;
    const p = point || padPoint(msg.x, msg.y);
    const item = blankElement("text", p.x, p.y, 0, 0, padStyle(msg.style));
    item.text = text;
    refreshTextSize(item);
    state.elements.push(item);
    state.selected.clear();
    commitHistory();
    updateUI();
    render();
    scheduleSave();
    clearPadCursor();
    return true;
  }

  /* The palette the pad starts from: resolved for the current theme so a
     light-ink studio does not hand the tablet an invisible black. */
  function padWelcome() {
    return {
      theme: currentTheme(),
      style: {
        stroke: themedColor(state.style.stroke, state.style.strokeTheme, currentTheme()),
        fill: themedColor(state.style.fill, state.style.fillTheme, currentTheme()),
        fillStyle: state.style.fillStyle,
        strokeWidth: state.style.strokeWidth,
      },
    };
  }

  const padBridge = {
    begin: padBegin,
    move: padMove,
    end: padEnd,
    cancel: padCancel,
    finish: finishPadGesture,
    text: padText,
    undo: () => { finishPadGesture(); undo(); },
    redo: () => { finishPadGesture(); redo(); },
    welcome: padWelcome,
    setAspect: setPadAspect,
    cursor: padCursor,
    clearCursor: clearPadCursor,
    isOpen: () => state.isOpen,
  };

  /* --- public surface -------------------------------------- */

  async function open({ focus = true } = {}) {
    state.isOpen = true;
    resize();
    /* Wait for the saved scene before painting, so switching to a note shows
       its drawing straight away instead of an empty canvas. */
    await sceneLoad.catch(() => {});
    if (!state.isOpen) return;
    requestAnimationFrame(() => {
      resize();
      updateUI();
      updateCursor();
      render();
      if (focus) canvas.focus({ preventScroll: true });
    });
  }

  function close() {
    cancelPadRender();
    finishPadGesture({ commit: true });
    clearPadCursor();
    if (state.editingId) commitText();
    closePdfPanel({ focus: false });
    clearLaser();
    flushScene();
    state.isOpen = false;
    stopFlowLoop();
    state.space = false;
    state.action = null;
    state.draft = null;
    state.pending = null;
    state.bindHover = null;
    state.bindAnchor = null;
    if (state.exportMode) cancelExport();
    if (el.sceneExportPanel && !el.sceneExportPanel.hidden) el.sceneExportPanel.hidden = true;
    updateCursor();
  }

  initStickers();
  initStyleUI();
  initEvents();
  setSlug(opts.getSlug?.() || null);

  return { open, close, setSlug, dropScene, render, fitView, pad: padBridge };
}
