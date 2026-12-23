#!/usr/bin/env node
// hero-2048.svg — expectimax solver(s) really playing 2048, baked into SMIL.
//
// Usage:
//   node scripts/build-2048.mjs                      # 2 seeded games (7, 777) -> hero-2048.svg
//   node scripts/build-2048.mjs --out=hero.svg       # same, different file name (live repo)
//   node scripts/build-2048.mjs --random             # fresh random games (retries until a game reaches 128)
//   options: --seeds=7,777  --runs=2  --moves=72  --depth=3  --min-max=128  --out=file.svg
//
// No dependencies. Each run is simulated here (depth-3 expectimax with a real
// spawn RNG) and every slide, merge, spawn and score step becomes a keyframe.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';
import { MONO, SANS, PAL, fmt, rng, cardOpen, cardClose, eyebrow, discrete, animate } from './_util.mjs';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return def;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
};
const MOVES = +opt('moves', 72);
const DEPTH = +opt('depth', 3);
const RUNS = +opt('runs', 2);
const STEP = +opt('step', 0.18);
const MIN_MAX = +opt('min-max', 128);
const OUT = opt('out', 'hero-2048.svg');
const RANDOM = argv.includes('--random');
const SEEDS_ARG = opt('seeds', null);

const INTRO = 0.75; // board fades in, two tiles spawn
const SLIDE = +(STEP * 0.45).toFixed(3); // 0.081
const MERGE_AT = +(SLIDE + 0.012).toFixed(3);
const SPAWN_AT = +(SLIDE + 0.06).toFixed(3);
const OUTRO = 1.05; // hold + fade before the next game

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

// Directions: 0 left, 1 right, 2 up, 3 down. Each line is ordered from the
// edge the tiles slide towards.
const LINES = [];
for (let r = 0; r < 4; r++) LINES.push([r * 4, r * 4 + 1, r * 4 + 2, r * 4 + 3]);
for (let r = 0; r < 4; r++) LINES.push([r * 4 + 3, r * 4 + 2, r * 4 + 1, r * 4]);
for (let c = 0; c < 4; c++) LINES.push([c, c + 4, c + 8, c + 12]);
for (let c = 0; c < 4; c++) LINES.push([c + 12, c + 8, c + 4, c]);

function slide(board, dir) {
  const nb = board.slice();
  let moved = false, gained = 0;
  for (let li = 0; li < 4; li++) {
    const idx = LINES[dir * 4 + li];
    const nz = [];
    for (const k of idx) if (board[k]) nz.push(board[k]);
    const out = [];
    let i = 0;
    while (i < nz.length) {
      if (i + 1 < nz.length && nz[i] === nz[i + 1]) { out.push(nz[i] * 2); gained += nz[i] * 2; i += 2; }
      else { out.push(nz[i]); i++; }
    }
    while (out.length < 4) out.push(0);
    for (let k = 0; k < 4; k++) {
      if (nb[idx[k]] !== out[k]) moved = true;
      nb[idx[k]] = out[k];
    }
  }
  return { board: nb, moved, gained };
}

const LOG = [0];
for (let v = 2; v <= 1 << 20; v *= 2) LOG[v] = Math.log2(v);

// Heuristic: empties + smoothness + monotonicity + a little for big tiles.
function evaluate(b) {
  let empty = 0, sum = 0, smooth = 0, mono = 0;
  for (let i = 0; i < 16; i++) {
    const v = b[i];
    if (!v) { empty++; continue; }
    sum += LOG[v];
  }
  for (let r = 0; r < 4; r++) {
    let inc = 0, dec = 0;
    for (let c = 0; c < 4; c++) {
      const v = b[r * 4 + c];
      if (c === 3) continue;
      const w = b[r * 4 + c + 1];
      if (v && w) {
        smooth -= Math.abs(LOG[v] - LOG[w]);
        if (v > w) dec += LOG[v] - LOG[w]; else inc += LOG[w] - LOG[v];
      }
    }
    mono -= Math.min(inc, dec);
  }
  for (let c = 0; c < 4; c++) {
    let inc = 0, dec = 0;
    for (let r = 0; r < 4; r++) {
      const v = b[r * 4 + c];
      if (r === 3) continue;
      const w = b[(r + 1) * 4 + c];
      if (v && w) {
        smooth -= Math.abs(LOG[v] - LOG[w]);
        if (v > w) dec += LOG[v] - LOG[w]; else inc += LOG[w] - LOG[v];
      }
    }
    mono -= Math.min(inc, dec);
  }
  return 2.7 * empty + smooth + mono + 0.1 * sum;
}

