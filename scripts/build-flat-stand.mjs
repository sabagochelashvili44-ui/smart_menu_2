import sharp from "sharp";
import QRCode from "qrcode";
import { writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const size = 1024;

const { data, info } = await sharp(
  join(root, "public/landing/altatab-wooden-stand-branded.jpg"),
)
  .ensureAlpha()
  .resize(size, size)
  .raw()
  .toBuffer({ resolveWithObject: true });

const { width } = info;
const src = Buffer.from(data);

// Average front-face wood color from left rail
let ar = 0;
let ag = 0;
let ab = 0;
let n = 0;
const fibers = [];
for (let y = 220; y < 780; y++) {
  for (let x = 240; x < 300; x++) {
    const i = (y * width + x) * 4;
    const r = src[i];
    const g = src[i + 1];
    const b = src[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum < 58 || lum > 100 || r < g + 5) continue;
    ar += r;
    ag += g;
    ab += b;
    n++;
    fibers.push(lum);
  }
}
ar /= n;
ag /= n;
ab /= n;
const meanLum = 0.2126 * ar + 0.7152 * ag + 0.0722 * ab;
console.log("wood mean", Math.round(ar), Math.round(ag), Math.round(ab), Math.round(meanLum));

// Even wood texture: same base everywhere, only vertical grain variation (no L→R shade)
const tex = Buffer.alloc(size * size * 4);
for (let x = 0; x < size; x++) {
  // column tone — same for all y (true vertical grain)
  const ring = Math.sin(x * 0.055) * 0.07 + Math.sin(x * 0.14) * 0.04;
  const fiber = Math.abs(Math.sin(x * 0.31)) > 0.93 ? -0.1 : 0;
  const col = 1 + ring + fiber;
  for (let y = 0; y < size; y++) {
    const i = (y * size + x) * 4;
    // tiny pore noise, no directional shading
    const pore = (((x * 17 + y * 3) % 11) - 5) * 0.004;
    const t = col + pore;
    tex[i] = Math.min(255, Math.max(0, Math.round(ar * t)));
    tex[i + 1] = Math.min(255, Math.max(0, Math.round(ag * t)));
    tex[i + 2] = Math.min(255, Math.max(0, Math.round(ab * t)));
    tex[i + 3] = 255;
  }
}

const woodTex = await sharp(tex, {
  raw: { width: size, height: size, channels: 4 },
})
  .blur(0.45)
  .raw()
  .toBuffer();

const out = Buffer.alloc(size * size * 4);
const outer = { x: 220, y: 130, w: 584, h: 764 };
const rail = 76;
const inner = {
  x: outer.x + rail,
  y: outer.y + rail,
  w: outer.w - rail * 2,
  h: outer.h - rail * 2,
};

function inFrame(x, y) {
  const inOuter =
    x >= outer.x &&
    x < outer.x + outer.w &&
    y >= outer.y &&
    y < outer.y + outer.h;
  const inInner =
    x >= inner.x &&
    x < inner.x + inner.w &&
    y >= inner.y &&
    y < inner.y + inner.h;
  return inOuter && !inInner;
}

for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    if (!inFrame(x, y)) continue;
    const i = (y * size + x) * 4;
    out[i] = woodTex[i];
    out[i + 1] = woodTex[i + 1];
    out[i + 2] = woodTex[i + 2];
    out[i + 3] = 255;
  }
}

const card = Buffer.alloc(inner.w * inner.h * 4);
for (let i = 0; i < card.length; i += 4) {
  const n2 = ((i * 17) % 7) - 3;
  card[i] = Math.min(255, 243 + n2);
  card[i + 1] = Math.min(255, 238 + n2);
  card[i + 2] = Math.min(255, 228 + n2);
  card[i + 3] = 255;
}

let cardPng = await sharp(card, {
  raw: { width: inner.w, height: inner.h, channels: 4 },
})
  .png()
  .toBuffer();

const qrSize = Math.floor(Math.min(inner.w, inner.h) * 0.52);
const qrBuf = await QRCode.toBuffer(
  "https://altatab.app/menu/altatab-demo/table/1",
  {
    type: "png",
    width: qrSize,
    margin: 1,
    color: { dark: "#1a120e", light: "#0000" },
    errorCorrectionLevel: "M",
  },
);

const qrX = Math.floor((inner.w - qrSize) / 2);
const qrY = Math.floor(inner.h * 0.12);
const labelY = qrY + qrSize + Math.floor(inner.h * 0.1);

const svgPath = join(root, "scripts/.stand-label.svg");
writeFileSync(
  svgPath,
  `<svg width="${inner.w}" height="${inner.h}" xmlns="http://www.w3.org/2000/svg">
  <text x="50%" y="${labelY}" text-anchor="middle" dominant-baseline="middle"
    font-family="Segoe UI, Arial, sans-serif" font-size="54" font-weight="600" fill="#1a120e">AltaTab</text>
</svg>`,
);

cardPng = await sharp(cardPng)
  .composite([
    { input: qrBuf, left: qrX, top: qrY },
    { input: await sharp(svgPath).png().toBuffer(), left: 0, top: 0 },
  ])
  .png()
  .toBuffer();

const framePng = await sharp(out, {
  raw: { width: size, height: size, channels: 4 },
})
  .png()
  .toBuffer();

await sharp(framePng)
  .composite([{ input: cardPng, left: inner.x, top: inner.y }])
  .png()
  .toFile(join(root, "public/landing/altatab-wooden-stand-flat-wood.png"));

console.log("wrote even flat wooden frame");
