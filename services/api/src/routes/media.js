// Serves uploaded images (stored in PostgreSQL) and deterministic SVG product
// illustrations used by the seed catalogue, so the demo works fully offline.
const express = require('express');
const db = require('../db');
const v = require('../lib/http');

const router = express.Router();

router.get('/media/:id', async (req, res) => {
  const id = v.int(req.params.id, { field: 'id', min: 1 });
  const { rows } = await db.query('SELECT mime, data FROM media WHERE id = $1', [id]);
  if (!rows.length) throw v.notFound('Image not found');
  res.set('Content-Type', rows[0].mime);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(rows[0].data);
});

const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));

// Line drawings per category in the storefront style: ink outlines on a light
// background, a tinted screen/label that varies per product, one accent detail.
// Coordinates assume a 400x300 canvas. k = ink, t = tint, a = accent.
const fan = (cx, cy, r, blades, k) => Array.from({ length: blades }, (_, i) => {
  const ang = (i * 2 * Math.PI) / blades;
  return `<line x1="${cx}" y1="${cy}" x2="${(cx + r * Math.cos(ang)).toFixed(1)}" y2="${(cy + r * Math.sin(ang)).toFixed(1)}" stroke="${k}" stroke-width="1.6"/>`;
}).join('');

const ICONS = {
  laptop: (k, t, a) => `<rect x="112" y="68" width="176" height="116" rx="6" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="124" y="80" width="152" height="92" rx="2" fill="${t}"/>
    <path d="M124 172 l40 -40 l26 18 l34 -40 l52 62 z" fill="#fff" opacity=".7"/>
    <path d="M82 192 h236 l-16 22 h-204 z" fill="#fff" stroke="${k}" stroke-width="3" stroke-linejoin="round"/>
    <rect x="178" y="196" width="44" height="5" rx="2" fill="${k}"/><circle cx="200" cy="74" r="2" fill="${a}"/>`,
  desktop: (k, t, a) => `<rect x="146" y="52" width="108" height="180" rx="6" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="158" y="64" width="84" height="110" rx="3" fill="${t}"/>
    <circle cx="200" cy="96" r="18" fill="#fff" stroke="${k}" stroke-width="2"/>${fan(200, 96, 16, 6, k)}
    <circle cx="200" cy="142" r="18" fill="#fff" stroke="${k}" stroke-width="2"/>${fan(200, 142, 16, 6, k)}
    <rect x="158" y="186" width="84" height="5" rx="2" fill="${k}"/><rect x="158" y="198" width="60" height="5" rx="2" fill="${k}" opacity=".5"/>
    <circle cx="234" cy="218" r="4" fill="${a}"/><rect x="156" y="232" width="18" height="6" fill="${k}"/><rect x="226" y="232" width="18" height="6" fill="${k}"/>`,
  monitor: (k, t, a) => `<rect x="80" y="56" width="240" height="146" rx="6" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="92" y="68" width="216" height="122" rx="2" fill="${t}"/>
    <path d="M92 190 l56 -64 l34 24 l46 -52 l80 72 v20 z" fill="#fff" opacity=".7"/>
    <path d="M188 202 h24 l6 26 h-36 z" fill="#fff" stroke="${k}" stroke-width="3" stroke-linejoin="round"/>
    <rect x="146" y="228" width="108" height="8" rx="3" fill="${k}"/><circle cx="300" cy="196" r="2.5" fill="${a}"/>`,
  cpu: (k, t, a) => `${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${143 + i * 22}" y="60" width="6" height="18" fill="${k}"/><rect x="${143 + i * 22}" y="222" width="6" height="18" fill="${k}"/><rect x="112" y="${93 + i * 22}" width="18" height="6" fill="${k}"/><rect x="270" y="${93 + i * 22}" width="18" height="6" fill="${k}"/>`).join('')}
    <rect x="130" y="78" width="140" height="144" rx="8" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="152" y="100" width="96" height="100" rx="4" fill="${t}" stroke="${k}" stroke-width="2"/>
    <path d="M140 88 h12 l-12 12 z" fill="${a}"/>`,
  gpu: (k, t, a) => `<rect x="62" y="96" width="276" height="104" rx="8" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="74" y="108" width="252" height="80" rx="4" fill="${t}"/>
    ${[140, 260].map((cx) => `<circle cx="${cx}" cy="148" r="34" fill="#fff" stroke="${k}" stroke-width="3"/>${fan(cx, 148, 31, 7, k)}<circle cx="${cx}" cy="148" r="9" fill="${k}"/>`).join('')}
    <rect x="96" y="200" width="150" height="12" fill="${k}"/><rect x="190" y="112" width="20" height="4" fill="${a}"/>`,
  ram: (k, t, a) => `<rect x="56" y="104" width="288" height="84" rx="4" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="68" y="114" width="264" height="44" rx="2" fill="${t}"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${78 + i * 32}" y="122" width="22" height="28" rx="2" fill="#fff" stroke="${k}" stroke-width="2"/>`).join('')}
    <path d="M56 188 h288 v10 h-288 z" fill="${k}"/><rect x="188" y="188" width="10" height="10" fill="#fff"/>
    <rect x="68" y="166" width="70" height="6" rx="2" fill="${a}"/>`,
  storage: (k, t, a) => `<rect x="62" y="116" width="276" height="68" rx="6" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="132" y="126" width="140" height="48" rx="3" fill="${t}" stroke="${k}" stroke-width="2"/>
    <rect x="80" y="130" width="38" height="40" rx="2" fill="#fff" stroke="${k}" stroke-width="2"/>
    <rect x="286" y="130" width="28" height="40" rx="2" fill="#fff" stroke="${k}" stroke-width="2"/>
    <circle cx="326" cy="150" r="5" fill="none" stroke="${k}" stroke-width="2"/><rect x="144" y="136" width="56" height="6" rx="2" fill="${a}"/>`,
  motherboard: (k, t, a) => `<rect x="92" y="50" width="216" height="200" rx="6" fill="#fff" stroke="${k}" stroke-width="3"/>
    <rect x="150" y="72" width="70" height="70" rx="4" fill="${t}" stroke="${k}" stroke-width="2"/>
    <rect x="236" y="70" width="10" height="96" fill="#fff" stroke="${k}" stroke-width="2"/><rect x="254" y="70" width="10" height="96" fill="#fff" stroke="${k}" stroke-width="2"/>
    <rect x="110" y="178" width="176" height="12" fill="${k}"/><rect x="110" y="206" width="176" height="12" fill="#fff" stroke="${k}" stroke-width="2"/>
    <rect x="104" y="70" width="30" height="80" rx="2" fill="#fff" stroke="${k}" stroke-width="2"/><circle cx="278" cy="232" r="5" fill="${a}"/>`,
  psu: (k, t, a) => `<rect x="96" y="78" width="208" height="144" rx="6" fill="#fff" stroke="${k}" stroke-width="3"/>
    <circle cx="200" cy="150" r="54" fill="${t}" stroke="${k}" stroke-width="3"/>${fan(200, 150, 50, 8, k)}
    <circle cx="200" cy="150" r="12" fill="#fff" stroke="${k}" stroke-width="3"/><rect x="112" y="92" width="26" height="8" rx="2" fill="${a}"/>`,
  box: (k, t) => `<rect x="120" y="80" width="160" height="140" rx="6" fill="${t}" stroke="${k}" stroke-width="3"/>`,
};

const GRID = `<g stroke="#efece5" stroke-width="1">${Array.from({ length: 15 }, (_, i) => `<line x1="${i * 28}" y1="0" x2="${i * 28}" y2="252"/>`).join('')}${Array.from({ length: 10 }, (_, i) => `<line x1="0" y1="${i * 28}" x2="400" y2="${i * 28}"/>`).join('')}</g>`;

// /api/media/gen/:icon/:hue/:view.svg?t=Title&b=Brand
router.get('/media/gen/:icon/:hue/:view.svg', (req, res) => {
  const icon = ICONS[req.params.icon] ? req.params.icon : 'box';
  const hue = Math.abs(Number(req.params.hue) || 0) % 360;
  const view = Math.abs(Number(req.params.view) || 0) % 4;
  const title = esc(String(req.query.t || '').slice(0, 46));
  const brand = esc(String(req.query.b || '').slice(0, 20).toUpperCase());
  const ink = '#151515';
  const accent = '#e4471b';
  const tint = `hsl(${hue} 45% ${[86, 82, 88, 84][view]}%)`;
  const transform = ['', 'rotate(-7 200 130) translate(0 4)', 'scale(1.3) translate(-46 -36)', 'rotate(5 200 130) translate(0 -4)'][view];
  const caption = ['FRONT', 'ANGLE', 'DETAIL', 'SIDE'][view];
  const mono = 'IBM Plex Mono, Consolas, monospace';
  const sans = 'Be Vietnam Pro, Segoe UI, Arial, sans-serif';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="800" height="600">
  <rect width="400" height="300" fill="#ffffff"/>${GRID}
  <g transform="translate(0 -12)"><g transform="${transform}">${ICONS[icon](ink, tint, accent)}</g></g>
  <rect x="0" y="252" width="400" height="48" fill="#ffffff"/><line x1="16" y1="252" x2="384" y2="252" stroke="#e1ddd3"/>
  <text x="16" y="270" font-family="${mono}" font-size="10" letter-spacing="1" fill="#6e6a61">${brand}</text>
  <text x="16" y="288" font-family="${sans}" font-size="13" font-weight="600" fill="${ink}">${title}</text>
  <text x="384" y="270" text-anchor="end" font-family="${mono}" font-size="10" fill="#6e6a61">0${view + 1} / ${caption}</text>
  <rect x="16" y="16" width="8" height="8" rx="1.5" fill="${accent}"/>
</svg>`;
  res.set('Content-Type', 'image/svg+xml');
  res.set('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

module.exports = router;