function chanceValue(b, d, memoP, memoC) {
  const key = b.join(',') + '|' + d;
  const hit = memoC.get(key);
  if (hit !== undefined) return hit;
  let empty = 0;
  for (let i = 0; i < 16; i++) if (!b[i]) empty++;
  if (empty === 0) return evaluate(b);
  let total = 0;
  const nb = b.slice();
  for (let i = 0; i < 16; i++) {
    if (b[i]) continue;
    nb[i] = 2; total += 0.9 * playerValue(nb, d, memoP, memoC);
    nb[i] = 4; total += 0.1 * playerValue(nb, d, memoP, memoC);
    nb[i] = 0;
  }
  const v = total / empty;
  memoC.set(key, v);
  return v;
}

function playerValue(b, d, memoP, memoC) {
  if (d === 0) return evaluate(b);
  const key = b.join(',') + '|' + d;
  const hit = memoP.get(key);
  if (hit !== undefined) return hit;
  let best = -Infinity;
  for (let dir = 0; dir < 4; dir++) {
    const res = slide(b, dir);
    if (!res.moved) continue;
    const v = chanceValue(res.board, d - 1, memoP, memoC);
    if (v > best) best = v;
  }
  if (best === -Infinity) best = evaluate(b) - 1000;
  memoP.set(key, best);
  return best;
}

function aiMove(b, depth) {
  const memoP = new Map(), memoC = new Map();
  let best = -Infinity, bestDir = -1;
  for (let dir = 0; dir < 4; dir++) {
    const res = slide(b, dir);
    if (!res.moved) continue;
    const v = chanceValue(res.board, depth - 1, memoP, memoC);
    if (v > best) { best = v; bestDir = dir; }
  }
  return bestDir;
}

// ---------------------------------------------------------------------------
// Play one seed; times are relative to the start of its run
// ---------------------------------------------------------------------------

function simulate(seed) {
  const rnd = rng(seed);
  const tiles = [];
  let boots = 0;
  let grid = new Array(16).fill(null);
  let board = new Int32Array(16);

  function addTile(value, slot, born) {
    const t = { id: ++boots, value, born, died: null, path: [{ t: 0, slot }] };
    tiles.push(t);
    return t;
  }
  function spawnFromBoard(empties, born) {
    const slot = empties[Math.floor(rnd() * empties.length)];
    const value = rnd() < 0.9 ? 2 : 4;
    const t = addTile(value, slot, born);
    grid[slot] = t.id;
    board[slot] = value;
    return t;
  }

  // two opening tiles during the intro
  for (const born of [0.12, 0.30]) {
    const empty = [];
    for (let i = 0; i < 16; i++) if (!grid[i]) empty.push(i);
    spawnFromBoard(empty, born);
  }

  const snapshots = [{ t: 0, score: 0, max: Math.max(...board) }];
  let score = 0, movesDone = 0;

  for (let k = 0; k < MOVES; k++) {
    const t0 = INTRO + k * STEP;
    const dir = aiMove(board, DEPTH);
    if (dir < 0) break;
    const res = slide(board, dir);
    const nb = res.board.slice();
    score += res.gained;

    // tile-level move (slide + merges)
    const byId = new Map(tiles.map((t) => [t.id, t]));
    const newGrid = new Array(16).fill(null);
    for (let li = 0; li < 4; li++) {
      const idx = LINES[dir * 4 + li];
      const ids = idx.map((s) => grid[s]).filter((x) => x !== null);
      let m = 0, i = 0;
      while (i < ids.length) {
        const a = byId.get(ids[i]);
        if (i + 1 < ids.length && byId.get(ids[i + 1]).value === a.value) {
          const b = byId.get(ids[i + 1]);
          const target = idx[m];
          a.path.push({ t: t0, slot: target });
          b.path.push({ t: t0, slot: target });
          b.died = +(t0 + MERGE_AT).toFixed(4);
          const merged = addTile(a.value * 2, target, +(t0 + MERGE_AT + 0.012).toFixed(4));
          newGrid[target] = merged.id;
          i += 2; m++;
        } else {
          const target = idx[m];
          a.path.push({ t: t0, slot: target });
          newGrid[target] = a.id;
          i++; m++;
        }
      }
    }
    grid = newGrid;

    // spawn from the same empties the solver's model assumes
    const empty = [];
    for (let i = 0; i < 16; i++) if (!nb[i]) empty.push(i);
    if (empty.length) {
      const t = addTile(0, 0, 0);
      const slot = empty[Math.floor(rnd() * empty.length)];
      const value = rnd() < 0.9 ? 2 : 4;
      t.value = value; t.born = +(t0 + SPAWN_AT).toFixed(4); t.path = [{ t: 0, slot }];
      grid[slot] = t.id;
      nb[slot] = value;
    }
    board = nb;
    movesDone = k + 1;
    snapshots.push({ t: +(t0 + SPAWN_AT).toFixed(4), score, max: Math.max(...board) });
  }

  // sanity: tiles and numeric board agree
  const byId = new Map(tiles.map((t) => [t.id, t]));
  for (let i = 0; i < 16; i++) {
    const v = grid[i] ? byId.get(grid[i]).value : 0;
    if (v !== board[i]) throw new Error(`board mismatch (seed ${seed}, cell ${i})`);
  }

  const dur = +(INTRO + movesDone * STEP + OUTRO).toFixed(3);
  return { seed, tiles, snapshots, score, max: Math.max(...board), moves: movesDone, dur };
}

