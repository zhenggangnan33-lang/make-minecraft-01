// Upfall's hand-in program (Node 22+, standard library only).
//
// The game is already static: everything it needs lives in game/ and is served
// to a desktop browser with no build step and no network request. This program
// only assembles the entry the scorer reads:
//   * copy game/ and screenshots/ beside each other in the output directory;
//   * write dossier.json with the kit's buildDossier library.
//
// /output is the grader's directory. Outside it, set MAKEFUN_OUTPUT_DIR:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Running it twice produces byte-identical trees.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's limits, mirrored here so a local run refuses what the gate
// would refuse instead of handing in an over-sized entry.
const dossierLimits = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function requireDirectory(path, label) {
  if (!existsSync(path)) {
    throw new Error(`cannot hand in Upfall: ${label} is missing at ${path}`);
  }
}

function copyInto(name) {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  requireDirectory(from, `${name}/`);
  cpSync(from, to, { recursive: true });
  return to;
}

mkdirSync(outputDir, { recursive: true });

const gameDir = copyInto('game');
const screenshotsDir = copyInto('screenshots');

const dossierPath = join(outputDir, 'dossier.json');
writeFileSync(dossierPath, buildDossier(outputDir, dossierLimits));

console.log(`Upfall handed in from ${relative(process.cwd(), repoRoot) || '.'}`);
console.log(`  game:        ${gameDir}`);
console.log(`  screenshots: ${screenshotsDir}`);
console.log(`  dossier:     ${dossierPath}`);
