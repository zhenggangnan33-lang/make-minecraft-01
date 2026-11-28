// Upfall's entrypoint (Node 22, standard library only). It checks the entry against the
// scorer's caps before it hands anything in, copies game/ and screenshots/ to /output, and
// writes dossier.json with the vendored make.fun library. Run it with
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and serve the game locally with `node serve.ts`.
//
// The checks are the ones the sealed scorer applies (reference/gate.json): a game of at most
// 993 files and 48 MiB with no path over 1000 bytes, an index.html of at most 1 MiB, one to
// four screenshots of at most 256 KiB each. Failing here is better than failing intake, so a
// violation prints every problem it found and exits non-zero.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const gameDir = join(here, "game");
const shotsDir = join(here, "screenshots");

type Image = { name: string; bytes: number; width: number; height: number };

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(full));
    else if (entry.isFile()) found.push(full);
  }
  return found;
}

// JPEG's frame header carries the picture size; the first SOFn marker wins.
function jpegSize(buf: Buffer): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = buf.readUInt16BE(i + 2);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + length;
  }
  return null;
}

function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function measure(file: string): Image | null {
  const buf = readFileSync(file);
  const size = file.toLowerCase().endsWith(".png") ? pngSize(buf) : jpegSize(buf);
  if (size === null) return null;
  return { name: relative(shotsDir, file).split(sep).join("/"), bytes: buf.length, ...size };
}

const problems: string[] = [];

// ---- game/ ----
const gameFiles = existsSync(gameDir) ? walk(gameDir) : [];
let gameBytes = 0;
for (const file of gameFiles) {
  const stats = statSync(file);
  gameBytes += stats.size;
  const rel = relative(gameDir, file).split(sep).join("/");
  if (Buffer.byteLength(rel, "utf8") > CAPS.game_path_max_bytes) {
    problems.push(`game/${rel}: the path is longer than ${CAPS.game_path_max_bytes} bytes`);
  }
}
if (gameFiles.length === 0) problems.push("game/ is missing or empty");
if (gameFiles.length > CAPS.game_max_files) problems.push(`game/ holds ${gameFiles.length} files, over ${CAPS.game_max_files}`);
if (gameBytes > CAPS.game_max_bytes) problems.push(`game/ holds ${gameBytes} bytes, over ${CAPS.game_max_bytes}`);

const indexPath = join(gameDir, "index.html");
if (!existsSync(indexPath)) {
  problems.push("game/index.html is missing");
} else if (statSync(indexPath).size > 1048576) {
  problems.push("game/index.html is over 1 MiB");
}

// ---- screenshots/ ----
const shotFiles = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((n) => /\.(png|jpe?g)$/i.test(n)).map((n) => join(shotsDir, n)).sort()
  : [];
if (shotFiles.length === 0) problems.push("screenshots/ holds no PNG or JPEG");
if (shotFiles.length > CAPS.screenshots.max) problems.push(`screenshots/ holds ${shotFiles.length}, over ${CAPS.screenshots.max}`);
const images: Image[] = [];
for (const file of shotFiles) {
  const measured = measure(file);
  if (measured === null) {
    problems.push(`${file.slice(here.length)}: not a readable PNG or JPEG`);
    continue;
  }
  if (measured.bytes > CAPS.screenshots.max_bytes) {
    problems.push(`${measured.name}: ${measured.bytes} bytes, over ${CAPS.screenshots.max_bytes}`);
  }
  if (Math.max(measured.width, measured.height) > 1280) problems.push(`${measured.name}: long side ${Math.max(measured.width, measured.height)} over 1280`);
  if (Math.min(measured.width, measured.height) < 480) problems.push(`${measured.name}: short side ${Math.min(measured.width, measured.height)} under 480`);
  images.push(measured);
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`problem: ${problem}`);
  console.error("nothing was written; fix the problems above and run main.ts again");
  process.exit(1);
}

// ---- hand in ----
rmSync(join(out, "game"), { recursive: true, force: true });
rmSync(join(out, "screenshots"), { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
cpSync(shotsDir, join(out, "screenshots"), { recursive: true });

writeFileSync(join(out, "dossier.json"), buildDossier(out, CAPS));

console.log(`game/: ${gameFiles.length} files, ${(gameBytes / 1024).toFixed(1)} KiB`);
for (const image of images) {
  console.log(`cover ${image.name}: ${image.width}x${image.height}, ${(image.bytes / 1024).toFixed(1)} KiB`);
}
console.log(`wrote ${join(out, "dossier.json")}`);
