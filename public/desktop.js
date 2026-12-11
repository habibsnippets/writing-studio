/* ============================================================
   Desktop download page.

   Points every card at the actual installer in the latest
   GitHub release, and marks the build that matches the visitor.
   Both are progressive: without the fetch (offline, rate limit,
   JavaScript off) the links stay on the releases page, which
   always lists the same files.
   ============================================================ */

const RELEASES = "https://github.com/habibsnippets/writing-studio/releases/latest";
const API = "https://api.github.com/repos/habibsnippets/writing-studio/releases/latest";

const cards = [...document.querySelectorAll(".download-card")];
const badge = document.getElementById("releaseBadge");
const chipHint = document.getElementById("chipHint");

/* --- platform detection -------------------------------------- */

function detectPlatform() {
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return "windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "mac";
  if (/Android/i.test(ua)) return "none";
  if (/Linux|X11|CrOS/i.test(ua)) return "linux";
  return "none";
}

/* Which GPU the browser is actually using. Apple Silicon reports
   "Apple M1/M2/…" (or just "Apple GPU" in Safari); Intel Macs report
   the Intel/AMD part. Used only when the client hints are silent. */
function webglRenderer() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return "";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  } catch {
    return "";
  }
}

/* Returns "arm64", "x64", or null when the browser will not say.
   Client hints are exact but Chromium-only; the renderer string covers
   Safari and Firefox well enough to pick a build. */
async function detectMacArch() {
  if (navigator.userAgentData?.getHighEntropyValues) {
    try {
      const { architecture } = await navigator.userAgentData.getHighEntropyValues([
        "architecture",
      ]);
      if (architecture === "arm") return "arm64";
      if (architecture === "x86") return "x64";
    } catch {
      /* Not every Chromium build grants this hint. */
    }
  }

  const renderer = webglRenderer();
  if (/Apple\s*(M\d|GPU)/i.test(renderer)) return "arm64";
  if (/Intel|AMD|Radeon|Iris|NVIDIA|GeForce/i.test(renderer)) return "x64";
  return null;
}

async function markRecommended() {
  const platform = detectPlatform();
  if (platform === "none") return;

  /* Only macOS ships two architectures, and guessing wrong means a
     failed install for the visitor — so ask, and fall back to showing
     both with an explanation. */
  const arch = platform === "mac" ? await detectMacArch() : null;

  const matching = cards.filter(
    (card) =>
      card.dataset.platform === platform && (!arch || card.dataset.arch === arch),
  );
  if (!matching.length) return;

  const unresolvedMac = platform === "mac" && !arch;

  for (const card of matching) {
    card.classList.add("is-recommended");
    const label = card.querySelector(".download-badge");
    if (label) {
      label.hidden = false;
      label.textContent = unresolvedMac
        ? "For macOS"
        : "Recommended for your system";
    }
  }

  if (unresolvedMac && chipHint) chipHint.hidden = false;

  /* Put the matching build in front without reordering the DOM,
     which would break keyboard order on wide screens. */
  const first = matching[0];
  if (first && first.parentElement) first.parentElement.prepend(...matching);
}

/* --- live download links ------------------------------------- */

function findAsset(assets, suffix) {
  return assets.find((asset) => asset.name.endsWith(suffix));
}

async function wireDownloads() {
  let release;
  try {
    const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) return;
    release = await res.json();
  } catch {
    return; /* keep the releases-page links */
  }

  const assets = Array.isArray(release.assets) ? release.assets : [];

  for (const link of document.querySelectorAll("[data-asset]")) {
    const asset = findAsset(assets, link.dataset.asset);
    if (asset) link.href = asset.browser_download_url;
  }

  /* Swap the "<version>" placeholder for the real file name, so
     the page can never disagree with what is actually attached. */
  for (const code of document.querySelectorAll("[data-file]")) {
    const asset = findAsset(assets, code.dataset.file);
    if (asset) code.textContent = asset.name;
  }

  if (badge && release.tag_name) {
    badge.textContent = `Latest · ${release.tag_name.replace(/^v/, "")}`;
    badge.title = "From the latest GitHub release";
  }
}

markRecommended();
wireDownloads();

/* A link that somehow never resolved still lands on the release
   page, which lists the same installers. */
for (const link of document.querySelectorAll("a[data-asset]")) {
  if (!link.href || link.href === "") link.href = RELEASES;
}
