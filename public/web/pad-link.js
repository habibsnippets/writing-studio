/* ============================================================
   Tablet pad link — screen side.

   Pairs a tablet with the drawing canvas over a direct WebRTC
   connection. The tablet opens /pad, scans the QR code in the
   "Connect your tablet" dialog, and sends gestures normalised to
   the visible canvas. The canvas turns them into ordinary scene
   elements, so ink from the pad is saved, undoable and exported
   like anything drawn with a mouse.

   Only the pairing handshake passes through the public PeerJS
   broker; strokes travel device to device and are never stored
   on a server.
   ============================================================ */

import { currentTheme } from "../theme-colors.js";
import { createGestureReceiver, openFastChannel } from "./pad-wire.js?v=20261124i";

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
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const STATUS = {
  prep: "Preparing the connection…",
  waiting: "Waiting for your tablet…",
  connected: "Tablet connected",
  reconnecting: "Tablet disconnected — reopen the pad to reconnect",
  error: "Could not start the connection",
  closed: "Connection closed",
};

let peerLoader = null;
let qrLoader = null;

function loadScript(url, check) {
  return new Promise((resolve, reject) => {
    const found = check();
    if (found) {
      resolve(found);
      return;
    }
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () => {
      const value = check();
      if (value) resolve(value);
      else reject(new Error("The pad library did not load"));
    };
    script.onerror = () => reject(new Error("The pad library could not be downloaded"));
    document.head.appendChild(script);
  });
}

function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  peerLoader ||= loadScript(
    new URL("../vendor/padlink/peerjs.min.js", import.meta.url).href,
    () => window.Peer || null,
  );
  return peerLoader;
}

function loadQr() {
  if (typeof window.qrcode === "function") return Promise.resolve(window.qrcode);
  qrLoader ||= loadScript(
    new URL("../vendor/padlink/qrcode.js", import.meta.url).href,
    () => (typeof window.qrcode === "function" ? window.qrcode : null),
  );
  return qrLoader;
}

function newCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  return code;
}

const SVG_CLOSE = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const SVG_TABLET = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="3.4"/><path d="M8.4 11.4v4.2M15.6 8.4v7.2M11.2 12.8v2.8M13.8 10.2v5.4"/></svg>';

