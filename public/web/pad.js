/* ============================================================
   Writing Studio — tablet pad.

   The tablet half of Pad Link. It captures pen, finger and text
   input, previews the ink locally, and sends normalised gestures
   to the paired studio canvas over WebRTC. The studio turns them
   into ordinary canvas elements, so the pad can use the same
   drawing tools: select, pan, pen, highlighter, eraser, laser,
   shapes, connectors and text.
   ============================================================ */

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
/* These gestures have no ink trail of their own, so the cursor stays up
   while they are active. Drawing tools hide it: the growing stroke already
   marks the pen position, and repainting a cursor at the same rate competes
   with that stroke for frame time. */
const CURSOR_TOOLS = new Set(["eraser", "select", "hand", "text"]);
const CODE_RE = /^[A-Z0-9]{6}$/;

const $ = (id) => document.getElementById(id);

const surface = $("padSurface");
const dock = $("padDock");
const canvas = $("padCanvas");
const ctx = canvas.getContext("2d");
/* Finished ink is kept on an offscreen layer. During a stroke only the
   in-progress stroke is repainted, so writing stays cheap even after many
   marks have accumulated. */
const inkCanvas = document.createElement("canvas");
const inkCtx = inkCanvas.getContext("2d");
let baseValid = false;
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
let activeGesture = null;
let seq = 0;
let renderRaf = 0;
let hintTimer = 0;
let fingerHintAt = 0;

/* Pen samples are collected and sent at most once per animation frame.
   Sending every raw pointer event flooded the data channel and made the
   remote stroke trail behind the pen. */
let pendingMove = null;
let moveRaf = 0;

const touchIds = new Set();
const laser = { points: [], pressed: false, active: false };

/* The studio draws a cursor at this position, so the writer can aim at the
   big screen instead of guessing from the pen tip on the glass. */
let cursorTimer = 0;
let cursorLastSent = 0;
let cursorPending = null;
let cursorHideTimer = 0;
let lastCursorPoint = null;

/* --- local preview canvas ----------------------------------- */

/* The dock floats over the paper, so the surface a finger can actually reach
   ends just above it. Mapping that reachable area to the studio canvas means
   the last row of the diagram is not hidden beneath the pad toolbar. */
