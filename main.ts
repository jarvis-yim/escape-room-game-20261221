// The Clockmaker's Vault (make.fun best-escape-room-game-20261221-1600).
// Hands the entry in: copies game/ and screenshots/ beside this file into
// the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR locally)
// and writes dossier.json with the vendored make.fun library.
//
// The output directory itself is a mount point in the grader, so it must
// never be deleted — only the entries inside it are cleared before copying.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:    node serve.ts   then open the printed localhost address.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Create the output dir if needed, then clear only its contents.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: refuse locally what the scorer would refuse, so a local
// run surfaces problems before submission.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: buildDossier refused this entry: ${err.message}`);
  console.error('Check: <=4 screenshots, each <=256 KiB PNG/JPEG; game/index.html present; game/ file count and size within caps.');
  process.exitCode = 1;
}
