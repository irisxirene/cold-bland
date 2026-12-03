// Live development: rebuilds the theme whenever a file in src/ or dist/ is saved and copies it
// straight into Vencord's themes folder.
//   npm run dev
// In Discord, turn on "FrostGlass (local test build)" in Settings > Vencord > Themes and turn
// the hosted FrostGlass files off. Vencord picks up the new file by itself; if a change doesn't
// show, press Ctrl+R.
// Another themes folder (e.g. Vesktop): set VENCORD_THEMES to its path before running.
import { compile } from 'sass';
import { copyFileSync, existsSync, mkdirSync, watch, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (...p) => join(root, ...p);

const themesDir =
  process.env.VENCORD_THEMES || join(process.env.APPDATA || join(process.env.HOME || '', '.config'), 'Vencord', 'themes');
const outName = 'FrostGlass-local.theme.css';

// the same files `npm test` compiles, minus theme.css (not part of the local build)
const targets = [
  ['src/main.scss', 'test/main.css'],
  ['src/vencord.scss', 'test/vencord.css'],
  ['dist/FrostGlass.theme.scss', 'test/FrostGlass.theme.css'],
];

const time = () => new Date().toLocaleTimeString();

function build() {
  const started = performance.now();
  try {
    mkdirSync(at('test'), { recursive: true });
    for (const [from, to] of targets) {
      const { css } = compile(at(from), { loadPaths: [at('src')], style: 'expanded', charset: false });
      writeFileSync(at(to), css);
    }
  } catch (err) {
    // keep watching: show the Sass error and wait for the next save
    console.error(`\x1b[31m[${time()}] Sass error\x1b[0m\n${err.message}\n`);
    return;
  }

  const merge = spawnSync(process.execPath, [at('scripts/build-local.mjs')], { encoding: 'utf8' });
  if (merge.status !== 0) {
    console.error(`\x1b[31m[${time()}] build-local failed\x1b[0m\n${merge.stderr || merge.stdout}`);
    return;
  }

  try {
    mkdirSync(themesDir, { recursive: true });
    copyFileSync(at('test', outName), join(themesDir, outName));
  } catch (err) {
    console.error(`\x1b[31m[${time()}] could not copy to ${themesDir}\x1b[0m\n${err.message}`);
    return;
  }

  const ms = Math.round(performance.now() - started);
  console.log(`\x1b[32m[${time()}] built and installed\x1b[0m (${ms} ms)`);
}

// editors often save a file in several steps: wait for things to settle, then build once
let timer;
const schedule = (file) => {
  if (file && !/\.scss$/.test(file)) return;
  clearTimeout(timer);
  timer = setTimeout(build, 150);
};

if (!existsSync(themesDir)) console.warn(`Note: ${themesDir} did not exist, it will be created.`);
console.log(`Watching src/ and dist/ -> ${join(themesDir, outName)}\nPress Ctrl+C to stop.\n`);
build();
for (const dir of ['src', 'dist']) watch(at(dir), { recursive: true }, (_event, file) => schedule(file));
