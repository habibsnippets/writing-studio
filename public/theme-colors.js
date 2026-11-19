/* Theme-aware diagram colours.

   A scene keeps the colour that was authored. If the writer switches the
   studio theme, the canvas paints the same colour with its lightness
   inverted instead of rewriting the scene. That makes black ink white on
   a dark canvas, white ink black on a light canvas, and turns pale fills
   into deep ones while keeping the hue the writer chose. */

export function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function normalizeThemeOrigin(value) {
  return value === "dark" ? "dark" : "light";
}

function parseHex(color) {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color || "").trim());
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) hex = hex.split("").map((ch) => ch + ch).join("");
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

function toHex(r, g, b) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hueToRgb(p, q, t) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = l * 255;
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    hueToRgb(p, q, h + 1 / 3) * 255,
    hueToRgb(p, q, h) * 255,
    hueToRgb(p, q, h - 1 / 3) * 255,
  ];
}

export function invertLightness(color) {
  const rgb = parseHex(color);
  if (!rgb) return color;
  const [h, s, l] = rgbToHsl(...rgb);
  return toHex(...hslToRgb(h, s, 1 - l));
}

export function themedColor(color, origin, theme = currentTheme()) {
  if (!color) return color;
  return normalizeThemeOrigin(origin) === normalizeThemeOrigin(theme)
    ? color
    : invertLightness(color);
}

export function themedStroke(item, theme = currentTheme()) {
  return themedColor(item?.stroke, item?.strokeTheme, theme);
}

export function themedFill(item, theme = currentTheme()) {
  return themedColor(item?.fill, item?.fillTheme, theme);
}

/* A shallow copy is enough: every draw routine reads stroke/fill from the
   element it is handed, so the stored scene never has to be modified. */
export function paintForTheme(item, theme = currentTheme()) {
  if (!item || item.type === "image") return item;
  const target = normalizeThemeOrigin(theme);
  const stroke = themedStroke(item, target);
  const fill = themedFill(item, target);
  if (stroke === item.stroke && fill === item.fill) return item;
  /* The copy now carries already-resolved paint, so its origin becomes the
     target theme. Without this, helpers such as richKey would invert it a
     second time. */
  return { ...item, stroke, fill, strokeTheme: target, fillTheme: target };
}
