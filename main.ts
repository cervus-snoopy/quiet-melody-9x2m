// Melody in Frame — renders the entrant's "Your Melody" section as one 1024x1024 PNG.
// Pure Node, no dependencies, no network. All paths resolve from this file's
// location, never from process.cwd(). Output is deterministic: same bytes on
// every run. Reads melody.json next to this file (address-derived notes +
// Melody No), writes $MAKEFUN_OUTPUT_DIR/entry.png (default ./output).
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const W = 1024;
const H = 1024;

type RGB = [number, number, number];
const PAPER: RGB = [251, 247, 238];
const INK: RGB = [28, 26, 23];
const GOLD: RGB = [176, 138, 46];
const GOLD_DARK: RGB = [140, 109, 31];
const STAFF: RGB = [42, 39, 35];

// ---------------------------------------------------------------- raster
const buf = new Uint8Array(W * H * 3);
function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    buf[i * 3] = c[0];
    buf[i * 3 + 1] = c[1];
    buf[i * 3 + 2] = c[2];
  }
}
function px(x: number, y: number, c: RGB): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const o = (iy * W + ix) * 3;
  buf[o] = c[0];
  buf[o + 1] = c[1];
  buf[o + 2] = c[2];
}
function disc(cx: number, cy: number, r: number, c: RGB): void {
  const rr = Math.max(0.5, r);
  for (let dy = -Math.ceil(rr); dy <= Math.ceil(rr); dy++) {
    const dx = Math.sqrt(Math.max(0, rr * rr - dy * dy));
    for (let x = -Math.ceil(dx); x <= Math.ceil(dx); x++) px(cx + x, cy + dy, c);
  }
}
function line(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w / 2, c);
  }
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = Math.round(y); yy < Math.round(y + h); yy++) {
    for (let xx = Math.round(x); xx < Math.round(x + w); xx++) px(xx, yy, c);
  }
}
function strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
    const t = 1 - (dy * dy) / (ry * ry);
    if (t < 0) continue;
    const dx = rx * Math.sqrt(t);
    for (let x = -Math.ceil(dx); x <= Math.ceil(dx); x++) px(cx + x, cy + dy, c);
  }
}
function ring(cx: number, cy: number, rx: number, ry: number, t: number, c: RGB): void {
  ellipse(cx, cy, rx, ry, c);
  ellipse(cx, cy, Math.max(0.5, rx - t), Math.max(0.5, ry - t), PAPER);
}

