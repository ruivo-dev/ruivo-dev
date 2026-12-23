#!/usr/bin/env node
// build-hero.mjs
// Generates hero.svg — the minimal, self-playing profile card for ruivo-dev.
//
// No dependencies. Run: node scripts/build-hero.mjs
// Only SMIL + static SVG primitives (no JS, no external fonts, no images),
// because GitHub renders README SVGs inside an <img> tag.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..');

const MONO =
  "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const SANS =
  "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// ---------------------------------------------------------------------------
// Edit here
// ---------------------------------------------------------------------------

const HERO = {
  eyebrow: 'RUIVO.DEV',
  headline: 'I create things.',
  subline: 'Small browser games and tools, built by hand.',
  cta: 'apps.ruivo.dev',
  href: 'https://apps.ruivo.dev',
  alt: 'ruivo.dev — I create things. Small browser games and tools, built by hand. Play at apps.ruivo.dev.',
};

const TEAL = '#5eead4';
const GOLD = '#ffcf5c';

// Measured advance width of the headline in the system sans at 56px / 800 /
// -2px tracking. Pinning it with textLength keeps the blinking caret snug on
// every OS; if you edit `headline`, re-measure and update this number.
const HEADLINE_X = 56;
const HEADLINE_BASELINE = 121;
const HEADLINE_SIZE = 56;
const HEADLINE_WIDTH = 357.5;

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

const caretX = +(HEADLINE_X + HEADLINE_WIDTH + 9.5).toFixed(1);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 200" width="900" height="200" role="img" aria-labelledby="hero-title hero-desc">
  <title id="hero-title">${HERO.eyebrow} — ${HERO.headline}</title>
  <desc id="hero-desc">${HERO.alt}</desc>
  <defs>
    <clipPath id="frame"><rect width="900" height="200" rx="20"/></clipPath>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0c1424"/>
      <stop offset=".58" stop-color="#080d17"/>
      <stop offset="1" stop-color="#05070d"/>
    </linearGradient>
    <radialGradient id="wash" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${TEAL}" stop-opacity=".17"/>
      <stop offset=".5" stop-color="#38bdf8" stop-opacity=".05"/>
      <stop offset="1" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="wash-violet" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#a78bfa" stop-opacity=".13"/>
      <stop offset="1" stop-color="#a78bfa" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#c7d5e8"/>
    </linearGradient>
  </defs>

  <g clip-path="url(#frame)">
    <rect width="900" height="200" fill="url(#bg)"/>

    <!-- very slow ambient washes, barely there -->
    <ellipse cx="190" cy="92" rx="340" ry="170" fill="url(#wash)">
      <animateTransform attributeName="transform" type="translate" values="0 0; 26 6; 0 0" dur="14s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values=".7;1;.7" dur="9s" repeatCount="indefinite"/>
    </ellipse>
    <ellipse cx="800" cy="160" rx="230" ry="130" fill="url(#wash-violet)">
      <animateTransform attributeName="transform" type="translate" values="0 0; -18 -8; 0 0" dur="17s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values=".55;.9;.55" dur="11s" repeatCount="indefinite"/>
    </ellipse>

    <!-- eyebrow -->
    <g>
      <circle cx="63" cy="51" r="9" fill="${TEAL}" opacity=".15">
        <animate attributeName="r" values="7;12;7" dur="3.2s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values=".18;.03;.18" dur="3.2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="63" cy="51" r="3.6" fill="${TEAL}"/>
      <text x="78" y="55" font-family="${MONO}" font-size="11.5" font-weight="700" letter-spacing="3" fill="#93a7c4">${HERO.eyebrow}</text>
    </g>

    <!-- headline + blinking caret -->
    <text x="${HEADLINE_X}" y="${HEADLINE_BASELINE}" font-family="${SANS}" font-size="${HEADLINE_SIZE}" font-weight="800" letter-spacing="-2" fill="url(#ink)" textLength="${HEADLINE_WIDTH}" lengthAdjust="spacing">${HERO.headline}</text>
    <rect x="${caretX}" y="80" width="5.5" height="42" rx="2.75" fill="${GOLD}">
      <animate attributeName="opacity" values="1;0" keyTimes="0;.5" dur="1.12s" calcMode="discrete" repeatCount="indefinite"/>
    </rect>

    <!-- subline -->
    <text x="${HEADLINE_X + 1}" y="164" font-family="${SANS}" font-size="14" font-weight="400" fill="#8ea1ba">${HERO.subline}</text>

    <!-- CTA pill -->
    <g>
      <rect x="648" y="132" width="198" height="42" rx="21" fill="${TEAL}" fill-opacity=".07" stroke="${TEAL}" stroke-opacity=".4" stroke-width="1.25">
        <animate attributeName="stroke-opacity" values=".3;.64;.3" dur="4.4s" repeatCount="indefinite"/>
      </rect>
      <text x="676" y="157.5" font-family="${MONO}" font-size="13" font-weight="700" letter-spacing=".4" fill="${TEAL}">${HERO.cta}</text>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0 0; 4 0; 0 0" keyTimes="0;.4;1" calcMode="spline" keySplines=".42 0 .58 1;.42 0 .58 1" dur="2.8s" repeatCount="indefinite"/>
        <path d="M804 153h13m-5-5 5 5-5 5" fill="none" stroke="${GOLD}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>
  </g>

  <rect x=".75" y=".75" width="898.5" height="198.5" rx="19.25" fill="none" stroke="#ffffff" stroke-opacity=".085" stroke-width="1.5"/>
</svg>
`;

writeFileSync(join(OUT, 'hero.svg'), svg);
console.log(`hero.svg  ${(svg.length / 1024).toFixed(1)} KB`);
