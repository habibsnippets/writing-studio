/* ============================================================
   Writing Studio — tablet pad.

   The tablet half of Pad Link. It captures pen, finger and text
   input, previews the ink locally, and sends normalised gestures
   to the paired studio canvas over WebRTC. The studio turns them
   into ordinary canvas elements, so the pad can use the same
   drawing tools: select, pan, pen, highlighter, eraser, laser,
   shapes, connectors and text.
   ============================================================ */

import { createGestureSender, openFastChannel } from "./pad-wire.js?v=20261124i";

const PEER_PREFIX = "wstudio-pad-";
const PEER_OPTIONS = {
  debug: 1,
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  },
};
const RETRY_MS = 2500;
const LASER_LIFETIME = 1600;

const STROKE_COLORS = [
  "#1e1e1e", "#f3f3f6", "#5c5f66", "#e03131", "#2f9e44", "#1971c2",
  "#f08c00", "#6741d9", "#0c8599", "#c2255c",
];
const FILL_COLORS = [
  "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99",
  "#d0bfff", "#ffd8a8", "#ced4da", "#f8f9fa",
];
const DEFAULT_INK = { light: "#1e1e1e", dark: "#f3f3f6" };
const HIGHLIGHT_INK = { light: "#f2c94c", dark: "#f5d76e" };
const TOOL_HINTS = {
  select: "Select — drag elements on the studio canvas",
  hand: "Pan — drag to move the studio canvas",
  pen: "Pen — write or sketch",
  highlight: "Highlighter — drag over the page",
  eraser: "Eraser — drag over ink",
  laser: "Laser — press and hold to point",
  rect: "Rectangle — drag a box",
  diamond: "Diamond — drag a shape",
  ellipse: "Ellipse — drag a shape",
  line: "Line — drag between points",
  arrow: "Arrow — drag between points",
  text: "Text — tap the page, then type",
};
const SHAPE_TOOLS = new Set(["rect", "diamond", "ellipse"]);
const FREEHAND_TOOLS = new Set(["pen", "highlight"]);
const LINEAR_TOOLS = new Set(["line", "arrow"]);
const CODE_RE = /^[A-Z0-9]{6}$/;

const $ = (id) => document.getElementById(id);

const surface = $("padSurface");
const dock = $("padDock");
const canvas = $("padCanvas");
const ctx = canvas.getContext("2d");
/* Ink is added to #padCanvas once and stays there. Only the part that can
   still change (the tip of a stroke, a shape being dragged) is repainted,
   on this transparent layer above it. Nothing copies the whole page. */
const liveCanvas = $("padLive");
const liveCtx = liveCanvas.getContext("2d");
let liveBox = null;
const laserCanvas = $("padLaser");
const laserCtx = laserCanvas.getContext("2d");
const gate = $("padGate");
const codeInput = $("padCodeInput");
const statusEl = $("padConnection");
const statusText = $("padStatusText");
const codeChip = $("padCodeChip");
const toolHint = $("padToolHint");
const remoteHint = $("padRemoteHint");
const palette = $("padPalette");
const colourBtn = $("padColourBtn");
const colourDot = $("padColourDot");
const strokeSwatches = $("padStrokeSwatches");
const fillSwatches = $("padFillSwatches");
const fillGroup = $("padFillGroup");
const fillStyles = $("padFillStyles");
const widths = $("padWidths");
const customColour = $("padCustomColour");
const textSheet = $("padTextSheet");
const textInput = $("padTextInput");
const penOnlyBtn = $("padPenOnly");
const penOnlyText = $("padPenOnlyText");
const undoBtn = $("padUndo");
const redoBtn = $("padRedo");

const params = new URLSearchParams(location.search);
const initialTheme = params.get("theme") === "dark"
  || (!params.get("theme") && window.matchMedia?.("(prefers-color-scheme: dark)").matches)
  ? "dark"
  : "light";

const state = {
  theme: initialTheme,
  tool: "pen",
  color: DEFAULT_INK[initialTheme],
  fill: "#a5d8ff",
  fillStyle: "none",
  width: 2,
  paused: false,
  colorTouched: false,
  penOnly: "on",
  code: null,
  connected: false,
  dpr: 1,
  textPoint: null,
};

const strokes = [];
const undone = [];
let current = null;
let pointerId = null;
let pointerKind = null;
let activeGesture = null;
let seq = 0;
let renderRaf = 0;
let liveRaf = 0;
let hintTimer = 0;
let fingerHintAt = 0;

const touchIds = new Set();
const laser = { points: [], pressed: false, active: false };
let laserRaf = 0;

/* --- hover mark state: see "the mark on the studio" below. */
let lastCursorPoint = null;
let cursorSeq = 0;
let cursorHideTimer = 0;
let penLiftedAt = -Infinity;
/* Set once this tablet has reported a pen above the glass. */
let hoverSeen = false;

/* When the stylus last touched, and last was anywhere near, the glass. */
let penContactAt = -Infinity;
let penNearAt = -Infinity;

/* --- local preview canvas ----------------------------------- */

/* The dock floats over the paper, so the surface a finger can actually reach
   ends just above it. Mapping that reachable area to the studio canvas means
   the last row of the diagram is not hidden beneath the pad toolbar. */
let areaCache = null;

function drawArea() {
  /* Read for every pen sample, so it must not touch layout. resize() and
     the dock observer drop the cache whenever the geometry changes.
     offsetTop stays stable under pinch zoom, unlike getBoundingClientRect. */
  if (areaCache) return areaCache;
  const dockTop = dock ? dock.offsetTop : surface.clientHeight;
  areaCache = {
    width: Math.max(1, surface.clientWidth),
    height: Math.max(120, dockTop - 8),
    left: canvas.offsetLeft,
    top: canvas.offsetTop,
  };
  return areaCache;
}

function sizeCanvas(target, targetCtx) {
  const width = Math.max(1, Math.round(canvas.clientWidth * state.dpr));
  const height = Math.max(1, Math.round(canvas.clientHeight * state.dpr));
  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }
  targetCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
}

function resize() {
  if (lastCursorPoint) hideCursor();
  areaCache = null;
  state.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  sizeCanvas(canvas, ctx);
  sizeCanvas(liveCanvas, liveCtx);
  sizeCanvas(laserCanvas, laserCtx);
  liveBox = null;
  render();
  renderLaser();
  sayHello();
}

function sayHello() {
  const area = drawArea();
  send({ t: "hello", v: 2, aspect: area.width / area.height, theme: state.theme }, { immediate: true });
}

function scheduleRender() {
  if (renderRaf) return;
  renderRaf = requestAnimationFrame(() => {
    renderRaf = 0;
    render();
  });
}

function traceShape(c, s, area = drawArea()) {
  const W = area.width;
  const H = area.height;
  const x = Math.min(s.start[0], s.end[0]) * W;
  const y = Math.min(s.start[1], s.end[1]) * H;
  const w = Math.abs(s.end[0] - s.start[0]) * W;
  const h = Math.abs(s.end[1] - s.start[1]) * H;
  c.beginPath();
  if (s.tool === "rect") {
    c.rect(x, y, w, h);
  } else if (s.tool === "diamond") {
    c.moveTo(x + w / 2, y);
    c.lineTo(x + w, y + h / 2);
    c.lineTo(x + w / 2, y + h);
    c.lineTo(x, y + h / 2);
    c.closePath();
  } else {
    c.ellipse(x + w / 2, y + h / 2, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2);
  }
  return { x, y, w, h };
}

