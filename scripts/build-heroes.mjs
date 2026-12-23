#!/usr/bin/env node
// build-heroes.mjs
// Generates the two self-playing SVG heroes for the ruivo-dev profile README:
//   hero-arcade.svg    arcade cabinet "attract mode" cycling the apps.ruivo.dev catalog
//   hero-keyboard.svg  a 60% keyboard typing "apps.ruivo.dev"
//
// No dependencies. Run: node scripts/build-heroes.mjs
// Only SMIL + CSS-safe primitives are used (no JS, no external fonts, no images),
// because GitHub renders README SVGs inside an <img> tag.
//
// Edit GAMES / TOOLS below when the arcade changes, then re-run.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..');

const MONO =
  "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const SANS =
  "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// ---------------------------------------------------------------------------
// Catalog (keep in sync with apps.ruivo.dev)
// ---------------------------------------------------------------------------

const GAMES = [
  {
    name: 'GLOAMVAULT',
    genre: 'Roguelite',
    tagline: 'Descend a shifting vault. Stack relics. Keep going.',
    accent: '#a78bfa',
  },
  {
    name: 'SKYBOUND',
    genre: 'Comic brawler',
    tagline: 'Jab, cross, uppercut — clean up the street as Nova.',
    accent: '#fbbf24',
  },
  {
    name: 'SUMMIT RUSH',
    genre: 'Wingsuit',
    tagline: 'Carve the valley. Thread the rings. Outrun the mountain.',
    accent: '#67e8f9',
  },
  {
    name: 'PRIMAL RIFT',
    genre: 'Action roguelike',
    tagline: 'Dash, chain attacks and bend six elements to your will.',
    accent: '#fb923c',
  },
  {
    name: 'LUMEN DRIFT',
    genre: 'Exploration',
    tagline: 'Skim an alien valley as each season blooms a new color.',
    accent: '#f472b6',
  },
  {
    name: 'ABYSSFALL',
    genre: 'Drop roguelite',
    tagline: 'Sink a glowing pearl through the deep-sea vault.',
    accent: '#38bdf8',
  },
  {
    name: 'KAGAMI',
    genre: 'Anime ARPG',
    tagline: 'Two blades. Twenty arena fights. Four three-phase bosses.',
    accent: '#f43f5e',
  },
];

const TOOLS = 2; // Scratchpad, Timer

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function fmt(v, d = 3) {
  const x = +Number(v).toFixed(d);
  return Object.is(x, -0) ? '0' : String(x);
}

// Deterministic RNG so rebuilds produce identical files.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Piecewise animation track. frames = [[seconds, value], ...]
// Returns { values, keyTimes } with keyTimes strictly increasing, spanning 0..1,
// and the value held before the first frame and after the last one.
function track(T, frames, round = 4) {
  const sorted = frames
    .map(([t, v]) => [Math.min(T, Math.max(0, t)), v])
    .sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [t, v] of sorted) {
    if (out.length && Math.abs(out[out.length - 1][0] - t) < 1e-9) {
      out[out.length - 1][1] = v;
    } else {
      out.push([t, v]);
    }
  }
  if (!out.length || out[0][0] > 0) out.unshift([0, out[0][1]]);
  if (out[out.length - 1][0] < T) out.push([T, out[out.length - 1][1]]);

  const kt = out.map(([t]) => +(t / T).toFixed(round));
  for (let i = 1; i < kt.length; i++) {
    if (kt[i] <= kt[i - 1]) kt[i] = +(kt[i - 1] + 1e-4).toFixed(round);
  }
  kt[0] = 0;
  if (kt[kt.length - 1] > 1) kt[kt.length - 1] = 1;
  return { values: out.map(([, v]) => v), keyTimes: kt };
}

function anim(T, frames, { tag = 'animate', attr = '', type = '', round = 4, prec = 3 } = {}) {
  if (!attr) attr = tag === 'animateTransform' ? 'transform' : 'opacity';
  const { values, keyTimes } = track(T, frames, round);
  const vs = values.map((v) => (typeof v === 'number' ? fmt(v, prec) : String(v))).join(';');
  const ks = keyTimes.map((k) => fmt(k, round)).join(';');
  const typeAttr = type ? ` type="${type}"` : '';
  return `<${tag} attributeName="${attr}"${typeAttr} values="${vs}" keyTimes="${ks}" dur="${fmt(T, 2)}s" repeatCount="indefinite"/>`;
}