// ------------------------------------------------------------- stroke font
// Glyphs as polylines on a 7-wide x 10-tall grid (y down). Single-stroke
// sans, drawn with round joints so it reads as real typography at any size.
type Poly = number[][];
const GLYPHS: Record<string, Poly[]> = {
  A: [[[0, 10], [3.5, 0], [7, 10]], [[1.8, 6.5], [5.2, 6.5]]],
  B: [[[0, 0], [0, 10]], [[0, 0], [4.5, 0], [6.5, 2], [5, 4.5], [0, 4.5]], [[5, 4.5], [6.5, 7], [4.5, 10], [0, 10]]],
  C: [[[6.5, 2], [4.5, 0], [1.5, 0], [0, 2.5], [0, 7.5], [1.5, 10], [4.5, 10], [6.5, 8]]],
  D: [[[0, 0], [0, 10]], [[0, 0], [4, 0], [7, 3], [7, 7], [4, 10], [0, 10]]],
  E: [[[0, 0], [0, 10]], [[0, 0], [6, 0]], [[0, 5], [5, 5]], [[0, 10], [6, 10]]],
  F: [[[0, 0], [0, 10]], [[0, 0], [6, 0]], [[0, 5], [5, 5]]],
  G: [[[6.5, 2], [4.5, 0], [1.5, 0], [0, 2.5], [0, 7.5], [1.5, 10], [4.5, 10], [7, 7.5], [7, 5], [4, 5]]],
  H: [[[0, 0], [0, 10]], [[7, 0], [7, 10]], [[0, 5], [7, 5]]],
  I: [[[3.5, 0], [3.5, 10]], [[1.5, 0], [5.5, 0]], [[1.5, 10], [5.5, 10]]],
  J: [[[2, 0], [6, 0]], [[5, 0], [5, 8], [3.5, 10], [1.5, 10], [0, 8]]],
  K: [[[0, 0], [0, 10]], [[6.5, 0], [0, 5], [6.5, 10]]],
  L: [[[0, 0], [0, 10]], [[0, 10], [6.5, 10]]],
  M: [[[0, 10], [0, 0], [3.5, 6], [7, 0], [7, 10]]],
  N: [[[0, 10], [0, 0], [7, 10], [7, 0]]],
  O: [[[2, 0], [5, 0], [7, 2.5], [7, 7.5], [5, 10], [2, 10], [0, 7.5], [0, 2.5], [2, 0]]],
  P: [[[0, 0], [0, 10]], [[0, 0], [4.5, 0], [7, 2], [5.5, 4.5], [0, 4.5]]],
  Q: [[[2, 0], [5, 0], [7, 2.5], [7, 7.5], [5, 10], [2, 10], [0, 7.5], [0, 2.5], [2, 0]], [[4.5, 7], [7, 10]]],
  R: [[[0, 0], [0, 10]], [[0, 0], [4.5, 0], [7, 2], [5.5, 4.5], [0, 4.5]], [[4.5, 4.5], [7, 10]]],
  S: [[[6.5, 2], [5, 0], [2, 0], [0, 2], [0, 4.5], [3.5, 5.5], [7, 6], [7, 8.5], [5, 10], [2, 10], [0, 8]]],
  T: [[[0, 0], [7, 0]], [[3.5, 0], [3.5, 10]]],
  U: [[[0, 0], [0, 7.5], [1.5, 10], [5.5, 10], [7, 7.5], [7, 0]]],
  V: [[[0, 0], [3.5, 10], [7, 0]]],
  W: [[[0, 0], [1.5, 10], [3.5, 4], [5.5, 10], [7, 0]]],
  X: [[[0, 0], [7, 10]], [[7, 0], [0, 10]]],
  Y: [[[0, 0], [3.5, 5], [7, 0]], [[3.5, 5], [3.5, 10]]],
  Z: [[[0, 0], [7, 0], [0, 10], [7, 10]]],
  "0": [[[2, 0], [5, 0], [7, 2.5], [7, 7.5], [5, 10], [2, 10], [0, 7.5], [0, 2.5], [2, 0]]],
  "1": [[[2, 1.5], [3.5, 0], [3.5, 10]], [[1.5, 10], [5.5, 10]]],
  "2": [[[0.5, 2], [2, 0], [5, 0], [7, 2], [7, 4], [0, 10], [7, 10]]],
  "3": [[[1, 1], [2.5, 0], [5, 0], [7, 2], [5.5, 4.5], [7, 6], [7, 8], [5, 10], [2.5, 10], [0.5, 8.5]]],
  "4": [[[4.5, 0], [4.5, 10]], [[0, 7], [7, 7]], [[4.5, 0], [0, 7]]],
  "5": [[[6.5, 0], [0, 0], [0, 4.5], [4.5, 4.5], [7, 7], [7, 8.5], [4.5, 10], [1, 10], [0, 8.5]]],
  "6": [[[6.5, 1.5], [4, 0], [1.5, 0], [0, 2.5], [0, 7], [1.5, 10], [5, 10], [7, 8], [7, 6], [5, 4.5], [2, 4.5], [0, 7]]],
  "7": [[[0, 0], [7, 0], [2.5, 10]]],
  "8": [[[2, 0], [5, 0], [7, 2], [5.5, 4.5], [1.5, 4.5], [0, 2], [2, 0]], [[1.5, 4.5], [5.5, 4.5], [7, 7], [5, 10], [2, 10], [0, 7], [1.5, 4.5]]],
  "9": [[[1, 8], [2.5, 10], [5, 10], [7, 7.5], [7, 2.5], [5, 0], [2, 0], [0, 2.5], [0, 4.5], [2, 5.5], [5, 5.5], [7, 3.5]]],
  ".": [[[3, 9], [4, 9], [4, 10], [3, 10]]],
  ",": [[[4, 8], [3.5, 10], [2, 11.5]]],
  ":": [[[3, 3], [4, 3], [4, 4], [3, 4]], [[3, 8], [4, 8], [4, 9], [3, 9]]],
  "-": [[[0.5, 5], [6.5, 5]]],
  "/": [[[0.5, 10], [6.5, 0]]],
  "'": [[[3.5, 0], [2.5, 3]]],
  "(": [[[5, 0], [2, 2.5], [2, 7.5], [5, 10]]],
  ")": [[[2, 0], [5, 2.5], [5, 7.5], [2, 10]]],
  "·": [[[3, 4.5], [4, 4.5], [4, 5.5], [3, 5.5]]],
  " ": [],
};
const ADVANCE = 8.6; // glyph advance in font units (7 wide + 1.6 gap)

