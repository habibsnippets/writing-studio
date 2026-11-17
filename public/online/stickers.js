/* ============================================================
   Sticker library for the online diagram canvas.

   Every sticker is drawn here as a small vector illustration and
   handed to the canvas as an SVG data URL, so it scales cleanly
   and exports at full resolution without shipping binary assets.

   These are original, hand-drawn glyphs, coloured wordmark badges
   and caricature avatars — not the trademarked logos or photographs
   of the companies and people they represent.
   ============================================================ */

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* Glyphs are drawn inside a 24×24 box with a shared stroke style. */
const GLYPHS = {
  server: '<rect x="4" y="4" width="16" height="6.5" rx="2"/><rect x="4" y="13.5" width="16" height="6.5" rx="2"/><path d="M8 7.2h.01M8 16.8h.01"/>',
  bucket: '<path d="M5 7h14l-1.4 11.4a2 2 0 0 1-2 1.6H8.4a2 2 0 0 1-2-1.6L5 7Z"/><path d="M4 4.5h16"/><path d="M9 11v5M15 11v5"/>',
  database: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  lambda: '<path d="M6 4h3.2l9 16H15L6 4Z"/><path d="m12.4 12.2-4.2 7.8"/>',
  queue: '<rect x="3" y="9" width="5" height="6" rx="1.5"/><rect x="10" y="9" width="5" height="6" rx="1.5"/><rect x="17" y="9" width="4" height="6" rx="1.5"/><path d="M8.5 12h1M15.5 12h1"/>',
  broadcast: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  cdn: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.4 2.3 3.6 5 3.6 8S14.4 17.7 12 20M12 4c-2.4 2.3-3.6 5-3.6 8s1.2 5.7 3.6 8"/>',
  dns: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.4 2.3 3.6 5 3.6 8s-1.2 5.7-3.6 8M12 4c-2.4 2.3-3.6 5-3.6 8s1.2 5.7 3.6 8"/>',
  kubernetes: '<path d="m12 3 7.8 4.5v9L12 21l-7.8-4.5v-9L12 3Z"/><path d="M12 8v8M8.5 10l7 4M15.5 10l-7 4"/>',
  container: '<path d="m4 8 8-4 8 4-8 4-8-4Z"/><path d="m4 8v8l8 4 8-4V8"/><path d="M12 12v8"/>',
  shield: '<path d="M12 3.5 19 6v6c0 4.2-2.9 7.3-7 8.5-4.1-1.2-7-4.3-7-8.5V6l7-2.5Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  subnet: '<rect x="3" y="3" width="7" height="7" rx="1.8"/><rect x="14" y="14" width="7" height="7" rx="1.8"/><path d="M10 6.5h3.5a3 3 0 0 1 3 3V14"/>',
  gateway: '<rect x="2.5" y="9" width="7" height="6" rx="1.6"/><path d="M9.5 12H14"/><path d="m14 9 5 3-5 3V9Z"/>',
  stream: '<path d="M3 7c3-3 5 3 8 0s5 3 10 0M3 12c3-3 5 3 8 0s5 3 10 0M3 17c3-3 5 3 8 0s5 3 10 0"/>',
  warehouse: '<path d="M3 20V9l9-4 9 4v11"/><path d="M7 20v-6h10v6M3 20h18"/>',
  cache: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9.5 9.5h5v5h-5z"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 14 4-4"/><circle cx="12" cy="18" r="1.4"/>',
  split: '<path d="M3 12h5"/><path d="M8 12 17 6M8 12l9 6"/><rect x="17" y="3.5" width="4" height="5" rx="1"/><rect x="17" y="15.5" width="4" height="5" rx="1"/>',
  brain: '<path d="M9.5 4.5A3 3 0 0 0 6.5 8a3 3 0 0 0-1 5.6A3 3 0 0 0 8 19a3 3 0 0 0 4-.6V5.5a2.5 2.5 0 0 0-2.5-1Z"/><path d="M14.5 4.5A3 3 0 0 1 17.5 8a3 3 0 0 1 1 5.6A3 3 0 0 1 16 19a3 3 0 0 1-4-.6"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>',
  scale: '<path d="M12 3v18M5 21h14"/><path d="M6 7h12"/><path d="M6 7 3 14h6L6 7ZM18 7l-3 7h6l-3-7Z"/>',
  key: '<circle cx="8.5" cy="8.5" r="3.5"/><path d="m11 11 8 8M16 16l2-2M18.5 18.5l2-2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/>',
  table: '<rect x="3" y="4.5" width="18" height="15" rx="1.8"/><path d="M3 9.5h18M3 14.5h18M9 4.5v15M15 4.5v15"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.8 5.2 3.8 8.5S14.5 18.1 12 20.5M12 3.5c-2.5 2.4-3.8 5.2-3.8 8.5S9.5 18.1 12 20.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.4 2"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/><path d="M12 14v2.5"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9.5a4.25 4.25 0 0 1 .4 8.5H7Z"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  network: '<circle cx="12" cy="5" r="2.4"/><circle cx="5" cy="18" r="2.4"/><circle cx="19" cy="18" r="2.4"/><path d="M10.4 7 6.5 15.8M13.6 7l3.9 8.8M7.5 18h9"/>',
  laptop: '<rect x="4" y="5" width="16" height="10" rx="1.8"/><path d="M2.5 18.5h19"/>',
  disk: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M12 3.5v6.5M18.5 16l-5.6-3.2"/>',
  terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m7 10 2.5 2L7 14M12 14h4"/>',
  process: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/><path d="M11 7.5h3a3 3 0 0 1 3 3V13M7.5 11v3a3 3 0 0 0 3 3H13"/>',
  memory: '<rect x="3" y="7" width="18" height="10" rx="1.6"/><path d="M7 7v10M12 7v10M17 7v10M6 17v3M12 17v3M18 17v3"/>',
  pipe: '<path d="M3 8h6a3 3 0 0 1 3 3v2a3 3 0 0 0 3 3h6"/><path d="M18 13l3 3-3 3"/>',
  driver: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h.01M11 12h.01M15 12h.01M7 15.5h10"/>',
  robot: '<rect x="5" y="7" width="14" height="11" rx="3"/><path d="M12 3.5V7M9 12h.01M15 12h.01M9.5 15h5"/><circle cx="12" cy="3" r="1.2"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-7"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  layers: '<path d="m12 3 9 4.5-9 4.5L3 7.5 12 3Z"/><path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z"/>',
  code: '<path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4M13.5 5l-3 14"/>',
  eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11 7.3"/><path d="M14 10a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7L13 16.7"/>',
  recycle: '<path d="M7 8 4 13h6L7 8ZM17 8l-3 5h6l-3-5Z"/><path d="M6 17h5l-2.5-4M18 17h-5l2.5-4M12 4v5"/>',
  puzzle: '<path d="M9 4.5a2 2 0 0 1 4 0V6h4v4h-1.5a2 2 0 0 0 0 4H17v4h-4v-1.5a2 2 0 0 0-4 0V18H5v-4h1.5a2 2 0 0 0 0-4H5V6h4V4.5Z"/>',
  wave: '<path d="M2.5 12c2.5-5 5-5 7.5 0s5 5 7.5 0 4-3 4-3"/><path d="M2.5 17c2.5-4 5-4 7.5 0s5 4 7.5 0"/>',
  tree: '<rect x="9.5" y="3" width="5" height="4.5" rx="1"/><rect x="3" y="16" width="5" height="4.5" rx="1"/><rect x="16" y="16" width="5" height="4.5" rx="1"/><path d="M12 7.5v4M5.5 16v-2.5h13V16"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  wifi: '<path d="M3 9a13 13 0 0 1 18 0M6.5 12.5a8 8 0 0 1 11 0M10 16a3 3 0 0 1 4 0"/><circle cx="12" cy="19" r="1.2"/>',
  satellite: '<path d="m8 8 8 8"/><path d="m11 5 8 8-3 3-8-8 3-3Z"/><path d="m5 11 8 8-3 3-8-8 3-3Z"/><path d="M15 15l5 5"/>',
  firewall: '<rect x="3" y="4" width="18" height="16" rx="1.8"/><path d="M3 9.5h18M3 15h18M9 4v5.5M15 4v5.5M6 9.5V15M12 9.5V15M18 9.5V15M9 15v5M15 15v5"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.4"/><path d="M10.5 18h3"/>',
  box: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M9 9v11"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
};

