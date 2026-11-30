// Emberfall Isle — the hand-in program for the make.fun best-survival-game
// bounty (Node 22, standard library only). The game itself is plain static
// files under game/ (index.html plus its ES modules, no library, no network
// request), and the screenshots of it sit in screenshots/. This program is
// the courier: it copies both folders from beside this file into the output
// directory and writes dossier.json there, the summary the judge reads,
// using the vendored make.fun library.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs this program twice and the two runs must write the same
// bytes, so nothing here depends on the clock, on chance, or on the order
// a directory happens to be listed in.

import { cpSync, existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit states them: the dossier text is capped
// at 160 KiB, at most 4 screenshots of 256 KiB each, game/ at most 993 files
// and directories and 48 MiB in all. Anything over a cap is refused below
// rather than handed in half-broken.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry() {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

// A short, plain-English note when the dossier cannot be built: which cap
// or rule the entry breaks, so the builder can fix it before submitting.
function refusalNote(err: Error): string {
  const lines: string[] = [`main.ts: no dossier.json written: ${err.message}`];
  const gameDir = join(out, 'game');
  try {
    if (!lstatSync(gameDir).isDirectory()) lines.push('  game/ is missing or not a directory');
  } catch {
    lines.push('  game/ is missing or not a directory');
  }
  const shotsDir = join(out, 'screenshots');
  try {
    if (!lstatSync(shotsDir).isDirectory()) lines.push('  screenshots/ is missing or not a directory');
  } catch {
    lines.push('  screenshots/ is missing or not a directory');
  }
  return lines.join('\n');
}

copyEntry();
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalNote(err));
  process.exitCode = 1;
}