// Opacity frames for a list of [start, end] visibility windows.
function pulseFrames(pulses, fade = 0.03, peak = 1) {
  const f = [];
  for (const [s, e] of pulses) {
    f.push([s, 0], [s + fade, peak], [e - fade, peak], [e, 0]);
  }
  return f;
}

function stars(seed, count, region) {
  const r = rng(seed);
  let s = '';
  for (let i = 0; i < count; i++) {
    const x = region.x + r() * region.w;
    const y = region.y + r() * region.h;
    const rad = 0.6 + r() * 0.9;
    const base = 0.1 + r() * 0.22;
    const peak = base + 0.32 + r() * 0.28;
    const dur = +(2.2 + r() * 3.2).toFixed(1);
    const begin = +(r() * dur).toFixed(2);
    s +=
      `<circle cx="${fmt(x, 1)}" cy="${fmt(y, 1)}" r="${fmt(rad, 2)}" fill="#cfe0ff" opacity="${fmt(base, 2)}">` +
      `<animate attributeName="opacity" values="${fmt(base, 2)};${fmt(peak, 2)};${fmt(base, 2)}" dur="${dur}s" begin="-${begin}s" repeatCount="indefinite"/>` +
      `</circle>`;
  }
  return s;
}

// ---------------------------------------------------------------------------
// Shared background pieces
// ---------------------------------------------------------------------------

function backdrop(prefix) {
  return `
  <defs>
    <clipPath id="${prefix}-frame"><rect width="900" height="300" rx="20"/></clipPath>
    <linearGradient id="${prefix}-bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0e1729"/>
      <stop offset=".55" stop-color="#080d18"/>
      <stop offset="1" stop-color="#05070d"/>
    </linearGradient>
    <radialGradient id="${prefix}-aura" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#6d7dff" stop-opacity=".22"/>
      <stop offset=".6" stop-color="#3b4c9a" stop-opacity=".08"/>
      <stop offset="1" stop-color="#3b4c9a" stop-opacity="0"/>
    </radialGradient>
    <pattern id="${prefix}-grid" width="44" height="44" patternUnits="userSpaceOnUse">
      <path d="M44 0H0V44" fill="none" stroke="#b9cdf5" stroke-opacity=".05"/>
    </pattern>
  </defs>`;
}

// 11 x 8 arcade invader, cell = 6px -> 66 x 48.
const INVADER = [
  '00100000100',
  '00010001000',
  '00111111100',
  '01101110110',
  '11111111111',
  '10111111101',
  '10100000101',
  '00011011000',
];

function invaderPath(cell = 6) {
  let d = '';
  INVADER.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] === '1') {
        let run = 1;
        while (row[x + run] === '1') run++;
        d += `M${x * cell} ${y * cell}h${run * cell}v${cell}h${-run * cell}z`;
        x += run;
      } else {
        x++;
      }
    }
  });
  return d;
}

// ---------------------------------------------------------------------------
// Hero A — arcade attract mode
// ---------------------------------------------------------------------------