export function initPadLink({ canvasApi, surface, notify, remotePadUrl = "" } = {}) {
  if (!canvasApi?.pad || !surface || surface.dataset.padLink === "on") return;
  surface.dataset.padLink = "on";

  const toolbar = surface.querySelector(".draw-toolbar");
  if (!toolbar) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "draw-pad-link";
  button.id = "drawPadLink";
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-controls", "padLinkModal");
  button.title = "Connect your tablet — use it as a writing pad";
  button.innerHTML = `${SVG_TABLET}<span class="draw-pad-link-label">Connect your tablet</span><span class="draw-pad-link-dot" aria-hidden="true"></span>`;
  toolbar.prepend(button);

  const modal = document.createElement("div");
  modal.className = "pad-link-modal";
  modal.id = "padLinkModal";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="pad-link-backdrop" data-pad-close></div>
    <div class="pad-link-card" role="dialog" aria-modal="true" aria-labelledby="padLinkTitle">
      <button class="pad-link-close" type="button" data-pad-close aria-label="Close">${SVG_CLOSE}</button>
      <div class="pad-link-eyebrow"><span class="pad-link-badge">${SVG_TABLET} Pad Link</span></div>
      <h2 id="padLinkTitle">Turn your tablet into a writing pad</h2>
      <p class="pad-link-lede">Scan the code with your tablet's camera, then draw with any tool — strokes appear here with the same colour and width. Use a stylus: finger and palm touches are ignored. Hover the tip above the glass and a mark here shows where it will land.</p>

      <div class="pad-link-grid">
        <div class="pad-link-qr-side">
          <div class="pad-link-qr" id="padLinkQr" aria-label="Pairing QR code"><span class="pad-link-spinner" aria-hidden="true"></span></div>
          <span class="pad-link-qr-caption">Point your camera here</span>
        </div>
        <div class="pad-link-pair-side">
          <span class="pad-link-label">or enter this code</span>
          <div class="pad-link-code" id="padLinkCode">······</div>
          <span class="pad-link-url" id="padLinkUrl">/pad</span>
          <div class="pad-link-status" id="padLinkStatus" data-state="prep" role="status" aria-live="polite">
            <span class="pad-link-status-dot" aria-hidden="true"></span>
            <span id="padLinkStatusText">${STATUS.prep}</span>
          </div>
          <div class="pad-link-actions">
            <button class="btn" type="button" id="padLinkCopy">Copy link</button>
            <a class="btn" id="padLinkOpen" target="_blank" rel="noopener">Open pad</a>
          </div>
        </div>
      </div>

      <ol class="pad-link-steps">
        <li><span>1</span><b>Scan</b> the code with your tablet or phone.</li>
        <li><span>2</span><b>Draw</b> on the pad with any tool in the dock.</li>
        <li><span>3</span><b>Watch</b> the studio canvas and cursor follow your pen.</li>
      </ol>

      <p class="pad-link-local-note" id="padLinkLocalNote" hidden>
        This studio is open on localhost, so the tablet cannot reach this address.
        Open the online studio on your tablet-reachable address, then scan again.
      </p>

      <div class="pad-link-foot">
        <span>Direct device-to-device · nothing stored on a server</span>
        <div class="pad-link-foot-actions">
          <button class="linkish" type="button" id="padLinkNew">New code</button>
          <button class="linkish" type="button" id="padLinkDisconnect" hidden>Disconnect</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const ui = {
    qr: modal.querySelector("#padLinkQr"),
    code: modal.querySelector("#padLinkCode"),
    url: modal.querySelector("#padLinkUrl"),
    status: modal.querySelector("#padLinkStatus"),
    statusText: modal.querySelector("#padLinkStatusText"),
    copy: modal.querySelector("#padLinkCopy"),
    open: modal.querySelector("#padLinkOpen"),
    newCode: modal.querySelector("#padLinkNew"),
    disconnect: modal.querySelector("#padLinkDisconnect"),
    localNote: modal.querySelector("#padLinkLocalNote"),
  };

  const session = {
    peer: null,
    conn: null,
    fast: null,
    code: "",
    status: "prep",
    ready: false,
    attempts: 0,
    disposed: false,
  };

  const localPreview = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(location.hostname);
  /* The desktop app is served from loopback, which a tablet cannot open.
     Use the hosted pad page for pairing there; strokes still come straight
     back to this app over WebRTC. */
  const remotePad = String(remotePadUrl || "").replace(/\/+$/, "");

  function padHref() {
    const base = localPreview && remotePad ? remotePad : `${location.origin}/pad`;
    return `${base}?theme=${encodeURIComponent(currentTheme())}#${session.code}`;
  }

  if (localPreview) {
    ui.localNote.hidden = false;
    ui.localNote.textContent = remotePad
      ? "This desktop studio is on localhost, so the QR opens the online pad page instead. The tablet still connects directly to this studio — keep the app open. Both devices need an internet connection for pairing."
      : "This studio is open on localhost, so the tablet cannot reach this address. Open the online studio on your tablet-reachable address, then scan again.";
  }

  function setStatus(kind, text = STATUS[kind]) {
    session.status = kind;
    ui.status.dataset.state = kind;
    ui.statusText.textContent = text;
    const connected = kind === "connected";
    button.classList.toggle("is-connected", connected);
    button.classList.toggle("is-waiting", kind === "waiting" || kind === "prep");
    button.querySelector(".draw-pad-link-label").textContent = connected
      ? "Tablet connected"
      : "Connect your tablet";
    ui.disconnect.hidden = !connected;
    ui.qr.classList.toggle("is-connected", connected);
  }

  function send(message) {
    if (!session.conn || !session.conn.open) return false;
    try {
      session.conn.send(message);
      return true;
    } catch {
      return false;
    }
  }

  function sendWelcome() {
    const welcome = canvasApi.pad.welcome();
    send({ t: "welcome", ...welcome, paused: !canvasApi.pad.isOpen() });
  }

  async function drawQr(url) {
    try {
      const qrcode = await loadQr();
      if (session.disposed || padHref() !== url) return;
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      ui.qr.innerHTML = qr.createSvgTag({
        cellSize: 5,
        margin: 0,
        scalable: true,
        alt: "Scan to open the writing pad",
      });
    } catch {
      if (!session.disposed && padHref() === url) {
        ui.qr.textContent = "QR unavailable — enter the code instead";
      }
    }
  }

  function updatePairingDetails() {
    const url = padHref();
    ui.code.textContent = session.code;
    ui.url.textContent = localPreview && remotePad
      ? remotePad.replace(/^https?:\/\//i, "")
      : `${location.host}/pad`;
    ui.open.href = url;
    drawQr(url);
  }

  const gestures = createGestureReceiver({
    begin: (message) => canvasApi.pad.begin(message),
    move: (message) => canvasApi.pad.move(message),
    end: (message) => canvasApi.pad.end(message),
    command(message) {
      switch (message?.t) {
        case "text": canvasApi.pad.text(message); break;
        case "undo": canvasApi.pad.undo(); break;
        case "redo": canvasApi.pad.redo(); break;
        case "cancel": canvasApi.pad.cancel(message); break;
        default: break;
      }
    },
  });

  /* Cursor positions are numbered: on the fast channel an old one can
     arrive after a newer one, which would make the mark jump backwards. */
  let cursorSeq = -1;

  function onMessage(message, { fast = false } = {}) {
    if (!message || typeof message !== "object") return;
    switch (message.t) {
      case "hello":
        if (fast) return;
        canvasApi.pad.setAspect(message.aspect);
        sendWelcome();
        setStatus("connected");
        break;
      case "cursor":
        if (Number.isFinite(message.q)) {
          if (message.q <= cursorSeq) return;
          cursorSeq = message.q;
        }
        canvasApi.pad.cursor(message);
        break;
      case "ping":
        if (!(fast && session.fast?.send({ t: "pong", at: message.at }))) {
          send({ t: "pong", at: message.at });
        }
        break;
      default:
        gestures.receive(message, { fast });
        break;
    }
  }

  function dropLink() {
    session.fast?.close();
    session.fast = null;
    session.conn = null;
    gestures.reset();
    cursorSeq = -1;
    canvasApi.pad.finish({ commit: true });
    canvasApi.pad.setAspect(null);
    canvasApi.pad.clearCursor();
  }

  function acceptConnection(conn) {
    if (session.conn && session.conn !== conn) {
      const previous = session.conn;
      dropLink();
      try { previous.close(); } catch {}
    }
    session.conn = conn;
    session.attempts = 0;

    conn.on("open", () => {
      if (session.conn !== conn) return;
      session.fast?.close();
      session.fast = openFastChannel(conn, (message) => {
        if (session.conn === conn) onMessage(message, { fast: true });
      });
      setStatus("connected");
      sendWelcome();
      send({ t: "pause", paused: !canvasApi.pad.isOpen() });
    });
    conn.on("data", (message) => {
      if (session.conn === conn) onMessage(message);
    });
    const lost = () => {
      if (session.conn !== conn) return;
      dropLink();
      setStatus("reconnecting");
    };
    conn.on("close", lost);
    conn.on("error", lost);
  }

  function startPeer() {
    session.code = newCode();
    ui.code.textContent = session.code;
    setStatus("prep");
    updatePairingDetails();

    loadPeer()
      .then((Peer) => {
        if (session.disposed) return;
        try { session.peer?.destroy(); } catch {}
        const peer = new Peer(PEER_PREFIX + session.code, PEER_OPTIONS);
        session.peer = peer;

        peer.on("open", () => {
          if (session.peer !== peer) return;
          session.ready = true;
          setStatus("waiting");
        });
        peer.on("connection", acceptConnection);
        peer.on("disconnected", () => {
          if (session.peer !== peer) return;
          try { peer.reconnect(); } catch {}
        });
        peer.on("error", (error) => {
          if (session.peer !== peer) return;
          if (error?.type === "unavailable-id" && session.attempts < 3) {
            session.attempts += 1;
            try { peer.destroy(); } catch {}
            startPeer();
            return;
          }
          session.ready = false;
          setStatus("error", error?.type === "network"
            ? "The pairing service is unreachable — check your connection and try again"
            : `Could not start the connection (${error?.type || "unknown"})`);
        });
      })
      .catch(() => setStatus("error", "The pairing library could not load — check your connection"));
  }

  function ensureSession() {
    if (session.peer && !session.peer.destroyed) return;
    startPeer();
  }

  function stopSession(message = STATUS.closed) {
    const conn = session.conn;
    dropLink();
    try { conn?.close(); } catch {}
    try { session.peer?.destroy(); } catch {}
    session.peer = null;
    session.ready = false;
    session.attempts = 0;
    setStatus("closed", message);
  }

  function resetSession() {
    stopSession();
    startPeer();
  }

  function openModal() {
    modal.hidden = false;
    document.body.classList.add("pad-link-open");
    ensureSession();
    setStatus(session.conn?.open ? "connected" : session.ready ? "waiting" : session.status);
    requestAnimationFrame(() => modal.querySelector(".pad-link-close")?.focus({ preventScroll: true }));
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("pad-link-open");
    button.focus({ preventScroll: true });
  }

  button.addEventListener("click", openModal);
  modal.addEventListener("click", (event) => {
    if (event.target.closest("[data-pad-close]")) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  ui.copy.addEventListener("click", async () => {
    const url = padHref();
    try {
      await navigator.clipboard.writeText(url);
      notify?.("Pad link copied");
    } catch {
      notify?.("Copy the link from the address bar");
    }
  });

  ui.newCode.addEventListener("click", () => resetSession());
  ui.disconnect.addEventListener("click", () => {
    stopSession();
    notify?.("Tablet disconnected");
  });

  window.addEventListener("themechange", () => {
    send({ t: "theme", theme: currentTheme() });
  });

  /* The pad should know when the studio is not showing the canvas (Write
     mode). Otherwise ink drawn then would vanish without explanation. */
  let paused = null;
  const pauseTimer = setInterval(() => {
    if (!session.conn?.open) return;
    const next = !canvasApi.pad.isOpen();
    if (next !== paused) {
      paused = next;
      if (next) canvasApi.pad.clearCursor();
      send({ t: "pause", paused: next });
    }
  }, 1200);

  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    session.disposed = true;
    clearInterval(pauseTimer);
    try { session.conn?.close(); } catch {}
    try { session.peer?.destroy(); } catch {}
  });
}