// ---------------------------------------------------------------------------
// Pick seeds and simulate
// ---------------------------------------------------------------------------

const cache = new Map();
const runOf = (seed) => {
  if (!cache.has(seed)) cache.set(seed, simulate(seed));
  return cache.get(seed);
};

let seeds;
if (SEEDS_ARG) {
  seeds = String(SEEDS_ARG).split(',').map((s) => +s.trim());
} else if (RANDOM) {
  seeds = [];
  for (let r = 0; r < RUNS; r++) {
    let best = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const run = runOf(randomInt(1, 2_000_000_000));
      if (argv.includes('--verbose')) console.log(`  try ${attempt + 1}: seed ${run.seed} -> score ${run.score}, best tile ${run.max}`);
      if (!best || run.max > best.max || (run.max === best.max && run.score > best.score)) best = run;
      if (run.max >= MIN_MAX) { best = run; break; }
    }
    seeds.push(best.seed);
  }
} else {
  seeds = [7, 777, 12345, 1].slice(0, RUNS);
}

// build runs with offsets
let cursor = 0;
const runs = seeds.map((seed) => {
  const run = runOf(seed);
  run.base = cursor;
  cursor += run.dur;
  return run;
});
const T = +cursor.toFixed(3);
for (const run of runs) {
  console.log(`seed ${run.seed}: ${run.moves} moves, score ${run.score}, best tile ${run.max}, starts ${run.base.toFixed(2)}s`);
}
console.log(`total ${T}s, ${runs.length} game(s)`);

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

const CELL = 26, GAP = 4, STRIDE = CELL + GAP;
const BX = 722, BY = 42;

const STYLE = {
  2: ['#1c2c44', '#d6e4f5'], 4: ['#1f3a5b', '#e3effc'], 8: ['#214f78', '#eaf4ff'],
  16: ['#1d6884', '#f0fbff'], 32: ['#1b7f86', '#f2ffff'], 64: ['#8c6a1f', '#ffe9b0'],
  128: ['#a2681f', '#fff0d0'], 256: ['#b3552d', '#fff0e4'], 512: ['#a23f6b', '#ffe6f4'],
  1024: ['#6f48b5', '#f2ebff'], 2048: ['#d9a520', '#2a1a00'], 4096: ['#8a6a1e', '#fff4d6'],
};
const styleFor = (v) => STYLE[v] || ['#3c2f6e', '#efe9ff'];
const labelFor = (v) => (v >= 1024 ? `${v / 1024}k` : String(v));
const cx = (slot) => BX + (slot % 4) * STRIDE;
const cy = (slot) => BY + Math.floor(slot / 4) * STRIDE;
const out = (v) => fmt(v, 2);

function tileMarkup(t, base) {
  const [bg, fg] = styleFor(t.value);
  const label = labelFor(t.value);
  const fs = t.value >= 1024 ? 10 : t.value >= 128 ? 11.5 : 12.8;
  const baseY = 14 + fs * 0.355;

  // translate track: absolute-time frames of "x y"
  const frames = [];
  const push = (time, slot) => frames.push([time, `${out(cx(slot))} ${out(cy(slot))}`]);
  for (const p of t.path) {
    const at = base + p.t;
    if (!frames.length) push(0, p.slot);
    push(at, p.slot);
    if (p.t > 0) push(at + SLIDE, p.slot);
  }
  frames.push([T, frames[frames.length - 1][1]]);
  const moveAnim = animate(T, frames, { tag: 'animateTransform', type: 'translate', attr: 'transform', round: 5 });

  // opacity track: appear on spawn, vanish when merged away
  const born = base + t.born;
  const of = [[0, 0], [born, 0], [born + 0.035, 1]];
  if (t.died != null) of.push([base + t.died, 1], [base + t.died + 0.004, 0]);
  of.push([T, t.died != null ? 0 : 1]);
  const opAnim = animate(T, of, { prec: 3, round: 5 });

  return `<g opacity="0">${opAnim}<g transform="translate(${out(cx(t.path[0].slot))} ${out(cy(t.path[0].slot))})">${moveAnim}` +
    `<rect width="${CELL}" height="${CELL}" rx="6" fill="${bg}"/>` +
    `<text class="t" x="${CELL / 2}" y="${out(baseY)}" font-size="${fs}" fill="${fg}">${label}</text>` +
    `</g></g>`;
}