function buildArcade() {
  const SLOT = 4;
  const T = GAMES.length * SLOT; // 28s loop

  // Accent visibility for game i: fades in/out around its own slot.
  const activeFrames = (i, fi = 0.1, fo = 0.1) => [
    [i * SLOT, 0],
    [i * SLOT + fi, 1],
    [i * SLOT + SLOT - fo, 1],
    [i * SLOT + SLOT, 0],
  ];
  const scaled = (i, peak, fi, fo) => activeFrames(i, fi, fo).map(([t, v]) => [t, v * peak]);

  // Screen flash at every slot boundary (0, 4, 8, ... 24; 28 wraps to 0).
  const flashFrames = [];
  for (let b = 0; b < T; b += SLOT) {
    flashFrames.push(
      [(b - 0.1 + T) % T, 0],
      [(b - 0.03 + T) % T, 0.92],
      [(b + 0.02 + T) % T, 0.7],
      [(b + 0.3 + T) % T, 0],
    );
  }
  flashFrames.push([T, 0.7]); // continuous across the loop point

  // Coin drops from above the cabinet into the coin slot during the tail of each slot.
  const coinPulses = [];
  const coinMove = [];
  for (let i = 0; i < GAMES.length; i++) {
    const s = i * SLOT + 3.36;
    const e = i * SLOT + 3.9;
    coinPulses.push([s, s + 0.56]);
    if (i > 0) coinMove.push([s - 0.02, '0 234']);
    coinMove.push([s, '0 0'], [e, '0 234']);
  }

  const titles = GAMES.map((g, i) => {
    const s = i * SLOT + 0.05;
    const e = i * SLOT + 3.36;
    const op = [
      [s, 0],
      [s + 0.24, 1],
      [e - 0.22, 1],
      [e, 0],
    ];
    const slide = [
      [s, '0 7'],
      [s + 0.3, '0 0'],
    ];
    return `<g opacity="0">${anim(T, op)}
      <g>${anim(T, slide, { tag: 'animateTransform', type: 'translate' })}
        <rect x="50" y="100" width="8" height="8" rx="2" fill="${g.accent}"/>
        <text x="68" y="110" font-family="${MONO}" font-size="12" font-weight="700" letter-spacing="2.4" fill="${g.accent}">${esc(g.genre.toUpperCase())}</text>
        <text x="48" y="166" font-family="${MONO}" font-size="58" font-weight="700" letter-spacing=".5" fill="#eef3fb">${esc(g.name)}</text>
        <text x="50" y="200" font-family="${SANS}" font-size="17.5" fill="#a9b8cd">${esc(g.tagline)}</text>
      </g>
    </g>`;
  }).join('\n    ');

  const blooms = GAMES.map(
    (g, i) =>
      `<ellipse cx="740" cy="148" rx="150" ry="120" fill="${g.accent}" opacity="0" filter="url(#a-soft)">${anim(
        T,
        scaled(i, 0.2, 0.14, 0.14),
      )}</ellipse>`,
  ).join('\n    ');

  const marquee = GAMES.map(
    (g, i) =>
      `<rect x="676" y="32" width="128" height="34" rx="7" fill="${g.accent}" opacity="0">${anim(
        T,
        scaled(i, 0.92, 0.1, 0.1),
      )}</rect>`,
  ).join('\n    ');

  const tints = GAMES.map(
    (g, i) =>
      `<rect x="686" y="86" width="108" height="86" fill="${g.accent}" opacity="0">${anim(
        T,
        scaled(i, 0.3, 0.1, 0.1),
      )}</rect>`,
  ).join('\n      ');

  const invaders = GAMES.map(
    (g, i) =>
      `<use href="#a-inv" x="707" y="105" fill="${g.accent}" opacity="0">${anim(T, activeFrames(i))}</use>`,
  ).join('\n        ');

  const button = (cx, fill, dur, begin) =>
    `<circle cx="${cx}" cy="205" r="8" fill="#0a111d" stroke="#2e4363"/>` +
    `<circle cx="${cx}" cy="203.6" r="5.2" fill="${fill}">` +
    `<animate attributeName="r" values="5.2;4.4;5.2" dur="${dur}" begin="${begin}" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/>` +
    `</circle>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 300" width="900" height="300" role="img" aria-labelledby="a-title a-desc">
  <title id="a-title">ruivo.dev arcade — attract mode</title>
  <desc id="a-desc">An arcade cabinet under a night sky cycles through seven hand-built browser games: Gloamvault, Skybound, Summit Rush, Primal Rift, Lumen Drift, Abyssfall and KAGAMI. Play at apps.ruivo.dev.</desc>
  ${backdrop('a')}
  <defs>
    <clipPath id="a-screen"><rect x="686" y="86" width="108" height="86" rx="5"/></clipPath>
    <pattern id="a-scan" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="1.5" fill="#02050b"/>
    </pattern>
    <filter id="a-soft" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="26"/>
    </filter>
    <g id="a-inv"><path d="${invaderPath(6)}"/></g>
  </defs>

  <g clip-path="url(#a-frame)">
    <!-- night sky -->
    <rect width="900" height="300" fill="url(#a-bg)"/>
    <rect width="900" height="300" fill="url(#a-grid)"/>
    ${stars(7, 26, { x: 14, y: 12, w: 872, h: 276 })}
    <ellipse cx="740" cy="150" rx="230" ry="165" fill="url(#a-aura)"/>

    <!-- per-game accent bloom behind the cabinet -->
    ${blooms}

    <!-- shadow -->
    <ellipse cx="740" cy="294" rx="120" ry="9" fill="#000" opacity=".55"/>
    <ellipse cx="740" cy="294" rx="70" ry="5" fill="#000" opacity=".5"/>

    <!-- cabinet: feet -->
    <rect x="680" y="282" width="24" height="12" rx="3" fill="#0a101b" stroke="#24344d"/>
    <rect x="776" y="282" width="24" height="12" rx="3" fill="#0a101b" stroke="#24344d"/>

    <!-- cabinet: lower body -->
    <rect x="674" y="218" width="132" height="70" rx="9" fill="#0c1320" stroke="#26364f"/>
    <g stroke="#243650" stroke-width="2.2" stroke-linecap="round" opacity=".9">
      <path d="M689 238h12"/><path d="M689 246h12"/><path d="M689 254h12"/><path d="M689 262h12"/>
    </g>

    <!-- coin door -->
    <rect x="716" y="232" width="48" height="40" rx="6" fill="#070c15" stroke="#2b3d59"/>
    <text x="740" y="243" text-anchor="middle" font-family="${MONO}" font-size="8" font-weight="700" fill="#ffcf5c" opacity=".85">25¢</text>
    <rect x="731" y="248.5" width="18" height="4" rx="2" fill="#03060b" stroke="#ffcf5c" stroke-width="1"/>
    <rect x="728" y="258" width="24" height="8" rx="2" fill="#0c1422" stroke="#2c405e"/>

    <!-- cabinet: upper body -->
    <rect x="666" y="70" width="148" height="150" rx="12" fill="#0f1727" stroke="#2a3c58"/>

    <!-- marquee -->
    <rect x="676" y="32" width="128" height="34" rx="7" fill="#182238" stroke="#33496b"/>
    ${marquee}
    <rect x="676" y="32" width="128" height="34" rx="7" fill="none" stroke="#4a6691" stroke-width="1.2"/>
    <text x="742.25" y="54.4" text-anchor="middle" font-family="${MONO}" font-size="15" font-weight="800" letter-spacing="4.5" fill="#07101c">ARCADE</text>

    <!-- screen -->
    <rect x="676" y="76" width="128" height="106" rx="8" fill="#070b13" stroke="#26384f"/>
    <rect x="686" y="86" width="108" height="86" rx="5" fill="#050810"/>
    <g clip-path="url(#a-screen)">
      <rect x="686" y="86" width="108" height="86" fill="#0a1526"/>
      ${tints}
      <text x="692" y="98" font-family="${MONO}" font-size="7.5" font-weight="700" letter-spacing=".6" fill="#8fb0d4" opacity=".9">1UP</text>
      <text x="788" y="98" text-anchor="end" font-family="${MONO}" font-size="7.5" font-weight="700" letter-spacing=".6" fill="#8fb0d4" opacity=".9">HI 07500</text>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0 0; 0 -4; 0 0" keyTimes="0;.5;1" dur="2.4s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/>
        ${invaders}
      </g>
      <rect x="686" y="86" width="108" height="86" fill="url(#a-scan)" opacity=".5"/>
      <rect x="686" y="86" width="108" height="86" fill="#fff4dd" opacity="0">${anim(T, flashFrames)}</rect>
    </g>
    <rect x="686" y="86" width="108" height="86" rx="5" fill="none" stroke="#fff" stroke-opacity=".07"/>

    <!-- control deck -->
    <rect x="654" y="192" width="172" height="26" rx="10" fill="#131d31" stroke="#2c405e"/>
    <rect x="664" y="193.6" width="152" height="1.6" rx=".8" fill="#fff" opacity=".05"/>

    <!-- joystick -->
    <ellipse cx="700" cy="205" rx="13" ry="4.5" fill="#0a111d" stroke="#2e4363"/>
    <g>
      <animateTransform attributeName="transform" type="rotate" values="-9 700 205; 11 700 205; -9 700 205" keyTimes="0;.5;1" dur="2.3s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/>
      <path d="M700 205V188" stroke="#d7e1f0" stroke-width="3.4" stroke-linecap="round"/>
      <circle cx="700" cy="184.5" r="7" fill="#ef4444"/>
      <circle cx="697.6" cy="182" r="2.2" fill="#fecaca" opacity=".65"/>
    </g>

    <!-- buttons -->
    ${button(752, '#ffcf5c', '1.7s', '0.2s')}
    ${button(774, '#5eead4', '1.9s', '0.6s')}
    ${button(796, '#f472b6', '2.1s', '1s')}

    <!-- coin -->
    <g transform="translate(740 16)">
      <g opacity="0">${anim(T, pulseFrames(coinPulses, 0.03))}${anim(T, coinMove, { tag: 'animateTransform', type: 'translate' })}
        <circle r="7.5" fill="#ffd166" stroke="#b8862b" stroke-width="1.2"/>
        <circle r="4.2" fill="none" stroke="#b8862b" stroke-width="1" opacity=".6"/>
        <path d="M-3.6 -3.2A4.8 4.8 0 0 1 .6 -4.8" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>
      </g>
    </g>

    <!-- copy -->
    <circle cx="54.5" cy="70" r="7.5" fill="none" stroke="#5eead4" stroke-opacity=".28"/>
    <circle cx="54.5" cy="70" r="4" fill="#5eead4"/>
    <text x="68" y="74.5" font-family="${MONO}" font-size="12" font-weight="700" letter-spacing="2.6" fill="#93a6c2">RUIVO.DEV ARCADE</text>

    ${titles}

    <!-- CTA pill -->
    <rect x="50" y="226" width="276" height="38" rx="19" fill="#ffcf5c"/>
    <path d="M70 238.5 83 245 70 251.5Z" fill="#0d1320"/>
    <text x="90" y="249.8" font-family="${MONO}" font-size="13.5" font-weight="800" letter-spacing="1.2" fill="#0d1320">PLAY AT APPS.RUIVO.DEV</text>
    <text x="340" y="249.8" font-family="${MONO}" font-size="11.5" font-weight="500" letter-spacing=".3" fill="#7f93ad">${GAMES.length} games · ${TOOLS} tools · no tracking</text>
  </g>

  <rect x=".75" y=".75" width="898.5" height="298.5" rx="19.25" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="1.5"/>
</svg>
`;
}

