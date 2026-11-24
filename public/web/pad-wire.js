/* ============================================================
   Tablet pad link — wire protocol shared by both ends.

   Two data channels carry a stroke:

   - "reliable" is the PeerJS connection. Ordered and complete, but one
     lost Wi-Fi packet holds back everything queued behind it.
   - "fast" is unordered and never retransmits. A lost packet costs
     nothing, because each one repeats the last few points.

   The studio draws whichever copy of a point arrives first. Points are
   numbered per stroke, so duplicates are dropped and a gap is filled by
   the next fast packet or by the reliable copy.
   ============================================================ */

/* Both ends open the channel with the same id, so no negotiation round
   trip is needed. */
const FAST_CHANNEL = { negotiated: true, id: 33, ordered: false, maxRetransmits: 0 };
/* Roughly 60–130 ms of pen movement: enough to ride out several lost
   packets in a row. */
export const REDUNDANT_POINTS = 16;
/* Keeps a fast message inside one network packet. */
export const MAX_FAST_POINTS = 48;
/* A backed-up fast channel only holds stale points; skip it instead. */
const FAST_BACKLOG = 16 * 1024;

export function openFastChannel(conn, onMessage) {
  let channel = null;
  try {
    channel = conn?.peerConnection?.createDataChannel("fast", FAST_CHANNEL) || null;
  } catch {}
  if (channel) {
    channel.onmessage = (event) => {
      if (typeof event.data !== "string") return;
      let message = null;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message && typeof message === "object") onMessage(message);
    };
    channel.onerror = () => {};
  }
  return {
    get open() { return channel?.readyState === "open"; },
    send(message) {
      if (channel?.readyState !== "open" || channel.bufferedAmount > FAST_BACKLOG) return false;
      try {
        channel.send(JSON.stringify(message));
        return true;
      } catch {
        return false;
      }
    },
    close() {
      try { channel?.close(); } catch {}
      channel = null;
    },
  };
}

/* Tools whose every sample matters. The others only use the newest point. */
export const INDEXED_TOOLS = new Set(["pen", "highlight", "eraser", "laser"]);

/* Puts the two channels back together into one clean gesture.

   `sink` receives begin(message), move({ id, pts }), end({ id }) and
   command(message). Messages:

     begin  { id, prev, tool, x, y, style, e }
     move   { id, i, pts }     i = index of the first point in this message
     aim    { id, q, pts }     newest-only tools; q increases
     end    { id, n }          n = number of points in the whole gesture
     other  { e, ... }         undo, redo, clear, text, cancel

   `prev` is the gesture before this one, so a fast begin cannot skip over
   a stroke whose own begin is still on its way.

   `e` counts commands. A fast begin that overtook an undo must wait for
   it, otherwise the undo would remove the new stroke instead of the old
   one. */
export function createGestureReceiver(sink) {
  let active = null;
  let newest = null;
  let epoch = 0;

  function setEpoch(value) {
    if (Number.isFinite(value)) epoch = value;
  }

  function finish() {
    const id = active.id;
    active = null;
    sink.end({ id });
  }

  function begin(message, fast) {
    const id = Number(message.id);
    if (!Number.isFinite(id)) return;
    if (!fast) setEpoch(message.e);
    if (newest !== null && id <= newest) return;
    if (fast && (active || message.e !== epoch || message.prev !== newest)) return;
    if (active) finish();
    newest = id;
    active = { id, count: 0, aim: -1 };
    sink.begin(message);
  }

  function move(message) {
    if (!active || Number(message.id) !== active.id || !Array.isArray(message.pts)) return;
    /* A pad page cached from before points were numbered sends none. */
    const first = message.i === undefined ? active.count : Number(message.i);
    if (!Number.isInteger(first) || first < 0 || first > active.count) return;
    const fresh = message.pts.slice((active.count - first) * 2);
    const usable = fresh.length - (fresh.length % 2);
    if (!usable) return;
    active.count += usable / 2;
    sink.move({ id: active.id, pts: usable === fresh.length ? fresh : fresh.slice(0, usable) });
  }

  function aim(message) {
    if (!active || Number(message.id) !== active.id || !Array.isArray(message.pts)) return;
    const q = Number(message.q);
    if (!(q > active.aim)) return;
    active.aim = q;
    sink.move({ id: active.id, pts: message.pts });
  }

  function end(message, fast) {
    if (!active || Number(message.id) !== active.id) return;
    /* The reliable end is always preceded by every point; a fast one only
       counts when nothing is missing. */
    if (fast && Number(message.n) !== active.count) return;
    finish();
  }

  return {
    receive(message, { fast = false } = {}) {
      switch (message?.t) {
        case "begin": begin(message, fast); break;
        case "move": move(message); break;
        case "aim": aim(message); break;
        case "end": end(message, fast); break;
        default:
          if (fast) return;
          setEpoch(message?.e);
          if (message?.t === "cancel" && active && Number(message.id) === active.id) active = null;
          sink.command(message);
      }
    },
    reset() {
      active = null;
      newest = null;
      epoch = 0;
    },
  };
}