const glyphMarkup = (name) => GLYPHS[name] || GLYPHS.box;

/* --- builders ---------------------------------------------- */

function tile(label, glyph, color) {
  const size = label.length > 14 ? 7.8 : label.length > 11 ? 8.8 : label.length > 8 ? 9.8 : 10.4;
  return svg(
    96,
    112,
    [
      `<rect x="1" y="1" width="94" height="110" rx="12" fill="#fffdf7" stroke="#ddd5c4"/>`,
      `<rect x="17" y="10" width="62" height="62" rx="15" fill="${color}" fill-opacity="0.12"/>`,
      `<g transform="translate(31 24) scale(1.42)" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${glyphMarkup(glyph)}</g>`,
      `<text x="48" y="${label.length > 14 ? 94 : 95}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="700" fill="#33291b">${esc(label)}</text>`,
    ].join("")
  );
}

function initials(label) {
  const words = label.replace(/[^A-Za-z0-9 .&+/-]/g, " ").split(/[\s.&+/-]+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) {
    const word = words[0];
    return word.length <= 4 ? word.toUpperCase() : word[0].toUpperCase();
  }
  return words.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
}

function wordmark(label, color, short) {
  const mark = short || initials(label);
  const fs = Math.max(8, Math.min(16, 112 / (label.length * 0.57)));
  return svg(
    176,
    60,
    [
      `<rect x="1" y="1" width="174" height="58" rx="14" fill="#fffdf7" stroke="#ddd5c4"/>`,
      `<rect x="12" y="13" width="34" height="34" rx="11" fill="${color}"/>`,
      `<text x="29" y="35" text-anchor="middle" font-family="${FONT}" font-size="${mark.length > 2 ? 10 : 13}" font-weight="800" fill="#ffffff">${esc(mark)}</text>`,
      `<text x="54" y="34" font-family="${FONT}" font-size="${fs}" font-weight="800" fill="#2c2418">${esc(label)}</text>`,
    ].join("")
  );
}

