import sharp from "sharp";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const src = path.join(root, "public/landing/altatab-logo-source.jpg");
const out = path.join(root, "public/landing/altatab-logo.png");

// Upscale slightly before processing for cleaner edges, then work in RGBA
const base = sharp(src).ensureAlpha();
const meta0 = await base.metadata();
const scale = 2;
const width = (meta0.width ?? 200) * scale;
const height = (meta0.height ?? 200) * scale;

const { data, info } = await sharp(src)
  .resize(width, height, { kernel: "lanczos3" })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const { channels } = info;
const rgba = Buffer.from(data);

function idx(x, y) {
  return (y * width + x) * channels;
}

function lum(r, g, b) {
  return (r + g + b) / 3;
}

function sat(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

/** Burgundy or gold brand colors (not gray/white). */
function isBrandColor(r, g, b) {
  const s = sat(r, g, b);
  const L = lum(r, g, b);
  // Burgundy / wine: red-dominant, darker
  if (r > 70 && r > g * 1.25 && r > b * 1.25 && s > 0.22 && L < 170) {
    return true;
  }
  // Gold / ochre
  if (r > 120 && g > 80 && b < g * 0.85 && s > 0.2 && L > 70 && L < 200) {
    return true;
  }
  return false;
}

function isBackground(r, g, b) {
  if (isBrandColor(r, g, b)) return false;
  const s = sat(r, g, b);
  const L = lum(r, g, b);
  if (s < 0.2 && L > 115) return true;
  if (s < 0.12 && L > 90) return true;
  if (r > 175 && g > 175 && b > 175) return true;
  // Washed fringe: pale pinkish-gray from burgundy×white
  if (L > 130 && s < 0.35 && g > 90 && b > 90 && Math.abs(r - g) < 55) {
    return true;
  }
  return false;
}

// Pass 1: hard cut background
for (let i = 0; i < rgba.length; i += channels) {
  if (isBackground(rgba[i], rgba[i + 1], rgba[i + 2])) {
    rgba[i] = 0;
    rgba[i + 1] = 0;
    rgba[i + 2] = 0;
    rgba[i + 3] = 0;
  }
}

// Pass 2: remove light fringe rings (2px neighborhood)
for (let pass = 0; pass < 3; pass++) {
  const kill = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = idx(x, y);
      if (rgba[i + 3] === 0) continue;

      let transparentN = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (rgba[idx(x + dx, y + dy) + 3] === 0) transparentN++;
        }
      }
      if (transparentN === 0) continue;

      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      const L = lum(r, g, b);
      const s = sat(r, g, b);

      // Light halo → remove
      if (L > 100 && (s < 0.45 || transparentN >= 3)) {
        kill.push(i);
        continue;
      }
      if (!isBrandColor(r, g, b) && L > 85) {
        kill.push(i);
      }
    }
  }
  for (const i of kill) {
    rgba[i] = 0;
    rgba[i + 1] = 0;
    rgba[i + 2] = 0;
    rgba[i + 3] = 0;
  }
}

// Pass 3: color decontamination on remaining edge pixels
for (let y = 1; y < height - 1; y++) {
  for (let x = 1; x < width - 1; x++) {
    const i = idx(x, y);
    if (rgba[i + 3] === 0) continue;

    let transparentN = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (rgba[idx(x + dx, y + dy) + 3] === 0) transparentN++;
      }
    }
    if (transparentN === 0) continue;

    let r = rgba[i];
    let g = rgba[i + 1];
    let b = rgba[i + 2];

    // Remove white matte: subtract shared lift
    const lift = Math.min(r, g, b);
    if (lift > 18) {
      const amount = Math.round(lift * 0.92);
      r = Math.max(0, r - amount);
      g = Math.max(0, g - amount);
      b = Math.max(0, b - amount);
    }

    // Boost chroma toward burgundy/gold after despill
    if (r > g && r > b) {
      g = Math.round(g * 0.92);
      b = Math.round(b * 0.88);
    }

    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;

    // Soft alpha on outermost edge
    if (transparentN >= 4) {
      rgba[i + 3] = Math.min(rgba[i + 3], 210);
    }
  }
}

// Crop
let minX = width;
let minY = height;
let maxX = 0;
let maxY = 0;
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = idx(x, y);
    if (rgba[i + 3] > 12) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
}

const pad = 6;
minX = Math.max(0, minX - pad);
minY = Math.max(0, minY - pad);
maxX = Math.min(width - 1, maxX + pad);
maxY = Math.min(height - 1, maxY + pad);

await sharp(rgba, { raw: { width, height, channels } })
  .extract({
    left: minX,
    top: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  })
  .resize(
    Math.round((maxX - minX + 1) / scale),
    Math.round((maxY - minY + 1) / scale),
    { kernel: "lanczos3" },
  )
  .png()
  .toFile(out);

const meta = await sharp(out).metadata();
console.log("wrote", out, meta.width, "x", meta.height);