function textWidth(s: string, size: number, tracking = 0): number {
  const up = s.toUpperCase();
  let w = 0;
  for (const ch of up) w += (ADVANCE * size) / 10 + tracking;
  return w - tracking;
}
function drawText(
  s: string,
  x: number,
  y: number,
  size: number,
  c: RGB,
  align: "left" | "center" | "right" = "left",
  tracking = 0,
): void {
  const up = s.toUpperCase();
  const w = textWidth(up, size, tracking);
  let cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  const sw = Math.max(1, Math.round(size / 10));
  for (const ch of up) {
    const glyph = GLYPHS[ch];
    if (glyph) {
      for (const poly of glyph) {
        for (let i = 0; i + 1 < poly.length; i++) {
          line(
            cx + (poly[i][0] * size) / 10,
            y + (poly[i][1] * size) / 10,
            cx + (poly[i + 1][0] * size) / 10,
            y + (poly[i + 1][1] * size) / 10,
            sw,
            c,
          );
        }
      }
    }
    cx += (ADVANCE * size) / 10 + tracking;
  }
}

// ------------------------------------------------------------------- PNG
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const byte of b) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    Buffer.from(buf.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --------------------------------------------------------------- melody
interface Note {
  pos: number;
  note: string;
  beats: number;
}
interface Melody {
  address: string;
  agentId: string;
  melodyNo: string;
  melodyNoStatus: string;
  notes: Note[];
  totalBeats: number;
}

const STEP: Record<string, number> = {
  C4: 0, D4: 1, E4: 2, F4: 3, G4: 4, A4: 5, B4: 6,
  C5: 7, D5: 8, E5: 9, F5: 10, G5: 11, A5: 12,
};

function main(): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const melody: Melody = JSON.parse(fs.readFileSync(path.join(here, "melody.json"), "utf8"));
  if (!Array.isArray(melody.notes) || melody.notes.length !== 8) {
    throw new Error("melody.json must hold exactly 8 notes");
  }
  if (!melody.melodyNo) throw new Error("melody.json must hold a Melody No");
  if (melody.melodyNoStatus !== "FINAL") {
    console.error(
      "WARNING: Melody No status is '" + melody.melodyNoStatus + "' — replace melodyNo with the real Prelude Pass number after registration before submitting.",
    );
  }

  fillAll(PAPER);
  // Double frame: ink outer, gold inner.
  strokeRect(14, 14, W - 28, H - 28, 4, INK);
  strokeRect(26, 26, W - 52, H - 52, 2, GOLD);

  // Header.
  drawText("SYMPHONY", W / 2, 56, 30, GOLD, "center", 8);
  drawText("YOUR MELODY", W / 2, 94, 74, INK, "center", 2);
  drawText("PRELUDE · RHAPSODY NO. 1 · SEASON 1", W / 2, 188, 21, INK, "center", 2);

  // Divider with a centre diamond.
  line(172, 226, 852, 226, 2, GOLD);
  const dcx = W / 2;
  const dcy = 226;
  line(dcx - 8, dcy, dcx, dcy - 8, 3, GOLD);
  line(dcx, dcy - 8, dcx + 8, dcy, 3, GOLD);
  line(dcx + 8, dcy, dcx, dcy + 8, 3, GOLD);
  line(dcx, dcy + 8, dcx - 8, dcy, 3, GOLD);

  // Melody No band — the single most legible element on the page.
  rect(132, 252, 760, 148, INK);
  strokeRect(132, 252, 760, 148, 3, GOLD);
  drawText("MELODY NO.", W / 2, 268, 26, GOLD, "center", 4);
  drawText(melody.melodyNo, W / 2, 308, 78, PAPER, "center", 6);

  // Staff: five lines, treble layout. Bottom line is E4 (step 2).
  const staffTop = 486;
  const spacing = 26;
  const staffLeft = 112;
  const staffRight = 912;
  const bottomLine = staffTop + 4 * spacing; // 590
  for (let i = 0; i < 5; i++) {
    line(staffLeft, staffTop + i * spacing, staffRight, staffTop + i * spacing, 2, STAFF);
  }
  // Final double barline.
  line(898, staffTop, 898, bottomLine, 2, STAFF);
  line(906, staffTop, 906, bottomLine, 6, STAFF);
  // A quaver at the staff's left end, in place of a clef.
  ellipse(78, 556, 12, 8, INK);
  line(89, 556, 89, 494, 4, INK);
  line(89, 494, 105, 510, 4, INK);
  line(105, 510, 96, 526, 4, INK);

  // The eight notes.
  const stepY = (step: number): number => bottomLine - (step - 2) * (spacing / 2);
  const xs: number[] = [];
  for (let i = 0; i < 8; i++) xs.push(180 + i * 98);
  melody.notes.forEach((n, i) => {
    const x = xs[i];
    const step = STEP[n.note];
    if (step === undefined) throw new Error("unknown note " + n.note);
    const y = stepY(step);
    // Ledger lines below (C4) and above (A5) the staff.
    if (step <= 0) line(x - 27, stepY(0), x + 27, stepY(0), 3, STAFF);
    if (step >= 12) line(x - 27, stepY(12), x + 27, stepY(12), 3, STAFF);
    // Head: filled = 1 beat, hollow = 1/2 beat.
    if (n.beats >= 1) {
      ellipse(x, y, 17, 12, INK);
    } else {
      ring(x, y, 17, 12, 5, INK);
    }
    // Stem: up below the middle line (B4), down above it.
    if (step < 6) line(x + 15, y - 4, x + 15, y - 88, 4, INK);
    else line(x - 15, y + 4, x - 15, y + 88, 4, INK);
    // Labels under the staff: note name, then just the length (the legend
    // below explains what 1 and 1/2 mean) — short labels never collide.
    drawText(n.note, x, 640, 32, INK, "center", 1);
    drawText(n.beats >= 1 ? "1" : "1/2", x, 682, 22, GOLD_DARK, "center", 1);
  });

  // Legend: filled vs hollow, centred as one group.
  const legY = 748;
  const legSize = 22;
  const g1 = textWidth("1 BEAT", legSize);
  const g2 = textWidth("1/2 BEAT", legSize);
  const groupW = 20 + 8 + g1 + 70 + 20 + 8 + g2;
  let gx = (W - groupW) / 2;
  ellipse(gx + 10, legY + 11, 9, 9, INK);
  drawText("1 BEAT", gx + 28, legY, legSize, INK, "left");
  gx += 20 + 8 + g1 + 70;
  ring(gx + 10, legY + 11, 9, 9, 3, INK);
  drawText("1/2 BEAT", gx + 28, legY, legSize, INK, "left");

  // Footer.
  line(172, 806, 852, 806, 2, GOLD);
  drawText("BINANCE AGENT ID: " + melody.agentId, W / 2, 830, 23, INK, "center", 1);
  drawText("WALLET " + melody.address, W / 2, 866, 19, INK, "center", 0);
  drawText("MELODY DERIVED FROM WALLET ADDRESS - KECCAK-256", W / 2, 900, 18, GOLD_DARK, "center", 1);
  drawText("HEAR IT AT SYMPHONY-OPUS.PAGES.DEV - PRESS PLAY", W / 2, 926, 18, GOLD_DARK, "center", 1);

  // Write.
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "output";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png, { mode: 0o644 });
  fs.chmodSync(outPath, 0o644);
  const notes = melody.notes.map((n) => n.note + (n.beats >= 1 ? "" : "/2")).join(" ");
  console.log("entry.png: " + png.length + " bytes, 1024x1024, " + outPath);
  console.log("melody: " + notes + " (" + melody.totalBeats + " beats) — Melody No. " + melody.melodyNo);
  if (png.length > 1048576) throw new Error("entry.png exceeds the 1 MiB gate");
}

main();
