/* A cigar in a link, and a cigar on a poster. */
import { HEADS, WRAPPERS, BINDERS, COUNTRIES, PRIMINGS, CUTS, VITOLAS } from './data.js';

export const BRAND = 'Milla Alta', NAME_MAX = 22;
export const cleanName = s => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME_MAX).trim();
const HOME = 'https://milehighpatriot.github.io/cigar-anatomy-3d/';

export function linkFor(S){
  const here = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) ? location.origin + location.pathname : HOME, q = new URLSearchParams();
  if (S.brand && S.brand !== BRAND) q.set('name', S.brand);
  q.set('size', `${S.L}x${S.rg}`); q.set('head', S.head); q.set('wrap', S.wrapper); q.set('bind', S.binder);
  q.set('fill', PRIMINGS.map(p => S.blend[p.id] || 0).join('')); q.set('from', S.country); q.set('cut', S.cut);
  return `${here}?${q}`;
}

/* Reads a link. Anything it does not recognise is left out, so a mangled
   link still gives a cigar. */
export function fromLink(search){
  const q = new URLSearchParams(search), size = /^(\d(?:\.\d{1,3})?)x(\d\d)$/.exec(q.get('size') || ''), out = {}; if (!size) return null;
  const pick = (k, list, to) => { const v = q.get(k); if (list.some(x => x.id === v)) out[to] = v; };
  out.L = Math.min(8.5, Math.max(4, +size[1])); out.rg = Math.min(64, Math.max(32, +size[2])); out.brand = cleanName(q.get('name')) || BRAND;
  pick('head', HEADS, 'head'); pick('wrap', WRAPPERS, 'wrapper'); pick('bind', BINDERS, 'binder'); pick('from', COUNTRIES, 'country'); pick('cut', CUTS.filter(c => c.id !== 'none'), 'cut');
  const f = q.get('fill') || '', n = [...f].reduce((a, c) => a + +c, 0); if (/^[0-4]{4}$/.test(f) && n >= 3 && n <= 8) out.blend = Object.fromEntries(PRIMINGS.map((p, i) => [p.id, +f[i]]));
  const v = VITOLAS.find(v => v.len === out.L && v.rg === out.rg && v.head === (out.head || 'round')); out.vitola = v ? v.id : null;
  return out;
}

/* Shrinks a line of type until it fits. */
export function fitText(g, text, font, size, min, width){ do { g.font = font(size); if (g.measureText(text).width <= width) break; size -= 2; } while (size > min); return size; }

export function drawPoster(photo, {brand, lines}){
  const W = 1080, H = 1350, M = 72, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.drawImage(photo, 0, 0, W, H);
  const wash = (y0, y1, a) => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, `rgba(176,191,178,${a})`); l.addColorStop(1, 'rgba(176,191,178,0)'); g.fillStyle = l; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
  wash(0, 520, .78); wash(H, H - 480, .92);
  g.fillStyle = '#22140b'; g.textBaseline = 'alphabetic'; const face = s => `${s}px "Goblin One", Georgia, serif`;
  // the name: one line if it can stay big, otherwise broken near its middle
  let rows = [brand]; g.font = face(112); const words = brand.split(' ');
  if (g.measureText(brand).width > W - M * 2 && words.length > 1){ let best = 1e9; for (let i = 1; i < words.length; i++){ const r = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...r.map(x => g.measureText(x).width)); if (w < best){ best = w; rows = r; } } }
  const size = Math.min(...rows.map(r => fitText(g, r, face, 150, 40, W - M * 2))); g.font = face(size);
  rows.forEach((r, i) => g.fillText(r, M - size * .03, M + size * (.86 + i * 1.02)));
  const text = '"Archivo", system-ui, sans-serif'; let y = H - M - (lines.length - 1) * 44;
  lines.forEach((l, i) => { fitText(g, l, s => `${i ? 500 : 700} ${s}px ${text}`, i ? 32 : 38, 20, W - M * 2); g.fillText(l, M, y); y += 44; });
  return c;
}
