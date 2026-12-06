'use strict';

const fs = require('node:fs');
const path = require('node:path');

const IMG_ROOT = path.join(__dirname, '..', 'public', 'img');
for (const sub of ['planets', 'ships', 'buildings', 'defenses']) {
  fs.mkdirSync(path.join(IMG_ROOT, sub), { recursive: true });
}

function writeSvg(sub, name, svg) {
  fs.writeFileSync(path.join(IMG_ROOT, sub, `${name}.svg`), svg.trim() + '\n', 'utf8');
}

// Latar belakang bintang deterministik ringan (tanpa animasi)
function stars(seed, w, h, count = 14) {
  let out = '';
  let s = seed * 9301 + 49297;
  for (let i = 0; i < count; i++) {
    s = (s * 9301 + 49297) % 233280;
    const x = Math.floor((s / 233280) * (w - 4)) + 2;
    s = (s * 9301 + 49297) % 233280;
    const y = Math.floor((s / 233280) * (h - 4)) + 2;
    const r = (i % 5 === 0) ? 1.1 : 0.7;
    const op = (i % 3 === 0) ? 0.85 : 0.45;
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#cfe6ff" opacity="${op}"/>`;
  }
  return out;
}

function cardFrame(w, h, seed, accent = '#2c4a75', body = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#050a14"/>
  ${stars(seed, w, h, 16)}
  ${body}
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" fill="none" stroke="${accent}" stroke-width="1"/>
</svg>`;
}

// ============================================================
// 1. 7 GAMBAR PLANET (64x64)
// ============================================================
const planetConfigs = [
  {
    id: 'terran', seed: 11, rim: '#4cb8ff', c1: '#4aa8f0', c2: '#185496', c3: '#091f3d',
    surface: `
      <path d="M18,22 Q26,16 33,23 Q37,29 30,35 Q21,36 17,29 Z" fill="#3a9e5c" opacity="0.88"/>
      <path d="M38,29 Q46,27 48,36 Q45,44 37,42 Q34,36 38,29 Z" fill="#44ad64" opacity="0.82"/>
      <path d="M23,43 Q31,41 34,47 Q28,50 22,47 Z" fill="#328a4f" opacity="0.75"/>
      <path d="M15,27 Q29,24 44,29" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.35" stroke-linecap="round"/>
      <path d="M22,38 Q35,36 47,39" stroke="#ffffff" stroke-width="1.6" fill="none" opacity="0.28" stroke-linecap="round"/>
    `
  },
  {
    id: 'metallic', seed: 22, rim: '#9db1c9', c1: '#b8c4d4', c2: '#5f6f85', c3: '#212936',
    surface: `
      <circle cx="25" cy="24" r="5" fill="#465466" stroke="#8c9cb0" stroke-width="0.8" opacity="0.75"/>
      <circle cx="40" cy="34" r="6.5" fill="#3b4757" stroke="#7d8da3" stroke-width="0.8" opacity="0.7"/>
      <circle cx="28" cy="42" r="3.5" fill="#4a586b" opacity="0.75"/>
      <path d="M16,32 L33,29 L46,37" stroke="#c8d6e8" stroke-width="1.1" fill="none" opacity="0.35"/>
      <path d="M20,19 L36,22" stroke="#dce8f7" stroke-width="1" fill="none" opacity="0.3"/>
    `
  },
  {
    id: 'crystal', seed: 33, rim: '#5ce6ff', c1: '#70e8ff', c2: '#1f6aa8', c3: '#101d47',
    surface: `
      <polygon points="22,32 28,20 33,31 27,37" fill="#9bf2ff" opacity="0.72"/>
      <polygon points="34,27 42,22 46,34 37,37" fill="#5fd6ff" opacity="0.65"/>
      <polygon points="24,42 32,37 39,46 28,48" fill="#8be8ff" opacity="0.6"/>
      <path d="M17,26 L28,20 L42,22 L48,34" stroke="#d4fbff" stroke-width="0.9" fill="none" opacity="0.55"/>
    `
  },
  {
    id: 'oceanic', seed: 44, rim: '#38d9c0', c1: '#42d9d4', c2: '#106299', c3: '#062040',
    surface: `
      <path d="M14,25 Q26,20 38,26 Q46,29 50,26" stroke="#7ef5eb" stroke-width="3" fill="none" opacity="0.38"/>
      <path d="M13,34 Q27,30 42,35 Q48,37 51,35" stroke="#53d6e8" stroke-width="3.5" fill="none" opacity="0.34"/>
      <path d="M18,44 Q32,40 46,44" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.28"/>
      <circle cx="29" cy="28" r="2.2" fill="#d9fffc" opacity="0.55"/>
    `
  },
  {
    id: 'volcanic', seed: 55, rim: '#ff6a2b', c1: '#75382a', c2: '#3d1c19', c3: '#170909',
    surface: `
      <path d="M16,28 Q24,23 30,29 Q36,34 45,27" stroke="#ff7a1a" stroke-width="2.2" fill="none" opacity="0.9"/>
      <path d="M20,39 Q29,34 35,41 Q41,45 47,39" stroke="#ff4d1a" stroke-width="2" fill="none" opacity="0.85"/>
      <path d="M27,16 Q31,24 29,31" stroke="#ffaa33" stroke-width="1.5" fill="none" opacity="0.85"/>
      <circle cx="29" cy="29" r="3" fill="#ff9922" opacity="0.7"/>
      <circle cx="38" cy="40" r="2.2" fill="#ff5500" opacity="0.75"/>
    `
  },
  {
    id: 'arid', seed: 66, rim: '#f0b254', c1: '#e8b66b', c2: '#9c632d', c3: '#3d220d',
    surface: `
      <path d="M14,26 Q28,22 48,27" stroke="#f7cf8b" stroke-width="2.6" fill="none" opacity="0.45"/>
      <path d="M13,35 Q30,39 50,33" stroke="#784419" stroke-width="3" fill="none" opacity="0.5"/>
      <path d="M19,44 Q32,41 45,45" stroke="#f2c474" stroke-width="2" fill="none" opacity="0.4"/>
      <ellipse cx="26" cy="29" rx="5" ry="2.2" fill="#824d1e" opacity="0.55"/>
    `
  },
  {
    id: 'ice', seed: 77, rim: '#a8e6ff', c1: '#e6f7ff', c2: '#6faad4', c3: '#1d3c5c',
    ring: true,
    surface: `
      <path d="M18,24 L31,29 L43,23" stroke="#ffffff" stroke-width="1.4" fill="none" opacity="0.75"/>
      <path d="M16,36 L29,34 L46,40" stroke="#c7ecff" stroke-width="1.6" fill="none" opacity="0.65"/>
      <path d="M24,46 L35,41 L42,46" stroke="#ffffff" stroke-width="1.2" fill="none" opacity="0.6"/>
    `
  }
];

for (const p of planetConfigs) {
  const ringBack = p.ring
    ? `<ellipse cx="32" cy="32" rx="29" ry="7" transform="rotate(-16 32 32)" fill="none" stroke="#89c9f0" stroke-width="3" opacity="0.42"/>`
    : '';
  const ringFront = p.ring
    ? `<path d="M5,39 A29,7 -16 0,0 59,25" fill="none" stroke="#b5e3ff" stroke-width="2.4" opacity="0.75"/>`
    : '';

  const body = `
    <defs>
      <radialGradient id="pg_${p.id}" cx="35%" cy="30%" r="68%">
        <stop offset="0%" stop-color="${p.c1}"/>
        <stop offset="58%" stop-color="${p.c2}"/>
        <stop offset="100%" stop-color="${p.c3}"/>
      </radialGradient>
      <clipPath id="pc_${p.id}">
        <circle cx="32" cy="32" r="20"/>
      </clipPath>
    </defs>
    ${ringBack}
    <circle cx="32" cy="32" r="22.5" fill="none" stroke="${p.rim}" stroke-width="2" opacity="0.28"/>
    <circle cx="32" cy="32" r="20" fill="url(#pg_${p.id})"/>
    <g clip-path="url(#pc_${p.id})">
      ${p.surface}
      <circle cx="40" cy="38" r="21" fill="#00050d" opacity="0.32"/>
    </g>
    <circle cx="32" cy="32" r="20" fill="none" stroke="${p.rim}" stroke-width="1" opacity="0.65"/>
    ${ringFront}
  `;
  writeSvg('planets', p.id, cardFrame(64, 64, p.seed, '#28456b', body));
}

// ============================================================
// 2. 18 GAMBAR KAPAL (72x48) — GAYA SILUET ASTRO EMPIRES
// ============================================================
const shipBodies = {
  recon_probe: `
    <line x1="36" y1="10" x2="36" y2="38" stroke="#6cc8ff" stroke-width="1.3"/>
    <line x1="20" y1="24" x2="54" y2="24" stroke="#6cc8ff" stroke-width="1.3"/>
    <line x1="25" y1="14" x2="47" y2="34" stroke="#487ea8" stroke-width="1"/>
    <polygon points="36,15 46,24 36,33 26,24" fill="#6f87a6" stroke="#b5d3f5" stroke-width="1"/>
    <circle cx="36" cy="24" r="4.5" fill="#102540" stroke="#75d8ff" stroke-width="1.2"/>
    <circle cx="36" cy="24" r="2" fill="#7df2ff"/>
    <circle cx="54" cy="24" r="1.5" fill="#7df2ff"/>
  `,
  fighter_mk1: `
    <polygon points="14,24 22,20 22,28" fill="#4cc2ff" opacity="0.85"/>
    <polygon points="20,24 34,11 40,14 34,21 56,24 34,27 40,34 34,37" fill="#89a1bf" stroke="#cfe3fa" stroke-width="1"/>
    <polygon points="35,21 47,24 35,27" fill="#3f85c4"/>
    <line x1="48" y1="21" x2="58" y2="21" stroke="#ff8266" stroke-width="1.2"/>
    <line x1="48" y1="27" x2="58" y2="27" stroke="#ff8266" stroke-width="1.2"/>
  `,
  interceptor: `
    <rect x="13" y="20" width="8" height="3" fill="#5ce1ff"/>
    <rect x="13" y="25" width="8" height="3" fill="#5ce1ff"/>
    <polygon points="19,24 27,17 48,10 38,20 60,24 38,28 48,38 27,31" fill="#759bc9" stroke="#d4ecff" stroke-width="1"/>
    <polygon points="33,22 49,24 33,26" fill="#234f82"/>
    <line x1="46" y1="12" x2="56" y2="12" stroke="#7df2ff" stroke-width="1.2"/>
    <line x1="46" y1="36" x2="56" y2="36" stroke="#7df2ff" stroke-width="1.2"/>
  `,
  heavy_fighter: `
    <rect x="11" y="16" width="9" height="4" fill="#ff9e44"/>
    <rect x="11" y="28" width="9" height="4" fill="#ff9e44"/>
    <polygon points="18,14 44,14 54,19 42,20 42,28 54,29 44,34 18,34 22,27 22,21" fill="#6b7f99" stroke="#c7d8ed" stroke-width="1"/>
    <polygon points="24,19 59,24 24,29" fill="#92abc9" stroke="#e0eeff" stroke-width="0.9"/>
    <rect x="36" y="22" width="9" height="4" fill="#2e679e"/>
  `,
  bomber: `
    <rect x="10" y="21" width="9" height="6" fill="#ff6f3c"/>
    <polygon points="17,18 32,9 46,12 52,19 58,24 52,29 46,36 32,39 17,30" fill="#6d6a7a" stroke="#d4c9de" stroke-width="1"/>
    <polygon points="26,18 48,21 48,27 26,30" fill="#464454" stroke="#9d97b0" stroke-width="0.9"/>
    <circle cx="38" cy="15" r="2.6" fill="#ff8438"/>
    <circle cx="38" cy="33" r="2.6" fill="#ff8438"/>
    <circle cx="48" cy="24" r="2.2" fill="#ffd166"/>
  `,
  corvette: `
    <rect x="10" y="20" width="9" height="8" fill="#52c7ff"/>
    <polygon points="17,17 38,14 61,24 38,34 17,31" fill="#7c96b5" stroke="#cfe3fa" stroke-width="1"/>
    <polygon points="24,20 48,24 24,28" fill="#4a6485"/>
    <rect x="29" y="21" width="8" height="6" fill="#9bb8db" stroke="#e0f0ff" stroke-width="0.8"/>
    <line x1="37" y1="24" x2="46" y2="24" stroke="#e0f0ff" stroke-width="1.4"/>
  `,
  gunship: `
    <rect x="10" y="18" width="8" height="12" fill="#ff893b"/>
    <polygon points="16,15 39,15 46,19 46,29 39,33 16,33" fill="#65768a" stroke="#c3d3e6" stroke-width="1"/>
    <rect x="34" y="16" width="29" height="4" fill="#9cb1c9" stroke="#e2efff" stroke-width="0.8"/>
    <rect x="34" y="28" width="29" height="4" fill="#9cb1c9" stroke="#e2efff" stroke-width="0.8"/>
    <circle cx="63" cy="18" r="1.8" fill="#ff6644"/>
    <circle cx="63" cy="30" r="1.8" fill="#ff6644"/>
    <rect x="24" y="21" width="12" height="6" fill="#2d4c70"/>
  `,
  frigate: `
    <ellipse cx="42" cy="24" rx="22" ry="17" fill="none" stroke="#47d7ff" stroke-width="1.3" stroke-dasharray="4 2" opacity="0.7"/>
    <rect x="10" y="19" width="8" height="10" fill="#4dc8ff"/>
    <polygon points="16,16 32,12 52,16 60,24 52,32 32,36 16,32" fill="#5e7fa6" stroke="#cde8ff" stroke-width="1"/>
    <polygon points="28,18 48,20 53,24 48,28 28,30" fill="#2b4c73" stroke="#75d4ff" stroke-width="0.9"/>
    <circle cx="42" cy="24" r="3" fill="#6ee8ff"/>
  `,
  destroyer: `
    <rect x="8" y="17" width="8" height="4" fill="#61ccff"/>
    <rect x="8" y="22" width="10" height="4" fill="#61ccff"/>
    <rect x="8" y="27" width="8" height="4" fill="#61ccff"/>
    <polygon points="15,15 34,13 64,24 34,35 15,33 19,24" fill="#70849c" stroke="#d5e5f7" stroke-width="1"/>
    <polygon points="23,19 52,24 23,29" fill="#465970"/>
    <circle cx="29" cy="24" r="2.6" fill="#b4cce8"/>
    <circle cx="40" cy="24" r="2.2" fill="#b4cce8"/>
    <line x1="29" y1="24" x2="36" y2="24" stroke="#ffffff" stroke-width="1.2"/>
    <line x1="40" y1="24" x2="47" y2="24" stroke="#ffffff" stroke-width="1.2"/>
  `,
  ion_cruiser: `
    <rect x="8" y="18" width="9" height="12" fill="#3fd6ff"/>
    <polygon points="15,15 44,13 62,18 52,21 64,24 52,27 62,30 44,35 15,33" fill="#4f74a3" stroke="#b5e6ff" stroke-width="1"/>
    <rect x="24" y="21" width="24" height="6" fill="#1c3b63" stroke="#62e0ff" stroke-width="1"/>
    <line x1="48" y1="24" x2="65" y2="24" stroke="#7cf2ff" stroke-width="2.2"/>
    <circle cx="65" cy="24" r="2.4" fill="#c7fbff"/>
  `,
  heavy_cruiser: `
    <rect x="7" y="16" width="8" height="16" fill="#ff9f43"/>
    <polygon points="13,13 42,11 63,19 63,29 42,37 13,35" fill="#6a7b8f" stroke="#d2e0f0" stroke-width="1.1"/>
    <polygon points="20,17 53,19 53,29 20,31" fill="#485769" stroke="#9bb0c7" stroke-width="0.9"/>
    <rect x="24" y="20" width="12" height="8" fill="#8fa4bd"/>
    <rect x="40" y="21" width="10" height="6" fill="#8fa4bd"/>
    <line x1="50" y1="22" x2="66" y2="22" stroke="#ffd27d" stroke-width="1.3"/>
    <line x1="50" y1="26" x2="66" y2="26" stroke="#ffd27d" stroke-width="1.3"/>
  `,
  battlecruiser: `
    <rect x="6" y="15" width="8" height="4" fill="#59c9ff"/>
    <rect x="6" y="20" width="9" height="8" fill="#59c9ff"/>
    <rect x="6" y="29" width="8" height="4" fill="#59c9ff"/>
    <polygon points="12,13 28,9 46,14 66,24 46,34 28,39 12,35 16,24" fill="#5b7599" stroke="#d6ebff" stroke-width="1.1"/>
    <polygon points="22,17 55,24 22,31" fill="#324a6b" stroke="#85b5e6" stroke-width="0.8"/>
    <rect x="26" y="21" width="11" height="6" fill="#a8c9ed"/>
    <line x1="37" y1="22" x2="54" y2="22" stroke="#ff9d5c" stroke-width="1.3"/>
    <line x1="37" y1="26" x2="54" y2="26" stroke="#ff9d5c" stroke-width="1.3"/>
  `,
  carrier: `
    <rect x="6" y="15" width="7" height="18" fill="#4ec3ff"/>
    <polygon points="11,11 54,11 64,17 64,31 54,37 11,37" fill="#576a82" stroke="#c8daf0" stroke-width="1.1"/>
    <rect x="18" y="16" width="40" height="16" fill="#233347" stroke="#7d9ec4" stroke-width="0.9"/>
    <line x1="20" y1="24" x2="56" y2="24" stroke="#f5c654" stroke-width="1.4" stroke-dasharray="4 3"/>
    <rect x="14" y="12" width="10" height="4" fill="#9fb7d4"/>
    <circle cx="67" cy="14" r="1.4" fill="#8ce4ff"/>
    <circle cx="67" cy="34" r="1.4" fill="#8ce4ff"/>
  `,
  battleship: `
    <rect x="5" y="14" width="7" height="20" fill="#ff8f3f"/>
    <polygon points="10,11 42,9 66,18 66,30 42,39 10,37" fill="#5c6c82" stroke="#d8e6f7" stroke-width="1.2"/>
    <polygon points="16,15 56,17 61,24 56,31 16,33" fill="#3b495c" stroke="#99b0cc" stroke-width="0.9"/>
    <rect x="20" y="18" width="9" height="12" fill="#8da4bf"/>
    <circle cx="35" cy="19" r="3" fill="#c7dcf5"/><circle cx="35" cy="29" r="3" fill="#c7dcf5"/>
    <circle cx="48" cy="24" r="3.4" fill="#c7dcf5"/>
    <line x1="48" y1="22" x2="65" y2="22" stroke="#ffe194" stroke-width="1.5"/>
    <line x1="48" y1="26" x2="65" y2="26" stroke="#ffe194" stroke-width="1.5"/>
  `,
  dreadnought: `
    <rect x="4" y="12" width="8" height="24" fill="#ff5447"/>
    <polygon points="10,8 36,8 56,14 68,20 68,28 56,34 36,40 10,40" fill="#4f4859" stroke="#e0b8c8" stroke-width="1.2"/>
    <polygon points="16,13 52,17 60,24 52,31 16,35" fill="#2d2738" stroke="#c96b7e" stroke-width="1"/>
    <rect x="22" y="18" width="16" height="12" fill="#70627d" stroke="#f0a8b8" stroke-width="0.8"/>
    <rect x="44" y="17" width="22" height="4" fill="#9c8aa8"/>
    <rect x="44" y="27" width="22" height="4" fill="#9c8aa8"/>
    <circle cx="67" cy="19" r="2" fill="#ff6655"/>
    <circle cx="67" cy="29" r="2" fill="#ff6655"/>
  `,
  titan: `
    <ellipse cx="38" cy="24" rx="31" ry="20" fill="none" stroke="#ffbd4a" stroke-width="1.2" opacity="0.45"/>
    <rect x="3" y="11" width="7" height="26" fill="#5ce6ff"/>
    <polygon points="8,7 30,5 54,11 69,20 69,28 54,37 30,43 8,41 12,24" fill="#3f526e" stroke="#f7d58b" stroke-width="1.3"/>
    <polygon points="16,12 48,14 64,24 48,34 16,36" fill="#213047" stroke="#69dcff" stroke-width="1"/>
    <circle cx="38" cy="24" r="6" fill="#162942" stroke="#ffd266" stroke-width="1.5"/>
    <circle cx="38" cy="24" r="3" fill="#7df2ff"/>
    <line x1="44" y1="24" x2="70" y2="24" stroke="#ffe07d" stroke-width="2.6"/>
    <circle cx="69" cy="24" r="2.6" fill="#ffffff"/>
  `,
  cargo_ship: `
    <rect x="8" y="20" width="7" height="8" fill="#63d1ff"/>
    <rect x="14" y="19" width="44" height="10" fill="#5f6f82" stroke="#bdd0e6" stroke-width="1"/>
    <rect x="18" y="12" width="13" height="10" fill="#c98734" stroke="#f5c678" stroke-width="0.9"/>
    <rect x="34" y="12" width="13" height="10" fill="#c98734" stroke="#f5c678" stroke-width="0.9"/>
    <rect x="18" y="26" width="13" height="10" fill="#b37429" stroke="#f5c678" stroke-width="0.9"/>
    <rect x="34" y="26" width="13" height="10" fill="#b37429" stroke="#f5c678" stroke-width="0.9"/>
    <polygon points="52,17 64,21 64,27 52,31" fill="#8ca3bd" stroke="#dcebff" stroke-width="0.9"/>
  `,
  colony_ship: `
    <rect x="7" y="15" width="7" height="6" fill="#5ce1ff"/>
    <rect x="7" y="27" width="7" height="6" fill="#5ce1ff"/>
    <rect x="13" y="15" width="18" height="18" fill="#657c96" stroke="#c7dcf5" stroke-width="1"/>
    <circle cx="40" cy="24" r="11" fill="#1a5c45" stroke="#8ff0be" stroke-width="1.2"/>
    <path d="M32,24 Q40,16 48,24 Q40,32 32,24 Z" fill="#46c97f" opacity="0.75"/>
    <polygon points="50,18 64,24 50,30" fill="#89a4c4" stroke="#dcecff" stroke-width="1"/>
  `
};

let shipSeed = 100;
for (const [id, body] of Object.entries(shipBodies)) {
  shipSeed += 13;
  writeSvg('ships', id, cardFrame(72, 48, shipSeed, '#2b4a78', body));
}

// ============================================================
// 3. 12 GAMBAR BANGUNAN (72x48) — ARSITEKTUR KOLONI SCI-FI
// ============================================================
const ground = `<rect x="0" y="37" width="72" height="11" fill="#131e30"/><line x1="0" y1="37" x2="72" y2="37" stroke="#2d476e" stroke-width="1"/>`;

const buildingBodies = {
  command_center: `${ground}
    <polygon points="14,37 22,22 50,22 58,37" fill="#4b6485" stroke="#a6c8f0" stroke-width="1"/>
    <rect x="28" y="12" width="16" height="25" fill="#6785ab" stroke="#d2e7ff" stroke-width="1"/>
    <line x1="36" y1="4" x2="36" y2="12" stroke="#75d8ff" stroke-width="1.6"/>
    <circle cx="36" cy="5" r="2.2" fill="#7df2ff"/>
    <rect x="31" y="16" width="10" height="4" fill="#6ee2ff"/>
    <rect x="33" y="28" width="6" height="9" fill="#172942"/>
  `,
  metal_mine: `${ground}
    <polygon points="10,37 20,25 32,37" fill="#636d7a" stroke="#9aa8ba" stroke-width="0.9"/>
    <rect x="28" y="21" width="22" height="16" fill="#525f70" stroke="#b3c3d6" stroke-width="1"/>
    <line x1="48" y1="37" x2="58" y2="11" stroke="#b8c8db" stroke-width="2"/>
    <line x1="58" y1="11" x2="64" y2="37" stroke="#8597ad" stroke-width="1.5"/>
    <line x1="58" y1="11" x2="40" y2="21" stroke="#f0b94d" stroke-width="1.2"/>
    <rect x="33" y="26" width="10" height="5" fill="#f0b94d" opacity="0.8"/>
  `,
  crystal_mine: `${ground}
    <polygon points="16,37 22,15 28,37" fill="#3ec8f0" stroke="#b0f4ff" stroke-width="1"/>
    <polygon points="26,37 33,10 40,37" fill="#63e4ff" stroke="#d9fcff" stroke-width="1"/>
    <polygon points="38,37 44,19 50,37" fill="#2ea4d4" stroke="#9beeff" stroke-width="1"/>
    <rect x="48" y="23" width="16" height="14" fill="#465e7d" stroke="#a6c6eb" stroke-width="1"/>
    <line x1="48" y1="26" x2="35" y2="20" stroke="#7cf2ff" stroke-width="1.5"/>
  `,
  deut_refinery: `${ground}
    <rect x="14" y="14" width="12" height="23" fill="#415c54" stroke="#8fdba8" stroke-width="1"/>
    <rect x="31" y="10" width="12" height="27" fill="#4b6b61" stroke="#9ef0b8" stroke-width="1"/>
    <rect x="48" y="18" width="12" height="19" fill="#3a524b" stroke="#8fdba8" stroke-width="1"/>
    <rect x="17" y="19" width="6" height="12" fill="#5ee083"/>
    <rect x="34" y="15" width="6" height="16" fill="#5ee083"/>
    <line x1="26" y1="24" x2="31" y2="24" stroke="#b4fad0" stroke-width="2"/>
    <line x1="43" y1="26" x2="48" y2="26" stroke="#b4fad0" stroke-width="2"/>
  `,
  fusion_reactor: `${ground}
    <rect x="16" y="18" width="8" height="19" fill="#5b6a80" stroke="#b8cbe3" stroke-width="1"/>
    <rect x="48" y="18" width="8" height="19" fill="#5b6a80" stroke="#b8cbe3" stroke-width="1"/>
    <circle cx="36" cy="24" r="11" fill="#5e3c10" stroke="#ffd266" stroke-width="1.5"/>
    <circle cx="36" cy="24" r="6.5" fill="#ffb833"/>
    <circle cx="36" cy="24" r="3" fill="#fff2b2"/>
    <line x1="24" y1="24" x2="25" y2="24" stroke="#ffd266" stroke-width="3"/>
    <line x1="47" y1="24" x2="48" y2="24" stroke="#ffd266" stroke-width="3"/>
  `,
  metal_vault: `${ground}
    <path d="M12,37 L12,21 Q36,9 60,21 L60,37 Z" fill="#596778" stroke="#c3d3e6" stroke-width="1.2"/>
    <line x1="24" y1="16" x2="24" y2="37" stroke="#36414f" stroke-width="1.5"/>
    <line x1="48" y1="16" x2="48" y2="37" stroke="#36414f" stroke-width="1.5"/>
    <rect x="29" y="25" width="14" height="12" fill="#2d3845" stroke="#9eb2c9" stroke-width="1"/>
    <line x1="36" y1="25" x2="36" y2="37" stroke="#9eb2c9" stroke-width="1"/>
  `,
  crystal_vault: `${ground}
    <polygon points="15,37 15,20 26,14 37,20 37,37" fill="#2c5980" stroke="#7ddaff" stroke-width="1"/>
    <polygon points="35,37 35,20 46,14 57,20 57,37" fill="#356b99" stroke="#9be6ff" stroke-width="1"/>
    <rect x="22" y="23" width="8" height="9" fill="#63e4ff" opacity="0.8"/>
    <rect x="42" y="23" width="8" height="9" fill="#63e4ff" opacity="0.8"/>
  `,
  deut_tank: `${ground}
    <rect x="11" y="19" width="15" height="18" rx="4" fill="#2f5e46" stroke="#85e6a8" stroke-width="1"/>
    <rect x="29" y="15" width="15" height="22" rx="4" fill="#397355" stroke="#9ef5be" stroke-width="1"/>
    <rect x="47" y="19" width="15" height="18" rx="4" fill="#2f5e46" stroke="#85e6a8" stroke-width="1"/>
    <line x1="11" y1="27" x2="62" y2="27" stroke="#5be08a" stroke-width="2" opacity="0.7"/>
  `,
  shipyard: `${ground}
    <rect x="12" y="10" width="5" height="27" fill="#5e728a" stroke="#b5cce6" stroke-width="0.9"/>
    <rect x="55" y="10" width="5" height="27" fill="#5e728a" stroke="#b5cce6" stroke-width="0.9"/>
    <rect x="12" y="10" width="48" height="4" fill="#7790ad" stroke="#d0e4fa" stroke-width="0.9"/>
    <polygon points="22,25 36,19 52,25 36,31" fill="#89a8cc" stroke="#e0f0ff" stroke-width="1"/>
    <circle cx="30" cy="21" r="1.8" fill="#ffd266"/>
    <circle cx="44" cy="29" r="1.8" fill="#66e0ff"/>
  `,
  research_lab: `${ground}
    <path d="M18,37 A18,18 0 0,1 54,37 Z" fill="#46698f" stroke="#a6d6ff" stroke-width="1.1"/>
    <path d="M27,37 A9,9 0 0,1 45,37 Z" fill="#254263" stroke="#6fd4ff" stroke-width="1"/>
    <line x1="50" y1="25" x2="60" y2="13" stroke="#b5d8f7" stroke-width="1.5"/>
    <path d="M55,10 Q62,10 64,17" fill="none" stroke="#75e3ff" stroke-width="1.5"/>
    <circle cx="36" cy="24" r="3" fill="#75e3ff"/>
  `,
  defense_grid: `${ground}
    <polygon points="14,37 20,23 52,23 58,37" fill="#545d6e" stroke="#bac8db" stroke-width="1"/>
    <circle cx="36" cy="20" r="7" fill="#3a2029" stroke="#ff7070" stroke-width="1.2"/>
    <circle cx="36" cy="20" r="3" fill="#ff5e5e"/>
    <line x1="20" y1="23" x2="12" y2="14" stroke="#9eb3cc" stroke-width="2"/>
    <line x1="52" y1="23" x2="60" y2="14" stroke="#9eb3cc" stroke-width="2"/>
  `,
  shield_bunker: `${ground}
    <path d="M10,37 A26,24 0 0,1 62,37" fill="#184a6b" fill-opacity="0.32" stroke="#5ce6ff" stroke-width="1.6"/>
    <polygon points="20,37 25,25 47,25 52,37" fill="#4e6175" stroke="#c4d9f0" stroke-width="1"/>
    <rect x="31" y="29" width="10" height="8" fill="#1b2c40" stroke="#78dbff" stroke-width="1"/>
  `
};

let bldSeed = 400;
for (const [id, body] of Object.entries(buildingBodies)) {
  bldSeed += 17;
  writeSvg('buildings', id, cardFrame(72, 48, bldSeed, '#2b4a78', body));
}

// ============================================================
// 4. 5 GAMBAR PERTAHANAN PLANET (72x48)
// ============================================================
const defenseBodies = {
  laser_battery: `${ground}
    <polygon points="22,37 27,26 45,26 50,37" fill="#596b82" stroke="#bcd0e8" stroke-width="1"/>
    <circle cx="36" cy="24" r="7" fill="#738aa6" stroke="#dcebff" stroke-width="1"/>
    <line x1="40" y1="20" x2="60" y2="11" stroke="#c8dcf5" stroke-width="2.4"/>
    <line x1="42" y1="24" x2="62" y2="15" stroke="#c8dcf5" stroke-width="2.4"/>
    <line x1="60" y1="11" x2="68" y2="7" stroke="#ff6655" stroke-width="1.8"/>
  `,
  ion_cannon: `${ground}
    <polygon points="18,37 24,25 48,25 54,37" fill="#446285" stroke="#a3d5ff" stroke-width="1"/>
    <rect x="27" y="17" width="18" height="10" fill="#5a82b0" stroke="#cdeaff" stroke-width="1"/>
    <line x1="42" y1="19" x2="63" y2="9" stroke="#6ee6ff" stroke-width="4"/>
    <circle cx="51" cy="15" r="3" fill="none" stroke="#c2f8ff" stroke-width="1.3"/>
    <circle cx="58" cy="11" r="2.5" fill="none" stroke="#c2f8ff" stroke-width="1.3"/>
    <circle cx="64" cy="8" r="2.5" fill="#9ef7ff"/>
  `,
  plasma_turret: `${ground}
    <polygon points="16,37 22,23 50,23 56,37" fill="#5d505e" stroke="#d4b8c7" stroke-width="1"/>
    <rect x="24" y="15" width="22" height="11" rx="2" fill="#735f70" stroke="#edd4e0" stroke-width="1"/>
    <line x1="43" y1="17" x2="63" y2="11" stroke="#ff893b" stroke-width="3.2"/>
    <line x1="43" y1="22" x2="64" y2="16" stroke="#ff893b" stroke-width="3.2"/>
    <circle cx="65" cy="11" r="2.4" fill="#ffd166"/>
    <circle cx="66" cy="16" r="2.4" fill="#ffd166"/>
  `,
  orbital_railgun: `${ground}
    <polygon points="10,37 16,24 44,24 50,37" fill="#4c5c70" stroke="#c2d4eb" stroke-width="1.1"/>
    <rect x="18" y="19" width="20" height="10" fill="#6b8099" stroke="#deecfc" stroke-width="1"/>
    <line x1="28" y1="21" x2="67" y2="6" stroke="#a6c0de" stroke-width="4.5"/>
    <line x1="29" y1="21" x2="67" y2="6" stroke="#66e0ff" stroke-width="1.6"/>
    <circle cx="67" cy="6" r="2.6" fill="#d4fbff"/>
  `,
  shield_dome: `${ground}
    <path d="M7,37 A29,27 0 0,1 65,37 Z" fill="#2589bd" fill-opacity="0.28" stroke="#6be8ff" stroke-width="2"/>
    <path d="M16,37 A20,18 0 0,1 56,37" fill="none" stroke="#9ff4ff" stroke-width="1" stroke-dasharray="3 3"/>
    <polygon points="28,37 32,23 40,23 44,37" fill="#6785a8" stroke="#d4ecff" stroke-width="1"/>
    <circle cx="36" cy="21" r="4" fill="#7ef4ff"/>
  `
};

let defSeed = 700;
for (const [id, body] of Object.entries(defenseBodies)) {
  defSeed += 19;
  writeSvg('defenses', id, cardFrame(72, 48, defSeed, '#6e3242', body));
}

console.log('Berhasil membuat 42 gambar SVG ringan (7 planet, 18 kapal, 12 bangunan, 5 pertahanan).');
