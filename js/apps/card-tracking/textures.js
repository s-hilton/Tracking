// The room's materials, drawn as SVG so nothing has to be downloaded: wood grain,
// embossed wallpaper, pebbled leather, felt, cardboard fibre, and paper. Each one is
// set as a CSS variable (--tex-wood, --tex-wall, …) on the app, for card-tracking.css.
const svg = (w, hgt, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${hgt}'>${body}</svg>`)}")`;

// Long grain streaks (stretched noise) + fine pores, tinted from a base colour.
function wood({ base, dark, light, seed = 3, w = 900, hgt = 220, fx = 0.0028, fy = 0.11, contrast = 1.7 }) {
  const [dr, dg, db] = rgb(dark);
  const [lr, lg, lb] = rgb(light);
  return svg(w, hgt, `
    <filter id='g' x='0' y='0' width='100%' height='100%'>
      <feTurbulence type='fractalNoise' baseFrequency='${fx} ${fy}' numOctaves='5' seed='${seed}' stitchTiles='stitch'/>
      <feColorMatrix values='0 0 0 0 ${dr} 0 0 0 0 ${dg} 0 0 0 0 ${db} ${contrast} 0 0 0 -${(contrast * 0.43).toFixed(2)}'/>
    </filter>
    <filter id='h' x='0' y='0' width='100%' height='100%'>
      <feTurbulence type='fractalNoise' baseFrequency='${fx * 1.5} ${fy * 0.6}' numOctaves='3' seed='${seed + 7}' stitchTiles='stitch'/>
      <feColorMatrix values='0 0 0 0 ${lr} 0 0 0 0 ${lg} 0 0 0 0 ${lb} 0 1.1 0 0 -0.62'/>
    </filter>
    <filter id='p' x='0' y='0' width='100%' height='100%'>
      <feTurbulence type='fractalNoise' baseFrequency='0.6 0.03' numOctaves='2' seed='${seed + 3}' stitchTiles='stitch'/>
      <feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.6 0 -0.75'/>
    </filter>
    <rect width='100%' height='100%' fill='${base}'/>
    <rect width='100%' height='100%' filter='url(#h)'/>
    <rect width='100%' height='100%' filter='url(#g)'/>
    <rect width='100%' height='100%' filter='url(#p)' opacity='0.35'/>`);
}

// Grey bump map: colour it in CSS with background-blend-mode.
function emboss({ freq, octaves = 2, seed = 1, w = 260, hgt = 260, surface = 2, elevation = 55, light = 0.92 }) {
  return svg(w, hgt, `
    <filter id='b' x='0' y='0' width='100%' height='100%'>
      <feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${octaves}' seed='${seed}' stitchTiles='stitch' result='n'/>
      <feDiffuseLighting in='n' surfaceScale='${surface}' diffuseConstant='${light}' lighting-color='#ffffff'>
        <feDistantLight azimuth='235' elevation='${elevation}'/>
      </feDiffuseLighting>
    </filter>
    <rect width='100%' height='100%' filter='url(#b)'/>`);
}

function grain({ freq = 0.85, alpha = 0.18, seed = 9, w = 240, hgt = 240 }) {
  return svg(w, hgt, `
    <filter id='n' x='0' y='0' width='100%' height='100%'>
      <feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='3' seed='${seed}' stitchTiles='stitch'/>
      <feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${alpha * 4} -${alpha * 1.4}'/>
    </filter>
    <rect width='100%' height='100%' filter='url(#n)'/>`);
}

// Damask wallpaper: an embossed ornament repeated on a half-drop.
function wallpaper() {
  const motif = `
    <g fill='none' stroke='#000' stroke-width='1.6' stroke-linecap='round'>
      <path d='M60 8 C78 30 84 46 60 70 C36 46 42 30 60 8 Z'/>
      <path d='M60 70 C60 92 60 102 60 116'/>
      <path d='M60 84 C80 74 98 80 104 98 C92 92 78 94 60 104'/>
      <path d='M60 84 C40 74 22 80 16 98 C28 92 42 94 60 104'/>
      <path d='M60 40 C70 46 70 58 60 62 C50 58 50 46 60 40 Z'/>
      <circle cx='60' cy='124' r='4'/>
      <path d='M40 132 C52 140 68 140 80 132'/>
    </g>`;
  return svg(120, 280, `
    <filter id='e' x='-10%' y='-10%' width='120%' height='120%'>
      <feGaussianBlur in='SourceAlpha' stdDeviation='1.1' result='b'/>
      <feSpecularLighting in='b' surfaceScale='3' specularConstant='0.55' specularExponent='14' lighting-color='#f1d9a8' result='s'>
        <feDistantLight azimuth='250' elevation='40'/>
      </feSpecularLighting>
      <feComposite in='s' in2='SourceAlpha' operator='in' result='lit'/>
      <feOffset in='SourceAlpha' dx='1' dy='1.5' result='o'/>
      <feColorMatrix in='o' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.45 0' result='sh'/>
      <feMerge><feMergeNode in='sh'/><feMergeNode in='lit'/></feMerge>
    </filter>
    <g filter='url(#e)' opacity='0.42'>
      <g>${motif}</g>
      <g transform='translate(-60 140)'>${motif}</g>
      <g transform='translate(60 140)'>${motif}</g>
    </g>`);
}

const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3));

let cache = null;
export function textures() {
  cache ??= {
    '--tex-wood': wood({ base: '#5b3518', dark: '#2a1508', light: '#a86f3c', seed: 4 }),
    '--tex-wood-dark': wood({ base: '#3a200f', dark: '#160a03', light: '#6e4222', seed: 11 }),
    '--tex-wood-v': wood({ base: '#5b3518', dark: '#2a1508', light: '#a86f3c', seed: 6, w: 220, hgt: 900, fx: 0.11, fy: 0.0028 }),
    '--tex-floor': wood({ base: '#4f2e16', dark: '#2a1608', light: '#7d5230', seed: 21, w: 1200, hgt: 240, fx: 0.0016, fy: 0.12, contrast: 1.2 }),
    '--tex-wall': wallpaper(),
    '--tex-leather': emboss({ freq: 0.32, octaves: 3, seed: 5, surface: 1.6, elevation: 60 }),
    '--tex-felt': emboss({ freq: 0.9, octaves: 2, seed: 8, surface: 0.8, elevation: 70, light: 1.05 }),
    '--tex-card': emboss({ freq: '0.04 0.6', octaves: 3, seed: 2, surface: 0.6, elevation: 65, light: 1 }),
    '--tex-paper': emboss({ freq: 0.5, octaves: 4, seed: 13, surface: 0.35, elevation: 75, light: 1.02 }),
    '--tex-grain': grain({}),
  };
  return cache;
}

export function applyTextures(el) {
  for (const [name, value] of Object.entries(textures())) el.style.setProperty(name, value);
}