function drawArea() {
  /* offsetTop is layout geometry and stays stable under pinch zoom, unlike
     getBoundingClientRect. This is called for every pen sample, so it also
     avoids forcing a layout on the drawing hot path. */
  const dockTop = dock ? dock.offsetTop : surface.clientHeight;
  return {
    width: Math.max(1, surface.clientWidth),
    height: Math.max(120, dockTop - 8),
    left: canvas.offsetLeft,
    top: canvas.offsetTop,
  };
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
  state.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  sizeCanvas(canvas, ctx);
  sizeCanvas(laserCanvas, laserCtx);
  if (inkCanvas.width !== canvas.width || inkCanvas.height !== canvas.height) {
    inkCanvas.width = canvas.width;
    inkCanvas.height = canvas.height;
  }
  inkCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  baseValid = false;
  render();
  renderLaser();
  const area = drawArea();
  send({ t: "hello", v: 1, aspect: area.width / area.height, theme: state.theme });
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

function render() {
  if (!ctx) return;
  if (inkCanvas.width !== canvas.width || inkCanvas.height !== canvas.height) {
    inkCanvas.width = canvas.width;
    inkCanvas.height = canvas.height;
    inkCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    baseValid = false;
  }
  const area = drawArea();
  clearLayer(ctx, canvas);

  if (!baseValid) {
    clearLayer(inkCtx, inkCanvas);
    for (const stroke of strokes) {
      if (stroke !== current) drawStroke(inkCtx, stroke, area);
    }
    baseValid = true;
  }

  /* Blit the finished ink in device pixels; the current stroke is the only
     thing that needs a fresh path on every frame. */
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(inkCanvas, 0, 0);
  ctx.restore();
  if (current) drawStroke(ctx, current, area);
}

/* --- laser trail -------------------------------------------- */

function renderLaser(now = performance.now()) {
  if (!laserCtx) return;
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
  if (laser.points.length || laser.active) {
    requestAnimationFrame((next) => renderLaser(next));
  }
}

function addLaserPoint(nx, ny) {
  const now = performance.now();
  const last = laser.points[laser.points.length - 1];
  if (!last || Math.hypot(nx - last.x, ny - last.y) > 0.0015) {
    laser.points.push({ x: nx, y: ny, t: now, stroke: seq });
    if (laser.points.length > 240) laser.points.shift();
  }
  laser.active = true;
  renderLaser(now);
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
  if (changed) {
    baseValid = false;
    scheduleRender();
  }
}

/* --- pairing ------------------------------------------------ */

let peer = null;
let conn = null;
let retryTimer = 0;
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

function send(message, { immediate = false, volatile = false } = {}) {
  if (!message) return;
  if (immediate) {
    if (conn?.open) {
      try { conn.send(message); } catch {}
    }
    return;
  }
  if (conn?.open) {
    try {
      conn.send(message);
      return;
    } catch {}
  }
  /* Cursor updates go stale immediately; replaying a trail of old pointers
     after a reconnect would only make the studio jump around. */
  if (!volatile && outbox.length < 900) outbox.push(message);
}

function flushOutbox() {
  while (conn?.open && outbox.length) {
    const message = outbox.shift();
    try { conn.send(message); } catch { break; }
  }
}

function onMessage(message) {
  if (!message || typeof message !== "object") return;
  if (message.t === "welcome") {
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
    const area = drawArea();
    send({ t: "hello", v: 1, aspect: area.width / area.height, theme: state.theme }, { immediate: true });
  });
  next.on("data", onMessage);
  next.on("close", () => {
    if (conn === next) conn = null;
    setConnection("connecting", "Disconnected — looking for the studio…");
    scheduleRetry();
  });
  next.on("error", () => {
    if (conn === next) conn = null;
    setConnection("connecting", "Disconnected — looking for the studio…");
    scheduleRetry();
  });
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
  try { conn?.close(); } catch {}
  try { peer?.destroy(); } catch {}
  conn = null;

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
  if (lastCursorPoint && state.connected && !state.paused) queueCursor(lastCursorPoint);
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
function isPalm(event) {
  if (event.pointerType !== "touch") return false;
  const width = Number(event.width) || 0;
  const height = Number(event.height) || 0;
  return Math.max(width, height) >= 34;
}

function acceptsPointer(event) {
  if (event.pointerType === "pen" || event.pointerType === "mouse") return true;
  if (event.pointerType !== "touch") return false;
  if (state.penOnly === "on") return false;
  if (isPalm(event)) return false;
  /* A second finger means a gesture (usually a pinch), not another stroke. */
  for (const id of touchIds) {
    if (id !== event.pointerId) return false;
  }
  return true;
}

/* --- cursor on the studio -----------------------------------

   The pad shows only ink under the pen, which is hidden by the hand. The
   studio draws this little ring instead, so it is obvious where the next
   mark will land. Cursor updates are deliberately lossy: they never enter
   the offline outbox. */

function flushCursor() {
  cursorTimer = 0;
  const point = cursorPending;
  cursorPending = null;
  if (!point || !state.connected || state.paused) return;
  cursorLastSent = performance.now();
  send({
    t: "cursor",
    x: point[0],
    y: point[1],
    tool: state.tool,
    stroke: state.color,
    width: state.width,
    visible: true,
  }, { volatile: true });
}

function queueCursor(point) {
  if (!state.connected || state.paused || !point) return;
  clearTimeout(cursorHideTimer);
  cursorHideTimer = 0;
  lastCursorPoint = point;
  cursorPending = point;
  if (cursorTimer) return;
  cursorTimer = setTimeout(flushCursor, Math.max(0, 16 - (performance.now() - cursorLastSent)));
}

function hideCursor() {
  const hadCursor = !!lastCursorPoint || !!cursorPending;
  clearTimeout(cursorHideTimer);
  cursorHideTimer = 0;
  clearTimeout(cursorTimer);
  cursorTimer = 0;
  cursorPending = null;
  lastCursorPoint = null;
  if (hadCursor && state.connected && !state.paused) {
    send({ t: "cursor", visible: false }, { volatile: true });
  }
}

function scheduleCursorHide(delay = 1700) {
  clearTimeout(cursorHideTimer);
  cursorHideTimer = setTimeout(hideCursor, delay);
}

function resetCursor() {
  clearTimeout(cursorHideTimer);
  cursorHideTimer = 0;
  clearTimeout(cursorTimer);
  cursorTimer = 0;
  cursorPending = null;
  lastCursorPoint = null;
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

/* Coalesce move samples into one message per animation frame, then flush
   immediately before the matching end message so no ink is lost. */
function queueMove(id, points) {
  if (!id || !points?.length) return;
  if (!pendingMove || pendingMove.id !== id) pendingMove = { id, pts: [] };
  for (const point of points) pendingMove.pts.push(point);
  if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
}

function flushMove() {
  if (moveRaf) {
    cancelAnimationFrame(moveRaf);
    moveRaf = 0;
  }
  const pending = pendingMove;
  pendingMove = null;
  if (pending?.pts.length) send({ t: "move", id: pending.id, pts: pending.pts });
}

function cancelMove() {
  if (moveRaf) {
    cancelAnimationFrame(moveRaf);
    moveRaf = 0;
  }
  pendingMove = null;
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
  if (pointerId !== null) return;
  if (!acceptsPointer(event)) return;
  if (state.paused) return;
  if (!textSheet.hidden) return;

  const point = norm(event, drawArea());
  pointerId = event.pointerId;
  /* Touch pointers are left uncaptured so a second finger can start a pinch
     and the browser can take the gesture over from a finger stroke. */
  if (event.pointerType !== "touch") {
    try { canvas.setPointerCapture(event.pointerId); } catch {}
  }
  if (CURSOR_TOOLS.has(state.tool)) queueCursor(point);
  else hideCursor();
  toolHint.classList.add("is-hidden");
  closePalette();

  const id = ++seq;
  activeGesture = { id, tool: state.tool };

  if (state.tool === "text") {
    state.textPoint = point;
    openTextSheet();
    endPointer();
    scheduleCursorHide(2500);
    return;
  }

  if (state.tool === "laser") {
    laser.pressed = true;
    addLaserPoint(point[0], point[1]);
    send({ t: "begin", id, tool: "laser", x: point[0], y: point[1] });
    return;
  }

  if (state.tool === "eraser") {
    eraseLocally(point[0], point[1]);
    send({ t: "begin", id, tool: "eraser", x: point[0], y: point[1] });
    return;
  }

  if (state.tool === "select" || state.tool === "hand") {
    send({ t: "begin", id, tool: state.tool, x: point[0], y: point[1] });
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
  };
  strokes.push(current);
  undone.length = 0;
  send({ t: "begin", id, tool: current.tool, x: point[0], y: point[1], style: stylePayload() });
  scheduleRender();
}

function moveGesture(event) {
  if (pointerId !== event.pointerId || !activeGesture) return;
  const events = typeof event.getCoalescedEvents === "function"
    ? event.getCoalescedEvents()
    : [];
  const batch = events.length ? events : [event];
  const area = drawArea();
  const points = batch.map((item) => norm(item, area));
  const last = points[points.length - 1];
  if (!last) return;
  const flat = points.flat();
  const tool = activeGesture.tool;
  if (CURSOR_TOOLS.has(tool)) queueCursor(last);

  if (tool === "laser") {
    for (const point of points) addLaserPoint(point[0], point[1]);
    queueMove(activeGesture.id, flat);
    return;
  }

  if (tool === "eraser") {
    for (const point of points) eraseLocally(point[0], point[1]);
    queueMove(activeGesture.id, flat);
    return;
  }

  if (tool === "select" || tool === "hand") {
    /* The studio only uses the newest position for these gestures. */
    queueMove(activeGesture.id, last);
    return;
  }

  if (!current) return;

  if (FREEHAND_TOOLS.has(current.tool)) {
    for (const point of points) current.points.push(point);
    queueMove(current.id, flat);
  } else if (LINEAR_TOOLS.has(current.tool) || SHAPE_TOOLS.has(current.tool)) {
    current.end = last;
    queueMove(current.id, last);
  }
  scheduleRender();
}

function endGesture(event) {
  if (pointerId !== event.pointerId) return;
  const area = drawArea();
  const finalPoint = event.type !== "pointercancel" ? norm(event, area) : null;
  if (finalPoint) queueCursor(finalPoint);
  const tool = activeGesture?.tool || state.tool;
  const id = activeGesture?.id ?? seq;

  if (tool === "laser") {
    laser.pressed = false;
    laser.active = laser.points.length > 0;
    if (finalPoint) queueMove(id, finalPoint);
    flushMove();
    send({ t: "end", id });
    endPointer();
    renderLaser();
    return;
  }

  if (tool === "eraser" || tool === "select" || tool === "hand") {
    if (finalPoint) queueMove(id, finalPoint);
    flushMove();
    send({ t: "end", id });
    endPointer();
    return;
  }

  if (current) {
    if (finalPoint) {
      if (FREEHAND_TOOLS.has(current.tool)) {
        current.points.push(finalPoint);
      } else if (LINEAR_TOOLS.has(current.tool) || SHAPE_TOOLS.has(current.tool)) {
        current.end = finalPoint;
      }
      queueMove(current.id, finalPoint);
    }
    flushMove();
    send({ t: "end", id: current.id });
    /* Base already holds the finished strokes, so appending this one is
       cheaper than rebuilding every mark at the end of each stroke. */
    if (baseValid) drawStroke(inkCtx, current, area);
    current = null;
    scheduleRender();
  } else {
    flushMove();
  }
  endPointer();
}

function endPointer() {
  const id = pointerId;
  pointerId = null;
  activeGesture = null;
  try {
    if (id !== null && canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
  } catch {}
  updateUndoUI();
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "touch") {
    touchIds.add(event.pointerId);
    if (!state.paused && (state.penOnly === "on" || isPalm(event))) noteFingerRejected();
  }
  beginGesture(event);
});
canvas.addEventListener("pointermove", (event) => {
  if (pointerId === null) {
    /* Apple Pencil hover (and a mouse while testing) paints the cursor on
       the studio before the tip touches down. */
    if (!state.paused && textSheet.hidden
      && event.buttons === 0
      && (event.pointerType === "pen" || event.pointerType === "mouse")) {
      const area = drawArea();
      const point = layoutPoint(event);
      if (insidePoint(point, area)) {
        queueCursor(normPoint(point, area));
        scheduleCursorHide(2200);
      } else if (lastCursorPoint) {
        hideCursor();
      }
    }
    return;
  }
  moveGesture(event);
});
canvas.addEventListener("pointerup", (event) => {
  const active = pointerId === event.pointerId;
  endGesture(event);
  if (event.pointerType === "touch") touchIds.delete(event.pointerId);
  if (!active) return;
  if (event.pointerType === "touch") hideCursor();
  else scheduleCursorHide();
});
canvas.addEventListener("pointercancel", (event) => {
  const active = pointerId === event.pointerId;
  endGesture(event);
  if (event.pointerType === "touch") touchIds.delete(event.pointerId);
  if (active) hideCursor();
});
canvas.addEventListener("pointerleave", () => {
  if (pointerId === null) hideCursor();
});
/* --- undo / redo / clear ------------------------------------ */

function finishCurrent() {
  if (!current) return;
  current = null;
  baseValid = false;
  scheduleRender();
}

undoBtn.addEventListener("click", () => {
  finishCurrent();
  cancelMove();
  if (strokes.length) {
    undone.push(strokes.pop());
    baseValid = false;
    scheduleRender();
  }
  send({ t: "undo" });
  updateUndoUI();
});

redoBtn.addEventListener("click", () => {
  finishCurrent();
  cancelMove();
  if (undone.length) {
    strokes.push(undone.pop());
    baseValid = false;
    scheduleRender();
  }
  send({ t: "redo" });
  updateUndoUI();
});

$("padClear").addEventListener("click", () => {
  if (!window.confirm("Clear the studio canvas and this pad?")) return;
  cancelMove();
  strokes.length = 0;
  undone.length = 0;
  laser.points = [];
  laser.active = false;
  current = null;
  baseValid = false;
  scheduleRender();
  renderLaser();
  send({ t: "clear" });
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
  baseValid = false;
  scheduleRender();
  send({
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
if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);

/* Fingers are reserved for gestures. Pinch-zoom is allowed so the pad can
   be resized without leaving ink behind; the canvas itself only accepts a
   stylus unless Pen only is switched off. */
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
