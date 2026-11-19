/* ============================================================
   PDF link proxy for the online studio.

   The browser cannot fetch arxiv.org / openreview.net PDFs by
   itself (those hosts send no CORS header), so "import by link"
   asks this function to fetch the file server-side and hand it
   back same-origin. Mirrors the /api/proxy-pdf route in the
   local server.mjs, within the platform's response budget.
   ============================================================ */

/* A serverless response is capped near 4.5 MB, so larger papers are sent in
   chunks the browser stitches back together (see importPdfFromUrl). */
const CHUNK_BYTES = 3 * 1024 * 1024;
const MAX_PDF_BYTES = 60 * 1024 * 1024;
const TIMEOUT_MS = 45 * 1000;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) " +
  "Chrome/124.0.0.0 Safari/537.36 WritingStudio/1.0";

/* A public proxy must not be talked into fetching the platform's own network. */
function isPrivateHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "0.0.0.0" || host === "::1" || host === "::") return true;
  if (/^(?:0\.|10\.|127\.|169\.254\.|192\.168\.)/.test(host)) return true;
  if (/^172\.(?:1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^(?:fc|fd|fe80)/i.test(host)) return true;
  return false;
}

function normalizeTarget(raw) {
  let target = String(raw || "").trim();
  if (!target) return "";
  if (!/^https?:\/\//i.test(target)) target = "https://" + target;
  return target
    .replace(/arxiv\.org\/abs\/([0-9.]+)(?:v\d+)?(?:\.pdf)?/i, "arxiv.org/pdf/$1.pdf")
    .replace(/arxiv\.org\/pdf\/([0-9.]+)(?:v\d+)?(?!\.pdf)$/i, "arxiv.org/pdf/$1.pdf");
}

function filenameFrom(response, target) {
  const disposition = response.headers.get("content-disposition") || "";
  const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  let name = "";
  if (match) {
    try {
      name = decodeURIComponent(match[1]);
    } catch {
      name = match[1];
    }
  }
  if (!name) {
    try {
      name = new URL(response.url || target).pathname.split("/").filter(Boolean).pop() || "";
    } catch {}
  }
  if (!name) name = "paper.pdf";
  if (!/\.pdf$/i.test(name)) name += ".pdf";
  return name;
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  let target = "";
  try {
    target = normalizeTarget(new URL(req.url, "http://localhost").searchParams.get("url"));
  } catch {
    target = "";
  }
  if (!target) {
    res.status(400).json({ error: "Missing 'url' parameter" });
    return;
  }

  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    res.status(400).json({ error: `Invalid URL: "${target}"` });
    return;
  }
  if (!/^https?:$/.test(parsed.protocol) || isPrivateHost(parsed.hostname)) {
    res.status(400).json({ error: "That link is not allowed" });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const start = Math.max(0, Math.floor(Number(new URL(req.url, "http://localhost").searchParams.get("start")) || 0));
    const headers = { "user-agent": USER_AGENT, accept: "application/pdf,application/octet-stream,*/*" };
    if (start > 0) headers.range = `bytes=${start}-${start + CHUNK_BYTES - 1}`;
    const upstream = await fetch(parsed.href, {
      method: "GET",
      headers,
      redirect: "follow",
      signal: controller.signal,
    });

    if (!upstream.ok) {
      res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: `Could not download PDF from remote server (HTTP ${upstream.status}${upstream.statusText ? `: ${upstream.statusText}` : ""})`,
      });
      return;
    }

    const tooBig = { error: "That PDF is too large to import — download it and drop the file instead" };
    const announced = Number(upstream.headers.get("content-length") || 0);
    let total = 0;
    let buffer;
    if (upstream.status === 206) {
      total = Number((upstream.headers.get("content-range") || "").split("/")[1]) || 0;
      if (total > MAX_PDF_BYTES) {
        res.status(413).json(tooBig);
        return;
      }
      buffer = Buffer.from(await upstream.arrayBuffer());
      if (!total) total = start + buffer.length;
    } else {
      if (announced > MAX_PDF_BYTES) {
        res.status(413).json(tooBig);
        return;
      }
      const whole = Buffer.from(await upstream.arrayBuffer());
      if (whole.length > MAX_PDF_BYTES) {
        res.status(413).json(tooBig);
        return;
      }
      total = whole.length;
      buffer = whole.subarray(start, start + CHUNK_BYTES);
    }

    if (start === 0 && buffer.subarray(0, 5).toString("utf8") !== "%PDF-") {
      const head = buffer.subarray(0, 200).toString("utf8");
      res.status(422).json({
        error: /<!doctype|<html/i.test(head)
          ? "The link returned an HTML webpage instead of a PDF document. Please make sure the link points directly to a PDF paper."
          : "The downloaded file does not appear to be a valid PDF (missing %PDF header).",
      });
      return;
    }

    res.setHeader("x-total-size", String(total));
    res.setHeader("content-type", "application/pdf");
    res.setHeader("content-length", String(buffer.length));
    res.setHeader("x-filename", encodeURIComponent(filenameFrom(upstream, parsed.href)));
    res.setHeader("cache-control", "public, max-age=300");
    res.status(200).send(buffer);
  } catch (err) {
    const aborted = err && err.name === "AbortError";
    res.status(aborted ? 504 : 502).json({
      error: aborted ? "Timed out downloading that PDF" : "Could not download that PDF",
    });
  } finally {
    clearTimeout(timer);
  }
}

export const config = { maxDuration: 60 };
