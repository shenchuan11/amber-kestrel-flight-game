// main.ts — hand-in program for Amber Kestrel: Valley Post Run.
//
// Run with Node 22.18+ (standard library only, no install step):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// It copies this repository's game/ (the static, offline flight game) and
// screenshots/ (four real renders of the game's own code) into the output
// directory — /output in the grader, MAKEFUN_OUTPUT_DIR elsewhere — and
// writes dossier.json there with buildDossier from the vendored make.fun
// kit library in vendor/makefun-game.ts. The output is deterministic:
// running it twice writes byte-identical files.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps: dossier text, screenshot count/size, and the size of
// game/ beside the output directory's own entry cap.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`amber-kestrel hand-in: ${message}`);
  process.exit(1);
}

function checkDeliverables(): string[] {
  const gameIndex = join(repoRoot, 'game', 'index.html');
  if (!existsSync(gameIndex)) fail('game/index.html is missing');
  if (statSync(gameIndex).size > 1024 * 1024) fail('game/index.html is over 1 MiB');

  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(shotsDir)) fail('screenshots/ is missing');
  const shots = readdirSync(shotsDir)
    .filter((name) => /\.(png|jpe?g)$/i.test(name) && !name.startsWith('.'))
    .sort();
  if (shots.length < 3 || shots.length > 4) {
    fail(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > 262144) fail(`screenshots/${name} is ${bytes} bytes, over the 256 KiB cap`);
  }
  if (!existsSync(join(repoRoot, 'vendor', 'makefun-game.ts'))) {
    fail('vendor/makefun-game.ts is missing');
  }
  return shots;
}

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, force: true });
}

function main(): void {
  const shots = checkDeliverables();
  mkdirSync(outputDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
  copyTree(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));

  let dossier: string;
  try {
    dossier = buildDossier(outputDir, caps);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(
    `amber-kestrel: copied game/ and ${shots.length} screenshots (${shots.join(', ')}) `
    + `to ${outputDir}; dossier.json is ${Buffer.byteLength(dossier)} bytes.`,
  );
}

main();