function faceTile(label, opts) {
  const o = opts || {};
  const skin = o.skin || "#e8b892";
  const hair = o.hair || "#2b221a";
  const shirt = o.shirt || "#363b42";
  const bg = o.bg || "#f2ecdf";
  const hairOpacity = o.grey ? 0.55 : 1;
  const mark = o.mark || "#ffffff";

  const back = o.long
    ? `<path d="M23 76c-3-30 8-46 25-46s28 16 25 46c-2 14-4 26-6 34H29c-2-8-4-20-6-34Z" fill="${hair}" opacity="${hairOpacity}"/>`
    : "";
  const shoulders = `<path d="M10 140c0-21 17-33 38-33s38 12 38 33Z" fill="${shirt}"/>`;
  const jacket = o.jacket
    ? `<path d="M10 140c0-21 17-33 38-33l-7 33ZM86 140c0-21-17-33-38-33l7 33Z" fill="${o.jacket}"/>`
    : "";
  const head = `<ellipse cx="48" cy="58" rx="21" ry="24" fill="${skin}"/>`;
  const ears = `<ellipse cx="26.5" cy="60" rx="3.4" ry="5" fill="${skin}"/><ellipse cx="69.5" cy="60" rx="3.4" ry="5" fill="${skin}"/>`;
  const neck = `<path d="M41 78h14v11a7 7 0 0 1-14 0Z" fill="${skin}"/>`;
  const hairTop = o.bald
    ? `<path d="M28 49c3-9 10-14 20-14s17 5 20 14c-5-4-12-6-20-6s-15 2-20 6Z" fill="${hair}" opacity="${hairOpacity}"/>`
    : `<path d="M26 53c0-13 10-21 22-21s22 8 22 21c0 3-1 5-2 6-3-8-9-12-16-13-9-2-18 3-23 12-2-1-3-2-3-5Z" fill="${hair}" opacity="${hairOpacity}"/>`;
  const brows = `<path d="M36 50.5c2-1.4 5-1.4 7 0M53 50.5c2-1.4 5-1.4 7 0" fill="none" stroke="${hair}" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>`;
  const eyes = `<circle cx="40" cy="57.5" r="1.9" fill="#28211a"/><circle cx="56" cy="57.5" r="1.9" fill="#28211a"/>`;
  const nose = `<path d="M48 60v5l2.4 1.4" fill="none" stroke="#c4916a" stroke-width="1.3" stroke-linecap="round"/>`;
  const mouth = o.serious
    ? `<path d="M42 71h12" fill="none" stroke="#9c5f4d" stroke-width="1.8" stroke-linecap="round"/>`
    : `<path d="M42 69c2 3.6 4 5.2 6 5.2s4-1.6 6-5.2" fill="none" stroke="#9c5f4d" stroke-width="1.8" stroke-linecap="round"/>`;
  const glasses = o.glasses
    ? `<g fill="none" stroke="#2b241c" stroke-width="1.5"><rect x="32" y="51.5" width="13.5" height="10.5" rx="3.6"/><rect x="50.5" y="51.5" width="13.5" height="10.5" rx="3.6"/><path d="M45.5 56.5h5"/></g>`
    : "";
  const beard = o.beard
    ? `<path d="M30 62c1 15 8 23 18 23s17-8 18-23c-2 7-9 11-18 11s-16-4-18-11Z" fill="${hair}" opacity="${o.grey ? 0.5 : 0.9}"/>`
    : "";
  const tie = o.tie ? `<path d="M48 111l-5 8 5 13 5-13Z" fill="${o.tie}"/>` : "";
  const collar = `<path d="M41 111l7 8 7-8" fill="none" stroke="${mark}" stroke-width="0" />`;
  const strip = `<rect x="6" y="129" width="84" height="15" rx="7.5" fill="${bg}" fill-opacity="0.94"/>`;
  const nameSize = label.length > 14 ? 7.4 : label.length > 11 ? 8 : 8.8;

  return svg(
    96,
    148,
    [
      `<rect x="1" y="1" width="94" height="146" rx="12" fill="${bg}" stroke="#ded6c6"/>`,
      shoulders,
      jacket,
      neck,
      back,
      ears,
      head,
      hairTop,
      brows,
      eyes,
      nose,
      mouth,
      glasses,
      beard,
      tie,
      collar,
      strip,
      `<text x="48" y="140" text-anchor="middle" font-family="${FONT}" font-size="${nameSize}" font-weight="800" fill="#2c2418">${esc(label)}</text>`,
    ].join("")
  );
}

const icon = (label, glyph, color) => ({ kind: "icon", label, glyph, color });
const brand = (label, color, short) => ({ kind: "brand", label, color, short });
const face = (label, opts) => ({ kind: "face", label, opts });

/* --- catalogue --------------------------------------------- */

