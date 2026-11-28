// The block atlas: every tile is painted here, in code, at 16x16 pixels and nearest-filtered,
// so the game ships no images and loads nothing over the network.
import { BLOCKS } from "./config.js";

export const ATLAS = { cols: 8, tile: 16, rows: 4 };
export const ATLAS_W = ATLAS.cols * ATLAS.tile;
export const ATLAS_H = ATLAS.rows * ATLAS.tile;

function rgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function fill(ctx, x, y, colour, alpha = 1) {
  const [r, g, b] = rgb(colour);
  ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
  ctx.fillRect(x, y, 1, 1);
}

// A stable pseudo-random painter per pixel: no Math.random, so the atlas is identical every load.
function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function fleck(ctx, x, y, base, light, dark, seed, strength = 0.5) {
  const rnd = prng(seed);
  for (let py = 0; py < 16; py++) {
    for (let px = 0; px < 16; px++) {
      const n = rnd();
      const c = n < strength * 0.5 ? dark : n > 1 - strength * 0.5 ? light : base;
      fill(ctx, x + px, y + py, c);
    }
  }
}

const PAINTERS = [
  // 0 moss top
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x6a9440, 0x84b054, 0x4d7130, 11, 0.9);
    const rnd = prng(7);
    for (let i = 0; i < 14; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0x9ccf63, 0.7);
  },
  // 1 moss side (grass over dirt)
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x6b563a, 0x7d6644, 0x554430, 21, 0.55);
    const rnd = prng(31);
    for (let px = 0; px < 16; px++) {
      const depth = 3 + ((rnd() * 3) | 0);
      for (let py = 0; py < depth; py++) fill(ctx, x + px, y + py, py === depth - 1 ? 0x4d7130 : 0x6a9440);
    }
  },
  // 2 loam
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x6b563a, 0x7f6947, 0x4f4030, 41, 0.7);
    const rnd = prng(43);
    for (let i = 0; i < 9; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0x3d3125, 0.8);
  },
  // 3 emberstone top
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x96412c, 0xb3543a, 0x6d2c1e, 51, 0.8);
    const rnd = prng(53);
    for (let i = 0; i < 6; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0xff9d4d, 0.95);
  },
  // 4 emberstone side
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x7c3527, 0x94452f, 0x5b2519, 61, 0.7);
    const rnd = prng(63);
    for (let i = 0; i < 5; i++) {
      const px = (rnd() * 16) | 0;
      const py = (rnd() * 12) | 0;
      fill(ctx, x + px, y + py, 0xd9703a, 0.8);
      fill(ctx, x + px, y + py + 1, 0xa04a28, 0.8);
    }
  },
  // 5 glassmarsh
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x388a84, 0x54b3ab, 0x26635f, 71, 0.6);
    ctx.strokeStyle = "rgba(200,245,240,0.5)";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x + 2 + i * 5, y + 1);
      ctx.lineTo(x + 6 + i * 4, y + 15);
      ctx.stroke();
    }
  },
  // 6 glassmarsh top
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x4fb0a4, 0x7cd8c9, 0x357f78, 81, 0.7);
    const rnd = prng(83);
    for (let i = 0; i < 10; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0xd6fff8, 0.5);
  },
  // 7 deepstone
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x3a3e52, 0x4a4f68, 0x2a2d3c, 91, 0.75);
    const rnd = prng(93);
    for (let i = 0; i < 7; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0x5d6480, 0.7);
  },
  // 8 palewood top (rings)
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xd8d0b6, 0xe8e1ca, 0xb7ae94, 101, 0.45);
    ctx.strokeStyle = "rgba(120,108,84,0.55)";
    ctx.beginPath();
    ctx.arc(x + 8, y + 8, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 8, y + 8, 2.2, 0, Math.PI * 2);
    ctx.stroke();
  },
  // 9 palewood side (grain)
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xc3baa0, 0xd4ccb2, 0xa59c83, 111, 0.35);
    const rnd = prng(113);
    for (let py = 0; py < 16; py++) {
      if (rnd() < 0.42) {
        ctx.fillStyle = "rgba(122,108,84,0.45)";
        ctx.fillRect(x, y + py, 16, 1);
      }
    }
  },
  // 10 hangroot side
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x6b4a2c, 0x835c38, 0x513622, 121, 0.55);
    const rnd = prng(123);
    for (let i = 0; i < 7; i++) {
      const px = (rnd() * 16) | 0;
      ctx.fillStyle = "rgba(150,110,64,0.75)";
      ctx.fillRect(x + px, y, 1, 4 + ((rnd() * 11) | 0));
    }
  },
  // 11 hangroot top
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x8a6238, 0xa17a4a, 0x6a4a29, 131, 0.6);
    const rnd = prng(133);
    for (let i = 0; i < 8; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0xc79a5e, 0.55);
  },
  // 12 frostlace top
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xcfe6ef, 0xf2fbff, 0xa7c6d4, 141, 0.5);
    const rnd = prng(143);
    for (let i = 0; i < 9; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0xffffff, 0.9);
  },
  // 13 frostlace side
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xa9c9d6, 0xc6e3ee, 0x86a8b7, 151, 0.6);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 12);
    ctx.lineTo(x + 8, y + 4);
    ctx.lineTo(x + 13, y + 12);
    ctx.stroke();
  },
  // 14 vaultstone
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xb0a993, 0xc6bfa8, 0x948d78, 161, 0.55);
    const rnd = prng(163);
    for (let i = 0; i < 6; i++) {
      const px = (rnd() * 13) | 0;
      const py = (rnd() * 13) | 0;
      ctx.fillStyle = "rgba(120,112,94,0.6)";
      ctx.fillRect(x + px, y + py, 3, 1);
    }
  },
  // 15 riftshale
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x4a4560, 0x5d5678, 0x332f45, 171, 0.7);
    ctx.strokeStyle = "rgba(150,200,255,0.35)";
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 0);
    ctx.lineTo(x + 7, y + 8);
    ctx.lineTo(x + 4, y + 15);
    ctx.moveTo(x + 7, y + 8);
    ctx.lineTo(x + 14, y + 5);
    ctx.stroke();
  },
  // 16 amberglass
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xe89433, 0xffbd5e, 0xb86a1c, 181, 0.5);
    const rnd = prng(183);
    for (let i = 0; i < 8; i++) fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), 0xfff0c8, 0.95);
    ctx.strokeStyle = "rgba(255,240,190,0.6)";
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 13);
    ctx.lineTo(x + 9, y + 2);
    ctx.stroke();
  },
  // 17 lumenmoss
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x2f5f4a, 0x3f7a5e, 0x224738, 191, 0.6);
    const rnd = prng(193);
    for (let i = 0; i < 22; i++) {
      fill(ctx, x + ((rnd() * 16) | 0), y + ((rnd() * 16) | 0), rnd() < 0.5 ? 0xb6fff2 : 0x6fe3c0, 0.95);
    }
  },
  // 18 paleplank
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xc9b48c, 0xdcc9a2, 0xab9870, 201, 0.4);
    ctx.fillStyle = "rgba(110,92,66,0.55)";
    for (let py = 3; py < 16; py += 5) ctx.fillRect(x, y + py, 16, 1);
    ctx.fillRect(x + 5, y, 1, 16);
  },
  // 19 emberbrick
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x9d4b2b, 0xb85c36, 0x7d3820, 211, 0.45);
    ctx.fillStyle = "rgba(60,34,24,0.7)";
    ctx.fillRect(x, y + 7, 16, 1);
    ctx.fillRect(x, y + 15, 16, 1);
    ctx.fillRect(x + 7, y, 1, 7);
    ctx.fillRect(x + 3, y + 8, 1, 8);
    ctx.fillRect(x + 12, y + 8, 1, 8);
  },
  // 20 spare: rift dust
  (ctx, x, y) => {
    fleck(ctx, x, y, 0x2b2740, 0x3a3555, 0x1d1a2c, 221, 0.6);
  },
  // 21 quartzvein
  (ctx, x, y) => {
    fleck(ctx, x, y, 0xd9d3c1, 0xf0ead8, 0xb5ae9a, 231, 0.45);
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 14);
    ctx.lineTo(x + 8, y + 7);
    ctx.lineTo(x + 6, y + 1);
    ctx.stroke();
  },
];