/* The tablet's half: numbers the points, repeats recent ones on the fast
   channel and batches a complete copy for the reliable channel. */
export function createGestureSender({ reliable, fast, fastOpen, batchMs = 45 }) {
  let gesture = null;
  let previous = null;
  let epoch = 0;
  let timer = 0;

  function flushReliable() {
    clearTimeout(timer);
    timer = 0;
    const g = gesture;
    if (!g) return;
    if (!g.indexed) {
      if (g.last && g.sent !== g.q) {
        g.sent = g.q;
        reliable({ t: "aim", id: g.id, q: g.q, pts: g.last });
      }
      return;
    }
    const from = g.sent;
    const total = g.pts.length / 2;
    if (from >= total) return;
    g.sent = total;
    reliable({ t: "move", id: g.id, i: from, pts: g.pts.slice(from * 2) });
  }

  return {
    begin(message) {
      if (gesture) this.end();
      gesture = {
        id: message.id,
        indexed: INDEXED_TOOLS.has(message.tool),
        pts: [],
        sent: 0,
        fastSent: 0,
        q: 0,
        last: null,
      };
      const full = { ...message, t: "begin", prev: previous, e: epoch };
      previous = message.id;
      fast(full);
      reliable(full);
    },
    points(flat) {
      const g = gesture;
      if (!g || !flat.length) return;
      if (!g.indexed) {
        const last = flat.slice(-2);
        if (g.last && g.last[0] === last[0] && g.last[1] === last[1]) return;
        g.last = last;
        g.q += 1;
        if (!fast({ t: "aim", id: g.id, q: g.q, pts: last })) flushReliable();
        else if (!timer) timer = setTimeout(flushReliable, batchMs);
        return;
      }
      for (const value of flat) g.pts.push(value);
      const total = g.pts.length / 2;
      if (!fastOpen()) {
        flushReliable();
        return;
      }
      const from = Math.max(0, total - MAX_FAST_POINTS, g.fastSent - REDUNDANT_POINTS);
      fast({ t: "move", id: g.id, i: from, pts: g.pts.slice(from * 2) });
      g.fastSent = total;
      if (!timer) timer = setTimeout(flushReliable, batchMs);
    },
    end() {
      const g = gesture;
      if (!g) return;
      flushReliable();
      const message = { t: "end", id: g.id, n: g.indexed ? g.pts.length / 2 : -1 };
      gesture = null;
      if (g.indexed) fast(message);
      reliable(message);
    },
    /* Drop the gesture everywhere: it turned out to be a palm. */
    cancel() {
      const g = gesture;
      if (!g) return;
      clearTimeout(timer);
      timer = 0;
      gesture = null;
      this.command({ t: "cancel", id: g.id });
    },
    command(message) {
      if (gesture) this.end();
      epoch += 1;
      reliable({ ...message, e: epoch });
    },
    get epoch() { return epoch; },
  };
}
