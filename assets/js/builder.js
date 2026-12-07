import { mountLayout, initMotion, toast, openBag, imgFor, esc } from './ui.js';
import * as S from './store.js';
import { STYLES, METALS, SHAPES, CARATS, BIRTHSTONES, RING_SIZES, MAX_BIRTHSTONES, priceRing, money } from '../../shared/pricing.js';
import { createRing } from './ring3d.js';

const $ = s => document.querySelector(s);
mountLayout({ active: 'design', withFooter: false });

const q = new URLSearchParams(location.search);
const cfg = {
  style: STYLES[q.get('style')] ? q.get('style') : 'solitaire',
  shape: SHAPES[q.get('shape')] ? q.get('shape') : 'oval',
  carat: CARATS[q.get('carat')] !== undefined ? q.get('carat') : '1',
  metal: 'yellow-18k', size: 'L', birthstones: [], engraving: '',
};

const STONE_COLORS = { garnet: '#7b1e24', amethyst: '#8e5bb5', aquamarine: '#8ccfd9', diamond: '#f1f1f4', emerald: '#1f8a5b', pearl: '#efe6d6', ruby: '#b1122e', peridot: '#a3c03a', sapphire: '#1f3f9c', opal: '#d6e3e6', topaz: '#e2a13a', tanzanite: '#4b4fb3' };
const SHAPE_ICON = {
  round: '<circle cx="12" cy="12" r="8"/>', oval: '<ellipse cx="12" cy="12" rx="6" ry="9"/>', emerald: '<path d="M8 3h8l3 3v12l-3 3H8l-3-3V6z"/>',
  cushion: '<rect x="4" y="4" width="16" height="16" rx="5"/>', pear: '<path d="M12 3C9 8 6 11 6 15a6 6 0 0 0 12 0c0-4-3-7-6-12z"/>',
  princess: '<rect x="5" y="5" width="14" height="14"/>', marquise: '<path d="M12 2c4 4 6 7 6 10s-2 6-6 10c-4-4-6-7-6-10s2-6 6-10z"/>', radiant: '<path d="M8 4h8l3 3v10l-3 3H8l-3-3V7z"/><path d="M5 7l14 10M19 7L5 17"/>',
};

let ring = null;

function render() {
  // option buttons
  $('#gStyle').innerHTML = Object.entries(STYLES).map(([k, s]) => `<button class="opt-btn${cfg.style === k ? ' on' : ''}" data-k="style" data-v="${k}">${s.name}<small>from ${money(s.base)}</small></button>`).join('');
  $('#gShape').innerHTML = Object.entries(SHAPES).map(([k, s]) => `<button class="opt-btn${cfg.shape === k ? ' on' : ''}" data-k="shape" data-v="${k}"><svg viewBox="0 0 24 24">${SHAPE_ICON[k]}</svg>${s.name}</button>`).join('');
  $('#gCarat').innerHTML = Object.keys(CARATS).sort((a, b) => a - b).map(c => `<button class="opt-btn${cfg.carat === c ? ' on' : ''}" data-k="carat" data-v="${c}">${c}ct</button>`).join('');
  $('#gMetal').innerHTML = Object.entries(METALS).map(([k, m]) => `<button class="swatch${cfg.metal === k ? ' on' : ''}" data-k="metal" data-v="${k}"><i style="background:${m.color}"></i>${m.name}${m.add ? ' +' + money(m.add) : ''}</button>`).join('');
  $('#gStones').innerHTML = BIRTHSTONES.map(b => {
    const n = cfg.birthstones.indexOf(b) + 1;
    return `<button class="stone${n ? ' on' : ''}" data-n="${n || ''}" data-stone="${b}" title="${b}" aria-label="${b}" style="background:radial-gradient(circle at 35% 30%, #fff8, ${STONE_COLORS[b]} 55%)"></button>`;
  }).join('');

  $('#oStyle').textContent = STYLES[cfg.style].name;
  $('#oShape').textContent = SHAPES[cfg.shape].name;
  $('#oCarat').textContent = cfg.carat + ' ct';
  $('#oMetal').textContent = METALS[cfg.metal].name;
  $('#oSize').textContent = cfg.size;
  $('#oStones').textContent = cfg.birthstones.length ? cfg.birthstones.map(s => s[0].toUpperCase() + s.slice(1)).join(', ') : 'None';
  $('#vStyle').textContent = STYLES[cfg.style].name + ' setting';
  $('#vTitle').innerHTML = `${esc(cfg.carat)}ct <em>${esc(SHAPES[cfg.shape].name)}</em>`;

  const p = priceRing(cfg);
  $('#addBtn').disabled = !p.ok;
  if (p.ok) {
    $('#breakdown').innerHTML = p.lines.map(l => `<div><span>${esc(l.label)}</span><span>${money(l.amount)}</span></div>`).join('');
    animatePrice(p.total);
  }
  ring?.set({ style: cfg.style, shape: cfg.shape, carat: +cfg.carat });
  ring?.setMetal(METALS[cfg.metal].color);
  renderThumbs();
  history.replaceState(null, '', `?style=${cfg.style}&shape=${cfg.shape}&carat=${cfg.carat}`);
}