function paintHachure(c, bounds, color) {
  if (bounds.w < 2 || bounds.h < 2) return;
  c.save();
  c.clip();
  c.strokeStyle = color;
  c.lineWidth = 1.2;
  c.globalAlpha = 0.55;
  const gap = 7;
  for (let x = bounds.x - bounds.h; x < bounds.x + bounds.w; x += gap) {
    c.beginPath();
    c.moveTo(x, bounds.y + bounds.h);
    c.lineTo(x + bounds.h, bounds.y);
    c.stroke();
  }
  c.restore();
}

function drawArrowHead(c, x1, y1, x2, y2, size, color) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const left = angle + Math.PI - 0.42;
  const right = angle + Math.PI + 0.42;
  c.save();
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = Math.max(1.4, size / 5);
  c.beginPath();
  c.moveTo(x2, y2);
  c.lineTo(x2 + Math.cos(left) * size, y2 + Math.sin(left) * size);
  c.lineTo(x2 + Math.cos(right) * size, y2 + Math.sin(right) * size);
  c.closePath();
  c.fill();
  c.restore();
}

function drawStroke(c, s, area = drawArea()) {
  const W = area.width;
  const H = area.height;
  const pts = s.points.map((p) => [p[0] * W, p[1] * H]);
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = s.color;
  c.fillStyle = s.color;

  if (s.tool === "pen") {
    c.lineWidth = s.width;
    if (pts.length === 1) {
      c.beginPath();
      c.arc(pts[0][0], pts[0][1], Math.max(0.6, s.width / 2), 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      if (pts.length === 2) {
        c.lineTo(pts[1][0], pts[1][1]);
      } else {
        for (let i = 1; i < pts.length - 1; i += 1) {
          const next = pts[i + 1];
          c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + next[0]) / 2, (pts[i][1] + next[1]) / 2);
        }
        const last = pts[pts.length - 1];
        c.lineTo(last[0], last[1]);
      }
      c.stroke();
    }
  } else if (s.tool === "highlight") {
    c.globalAlpha = 0.36;
    c.lineWidth = Math.max(10, s.width * 5);
    c.lineCap = "round";
    if (pts.length === 1) {
      c.beginPath();
      c.arc(pts[0][0], pts[0][1], c.lineWidth / 2, 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      if (pts.length === 2) {
        c.lineTo(pts[1][0], pts[1][1]);
      } else {
        for (let i = 1; i < pts.length - 1; i += 1) {
          const next = pts[i + 1];
          c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + next[0]) / 2, (pts[i][1] + next[1]) / 2);
        }
        const last = pts[pts.length - 1];
        c.lineTo(last[0], last[1]);
      }
      c.stroke();
    }
  } else if (SHAPE_TOOLS.has(s.tool)) {
    const bounds = traceShape(c, s, area);
    if (s.fillStyle === "solid" && s.fill) {
      c.fillStyle = s.fill;
      c.fill();
    } else if (s.fillStyle === "hachure") {
      c.strokeStyle = s.color;
      c.lineWidth = s.width;
      c.stroke();
      paintHachure(c, bounds, s.fill || s.color);
      traceShape(c, s, area);
    }
    c.strokeStyle = s.color;
    c.lineWidth = s.width;
    c.stroke();
  } else if (LINEAR_TOOLS.has(s.tool)) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    c.lineWidth = s.width;
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.stroke();
    if (s.tool === "arrow") {
      drawArrowHead(c, a[0], a[1], b[0], b[1], Math.max(9, s.width * 4), s.color);
    }
  } else if (s.tool === "text") {
    const size = s.fontSize || 20;
    c.fillStyle = s.color;
    c.font = `${size}px "Satoshi", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    c.textBaseline = "top";
    const at = pts[0];
    const lines = String(s.text || "").split("\n");
    lines.forEach((line, index) => {
      c.fillText(line, at[0], at[1] + index * size * 1.25);
    });
  }
  c.restore();
}

function clearLayer(c, layer) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, layer.width, layer.height);
  c.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
}

/* Rebuild everything: after an undo, an erase, a resize. Never while
   writing. */
function render() {
  const area = drawArea();
  clearLayer(ctx, canvas);
  for (const stroke of strokes) {
    if (stroke !== current) drawStroke(ctx, stroke, area);
  }
  if (current?.tool === "pen") {
    current.drawn = 0;
    appendPen(current, area);
  }
  renderLive();
}

function scheduleLive() {
  if (liveRaf) return;
  liveRaf = requestAnimationFrame(() => {
    liveRaf = 0;
    renderLive();
  });
}

/* Same midpoint curves as drawStroke(), added as the samples arrive. The
   curve ends at the last midpoint; renderLive() bridges to the tip. */
function appendPen(s, area) {
  const pts = s.points;
  const X = (i) => pts[i][0] * area.width;
  const Y = (i) => pts[i][1] * area.height;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  if (!s.drawn) {
    ctx.beginPath();
    ctx.arc(X(0), Y(0), Math.max(0.6, s.width / 2), 0, Math.PI * 2);
    ctx.fill();
    s.drawn = 1;
  }
  const from = s.drawn;
  if (from < pts.length - 1) {
    ctx.beginPath();
    if (from === 1) ctx.moveTo(X(0), Y(0));
    else ctx.moveTo((X(from - 1) + X(from)) / 2, (Y(from - 1) + Y(from)) / 2);
    for (let i = from; i < pts.length - 1; i += 1) {
      ctx.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
    }
    ctx.stroke();
    s.drawn = pts.length - 1;
  }
  ctx.restore();
}

function renderLive() {
  if (liveRaf) {
    cancelAnimationFrame(liveRaf);
    liveRaf = 0;
  }
  if (liveBox) liveCtx.clearRect(liveBox.x, liveBox.y, liveBox.w, liveBox.h);
  else clearLayer(liveCtx, liveCanvas);
  liveBox = { x: 0, y: 0, w: 0, h: 0 };
  if (!current) return;

  const area = drawArea();
  if (current.tool !== "pen") {
    drawStroke(liveCtx, current, area);
    /* Shapes and highlights can shrink or turn; clear the layer next time. */
    liveBox = null;
    return;
  }

  /* The bridge to the newest sample, then a little ahead of it: the browser
     predicts where the pen will be by the time this frame is visible. The
     guess is never stored or sent. */
  const pts = current.points;
  const last = pts.length - 1;
  const trail = [];
  if (last > 0) trail.push([(pts[last - 1][0] + pts[last][0]) / 2, (pts[last - 1][1] + pts[last][1]) / 2]);
  trail.push(pts[last], ...current.ahead);
  if (trail.length < 2) return;
  liveCtx.save();
  liveCtx.lineCap = "round";
  liveCtx.lineJoin = "round";
  liveCtx.strokeStyle = current.color;
  liveCtx.lineWidth = current.width;
  liveCtx.beginPath();
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  trail.forEach((point, index) => {
    const x = point[0] * area.width;
    const y = point[1] * area.height;
    if (index) liveCtx.lineTo(x, y);
    else liveCtx.moveTo(x, y);
    x1 = Math.min(x1, x);
    y1 = Math.min(y1, y);
    x2 = Math.max(x2, x);
    y2 = Math.max(y2, y);
  });
  liveCtx.stroke();
  liveCtx.restore();
  const reach = current.width / 2 + 2;
  const x = Math.floor(x1 - reach);
  const y = Math.floor(y1 - reach);
  liveBox = { x, y, w: Math.ceil(x2 + reach) - x, h: Math.ceil(y2 + reach) - y };
}

/* Settle the finished stroke into the page. */
function settleCurrent(area = drawArea()) {
  const s = current;
  current = null;
  if (!s) return;
  if (s.tool === "pen") {
    s.ahead = [];
    appendPen(s, area);
    const pts = s.points;
    const last = pts.length - 1;
    if (last > 0) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo((pts[last - 1][0] + pts[last][0]) / 2 * area.width, (pts[last - 1][1] + pts[last][1]) / 2 * area.height);
      ctx.lineTo(pts[last][0] * area.width, pts[last][1] * area.height);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    drawStroke(ctx, s, area);
  }
  renderLive();
}

/* --- laser trail -------------------------------------------- */

function renderLaser(now = performance.now()) {
  if (!laserCtx) return;
  cancelAnimationFrame(laserRaf);
  laserRaf = 0;
  const area = drawArea();
  const W = area.width;
  const H = area.height;
  clearLayer(laserCtx, laserCanvas);
  laser.points = laser.points.filter((point) => now - point.t <= LASER_LIFETIME);

  laserCtx.save();
  laserCtx.lineCap = "round";
  laserCtx.lineJoin = "round";
  for (let i = 1; i < laser.points.length; i += 1) {
    const a = laser.points[i - 1];
    const b = laser.points[i];
    if (a.stroke !== b.stroke) continue;
    const fade = Math.max(0, Math.min(1, 1 - (now - b.t) / LASER_LIFETIME));
    if (fade <= 0) continue;
    laserCtx.strokeStyle = `rgba(255, 45, 35, ${0.25 * fade})`;
    laserCtx.lineWidth = 13 * (0.35 + 0.65 * fade);
    laserCtx.beginPath();
    laserCtx.moveTo(a.x * W, a.y * H);
    laserCtx.lineTo(b.x * W, b.y * H);
    laserCtx.stroke();
  }
  const head = laser.points[laser.points.length - 1];
  if (head) {
    const fade = Math.max(0, Math.min(1, 1 - (now - head.t) / LASER_LIFETIME));
    const x = head.x * W;
    const y = head.y * H;
    const halo = laserCtx.createRadialGradient(x, y, 0, x, y, 17);
    halo.addColorStop(0, `rgba(255, 255, 255, ${0.95 * fade})`);
    halo.addColorStop(0.16, `rgba(255, 96, 78, ${0.92 * fade})`);
    halo.addColorStop(0.5, `rgba(255, 45, 35, ${0.32 * fade})`);
    halo.addColorStop(1, "rgba(255, 45, 35, 0)");
    laserCtx.fillStyle = halo;
    laserCtx.beginPath();
    laserCtx.arc(x, y, 17, 0, Math.PI * 2);
    laserCtx.fill();
    laserCtx.fillStyle = `rgba(255, 255, 255, ${fade})`;
    laserCtx.beginPath();
    laserCtx.arc(x, y, 2.3, 0, Math.PI * 2);
    laserCtx.fill();
  }
  laserCtx.restore();

  if (!laser.points.length && !laser.pressed) laser.active = false;
  if (laser.points.length || laser.active) laserRaf = requestAnimationFrame(renderLaser);
}

function addLaserPoint(nx, ny) {
  const now = performance.now();
  const last = laser.points[laser.points.length - 1];
  if (!last || Math.hypot(nx - last.x, ny - last.y) > 0.0015) {
    laser.points.push({ x: nx, y: ny, t: now, stroke: seq });
    if (laser.points.length > 240) laser.points.shift();
  }
  laser.active = true;
  if (!laserRaf) laserRaf = requestAnimationFrame(renderLaser);
}

/* --- eraser (local preview) --------------------------------- */

function distanceToSegment(px0, py0, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = dx * dx + dy * dy;
  if (!length) return Math.hypot(px0 - x1, py0 - y1);
  const t = Math.max(0, Math.min(1, ((px0 - x1) * dx + (py0 - y1) * dy) / length));
  return Math.hypot(px0 - (x1 + t * dx), py0 - (y1 + t * dy));
}

function strokeHit(stroke, nx, ny, area = drawArea()) {
  const W = area.width;
  const H = area.height;
  const x = nx * W;
  const y = ny * H;
  const radius = 14;
  const pts = stroke.points.map((p) => [p[0] * W, p[1] * H]);

  if (stroke.tool === "text") {
    const size = stroke.fontSize || 20;
    const lines = String(stroke.text || "").split("\n");
    const width = Math.max(...lines.map((line) => line.length * size * 0.58), size);
    return x >= pts[0][0] - radius && x <= pts[0][0] + width + radius
      && y >= pts[0][1] - radius && y <= pts[0][1] + lines.length * size * 1.25 + radius;
  }

  if (SHAPE_TOOLS.has(stroke.tool)) {
    const x1 = Math.min(stroke.start[0], stroke.end[0]) * W;
    const y1 = Math.min(stroke.start[1], stroke.end[1]) * H;
    const x2 = Math.max(stroke.start[0], stroke.end[0]) * W;
    const y2 = Math.max(stroke.start[1], stroke.end[1]) * H;
    return x >= x1 - radius && x <= x2 + radius && y >= y1 - radius && y <= y2 + radius;
  }

  if (pts.length === 1) return Math.hypot(x - pts[0][0], y - pts[0][1]) <= radius + stroke.width;

  for (let i = 1; i < pts.length; i += 1) {
    if (distanceToSegment(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= radius + stroke.width / 2) {
      return true;
    }
  }
  return false;
}

function eraseLocally(nx, ny) {
  const area = drawArea();
  let changed = false;
  for (let i = strokes.length - 1; i >= 0; i -= 1) {
    if (strokeHit(strokes[i], nx, ny, area)) {
      strokes.splice(i, 1);
      changed = true;
    }
  }
  if (changed) scheduleRender();
}

/* --- pairing ------------------------------------------------ */

let peer = null;
let conn = null;
let fast = null;
let retryTimer = 0;
let pingTimer = 0;
let latency = null;
let peerLoading = null;
const outbox = [];

function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  peerLoading ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("../vendor/padlink/peerjs.min.js", import.meta.url).href;
    script.async = true;
    script.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error("PeerJS missing")));
    script.onerror = () => reject(new Error("Could not load PeerJS"));
    document.head.appendChild(script);
  });
  return peerLoading;
}

function setConnection(kind, text) {
  statusEl.dataset.state = kind;
  statusText.textContent = text;
  codeChip.hidden = !state.code;
  codeChip.textContent = state.code || "";
  state.connected = kind === "connected";
  if (!state.connected) resetCursor();
  updateRemoteHint();
  updateUndoUI();
}

function send(message, { immediate = false } = {}) {
  if (!message) return;
  /* Anything queued while offline goes first, or a stroke could arrive
     before the one it was drawn after. */
  if (conn?.open && (immediate || !outbox.length)) {
    try {
      conn.send(message);
      return;
    } catch {}
  }
  if (!immediate && outbox.length < 900) outbox.push(message);
}

function flushOutbox() {
  while (conn?.open && outbox.length) {
    try { conn.send(outbox[0]); } catch { break; }
    outbox.shift();
  }
}

/* Fast messages carry points or a cursor position. They must never overtake
   queued ink, and they are worthless once stale. */
function sendFast(message) {
  return !outbox.length && !!fast?.send(message);
}

const gestures = createGestureSender({
  reliable: send,
  fast: sendFast,
  fastOpen: () => !outbox.length && !!fast?.open,
});

function dropLink() {
  clearInterval(pingTimer);
  fast?.close();
  fast = null;
  conn = null;
  latency = null;
}

/* Shown beside the status, so a slow Wi-Fi is not mistaken for a slow pad. */
function measureLatency() {
  if (pointerId !== null || document.hidden) return;
  const ping = { t: "ping", at: performance.now() };
  if (!sendFast(ping)) send(ping, { immediate: true });
}

function noteLatency(at) {
  const sample = performance.now() - Number(at);
  if (!Number.isFinite(sample) || sample < 0) return;
  latency = latency === null ? sample : latency * 0.6 + sample * 0.4;
  if (pointerId === null && state.connected) {
    statusText.textContent = `Connected · ${Math.max(1, Math.round(latency))} ms`;
  }
}

function onMessage(message) {
  if (!message || typeof message !== "object") return;
  if (message.t === "pong") {
    noteLatency(message.at);
  } else if (message.t === "welcome") {
    if (message.theme === "dark" || message.theme === "light") applyTheme(message.theme);
    setPaused(!!message.paused);
    if (message.style && !state.colorTouched) {
      const stroke = message.style.stroke;
      if (typeof stroke === "string" && /^#[0-9a-f]{3,8}$/i.test(stroke)) {
        state.color = stroke;
        updateColourUI();
      }
      if (Number.isFinite(Number(message.style.strokeWidth))) {
        const width = [2, 4, 8].includes(Number(message.style.strokeWidth))
          ? Number(message.style.strokeWidth)
          : 2;
        state.width = width;
        updateWidthUI();
      }
    }
    if (!state.paused) flushOutbox();
  } else if (message.t === "theme" && (message.theme === "dark" || message.theme === "light")) {
    applyTheme(message.theme);
  } else if (message.t === "pause") {
    setPaused(!!message.paused);
    if (!state.paused) flushOutbox();
  }
}

function tryConnect() {
  if (!peer || peer.destroyed || !state.code) return;
  if (conn?.open) return;
  clearTimeout(retryTimer);
  let next;
  try {
    next = peer.connect(PEER_PREFIX + state.code, { reliable: true, serialization: "json" });
  } catch {
    scheduleRetry();
    return;
  }
  conn = next;

  next.on("open", () => {
    if (conn !== next) return;
    setConnection("connected", "Connected to studio");
    gate.hidden = true;
    fast?.close();
    fast = openFastChannel(next, (message) => {
      if (conn === next) onMessage(message);
    });
    sayHello();
    clearInterval(pingTimer);
    pingTimer = setInterval(measureLatency, 2000);
  });
  next.on("data", (message) => {
    if (conn === next) onMessage(message);
  });
  const lost = () => {
    if (conn !== next) return;
    dropLink();
    setConnection("connecting", "Disconnected — looking for the studio…");
    scheduleRetry();
  };
  next.on("close", lost);
  next.on("error", lost);
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  if (!state.code) return;
  retryTimer = setTimeout(tryConnect, RETRY_MS);
}

async function connectPad(code) {
  state.code = code;
  gate.hidden = true;
  codeChip.hidden = false;
  codeChip.textContent = code;
  setConnection("connecting", "Connecting…");

  const Peer = await loadPeer().catch(() => null);
  if (!Peer) {
    setConnection("error", "Could not load the pairing library");
    return;
  }

  clearTimeout(retryTimer);
  const previous = conn;
  dropLink();
  try { previous?.close(); } catch {}
  try { peer?.destroy(); } catch {}

  peer = new Peer(PEER_OPTIONS);
  peer.on("open", () => {
    setConnection("connecting", "Looking for the studio…");
    tryConnect();
  });
  peer.on("error", (error) => {
    if (error?.type === "peer-unavailable") {
      setConnection("connecting", "Closing the loop — waiting for the studio…");
      scheduleRetry();
    } else if (error?.type === "network" || error?.type === "server-error") {
      setConnection("error", "Pairing service unreachable — retrying…");
      scheduleRetry();
    }
  });
  peer.on("disconnected", () => {
    try { peer.reconnect(); } catch {}
  });
}

function startFromLocation() {
  const match = location.hash.match(/#([A-Za-z0-9]{6})/);
  if (match) {
    const code = match[1].toUpperCase();
    codeInput.value = code;
    connectPad(code);
  } else {
    setConnection("idle", "Not connected");
    gate.hidden = false;
    setTimeout(() => codeInput.focus({ preventScroll: true }), 150);
  }
}

/* --- theme and chrome --------------------------------------- */

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#0c0b10" : "#fbf6ea";
  if (!state.colorTouched) {
    state.color = DEFAULT_INK[theme];
    state.color = state.tool === "highlight" ? HIGHLIGHT_INK[theme] : state.color;
    updateColourUI();
  }
  render();
}

function updateColourUI() {
  colourDot.style.background = state.color;
  customColour.value = /^#[0-9a-f]{6}$/i.test(state.color) ? state.color : DEFAULT_INK[state.theme];
  strokeSwatches.querySelectorAll(".pad-swatch").forEach((button) => {
    const on = button.dataset.color.toLowerCase() === state.color.toLowerCase();
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", String(on));
  });
  fillSwatches.querySelectorAll(".pad-swatch").forEach((button) => {
    const on = button.dataset.color.toLowerCase() === state.fill.toLowerCase();
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", String(on));
  });
}

function updateWidthUI() {
  widths.querySelectorAll("button").forEach((button) => {
    const on = Number(button.dataset.width) === state.width;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", String(on));
  });
}

function updateFillUI() {
  fillGroup.hidden = !SHAPE_TOOLS.has(state.tool);
  fillStyles.querySelectorAll("button").forEach((button) => {
    const on = button.dataset.fillStyle === state.fillStyle;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", String(on));
  });
}

function buildSwatches(host, colors, onPick) {
  colors.forEach((color) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pad-swatch";
    button.dataset.color = color;
    button.style.background = color;
    button.title = color;
    button.setAttribute("aria-label", `Ink ${color}`);
    button.addEventListener("click", () => onPick(color));
    host.appendChild(button);
  });
}

buildSwatches(strokeSwatches, STROKE_COLORS, (color) => {
  state.color = color;
  state.colorTouched = true;
  updateColourUI();
});
buildSwatches(fillSwatches, FILL_COLORS, (color) => {
  state.fill = color;
  state.fillStyle = state.fillStyle === "none" ? "solid" : state.fillStyle;
  updateColourUI();
  updateFillUI();
});

customColour.addEventListener("input", () => {
  state.color = customColour.value;
  state.colorTouched = true;
  updateColourUI();
});

widths.addEventListener("click", (event) => {
  const button = event.target.closest("[data-width]");
  if (!button) return;
  state.width = Number(button.dataset.width);
  updateWidthUI();
});

fillStyles.addEventListener("click", (event) => {
  const button = event.target.closest("[data-fill-style]");
  if (!button) return;
  state.fillStyle = button.dataset.fillStyle;
  updateFillUI();
});

function updateRemoteHint() {
  if (state.paused) {
    remoteHint.hidden = false;
    remoteHint.textContent = "Open the Draw tab in the studio to write";
    return;
  }
  const remoteOnly = state.tool === "select" || state.tool === "hand";
  remoteHint.hidden = !(remoteOnly && state.connected);
  remoteHint.textContent = state.tool === "select"
    ? "Watch the studio — drag to select and move"
    : "Watch the studio — drag to pan";
}

function setPaused(paused) {
  state.paused = paused;
  if (paused) resetCursor();
  updateRemoteHint();
}

function showHint(tool) {
  toolHint.textContent = TOOL_HINTS[tool] || "";
  toolHint.classList.remove("is-hidden");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => toolHint.classList.add("is-hidden"), 4200);
}

function setTool(tool) {
  /* The highlighter brings its own ink; put the pen's back afterwards. */
  if (tool === "highlight" && state.tool !== "highlight") {
    state.widthBeforeHighlight = state.width;
  } else if (tool !== "highlight" && state.tool === "highlight" && state.widthBeforeHighlight) {
    if (!state.colorTouched) state.color = DEFAULT_INK[state.theme];
    state.width = state.widthBeforeHighlight;
    updateColourUI();
    updateWidthUI();
  }
  state.tool = tool;
  document.querySelectorAll(".pad-tool").forEach((button) => {
    const on = button.dataset.tool === tool;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", String(on));
  });
  if (tool === "highlight") {
    if (!state.colorTouched) {
      state.color = HIGHLIGHT_INK[state.theme];
      updateColourUI();
    }
    if (state.width < 4) {
      state.width = 4;
      updateWidthUI();
    }
  }
  updateFillUI();
  updateRemoteHint();
  showHint(tool);
  closePalette();
  /* Refresh the mark so it shows the tool that is now in hand. */
  if (lastCursorPoint) showCursor(lastCursorPoint, "rest");
}

document.querySelectorAll(".pad-tool").forEach((button) => {
  button.setAttribute("aria-pressed", String(button.dataset.tool === state.tool));
  button.addEventListener("click", () => setTool(button.dataset.tool));
});

function closePalette() {
  palette.hidden = true;
  colourBtn.setAttribute("aria-expanded", "false");
}

colourBtn.addEventListener("click", () => {
  const next = palette.hidden;
  palette.hidden = !next;
  colourBtn.setAttribute("aria-expanded", String(next));
});

$("padPaletteClose").addEventListener("click", closePalette);

/* --- palm rejection ----------------------------------------- */

function loadPenPref() {
  try {
    const value = localStorage.getItem("writing-studio:pad:pen-only");
    /* "auto" was the old default and let the first finger draw. Treat it as
       pen-only so existing pads get the safe behaviour after this update. */
    if (value === "auto") state.penOnly = "on";
    else if (value === "on" || value === "off") state.penOnly = value;
  } catch {}
}

function paintPenOnly() {
  const on = state.penOnly === "on";
  penOnlyText.textContent = `Pen only: ${on ? "on" : "off"}`;
  penOnlyBtn.classList.toggle("is-on", on);
  penOnlyBtn.setAttribute("aria-pressed", String(on));
  paintTouchMode();
  penOnlyBtn.title = on
    ? "Fingers and palms are ignored. Tap to draw with a finger instead."
    : "Finger drawing is on. Palms are still ignored. Tap to require a stylus.";
}

function noteFingerRejected() {
  const now = performance.now();
  if (fingerHintAt && now - fingerHintAt < 3500) return;
  fingerHintAt = now;
  toolHint.textContent = state.penOnly === "on"
    ? "Finger input ignored — write with a stylus, or tap Pen only to turn it off"
    : "Palm input ignored — keep your hand off the glass";
  toolHint.classList.remove("is-hidden");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => toolHint.classList.add("is-hidden"), 4200);
}

penOnlyBtn.addEventListener("click", () => {
  state.penOnly = state.penOnly === "on" ? "off" : "on";
  paintPenOnly();
  try { localStorage.setItem("writing-studio:pad:pen-only", state.penOnly); } catch {}
  toolHint.textContent = state.penOnly === "on"
    ? "Pen only is on — fingers and palms will not write"
    : "Finger drawing is on — palms are still ignored";
  toolHint.classList.remove("is-hidden");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => toolHint.classList.add("is-hidden"), 3200);
});

/* Contact geometry is reported in CSS pixels. A fingertip is usually under
   20px across; a resting palm is much wider. */
const PALM_SIZE = 34;
/* A hand rests on the glass a moment before and after the pen does. */
const PEN_GUARD_MS = 900;
/* Shorter for buttons: the other hand may really be reaching for a tool. */
const PEN_TAP_GUARD_MS = 350;

function isPalm(event) {
  if (event.pointerType !== "touch") return false;
  return Math.max(Number(event.width) || 0, Number(event.height) || 0) >= PALM_SIZE;
}

const penDown = () => pointerId !== null && pointerKind === "pen";
const penNear = () => penDown() || performance.now() - penNearAt < PEN_GUARD_MS;
const penTapping = () => penDown() || performance.now() - penContactAt < PEN_TAP_GUARD_MS;

function acceptsPointer(event) {
  if (event.pointerType === "pen" || event.pointerType === "mouse") return true;
  if (event.pointerType !== "touch") return false;
  if (state.penOnly === "on") return false;
  if (isPalm(event) || penNear()) return false;
  /* A second finger means a gesture (usually a pinch), not another stroke. */
  for (const id of touchIds) {
    if (id !== event.pointerId) return false;
  }
  return true;
}

/* Pointer events alone cannot stop the browser from scrolling, zooming or
   turning a resting palm into a button press; only cancelling the touch
   itself can. These run before any other handler.

   The stylus is also a touch. Safari marks it touchType "stylus"; elsewhere
   it is recognised by the pen pointerdown that came just before it. */
const isZoomed = () => (window.visualViewport?.scale || 1) > 1.01;
const stylusTouches = new Set();
let penPressed = null;
const isStylusTouch = (touch) => touch.touchType === "stylus" || stylusTouches.has(touch.identifier);

function learnStylus(touch) {
  if (touch.touchType || !penPressed || performance.now() - penPressed.t > 80) return;
  if (Math.hypot(touch.clientX - penPressed.x, touch.clientY - penPressed.y) < 3) {
    stylusTouches.add(touch.identifier);
  }
}
const rejectedTouches = new Set();

function isTyping() {
  return !gate.hidden || !textSheet.hidden;
}

function rejectTouch(touch, onPaper) {
  if (isStylusTouch(touch)) return false;
  const size = 2 * Math.max(Number(touch.radiusX) || 0, Number(touch.radiusY) || 0);
  if (onPaper) {
    if (state.penOnly !== "on") return penNear() || size >= PALM_SIZE;
    /* If the page was pinched larger before Pen only was switched on, two
       fingers may still pinch it back, as long as nobody is writing. */
    return !isZoomed() || penNear();
  }
  return penTapping() || size >= PALM_SIZE;
}

document.addEventListener("touchstart", (event) => {
  if (isTyping()) return;
  const onPaper = event.target === canvas || event.target === surface;
  let rejected = false;
  for (const touch of event.changedTouches) {
    learnStylus(touch);
    if (isStylusTouch(touch) && onPaper) {
      rejected = true;
    } else if (rejectTouch(touch, onPaper)) {
      rejectedTouches.add(touch.identifier);
      rejected = true;
    }
  }
  if (rejected && event.cancelable) event.preventDefault();
}, { capture: true, passive: false });

document.addEventListener("touchmove", (event) => {
  if (isTyping()) return;
  for (const touch of event.changedTouches) {
    const onPaper = event.target === canvas || event.target === surface;
    if (rejectedTouches.has(touch.identifier) || (onPaper && penNear())) {
      if (event.cancelable) event.preventDefault();
      return;
    }
  }
}, { capture: true, passive: false });

/* A palm usually lands on the dock first and the pen follows, so a button
   press is judged again when it is released. */
document.addEventListener("touchend", (event) => {
  for (const touch of event.changedTouches) {
    const rejected = rejectedTouches.delete(touch.identifier);
    const stylus = isStylusTouch(touch);
    stylusTouches.delete(touch.identifier);
    if (isTyping() || stylus) continue;
    const onPaper = event.target === canvas || event.target === surface;
    if ((rejected || (!onPaper && penTapping())) && event.cancelable) event.preventDefault();
  }
}, { capture: true, passive: false });

document.addEventListener("touchcancel", (event) => {
  for (const touch of event.changedTouches) {
    rejectedTouches.delete(touch.identifier);
    stylusTouches.delete(touch.identifier);
  }
}, { capture: true });

/* Safari's own pinch events ignore touch-action once a gesture has begun. */
for (const type of ["gesturestart", "gesturechange"]) {
  document.addEventListener(type, (event) => {
    if (penNear() || (state.penOnly === "on" && !isZoomed())) event.preventDefault();
  }, { passive: false });
}

/* Long-press menus, text selection and drags would all end a stroke. */
for (const type of ["contextmenu", "selectstart", "dragstart"]) {
  document.addEventListener(type, (event) => {
    if (!event.target.closest?.("input, textarea")) event.preventDefault();
  });
}

function paintTouchMode() {
  surface.classList.toggle("is-pen-only", state.penOnly === "on");
  surface.classList.toggle("is-zoomed", isZoomed());
}

/* --- the mark on the studio ----------------------------------

   Hovering the pen above the glass shows a mark on the big screen at the
   spot where it will land. Positions are sent the moment they arrive, on
   the lossy channel: only the newest one matters. While the pen is down the
   studio places the mark itself, from the stroke. */

function sendCursor(message, { mustArrive = false } = {}) {
  if (!state.connected || state.paused) return;
  cursorSeq += 1;
  const full = { t: "cursor", q: cursorSeq, ...message };
  const sent = sendFast(full);
  if (mustArrive || !sent) send(full, { immediate: true });
}

function showCursor(point, mode = "hover", path = null) {
  if (!point || !state.connected || state.paused) return;
  clearTimeout(cursorHideTimer);
  cursorHideTimer = 0;
  lastCursorPoint = point;
  sendCursor({
    x: point[0],
    y: point[1],
    tool: state.tool,
    stroke: state.color,
    width: state.width,
    mode,
    ...(path && path.length > 2 ? { pts: path } : {}),
    visible: true,
  }, { mustArrive: mode === "rest" });
}

function hideCursor() {
  const hadCursor = !!lastCursorPoint;
  resetCursor();
  if (hadCursor) sendCursor({ visible: false }, { mustArrive: true });
}

function scheduleCursorHide(delay) {
  clearTimeout(cursorHideTimer);
  cursorHideTimer = setTimeout(hideCursor, delay);
}

function resetCursor() {
  clearTimeout(cursorHideTimer);
  cursorHideTimer = 0;
  lastCursorPoint = null;
}

/* The pen left the glass. A tablet that senses hover will report the pen
   again within a frame or two; on one that cannot, the mark stays where the
   last stroke ended, as the only reference the writer has. */
function penAway() {
  if (!lastCursorPoint) return;
  if (hoverSeen) {
    scheduleCursorHide(250);
  } else {
    scheduleCursorHide(6000);
  }
}

/* --- pointer input ------------------------------------------ */

function isAppleWebKit() {
  return /iP(hone|ad|od)/.test(navigator.platform || "")
    || navigator.vendor === "Apple Computer, Inc.";
}

function layoutPoint(event) {
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale === 1) {
    return { x: event.clientX, y: event.clientY };
  }
  /* Pinch zoom moves a visual viewport over the fixed layout.
     - WebKit reports both client coordinates and element rects in the
       zoomed visual space, so undo the scale and add the pan offset.
     - Chrome reports client coordinates shifted by the visual offset while
       the canvas rect stays in layout space, so subtract that offset. */
  const scale = viewport.scale || 1;
  if (isAppleWebKit()) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: viewport.offsetLeft + (event.clientX - rect.left) / scale,
      y: viewport.offsetTop + (event.clientY - rect.top) / scale,
    };
  }
  return {
    x: event.clientX - (viewport.offsetLeft || 0),
    y: event.clientY - (viewport.offsetTop || 0),
  };
}

function normPoint(point, area = drawArea()) {
  /* Five decimals is sub-pixel even on a 4K studio, and keeps the JSON
     flowing over WebRTC small. */
  const round = (value) => Math.round(value * 100000) / 100000;
  return [
    round(Math.max(0, Math.min(1, (point.x - area.left) / Math.max(1, area.width)))),
    round(Math.max(0, Math.min(1, (point.y - area.top) / area.height))),
  ];
}

function norm(event, area = drawArea()) {
  return normPoint(layoutPoint(event), area);
}

function insidePoint(point, area = drawArea()) {
  return point.x >= area.left && point.x <= area.left + area.width
    && point.y >= area.top && point.y <= area.top + area.height;
}

function stylePayload() {
  return {
    stroke: state.color,
    fill: state.fill,
    fillStyle: state.fillStyle,
    strokeWidth: state.width,
    opacity: 1,
    roughness: 1,
  };
}

function beginGesture(event) {
  /* The pen always wins: a finger or palm that got in first is undone. */
  if (event.pointerType === "pen" && pointerKind === "touch" && pointerId !== null) cancelGesture();
  if (pointerId !== null) return;
  if (!acceptsPointer(event)) return;
  if (state.paused) return;
  if (!textSheet.hidden) return;

  const point = norm(event, drawArea());
  pointerId = event.pointerId;
  pointerKind = event.pointerType;
  /* Touch pointers are left uncaptured so a second finger can start a pinch
     and the browser can take the gesture over from a finger stroke. */
  if (event.pointerType !== "touch") {
    try { canvas.setPointerCapture(event.pointerId); } catch {}
  }
  clearTimeout(cursorHideTimer);
  lastCursorPoint = point;
  toolHint.classList.add("is-hidden");
  closePalette();

  const id = ++seq;
  activeGesture = { id, tool: state.tool };

  if (state.tool === "text") {
    state.textPoint = point;
    openTextSheet();
    endPointer();
    showCursor(point, "rest");
    return;
  }

  if (state.tool === "laser") {
    laser.pressed = true;
    addLaserPoint(point[0], point[1]);
    gestures.begin({ id, tool: "laser", x: point[0], y: point[1] });
    return;
  }

  if (state.tool === "eraser") {
    eraseLocally(point[0], point[1]);
    gestures.begin({ id, tool: "eraser", x: point[0], y: point[1] });
    return;
  }

  if (state.tool === "select" || state.tool === "hand") {
    gestures.begin({ id, tool: state.tool, x: point[0], y: point[1] });
    return;
  }

  current = {
    id,
    tool: state.tool,
    color: state.color,
    fill: state.fill,
    fillStyle: state.fillStyle,
    width: state.width,
    fontSize: 20,
    points: [point],
    start: point,
    end: point,
    drawn: 0,
    ahead: [],
  };
  strokes.push(current);
  undone.length = 0;
  gestures.begin({ id, tool: current.tool, x: point[0], y: point[1], style: stylePayload() });
  if (current.tool === "pen") appendPen(current, drawArea());
  else scheduleLive();
}

function moveGesture(event) {
  if (pointerId !== event.pointerId || !activeGesture) return;
  if (pointerKind === "touch" && isPalm(event)) {
    cancelGesture();
    return;
  }
  const events = typeof event.getCoalescedEvents === "function"
    ? event.getCoalescedEvents()
    : [];
  const batch = events.length ? events : [event];
  const area = drawArea();
  const points = batch.map((item) => norm(item, area));
  const last = points[points.length - 1];
  if (!last) return;
  const tool = activeGesture.tool;
  lastCursorPoint = last;

  /* Sent now, not on the next frame: that wait was most of the lag. */
  gestures.points(points.flat());

  if (tool === "laser") {
    for (const point of points) addLaserPoint(point[0], point[1]);
  } else if (tool === "eraser") {
    for (const point of points) eraseLocally(point[0], point[1]);
  } else if (current && FREEHAND_TOOLS.has(current.tool)) {
    for (const point of points) current.points.push(point);
    if (current.tool === "pen") {
      const ahead = pointerKind === "pen" && typeof event.getPredictedEvents === "function"
        ? event.getPredictedEvents()
        : [];
      current.ahead = ahead.slice(0, 3).map((item) => norm(item, area));
      appendPen(current, area);
    }
    scheduleLive();
  } else if (current) {
    current.end = last;
    if (LINEAR_TOOLS.has(current.tool)) current.points = [current.start, last];
    scheduleLive();
  }
}

function endGesture(event) {
  if (pointerId !== event.pointerId) return;
  if (pointerKind === "touch" && event.type === "pointercancel") {
    /* The browser took the touch over for a gesture: it was not writing. */
    cancelGesture();
    return;
  }
  const finalPoint = event.type !== "pointercancel" ? norm(event, drawArea()) : null;
  if (finalPoint) {
    lastCursorPoint = finalPoint;
    gestures.points(finalPoint);
  }
  gestures.end();

  if (activeGesture?.tool === "laser") {
    laser.pressed = false;
    laser.active = laser.points.length > 0;
    renderLaser();
  }
  if (current) {
    if (finalPoint) {
      if (FREEHAND_TOOLS.has(current.tool)) current.points.push(finalPoint);
      else current.end = finalPoint;
      if (LINEAR_TOOLS.has(current.tool)) current.points = [current.start, current.end];
    }
    settleCurrent();
  }
  endPointer();
}

/* Take back a touch that turned out to be a palm or a second finger. */
function cancelGesture() {
  gestures.cancel();
  laser.pressed = false;
  if (current) {
    const index = strokes.indexOf(current);
    if (index >= 0) strokes.splice(index, 1);
    current = null;
    scheduleRender();
  }
  endPointer();
}

function endPointer() {
  const id = pointerId;
  pointerId = null;
  pointerKind = null;
  activeGesture = null;
  try {
    if (id !== null && canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
  } catch {}
  updateUndoUI();
}

function notePen(event) {
  if (event.pointerType !== "pen") return;
  penNearAt = performance.now();
  if (event.type === "pointerdown") penPressed = { x: event.clientX, y: event.clientY, t: penNearAt };
  if (event.buttons || event.type === "pointerup" || event.type === "pointerdown") penContactAt = penNearAt;
}

/* Show the mark for a pen held above the glass (or a mouse, on a laptop). */
function hoverPointer(event) {
  if (pointerId !== null || state.paused || isTyping()) return;
  if (event.pointerType === "touch" || event.buttons !== 0) return;
  const area = drawArea();
  const point = layoutPoint(event);
  if (!insidePoint(point, area)) {
    if (lastCursorPoint) hideCursor();
    return;
  }
  /* The events fired as the pen lifts are not a hover. */
  if (event.pointerType === "pen" && event.type === "pointermove"
    && performance.now() - penLiftedAt > 40) noteHover();
  /* Every sample since the last event, so the traced path is as smooth as
     the pen's real movement. */
  const samples = event.type === "pointermove" && typeof event.getCoalescedEvents === "function"
    ? event.getCoalescedEvents().slice(-24)
    : [];
  const path = samples.map((item) => norm(item, area)).flat();
  const at = normPoint(point, area);
  if (path.length) path.splice(-2, 2, at[0], at[1]);
  showCursor(at, "hover", path);
}

/* Whether a pen above the glass is reported at all depends on the iPad and
   the Pencil. Say which it is, once, instead of leaving the writer guessing. */
let hoverExplained = false;
let strokesWithoutHover = 0;

function flashHint(text, ms = 4200) {
  toolHint.textContent = text;
  toolHint.classList.remove("is-hidden");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => toolHint.classList.add("is-hidden"), ms);
}

function noteHover() {
  if (hoverSeen) return;
  hoverSeen = true;
  flashHint("Hover tracking is on — the studio follows your pen");
}

function notePenStroke() {
  if (hoverSeen || hoverExplained) return;
  strokesWithoutHover += 1;
  if (strokesWithoutHover < 5) return;
  hoverExplained = true;
  flashHint("No hover signal from this tablet and pen — the studio can only follow the pen while it touches", 7000);
}

/* Someone trying to draw with a finger deserves an explanation; a palm
   resting beside the pen does not. */
const fingerStarts = new Map();

function watchFinger(event) {
  if (event.type === "pointerdown") {
    fingerStarts.set(event.pointerId, [event.clientX, event.clientY]);
    return;
  }
  const start = fingerStarts.get(event.pointerId);
  if (!start || state.paused || touchIds.size > 1 || isPalm(event)) return;
  if (performance.now() - penNearAt < 5000) return;
  if (Math.hypot(event.clientX - start[0], event.clientY - start[1]) < 24) return;
  fingerStarts.delete(event.pointerId);
  noteFingerRejected();
}

function forgetTouch(event) {
  touchIds.delete(event.pointerId);
  fingerStarts.delete(event.pointerId);
}

/* Pen activity anywhere on the page counts, including over the dock. */
for (const type of ["pointerdown", "pointermove", "pointerup"]) {
  document.addEventListener(type, notePen, { capture: true, passive: true });
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "touch") {
    touchIds.add(event.pointerId);
    if (state.penOnly === "on") watchFinger(event);
    /* A second finger turns a finger stroke into a pinch. */
    if (pointerKind === "touch" && pointerId !== null) cancelGesture();
  }
  beginGesture(event);
});
canvas.addEventListener("pointermove", (event) => {
  if (pointerId !== null) moveGesture(event);
  else if (event.pointerType === "touch") watchFinger(event);
  else hoverPointer(event);
});
canvas.addEventListener("pointerenter", hoverPointer);
canvas.addEventListener("pointerup", (event) => {
  const active = pointerId === event.pointerId;
  if (active) penLiftedAt = performance.now();
  endGesture(event);
  if (event.pointerType === "touch") forgetTouch(event);
  if (!active) return;
  if (event.pointerType === "touch") hideCursor();
  else penAway();
  if (event.pointerType === "pen") notePenStroke();
});
canvas.addEventListener("pointercancel", (event) => {
  const active = pointerId === event.pointerId;
  endGesture(event);
  if (event.pointerType === "touch") forgetTouch(event);
  if (active) hideCursor();
});
canvas.addEventListener("pointerleave", (event) => {
  if (pointerId !== null || event.pointerType === "touch") return;
  /* Lifting the pen also "leaves" the page; penAway() handles that one. */
  if (performance.now() - penLiftedAt < 120) penAway();
  else if (hoverSeen || event.pointerType === "mouse") hideCursor();
});

/* --- undo / redo / clear ------------------------------------ */

function finishCurrent() {
  if (!current) return;
  gestures.end();
  settleCurrent();
}

undoBtn.addEventListener("click", () => {
  finishCurrent();
  if (strokes.length) {
    undone.push(strokes.pop());
    scheduleRender();
  }
  gestures.command({ t: "undo" });
  updateUndoUI();
});

redoBtn.addEventListener("click", () => {
  finishCurrent();
  if (undone.length) {
    strokes.push(undone.pop());
    scheduleRender();
  }
  gestures.command({ t: "redo" });
  updateUndoUI();
});

$("padClear").addEventListener("click", () => {
  /* Wipes the pad's own page only. The studio keeps every stroke, including
     one still being written, so there is nothing to confirm. */
  finishCurrent();
  strokes.length = 0;
  undone.length = 0;
  laser.points = [];
  laser.active = false;
  scheduleRender();
  renderLaser();
  flashHint("Pad cleared — your drawing is still on the studio canvas");
  updateUndoUI();
});

function updateUndoUI() {
  undoBtn.disabled = strokes.length === 0 && !state.connected;
  redoBtn.disabled = undone.length === 0 && !state.connected;
}

/* --- text --------------------------------------------------- */

function openTextSheet() {
  textInput.value = "";
  textSheet.hidden = false;
  setTimeout(() => textInput.focus({ preventScroll: true }), 40);
}

function closeTextSheet() {
  textSheet.hidden = true;
  state.textPoint = null;
}

function addText() {
  const text = textInput.value.replace(/\r/g, "").trim();
  const point = state.textPoint;
  closeTextSheet();
  if (!text || !point) return;
  const item = {
    id: ++seq,
    tool: "text",
    color: state.color,
    width: state.width,
    fontSize: 20,
    points: [point],
    start: point,
    end: point,
    text,
  };
  strokes.push(item);
  undone.length = 0;
  scheduleRender();
  gestures.command({
    t: "text",
    x: point[0],
    y: point[1],
    text,
    style: { ...stylePayload(), fontSize: 20, fontFamily: "sans" },
  });
  updateUndoUI();
}

$("padTextAdd").addEventListener("click", addText);
$("padTextCancel").addEventListener("click", closeTextSheet);
textInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    addText();
  } else if (event.key === "Escape") {
    closeTextSheet();
  }
});

/* --- connect gate ------------------------------------------- */

$("padCodeForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const code = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  codeInput.value = code;
  if (!CODE_RE.test(code)) {
    codeInput.focus();
    return;
  }
  try { history.replaceState(null, "", `${location.pathname}${location.search}#${code}`); } catch {}
  connectPad(code);
});

codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
});

$("padConnectBtn").addEventListener("click", () => {
  gate.hidden = false;
  if (state.code) codeInput.value = state.code;
  setTimeout(() => codeInput.focus({ preventScroll: true }), 60);
});

/* --- status, sizing and start ------------------------------- */

window.addEventListener("resize", resize);
/* Pinching fires this many times a second and does not change the layout,
   so there is nothing to rebuild unless the page really changed size. */
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => {
    paintTouchMode();
    const width = Math.round(canvas.clientWidth * state.dpr);
    const height = Math.round(canvas.clientHeight * state.dpr);
    if (width !== canvas.width || height !== canvas.height) resize();
  });
}
/* The dock decides where the paper ends. */
if (window.ResizeObserver && dock) {
  let dockHeight = 0;
  new ResizeObserver(() => {
    if (dockHeight && dock.offsetHeight !== dockHeight && pointerId === null) resize();
    dockHeight = dock.offsetHeight;
  }).observe(dock);
}

/* With Pen only on, the paper ignores every touch that is not the stylus.
   Switched off, a finger draws and two fingers pinch. */
applyTheme(initialTheme);
loadPenPref();
paintPenOnly();
updateColourUI();
updateWidthUI();
updateFillUI();
updateUndoUI();
showHint("pen");
resizeUpdate();
startFromLocation();

function resizeUpdate() {
  // Wait one frame so the paper surface has its final mobile viewport size.
  requestAnimationFrame(resize);
}

window.addEventListener("pagehide", () => {
  clearTimeout(retryTimer);
  try { conn?.close(); } catch {}
  try { peer?.destroy(); } catch {}
});