// ---------------------------------------------------------------------------
// Hero B — 60% keyboard typing "apps.ruivo.dev"
// ---------------------------------------------------------------------------

const KB_ROWS = [
  [['`', 1], ['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['0', 1], ['-', 1], ['=', 1], ['BKSP', 2]],
  [['TAB', 1.5], ['q', 1], ['w', 1], ['e', 1], ['r', 1], ['t', 1], ['y', 1], ['u', 1], ['i', 1], ['o', 1], ['p', 1], ['[', 1], [']', 1], ['\\', 1.5]],
  [['CAPS', 1.75], ['a', 1], ['s', 1], ['d', 1], ['f', 1], ['g', 1], ['h', 1], ['j', 1], ['k', 1], ['l', 1], [';', 1], ["'", 1], ['ENTER', 2.25]],
  [['SHIFT', 2.25], ['z', 1], ['x', 1], ['c', 1], ['v', 1], ['b', 1], ['n', 1], ['m', 1], [',', 1], ['.', 1], ['/', 1], ['SHIFT', 2.75]],
  [['CTRL', 1.25], ['WIN', 1.25], ['ALT', 1.25], ['', 6.25], ['ALT', 1.25], ['FN', 1.25], ['MENU', 1.25], ['CTRL', 1.25]],
];

function buildKeyboard() {
  const T = 5.8;
  const KX = 107.5;
  const PITCH = 46;
  const GAP = 5;
  const KH = 38;
  const ROW0 = 66;
  const ROWP = 45;

  const TYPED = 'apps.ruivo.dev';
  const ADV = 12.04; // 20px mono advance
  const TYPE_START = 0.75;
  const CI = 0.235; // seconds between keystrokes
  const T_CLEAR = 4.9; // typed text clears, cursor jumps back
  const CURSOR_X = 191.78; // KX + 7 * ADV  (after "$ open ")

  // --- keyboard geometry ---------------------------------------------------
  const keys = [];
  KB_ROWS.forEach((row, r) => {
    let col = 0;
    for (const [label, units] of row) {
      keys.push({
        label,
        x: KX + col * PITCH,
        y: ROW0 + r * ROWP,
        w: units * PITCH - GAP,
        h: KH,
      });
      col += units;
    }
  });
  const byLabel = new Map();
  for (const k of keys) if (k.label && !byLabel.has(k.label)) byLabel.set(k.label, k);

  // --- typing timeline -----------------------------------------------------
  const charTime = (j) => TYPE_START + j * CI;
  const occurrences = new Map(); // key label -> [[start, end], ...]
  [...TYPED].forEach((ch, j) => {
    const c = charTime(j);
    if (!byLabel.has(ch)) throw new Error(`No key for "${ch}"`);
    if (!occurrences.has(ch)) occurrences.set(ch, []);
    occurrences.get(ch).push([c - 0.05, c + 0.09]);
  });

  // --- prompt clip (discrete reveal) --------------------------------------
  const clipVals = [0];
  for (let j = 1; j <= TYPED.length; j++) clipVals.push(+(j * ADV).toFixed(2));
  const clipKT = [0];
  for (let j = 1; j <= TYPED.length; j++) clipKT.push(+(charTime(j - 1) / T).toFixed(5));

  // --- cursor (discrete jumps) ---------------------------------------------
  const cursorVals = [];
  const cursorKT = [0];
  for (let k = 0; k <= TYPED.length; k++) {
    cursorVals.push(+(CURSOR_X + k * ADV).toFixed(2));
    if (k > 0) cursorKT.push(+(charTime(k - 1) / T).toFixed(5));
  }
  cursorVals.push(+CURSOR_X.toFixed(2)); // jump back to start on clear
  cursorKT.push(+(T_CLEAR / T).toFixed(5));

  // --- layers --------------------------------------------------------------
  const glowLayer = [];
  const keyLayer = [];
  const overlayLayer = [];

  for (const k of keys) {
    const pulses = occurrences.get(k.label);
    const special = k.label.length > 1;
    const cx = k.x + k.w / 2;
    const label = k.label
      ? `<text x="${fmt(cx + (special ? 0.45 : 0), 2)}" y="${fmt(k.y + (special ? 23.6 : 24.2), 2)}" text-anchor="middle" font-family="${MONO}" font-size="${special ? 9 : 13.5}" font-weight="${special ? 700 : 600}" letter-spacing="${special ? 0.9 : 0}" fill="${special ? '#8ea2bc' : '#b3c2d8'}">${esc(k.label)}</text>`
      : '';

    keyLayer.push(
      `<rect x="${fmt(k.x, 2)}" y="${fmt(k.y + 3, 2)}" width="${fmt(k.w, 2)}" height="${k.h}" rx="6" fill="#04070d"/>` +
        `<rect x="${fmt(k.x, 2)}" y="${fmt(k.y, 2)}" width="${fmt(k.w, 2)}" height="${k.h}" rx="6" fill="url(#k-cap)" stroke="#2a3d59" stroke-width="1"/>` +
        label,
    );

    if (pulses) {
      glowLayer.push(
        `<rect x="${fmt(k.x - 3, 2)}" y="${fmt(k.y - 1, 2)}" width="${fmt(k.w + 6, 2)}" height="${k.h + 6}" rx="10" fill="#ffcf5c" opacity="0" filter="url(#k-soft)">${anim(T, pulseFrames(pulses, 0.03, 0.55))}</rect>`,
      );
      const op = anim(T, pulseFrames(pulses, 0.025));
      overlayLayer.push(
        `<g opacity="0">${op}<rect x="${fmt(k.x, 2)}" y="${fmt(k.y, 2)}" width="${fmt(k.w, 2)}" height="${k.h}" rx="6" fill="#ffcf5c"/>` +
          (k.label
            ? `<text x="${fmt(cx, 2)}" y="${fmt(k.y + 24.2, 2)}" text-anchor="middle" font-family="${MONO}" font-size="13.5" font-weight="700" fill="#0b1220">${esc(k.label)}</text>`
            : '') +
          `</g>`,
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 300" width="900" height="300" role="img" aria-labelledby="k-title k-desc">
  <title id="k-title">flex-keyboard — typing apps.ruivo.dev</title>
  <desc id="k-desc">A 60 percent mechanical keyboard types apps.ruivo.dev key by key in a loop. Click to play at apps.ruivo.dev.</desc>
  ${backdrop('k')}
  <defs>
    <radialGradient id="k-aura" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#5eead4" stop-opacity=".14"/>
      <stop offset=".55" stop-color="#6d7dff" stop-opacity=".07"/>
      <stop offset="1" stop-color="#6d7dff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="k-cap" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1a2740"/>
      <stop offset="1" stop-color="#111a2c"/>
    </linearGradient>
    <filter id="k-soft" x="-70%" y="-70%" width="240%" height="240%">
      <feGaussianBlur stdDeviation="9"/>
    </filter>
    <clipPath id="k-clip">
      <rect x="${fmt(CURSOR_X - 0.28, 2)}" y="22" width="0" height="36">
        <animate attributeName="width" calcMode="discrete" values="${clipVals.join(';')}" keyTimes="${clipKT.join(';')}" dur="${T}s" repeatCount="indefinite"/>
      </rect>
    </clipPath>
  </defs>

  <g clip-path="url(#k-frame)">
    <rect width="900" height="300" fill="url(#k-bg)"/>
    <rect width="900" height="300" fill="url(#k-grid)"/>
    ${stars(23, 22, { x: 14, y: 10, w: 872, h: 280 })}
    <ellipse cx="450" cy="165" rx="390" ry="165" fill="url(#k-aura)"/>

    <!-- prompt line -->
    <text x="107.5" y="46" font-family="${MONO}" font-size="20" font-weight="700" fill="#5eead4">$</text>
    <text x="131.58" y="46" font-family="${MONO}" font-size="20" font-weight="500" fill="#7f93ad">open</text>
    <g clip-path="url(#k-clip)" opacity="1">${anim(T, [[T_CLEAR, 1], [T_CLEAR + 0.16, 0]])}
      <text x="${fmt(CURSOR_X, 2)}" y="46" font-family="${MONO}" font-size="20" font-weight="600" fill="#eef3fb" textLength="${fmt(TYPED.length * ADV, 2)}" lengthAdjust="spacingAndGlyphs">${esc(TYPED)}</text>
    </g>
    <rect x="${fmt(CURSOR_X, 2)}" y="27" width="10.5" height="23.5" rx="2.5" fill="#ffcf5c" opacity="1">
      <animate attributeName="x" calcMode="discrete" values="${cursorVals.join(';')}" keyTimes="${cursorKT.join(';')}" dur="${T}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;.45;.5;.95;1" dur=".96s" repeatCount="indefinite"/>
    </rect>

    <!-- right-side CTA -->
    <text x="636" y="45.5" text-anchor="end" font-family="${MONO}" font-size="10.5" font-weight="700" letter-spacing="2" fill="#7f93ad">PLAY AT</text>
    <path d="M648 35.5 660.5 41.5 648 47.5Z" fill="#5eead4"/>
    <text x="792.5" y="46" text-anchor="end" font-family="${MONO}" font-size="13.5" font-weight="700" letter-spacing=".8" fill="#eef3fb">apps.ruivo.dev</text>

    <!-- pressed-key glow, keys, pressed overlays -->
    <g>
      ${glowLayer.join('\n      ')}
    </g>
    <g>
      ${keyLayer.join('\n      ')}
    </g>
    <g>
      ${overlayLayer.join('\n      ')}
    </g>
  </g>

  <rect x=".75" y=".75" width="898.5" height="298.5" rx="19.25" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="1.5"/>
</svg>
`;
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

const arcade = buildArcade();
const keyboard = buildKeyboard();

writeFileSync(join(OUT, 'hero-arcade.svg'), arcade);
writeFileSync(join(OUT, 'hero-keyboard.svg'), keyboard);

console.log(`hero-arcade.svg   ${(arcade.length / 1024).toFixed(1)} KB`);
console.log(`hero-keyboard.svg ${(keyboard.length / 1024).toFixed(1)} KB`);