export function buildAtlasCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#101018";
  ctx.fillRect(0, 0, ATLAS_W, ATLAS_H);
  for (let t = 0; t < PAINTERS.length; t++) {
    const x = (t % ATLAS.cols) * ATLAS.tile;
    const y = Math.floor(t / ATLAS.cols) * ATLAS.tile;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, ATLAS.tile, ATLAS.tile);
    ctx.clip();
    PAINTERS[t](ctx, x, y);
    ctx.restore();
  }
  return canvas;
}

export function tileUV(tile) {
  const col = tile % ATLAS.cols;
  const row = Math.floor(tile / ATLAS.cols);
  const pad = 0.35 / ATLAS_W;
  const u0 = (col * ATLAS.tile) / ATLAS_W + pad;
  const u1 = ((col + 1) * ATLAS.tile) / ATLAS_W - pad;
  const v1 = 1 - (row * ATLAS.tile) / ATLAS_H - pad;
  const v0 = 1 - ((row + 1) * ATLAS.tile) / ATLAS_H + pad;
  return [u0, v0, u1, v1];
}

export function isSolid(id) {
  return id !== 0;
}

export function isGlow(id) {
  const b = BLOCKS[id];
  return Boolean(b && b.glow && b.glow > 0.4);
}

export function blockName(id) {
  const b = BLOCKS[id];
  return b ? b.name : "Air";
}