let shownPrice = 0;
function animatePrice(to) {
  const el = $('#price');
  if (!window.gsap) { el.textContent = money(to); return; }
  const o = { v: shownPrice }; shownPrice = to;
  window.gsap.to(o, { v: to, duration: 0.6, ease: 'power3.out', onUpdate: () => { el.textContent = money(Math.round(o.v / 100) * 100); } });
}

function renderThumbs() {
  const imgs = [imgFor(cfg.style), 'assets/img/ring-hand6.jpg', 'assets/img/diamond-round.jpg'];
  $('#thumbs').innerHTML = `<button aria-label="3D view" class="on3d" style="width:64px;height:64px;border-radius:10px;border:1px solid var(--gold);font-size:11px;letter-spacing:.14em;color:var(--gold-2);background:rgba(0,0,0,.3)" data-t="3d">3D</button>` +
    imgs.map(src => `<img src="${src}" alt="Photo" data-t="${src}">`).join('');
}
$('#thumbs').onclick = e => {
  const t = e.target.closest('[data-t]'); if (!t) return;
  const pv = $('#photoView');
  if (t.dataset.t === '3d') { pv.classList.remove('on'); return; }
  $('#photoImg').src = t.dataset.t; pv.classList.add('on');
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-k]');
  if (b) { cfg[b.dataset.k] = b.dataset.v; $('#photoView').classList.remove('on'); render(); ring?.pulse(); return; }
  const s = e.target.closest('[data-stone]');
  if (s) {
    const v = s.dataset.stone, i = cfg.birthstones.indexOf(v);
    if (i >= 0) cfg.birthstones.splice(i, 1);
    else if (cfg.birthstones.length >= MAX_BIRTHSTONES) { toast('Up to ' + MAX_BIRTHSTONES + ' birthstones', true); return; }
    else cfg.birthstones.push(v);
    render();
  }
});

$('#gSize').innerHTML = RING_SIZES.map(s => `<option${s === cfg.size ? ' selected' : ''}>${s}</option>`).join('');
$('#gSize').onchange = e => { cfg.size = e.target.value; render(); };
$('#gEng').oninput = e => {
  const v = e.target.value;
  $('#engLeft').textContent = 15 - v.length;
  const ok = /^[A-Za-z0-9 &.,'+\-]*$/.test(v);
  $('#engErr').textContent = ok ? '' : 'Sorry, we can only engrave letters, numbers and & . , \' + -';
  e.target.classList.toggle('bad', !ok);
  cfg.engraving = ok ? v : cfg.engraving;
  $('#oEng').textContent = v.trim() ? '+£30' : '£30';
  render();
};

$('#addBtn').onclick = () => {
  try {
    S.addToCart({ ...cfg, birthstones: [...cfg.birthstones], engraving: cfg.engraving.trim() });
    toast('Added to your bag');
    setTimeout(openBag, 350);
  } catch (err) { toast(err.message, true); }
};

function boot() {
  initMotion();
  try { ring = createRing($('#ring3d'), { distance: matchMedia('(max-width: 900px)').matches ? 9.5 : 8.2, draggable: true, spin: 0.18, offsetY: -0.25 }); }
  catch (err) { console.warn('3D not available', err); $('#photoImg').src = imgFor(cfg.style); $('#photoView').classList.add('on'); }
  render();
}
render();
if (window.gsap) boot(); else addEventListener('load', boot, { once: true });