const slotsMarkup = (() => {
  let s = `<rect x="${BX - 6}" y="${BY - 6}" width="${4 * CELL + 3 * GAP + 12}" height="${4 * CELL + 3 * GAP + 12}" rx="11" fill="#0c1626" stroke="#1b2d46" stroke-width="1.2"/>`;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    s += `<rect x="${BX + c * STRIDE}" y="${BY + r * STRIDE}" width="${CELL}" height="${CELL}" rx="6" fill="#14233a"/>`;
  }
  return s;
})();

const runMarkup = (run, r) => {
  const base = run.base, end = base + run.dur;

  // whole run fades in and out
  const fadeFrames = base > 0
    ? [[0, 0], [base, 0], [base + 0.28, 1], [end - 0.45, 1], [end - 0.15, 0], [end, 0]]
    : [[0, 0], [0.28, 1], [end - 0.45, 1], [end - 0.15, 0], [end, 0]];
  if (end < T - 1e-6) fadeFrames.push([T, 0]);
  const fade = animate(T, fadeFrames, { prec: 3, round: 5 });

  // score number per snapshot (stepped)
  const snaps = run.snapshots;
  const scoreTexts = snaps.map((s, i) => {
    const tIn = base + s.t;
    const tOut = i + 1 < snaps.length ? base + snaps[i + 1].t : end;
    const f = [[0, i === 0 ? 1 : 0]];
    if (i > 0 || base > 0) f.push([tIn, 1]);
    f.push([tOut, 0]);
    if (tOut < T - 1e-6) f.push([T, 0]);
    return `<text class="sc" opacity="${i === 0 ? 1 : 0}">${s.score}${discrete(T, f, { attr: 'opacity' })}</text>`;
  }).join('');

  const tiles = run.tiles.map((t) => tileMarkup(t, base)).join('');

  return `<g opacity="0">${fade}${slotsMarkup}<g transform="translate(52 128)">${scoreTexts}</g>` +
    `<text class="cap" x="54" y="152">game ${r + 1}/${runs.length} · ${run.moves} moves · best tile ${run.max}</text>` +
    `${tiles}</g>`;
};

const svg = `${cardOpen('g', {
  title: '2048 — expectimax AI playing itself',
  desc: `A self-playing 2048 game: ${runs.length} games played by a depth-${DEPTH} expectimax solver (seeds ${seeds.join(', ')}), with every slide, merge and spawn baked into keyframes.`,
  extraDefs: `<style>
      .t{font-family:${SANS};font-weight:750;text-anchor:middle}
      .sc{font-family:${SANS};font-weight:800;font-size:54px;letter-spacing:-1.5px;fill:#f3f8ff}
      .cap{font-family:${MONO};font-weight:600;font-size:9.5px;letter-spacing:1.1px;fill:#7f93ad}
    </style>`,
})}
    <ellipse cx="230" cy="105" rx="320" ry="150" fill="url(#g-wash)"/>
    ${eyebrow('g', '2048 · EXPECTIMAX', { x: 48, y: 31, size: 10.5 })}
    <text x="852" y="31" text-anchor="end" font-family="${MONO}" font-size="9.5" font-weight="600" letter-spacing="1.2" fill="#7f93ad">AI PLAYS 2048 · NO JS</text>

    <text x="54" y="80" font-family="${MONO}" font-size="9.5" font-weight="600" letter-spacing="2.2" fill="#6f84a0">SCORE</text>
    ${runs.map(runMarkup).join('\n    ')}
    <text x="54" y="184" font-family="${MONO}" font-size="9" font-weight="600" letter-spacing="1" fill="#5d718c">depth-${DEPTH} expectimax · played at build time · refreshed on a schedule</text>
${cardClose()}`;

writeFileSync(join(OUT_DIR, OUT), svg);
console.log(`${OUT}  ${(svg.length / 1024).toFixed(1)} KB (${T}s, ${runs.length} games, seeds ${seeds.join(', ')})`);
