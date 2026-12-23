// Shared helpers for the lab heroes. No dependencies.

export const MONO =
  "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
export const SANS =
  "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const PAL = {
  teal: '#5eead4',
  sky: '#7dd3fc',
  violet: '#a78bfa',
  gold: '#ffcf5c',
  rose: '#fb7185',
  orange: '#fb923c',
  ink: '#f5f9ff',
  dim: '#8ea1ba',
  dim2: '#93a7c4',
};

export const fmt = (v, d = 2) => {
  const x = +Number(v).toFixed(d);
  return Object.is(x, -0) ? '0' : String(x);
};

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// SMIL helpers
// ---------------------------------------------------------------------------

// Continuous track. frames = [[seconds, value], ...] within 0..T.
// Duplicate timestamps keep the last value, out-of-range times are clamped.
export function track(T, frames, round = 4) {
  const sorted = frames
    .map(([t, v]) => [Math.min(T, Math.max(0, +t)), v])
    .sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [t, v] of sorted) {
    if (out.length && Math.abs(out[out.length - 1][0] - t) < 1e-9) {
      out[out.length - 1][1] = v;
    } else {
      out.push([t, v]);
    }
  }
  if (!out.length) return null;
  if (out[0][0] > 0) out.unshift([0, out[0][1]]);
  if (out[out.length - 1][0] < T) out.push([T, out[out.length - 1][1]]);

  const kt = out.map(([t]) => +(Math.min(1, Math.max(0, t / T))).toFixed(round));
  for (let i = 1; i < kt.length; i++) {
    if (kt[i] <= kt[i - 1]) kt[i] = Math.min(1, +(kt[i - 1] + 1e-4).toFixed(round));
  }
  kt[0] = 0;
  if (kt[kt.length - 1] > 1) kt[kt.length - 1] = 1;
  return { values: out.map(([, v]) => v), keyTimes: kt };
}

export function animate(
  T,
  frames,
  { attr = 'opacity', tag = 'animate', type = '', calcMode = 'linear', keySplines = '', round = 4, prec = 3, raw = '' } = {}
) {
  const tr = track(T, frames, round);
  const vs = tr.values.map((v) => (typeof v === 'number' ? fmt(v, prec) : String(v))).join(';');
  const ks = tr.keyTimes.map((k) => fmt(k, round)).join(';');
  const cm = calcMode && calcMode !== 'linear' ? ` calcMode="${calcMode}"` : '';
  const spl = keySplines ? ` keySplines="${keySplines}"` : '';
  return `<${tag} attributeName="${attr}"${type ? ` type="${type}"` : ''}${cm} values="${vs}" keyTimes="${ks}"${spl} dur="${fmt(T, 3)}s" repeatCount="indefinite"${raw ? ' ' + raw : ''}/>`;
}

// Discrete track: a hard switch at each [time, value] (times within [0, T)).
export function discrete(
  T,
  frames,
  { attr = 'opacity', tag = 'animate', type = '', raw = '' } = {}
) {
  const sorted = frames
    .map(([t, v]) => [t, v])
    .sort((a, b) => a[0] - b[0])
    .filter(([t]) => t >= 0 && t < T - 1e-9);
  const out = [];
  for (const [t, v] of sorted) {
    if (out.length && Math.abs(out[out.length - 1][0] - t) < 1e-9) out[out.length - 1][1] = v;
    else out.push([t, v]);
  }
  if (!out.length || out[0][0] > 0) out.unshift([0, out.length ? out[0][1] : 0]);
  const vs = out.map(([, v]) => (typeof v === 'number' ? fmt(v, 4) : String(v))).join(';');
  const ks = out.map(([t]) => fmt(Math.min(1, t / T), 5)).join(';');
  return `<${tag} attributeName="${attr}"${type ? ` type="${type}"` : ''} calcMode="discrete" values="${vs}" keyTimes="${ks}" dur="${fmt(T, 3)}s" repeatCount="indefinite"${raw ? ' ' + raw : ''}/>`;
}

// ---------------------------------------------------------------------------
// Shared SVG chrome (900 x 200 card, dark, rounded)
// ---------------------------------------------------------------------------

export function cardOpen(prefix, { title, desc, w = 900, h = 200, extraDefs = '' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="${prefix}-t ${prefix}-d">
  <title id="${prefix}-t">${esc(title)}</title>
  <desc id="${prefix}-d">${esc(desc)}</desc>
  <defs>
    <clipPath id="${prefix}-clip"><rect width="${w}" height="${h}" rx="20"/></clipPath>
    <linearGradient id="${prefix}-bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0c1424"/>
      <stop offset=".58" stop-color="#080d17"/>
      <stop offset="1" stop-color="#05070d"/>
    </linearGradient>
    <linearGradient id="${prefix}-ink" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#c7d5e8"/>
    </linearGradient>
    <radialGradient id="${prefix}-wash" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#5eead4" stop-opacity=".13"/>
      <stop offset=".55" stop-color="#38bdf8" stop-opacity=".04"/>
      <stop offset="1" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
    ${extraDefs}
  </defs>
  <g clip-path="url(#${prefix}-clip)">
    <rect width="${w}" height="${h}" fill="url(#${prefix}-bg)"/>
`;
}

export function cardClose(w = 900, h = 200) {
  return `  </g>
  <rect x=".75" y=".75" width="${w - 1.5}" height="${h - 1.5}" rx="19.25" fill="none" stroke="#ffffff" stroke-opacity=".085" stroke-width="1.5"/>
</svg>
`;
}

// Small eyebrow: pulsing dot + monospace label.
export function eyebrow(prefix, text, { x = 56, y = 51, size = 11.5, color = PAL.dim2, dur = 3.2 } = {}) {
  return `<g>
      <circle cx="${x + 7}" cy="${y - 4}" r="9" fill="${PAL.teal}" opacity=".15">
        <animate attributeName="r" values="7;12;7" dur="${dur}s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values=".18;.03;.18" dur="${dur}s" repeatCount="indefinite"/>
      </circle>
      <circle cx="${x + 7}" cy="${y - 4}" r="3.4" fill="${PAL.teal}"/>
      <text x="${x + 22}" y="${y}" font-family="${MONO}" font-size="${size}" font-weight="700" letter-spacing="2.8" fill="${color}">${esc(text)}</text>
    </g>`;
}