const CATEGORIES = [
  {
    id: "aws",
    label: "AWS",
    items: [
      icon("EC2", "server", "#ff9900"),
      icon("S3", "bucket", "#d13212"),
      icon("RDS", "database", "#3f48cc"),
      icon("Aurora", "database", "#4053d6"),
      icon("DynamoDB", "database", "#4053d6"),
      icon("Lambda", "lambda", "#ff9900"),
      icon("SQS", "queue", "#ff4f8b"),
      icon("SNS", "broadcast", "#e7157b"),
      icon("EventBridge", "split", "#ff4f8b"),
      icon("CloudFront", "cdn", "#8c4fff"),
      icon("Route 53", "dns", "#8c4fff"),
      icon("EKS", "kubernetes", "#ff9900"),
      icon("ECS", "container", "#ff9900"),
      icon("Fargate", "container", "#ff9900"),
      icon("ECR", "archive", "#ff9900"),
      icon("IAM", "shield", "#dd344c"),
      icon("Cognito", "lock", "#dd344c"),
      icon("KMS", "key", "#dd344c"),
      icon("VPC", "subnet", "#8c4fff"),
      icon("NAT Gateway", "gateway", "#8c4fff"),
      icon("API Gateway", "gateway", "#8c4fff"),
      icon("Kinesis", "stream", "#8c4fff"),
      icon("Redshift", "warehouse", "#8c4fff"),
      icon("Athena", "search", "#8c4fff"),
      icon("Glue", "pipe", "#8c4fff"),
      icon("EMR", "layers", "#8c4fff"),
      icon("MSK", "stream", "#ff4f8b"),
      icon("OpenSearch", "search", "#005eb8"),
      icon("ElastiCache", "cache", "#c7131f"),
      icon("CloudWatch", "gauge", "#ff4f8b"),
      icon("Step Functions", "split", "#cd2264"),
      icon("SageMaker", "brain", "#01a88d"),
      icon("Bedrock", "robot", "#01a88d"),
      icon("S3 Glacier", "archive", "#3f8624"),
      icon("ELB", "scale", "#8c4fff"),
      icon("Timestream", "clock", "#8c4fff"),
    ],
  },
  {
    id: "gcp",
    label: "Google Cloud",
    items: [
      icon("Compute Engine", "server", "#4285f4"),
      icon("GKE", "kubernetes", "#4285f4"),
      icon("Cloud Run", "container", "#4285f4"),
      icon("Cloud Functions", "lambda", "#4285f4"),
      icon("BigQuery", "warehouse", "#4285f4"),
      icon("Pub/Sub", "broadcast", "#4285f4"),
      icon("Cloud Storage", "bucket", "#4285f4"),
      icon("Cloud SQL", "database", "#4285f4"),
      icon("Firestore", "database", "#ffa000"),
      icon("Spanner", "database", "#4285f4"),
      icon("Bigtable", "table", "#4285f4"),
      icon("Dataflow", "stream", "#4285f4"),
      icon("Dataproc", "layers", "#4285f4"),
      icon("Vertex AI", "brain", "#4285f4"),
      icon("Cloud CDN", "cdn", "#4285f4"),
      icon("Cloud DNS", "dns", "#4285f4"),
      icon("Cloud Armor", "shield", "#4285f4"),
      icon("Memorystore", "cache", "#ea4335"),
      icon("Cloud Composer", "pipe", "#34a853"),
      icon("Looker", "chart", "#4285f4"),
    ],
  },
  {
    id: "azure",
    label: "Azure",
    items: [
      icon("Virtual Machines", "server", "#0078d4"),
      icon("AKS", "kubernetes", "#0078d4"),
      icon("Blob Storage", "bucket", "#0078d4"),
      icon("Azure Functions", "lambda", "#0078d4"),
      icon("Cosmos DB", "globe", "#0078d4"),
      icon("SQL Database", "database", "#0078d4"),
      icon("Service Bus", "queue", "#0078d4"),
      icon("Event Hubs", "stream", "#0078d4"),
      icon("Virtual Network", "subnet", "#0078d4"),
      icon("Load Balancer", "scale", "#0078d4"),
      icon("App Gateway", "gateway", "#0078d4"),
      icon("Azure CDN", "cdn", "#0078d4"),
      icon("Entra ID", "lock", "#0078d4"),
      icon("Key Vault", "key", "#0078d4"),
      icon("Azure Monitor", "gauge", "#0078d4"),
      icon("Data Factory", "pipe", "#0078d4"),
      icon("Synapse", "brain", "#0078d4"),
      icon("Azure OpenAI", "robot", "#0078d4"),
      icon("Container Apps", "container", "#0078d4"),
      icon("Cache for Redis", "cache", "#c7131f"),
      icon("Logic Apps", "split", "#0078d4"),
      icon("API Management", "gateway", "#0078d4"),
    ],
  },
  {
    id: "cloud",
    label: "Cloud & DevOps",
    items: [
      brand("AWS", "#ff9900"),
      brand("Google Cloud", "#4285f4", "GCP"),
      brand("Microsoft Azure", "#0078d4", "AZ"),
      brand("Cloudflare", "#f38020"),
      brand("DigitalOcean", "#0080ff", "DO"),
      brand("Oracle Cloud", "#c74634", "OCI"),
      brand("IBM Cloud", "#1f70c1", "IBM"),
      brand("Alibaba Cloud", "#ff6a00"),
      brand("Vercel", "#111111"),
      brand("Netlify", "#00c7b7"),
      brand("Heroku", "#430098"),
      brand("Render", "#5a3ff7"),
      brand("Fly.io", "#5b21b6", "FLY"),
      brand("Railway", "#5b21b6"),
      brand("Kubernetes", "#326ce5", "K8s"),
      brand("Docker", "#2496ed"),
      brand("Terraform", "#7b42bc"),
      brand("Pulumi", "#8a3391"),
      brand("Ansible", "#ee0000"),
      brand("Helm", "#0f1689"),
      brand("Istio", "#466bb0"),
      brand("Envoy", "#ac6199"),
      brand("NGINX", "#009639"),
      brand("Apache", "#d22128"),
      brand("HAProxy", "#0b6cb3"),
      brand("Consul", "#e03875"),
      brand("Vault", "#ffcf25"),
      brand("Prometheus", "#e6522c"),
      brand("Grafana", "#f46800"),
      brand("Jaeger", "#66c2ff"),
      brand("OpenTelemetry", "#4f62ad", "OTel"),
      brand("GitHub Actions", "#2088ff", "GH"),
      brand("GitLab", "#fc6d26"),
      brand("Jenkins", "#d33833"),
      brand("Argo CD", "#ef7b4d"),
      brand("Datadog", "#632ca6"),
      brand("New Relic", "#1ce783", "NR"),
      brand("Sentry", "#362d59"),
      brand("Cloudflare Workers", "#f38020"),
      brand("Cloudflare R2", "#f38020"),
    ],
  },
  {
    id: "network",
    label: "Networking",
    items: [
      icon("Router", "network", "#1c7ed6"),
      icon("Switch", "network", "#1c7ed6"),
      icon("Hub", "network", "#1c7ed6"),
      icon("Bridge", "link", "#1c7ed6"),
      icon("Gateway", "gateway", "#1c7ed6"),
      icon("Firewall", "firewall", "#e03131"),
      icon("Load Balancer", "scale", "#1c7ed6"),
      icon("Reverse Proxy", "split", "#1c7ed6"),
      icon("Forward Proxy", "split", "#1c7ed6"),
      icon("CDN", "cdn", "#1c7ed6"),
      icon("DNS", "dns", "#1c7ed6"),
      icon("DHCP", "flag", "#1c7ed6"),
      icon("NAT", "gateway", "#1c7ed6"),
      icon("VPN", "lock", "#1c7ed6"),
      icon("Subnet", "subnet", "#1c7ed6"),
      icon("VPC", "subnet", "#1c7ed6"),
      icon("Peering", "link", "#1c7ed6"),
      icon("BGP", "broadcast", "#1c7ed6"),
      icon("OSPF", "broadcast", "#1c7ed6"),
      icon("TCP", "pipe", "#0c8599"),
      icon("UDP", "bolt", "#0c8599"),
      icon("IP Address", "globe", "#0c8599"),
      icon("HTTP", "code", "#0c8599"),
      icon("HTTPS", "lock", "#0c8599"),
      icon("TLS", "shield", "#0c8599"),
      icon("WebSocket", "link", "#0c8599"),
      icon("gRPC", "code", "#0c8599"),
      icon("QUIC", "bolt", "#0c8599"),
      icon("Socket", "link", "#0c8599"),
      icon("Port", "gateway", "#0c8599"),
      icon("Packet", "box", "#0c8599"),
      icon("MAC Address", "chip", "#0c8599"),
      icon("Ethernet", "network", "#0c8599"),
      icon("Wi-Fi", "wifi", "#0c8599"),
      icon("5G", "phone", "#0c8599"),
      icon("Satellite", "satellite", "#0c8599"),
      icon("Edge", "cloud", "#0c8599"),
      icon("SDN", "layers", "#0c8599"),
      icon("Overlay", "layers", "#0c8599"),
      icon("Anycast", "broadcast", "#0c8599"),
      icon("Multicast", "broadcast", "#0c8599"),
      icon("OSI Model", "layers", "#0c8599"),
      icon("Handshake", "link", "#0c8599"),
    ],
  },
  {
    id: "os",
    label: "Operating Systems",
    items: [
      icon("Kernel", "chip", "#5f3dc4"),
      icon("Shell", "terminal", "#5f3dc4"),
      icon("Process", "process", "#5f3dc4"),
      icon("Thread", "process", "#5f3dc4"),
      icon("Scheduler", "clock", "#5f3dc4"),
      icon("Syscall", "terminal", "#5f3dc4"),
      icon("Interrupt", "bolt", "#5f3dc4"),
      icon("Virtual Memory", "memory", "#5f3dc4"),
      icon("Page Table", "table", "#5f3dc4"),
      icon("MMU", "chip", "#5f3dc4"),
      icon("CPU Cache", "cache", "#5f3dc4"),
      icon("TLB", "cache", "#5f3dc4"),
      icon("Mutex", "lock", "#5f3dc4"),
      icon("Semaphore", "flag", "#5f3dc4"),
      icon("IPC Pipe", "pipe", "#5f3dc4"),
      icon("File System", "tree", "#5f3dc4"),
      icon("Inode", "disk", "#5f3dc4"),
      icon("Device Driver", "driver", "#5f3dc4"),
      icon("Bootloader", "bolt", "#5f3dc4"),
      icon("Init", "flag", "#5f3dc4"),
      icon("Daemon", "robot", "#5f3dc4"),
      icon("Fork", "split", "#5f3dc4"),
      icon("Zombie Process", "robot", "#5f3dc4"),
      icon("Context Switch", "recycle", "#5f3dc4"),
      icon("Deadlock", "lock", "#5f3dc4"),
      brand("Linux", "#e8a800", "LX"),
      brand("Ubuntu", "#e95420"),
      brand("Debian", "#a80030"),
      brand("Red Hat", "#ee0000", "RH"),
      brand("Windows", "#0078d4"),
      brand("macOS", "#111111"),
      brand("Android", "#3ddc84"),
      brand("iOS", "#111111"),
      brand("FreeBSD", "#ab2b28"),
      icon("BIOS / UEFI", "chip", "#5f3dc4"),
      icon("Hypervisor", "layers", "#5f3dc4"),
      icon("Virtual Machine", "server", "#5f3dc4"),
      icon("cgroups", "box", "#5f3dc4"),
      icon("Namespaces", "layers", "#5f3dc4"),
      icon("eBPF", "wave", "#5f3dc4"),
      icon("systemd", "flag", "#5f3dc4"),
    ],
  },
  {
    id: "db",
    label: "Databases",
    items: [
      brand("PostgreSQL", "#336791", "PG"),
      brand("MySQL", "#00758f"),
      brand("SQLite", "#003b57"),
      brand("Oracle DB", "#c74634"),
      brand("SQL Server", "#cc2927", "SQL"),
      brand("MongoDB", "#47a248"),
      brand("Cassandra", "#1287b1"),
      brand("Redis", "#dc382d"),
      brand("Memcached", "#0b5c8a"),
      brand("Neo4j", "#008cc1"),
      brand("Elasticsearch", "#005571", "ES"),
      brand("OpenSearch", "#005eb8"),
      brand("ClickHouse", "#ffcc01", "CH"),
      brand("Snowflake", "#29b5e8"),
      brand("CockroachDB", "#6933ff"),
      brand("ScyllaDB", "#6cd5e7"),
      brand("HBase", "#00b4a0"),
      brand("InfluxDB", "#22adf6"),
      brand("TimescaleDB", "#fdb515"),
      brand("Pinecone", "#1f2937"),
      brand("Weaviate", "#00c9a7"),
      brand("Milvus", "#00a1ea"),
      brand("Chroma", "#ff6b6b"),
      brand("Qdrant", "#dc244c"),
      icon("pgvector", "database", "#336791"),
      icon("Relational DB", "database", "#1c7ed6"),
      icon("NoSQL", "database", "#0c8599"),
      icon("Key-Value", "key", "#0c8599"),
      icon("Document DB", "archive", "#0c8599"),
      icon("Graph DB", "network", "#0c8599"),
      icon("Time-series", "clock", "#0c8599"),
      icon("Vector DB", "cube", "#0c8599"),
      icon("Data Warehouse", "warehouse", "#1c7ed6"),
      icon("Data Lake", "layers", "#1c7ed6"),
      icon("Lakehouse", "warehouse", "#1c7ed6"),
      icon("Shard", "box", "#1c7ed6"),
      icon("Replica", "recycle", "#1c7ed6"),
      icon("Primary", "flag", "#1c7ed6"),
      icon("Index", "table", "#1c7ed6"),
      icon("WAL", "stream", "#1c7ed6"),
      icon("Transaction", "swap", "#1c7ed6"),
      icon("ACID", "shield", "#1c7ed6"),
      icon("CAP Theorem", "scale", "#1c7ed6"),
      icon("OLTP", "bolt", "#1c7ed6"),
      icon("OLAP", "chart", "#1c7ed6"),
      icon("Migration", "recycle", "#1c7ed6"),
    ],
  },
  {
    id: "ai",
    label: "AI / ML",
    items: [
      icon("Neural Network", "network", "#7048e8"),
      icon("Transformer", "layers", "#7048e8"),
      icon("LLM", "brain", "#7048e8"),
      icon("Embeddings", "cube", "#7048e8"),
      icon("RAG", "search", "#7048e8"),
      icon("Vector Search", "search", "#7048e8"),
      icon("Fine-tuning", "gauge", "#7048e8"),
      icon("Inference", "bolt", "#7048e8"),
      icon("Training", "recycle", "#7048e8"),
      icon("GPU", "chip", "#7048e8"),
      icon("TPU", "chip", "#7048e8"),
      icon("CUDA", "code", "#76b900"),
      icon("cuDNN", "layers", "#76b900"),
      icon("TensorRT", "bolt", "#76b900"),
      icon("NCCL", "network", "#76b900"),
      icon("Attention", "eye", "#7048e8"),
      icon("Tokenizer", "split", "#7048e8"),
      icon("Dataset", "archive", "#7048e8"),
      icon("Model", "cube", "#7048e8"),
      icon("Checkpoint", "flag", "#7048e8"),
      icon("Optimizer", "gauge", "#7048e8"),
      icon("Backprop", "recycle", "#7048e8"),
      icon("RLHF", "robot", "#7048e8"),
      icon("Diffusion", "wave", "#7048e8"),
      icon("GAN", "split", "#7048e8"),
      icon("CNN", "layers", "#7048e8"),
      icon("RNN", "recycle", "#7048e8"),
      icon("LSTM", "clock", "#7048e8"),
      icon("MoE", "network", "#7048e8"),
      icon("Quantization", "scale", "#7048e8"),
      icon("Distillation", "bolt", "#7048e8"),
      icon("AI Agent", "robot", "#7048e8"),
      icon("Prompt", "terminal", "#7048e8"),
      icon("Token", "box", "#7048e8"),
      icon("Context Window", "monitor", "#7048e8"),
      icon("Evaluation", "chart", "#7048e8"),
      icon("Hallucination", "eye", "#7048e8"),
      icon("LoRA", "layers", "#7048e8"),
      icon("Multimodal", "eye", "#7048e8"),
      icon("Vision Model", "eye", "#7048e8"),
      icon("Speech Model", "wave", "#7048e8"),
      icon("World Model", "globe", "#7048e8"),
      icon("Reinforcement", "flag", "#7048e8"),
      icon("Gradient", "chart", "#7048e8"),
      icon("Batch", "layers", "#7048e8"),
      icon("Epoch", "clock", "#7048e8"),
      icon("Overfitting", "wave", "#7048e8"),
      icon("Feature Store", "warehouse", "#7048e8"),
      icon("Model Registry", "archive", "#7048e8"),
      icon("MLOps", "recycle", "#7048e8"),
      icon("Model Serving", "server", "#7048e8"),
      icon("Edge AI", "chip", "#7048e8"),
    ],
  },
  {
    id: "pipeline",
    label: "Architecture & Pipelines",
    items: [
      icon("Producer", "broadcast", "#0b7285"),
      icon("Consumer", "archive", "#0b7285"),
      icon("Queue", "queue", "#0b7285"),
      icon("Topic", "broadcast", "#0b7285"),
      icon("Broker", "server", "#0b7285"),
      icon("Worker", "process", "#0b7285"),
      icon("Cron", "clock", "#0b7285"),
      icon("Webhook", "link", "#0b7285"),
      icon("REST API", "code", "#0b7285"),
      icon("GraphQL", "split", "#0b7285"),
      icon("Rate Limiter", "gauge", "#0b7285"),
      icon("Circuit Breaker", "shield", "#0b7285"),
      icon("Retry", "recycle", "#0b7285"),
      icon("Dead Letter Queue", "mail", "#0b7285"),
      icon("Saga", "recycle", "#0b7285"),
      icon("CQRS", "split", "#0b7285"),
      icon("Event Sourcing", "stream", "#0b7285"),
      icon("Service Mesh", "network", "#0b7285"),
      icon("Sidecar", "container", "#0b7285"),
      icon("Microservice", "cube", "#0b7285"),
      icon("Monolith", "box", "#0b7285"),
      icon("Serverless", "bolt", "#0b7285"),
      icon("ETL", "pipe", "#0b7285"),
      icon("ELT", "pipe", "#0b7285"),
      icon("CDC", "stream", "#0b7285"),
      brand("Kafka", "#231f20"),
      brand("Spark", "#e25a1c"),
      brand("Flink", "#e6526f"),
      brand("Airflow", "#017cee"),
      brand("dbt", "#ff694b"),
      brand("Iceberg", "#3b82f6"),
      brand("Delta Lake", "#00a4e4", "DL"),
      brand("Hudi", "#5a67d8"),
      brand("Hadoop", "#66ccff"),
      icon("HDFS", "tree", "#0b7285"),
      brand("ZooKeeper", "#d22128", "ZK"),
      brand("Temporal", "#111111"),
      icon("Backpressure", "gauge", "#0b7285"),
      icon("Idempotency", "recycle", "#0b7285"),
      icon("Sharding", "box", "#0b7285"),
      icon("Replication", "recycle", "#0b7285"),
      icon("Failover", "swap", "#0b7285"),
      icon("Blue-Green", "layers", "#0b7285"),
      icon("Canary", "flag", "#0b7285"),
      icon("Autoscaling", "scale", "#0b7285"),
      icon("Observability", "eye", "#0b7285"),
      icon("Logs", "code", "#0b7285"),
      icon("Metrics", "chart", "#0b7285"),
      icon("Traces", "wave", "#0b7285"),
    ],
  },
  {
    id: "ai-companies",
    label: "AI Companies",
    items: [
      brand("OpenAI", "#10a37f"),
      brand("Anthropic", "#d97757"),
      brand("Google DeepMind", "#4285f4", "DM"),
      brand("Meta AI", "#0866ff", "MA"),
      brand("xAI", "#111111"),
      brand("Mistral AI", "#ff7000", "MI"),
      brand("Cohere", "#39594d"),
      brand("Hugging Face", "#ffd21e", "HF"),
      brand("Stability AI", "#7c3aed", "SA"),
      brand("Midjourney", "#111111", "MJ"),
      brand("Perplexity", "#20b8cd"),
      brand("Groq", "#f55036"),
      brand("Together AI", "#0f6fff", "TA"),
      brand("Databricks", "#ff3621"),
      brand("Scale AI", "#111111", "SA"),
      brand("NVIDIA", "#76b900"),
      brand("AMD", "#ed1c24"),
      brand("Intel", "#0068b5"),
      brand("Cerebras", "#f26a21"),
      brand("SambaNova", "#00a3e0"),
      brand("CoreWeave", "#5b5bd6", "CW"),
      brand("Lambda Labs", "#5b21b6", "LL"),
      brand("Modal", "#7c3aed"),
      brand("Replicate", "#111111"),
      brand("Character.AI", "#111111", "CA"),
      brand("Inflection AI", "#6941c6", "IA"),
      brand("Adept", "#111111"),
      brand("AI21 Labs", "#5b21b6", "AI21"),
      brand("DeepSeek", "#4d6bfe"),
      brand("Qwen", "#615ced"),
      brand("Baidu", "#2932e1"),
      brand("Runway", "#111111"),
      brand("ElevenLabs", "#111111", "11"),
      brand("Suno", "#111111"),
      brand("Figure", "#111111"),
      brand("Physical Intelligence", "#111111", "PI"),
    ],
  },
  {
    id: "big-tech",
    label: "Big Tech",
    items: [
      brand("Apple", "#111111"),
      brand("Google", "#4285f4"),
      brand("Microsoft", "#0078d4"),
      brand("Amazon", "#ff9900"),
      brand("Meta", "#0866ff"),
      brand("IBM", "#1f70c1"),
      brand("Oracle", "#c74634"),
      brand("Salesforce", "#00a1e0"),
      brand("SAP", "#0faaff"),
      brand("Adobe", "#ff0000"),
      brand("Netflix", "#e50914"),
      brand("Uber", "#111111"),
      brand("Airbnb", "#ff5a5f"),
      brand("Spotify", "#1db954"),
      brand("Stripe", "#635bff"),
      brand("Shopify", "#95bf47"),
      brand("PayPal", "#003087"),
      brand("X", "#111111"),
      brand("LinkedIn", "#0a66c2"),
      brand("TikTok", "#111111"),
      brand("Snap", "#fffc00", "SNAP"),
      brand("Cisco", "#1ba0d7"),
      brand("Dell", "#007db8"),
      brand("HP", "#0096d6"),
      brand("Samsung", "#1428a0"),
      brand("TSMC", "#111111"),
      brand("ASML", "#111111"),
      brand("Broadcom", "#cc092f"),
      brand("Qualcomm", "#3253dc"),
      brand("ARM", "#0091bd"),
      brand("Micron", "#0057b8"),
      brand("Foxconn", "#111111"),
      brand("Sony", "#111111"),
      brand("Nintendo", "#e60012"),
      brand("eBay", "#e53238"),
      brand("Reddit", "#ff4500"),
      brand("Pinterest", "#e60023"),
      brand("Dropbox", "#0061ff"),
      brand("Slack", "#611f69"),
      brand("Zoom", "#2d8cff"),
      brand("Atlassian", "#0052cc"),
    ],
  },
  {
    id: "ceo",
    label: "CEO Memes",
    items: [
      face("Jensen Huang", { skin: "#e7b48c", jacket: "#1c1c1e", shirt: "#111111", serious: true }),
      face("Mark Zuckerberg", { skin: "#e3b795", shirt: "#b9c0c9", hair: "#4a3b2a", beard: true }),
      face("Elon Musk", { skin: "#eec19c", shirt: "#181818", hair: "#4b3a2c", serious: true }),
      face("Sam Altman", { skin: "#e5b28c", shirt: "#2c3138", hair: "#4a3626" }),
      face("Satya Nadella", { skin: "#b98a63", shirt: "#2b3a4a", glasses: true, serious: true }),
      face("Sundar Pichai", { skin: "#c69368", shirt: "#3a3f45", hair: "#2b221a" }),
      face("Dario Amodei", { skin: "#e0b492", shirt: "#40464d", hair: "#3a3128", beard: true }),
      face("Demis Hassabis", { skin: "#c99a72", shirt: "#2f3b47", hair: "#2b221a", beard: true }),
      face("Andy Jassy", { skin: "#e2b591", shirt: "#2c3138", bald: true, grey: true, serious: true }),
      face("Lisa Su", { skin: "#e8c2a0", shirt: "#39404a", jacket: "#23262b", long: true, hair: "#2b221a" }),
      face("Tim Cook", { skin: "#e8bf9c", shirt: "#39414a", grey: true, glasses: true }),
      face("Jeff Bezos", { skin: "#dda87e", shirt: "#2e3338", bald: true, serious: true }),
      face("Yann LeCun", { skin: "#e4b692", shirt: "#3a3f45", long: true, grey: true, glasses: true, beard: true }),
      face("Fei-Fei Li", { skin: "#e8c6a4", shirt: "#4a3f53", long: true, hair: "#2b221a" }),
      face("Geoffrey Hinton", { skin: "#e6bb96", shirt: "#3a3f45", bald: true, grey: true, glasses: true, beard: true }),
      face("Mira Murati", { skin: "#e6c0a0", shirt: "#424855", long: true, hair: "#3a2e25" }),
      face("Aravind Srinivas", { skin: "#b98a63", shirt: "#2f3b47", hair: "#2b221a", glasses: true }),
      face("Alexandr Wang", { skin: "#e8c8a8", shirt: "#333a42", hair: "#2b221a" }),
    ],
  },
];

/* --- build -------------------------------------------------- */

const defs = [];
const categories = [];

for (const category of CATEGORIES) {
  let count = 0;
  for (const item of category.items) {
    const index = defs.length;
    const def = {
      id: `sticker-${index}`,
      category: category.id,
      categoryLabel: category.label,
      label: item.label,
      w: item.kind === "brand" ? 176 : 96,
      h: item.kind === "face" ? 148 : item.kind === "brand" ? 60 : 112,
      wide: item.kind === "brand",
    };
    if (item.kind === "brand") def.svg = wordmark(item.label, item.color, item.short);
    else if (item.kind === "face") def.svg = faceTile(item.label, item.opts);
    else def.svg = tile(item.label, item.glyph, item.color);
    defs.push(def);
    count += 1;
  }
  categories.push({ id: category.id, label: category.label, count });
}

export const STICKERS = defs;
export const STICKER_CATEGORIES = categories;

const urlCache = new Map();

/** SVG data URL for a sticker definition, built once and reused. */
export function stickerDataUrl(def) {
  let url = urlCache.get(def.id);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(def.svg)}`;
    urlCache.set(def.id, url);
  }
  return url;
}
