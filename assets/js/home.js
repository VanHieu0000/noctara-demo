import { mountLayout, initMotion, imgFor, gemSvg, esc } from './ui.js';
import { STYLES, METALS, SHAPES, CARATS, priceRing, money } from '../../shared/pricing.js';
import { sampleDiamonds } from '../../shared/diamonds.js';
import { createRing } from './ring3d.js';

const $ = s => document.querySelector(s);
const desktop = matchMedia('(min-width: 901px)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

mountLayout();

// ---------- collections ----------
const fromPrice = style => priceRing({ style, metal: 'yellow-18k', shape: 'round', carat: '0.5', birthstones: [], engraving: '' }).total;
$('#hTrack').innerHTML = Object.entries(STYLES).map(([k, s], i) => `
  <a class="style-card" href="ring.html?style=${k}">
    <div class="img"><img src="${imgFor(k)}" alt="${esc(s.name)} engagement ring" loading="lazy"></div>
    <span class="num">0${i + 1}</span>
    <div class="cap"><div><h3>${esc(s.name)}</h3><span class="from">From ${money(fromPrice(k))}</span></div><span class="go">&rarr;</span></div>
  </a>`).join('');

// ---------- builder teaser ----------
let teaser;
const teaserMetal = m => {
  document.querySelectorAll('#teaserSwatches .swatch').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  teaser?.setMetal(METALS[m].color);
  $('#teaserPrice').textContent = money(priceRing({ style: 'solitaire', metal: m, shape: 'round', carat: '1', birthstones: [], engraving: '' }).total);
};
$('#teaserSwatches').innerHTML = Object.entries(METALS).map(([k, m]) => `<button class="swatch" data-m="${k}"><i style="background:${m.color}"></i>${esc(m.name)}</button>`).join('');
$('#teaserSwatches').onclick = e => { const b = e.target.closest('.swatch'); if (b) { teaserMetal(b.dataset.m); teaser?.pulse(); } };

// ---------- diamonds ----------
const all = sampleDiamonds();
let dShape = '', dMin = 0.5, shown = 12;
const closestCarat = c => Object.keys(CARATS).reduce((a, b) => Math.abs(b - c) < Math.abs(a - c) ? b : a);
function renderDiamonds() {
  const list = all.filter(d => (!dShape || d.shape === dShape) && d.carat >= dMin);
  $('#dCount').textContent = list.length + ' stones in stock';
  $('#dGrid').innerHTML = list.slice(0, shown).map(d => `
    <article class="d-card">
      <div class="gem">${gemSvg(d.shape)}</div>
      <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="t">${d.carat.toFixed(2)}ct ${esc(SHAPES[d.shape].name)}</span><span class="p">${money(d.price)}</span></div>
      <div class="row"><span>${d.color} &middot; ${d.clarity} &middot; ${d.cut}</span><span>${d.lab}</span></div>
      <a class="link" style="color:#9a7a40;justify-self:start" href="ring.html?shape=${d.shape}&carat=${closestCarat(d.carat)}">Set this stone &rarr;</a>
    </article>`).join('') || '<p class="muted">No stones match. Try a smaller carat.</p>';
  $('#dMore').hidden = shown >= list.length;
  window.ScrollTrigger?.refresh();
}
$('#dFilters').innerHTML = `<button class="chip on" data-s="">All shapes</button>` +
  Object.entries(SHAPES).map(([k, s]) => `<button class="chip" data-s="${k}">${s.name}</button>`).join('') +
  `<label class="range">Min carat <input type="range" id="dMin" min="0.5" max="2.5" step="0.25" value="0.5"><b id="dMinV">0.50</b></label>`;
$('#dFilters').onclick = e => {
  const c = e.target.closest('.chip'); if (!c) return;
  document.querySelectorAll('#dFilters .chip').forEach(x => x.classList.toggle('on', x === c));
  dShape = c.dataset.s; shown = 12; renderDiamonds();
};
$('#dMin').oninput = e => { dMin = +e.target.value; $('#dMinV').textContent = dMin.toFixed(2); shown = 12; renderDiamonds(); };
$('#dMore').onclick = () => { shown += 12; renderDiamonds(); };
renderDiamonds();

// ---------- reviews ----------
const reviews = [
  ['The 3D builder sold it. I saw the exact ring before paying, and it arrived looking even better.', 'Hannah & Tom', 'Oval halo'],
  ['Paid with PayPal, got the confirmation email in seconds, and could follow every stage in my account.', 'Priya S.', 'Trilogy'],
  ['A 1.5 carat stone for the price of a one carat mined one. Nobody can tell. I can not stop looking at it.', 'Daniel R.', 'Solitaire'],
  ['The hidden birthstones under the stone are our little secret. Such a beautiful detail.', 'Amelia K.', 'Hidden halo'],
  ['Engraving, size change, all easy. The team answered every question within the hour.', 'Marcus L.', 'Bezel'],
  ['Two stones, two of us. The toi et moi is exactly what we drew on a napkin.', 'Chloe & Ana', 'Toi et Moi'],
];
const revHtml = reviews.map(([q, w, s]) => `<div class="rev"><span class="stars">&#9733;&#9733;&#9733;&#9733;&#9733;</span><p>"${q}"</p><div class="who"><span>${w}</span><span>${s}</span></div></div>`).join('');
$('#revTrack').innerHTML = revHtml + revHtml;

// ---------- motion + 3D ----------
function boot() {
  initMotion();
  const { gsap, ScrollTrigger } = window;

  // loader
  const bar = $('#loadBar');
  const hideLoader = () => gsap ? gsap.to('#loader', { yPercent: -100, duration: 1.1, ease: 'expo.inOut', delay: 0.2, onComplete: () => $('#loader').remove() }) : $('#loader').remove();
  if (gsap) gsap.to(bar, { width: '100%', duration: 1.1, ease: 'power2.inOut', onComplete: hideLoader }); else hideLoader();

  // 3D hero ring + teaser ring
  setTimeout(start3D, 60);
  function start3D() {
  try {
    const hero = createRing($('#hero3d'), { offsetX: desktop ? 2.3 : 0, offsetY: desktop ? 0.75 : 1.45, distance: desktop ? 8.4 : 13, style: 'halo', shape: 'oval', carat: 1.5, metal: METALS['yellow-18k'].color });
    teaser = createRing($('#teaser3d'), { distance: 7.2, offsetY: -0.2, style: 'solitaire', shape: 'round', carat: 1, dust: false, draggable: true, spin: 0.35 });
    teaserMetal('yellow-18k');
    if (gsap && ScrollTrigger) ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, onUpdate: s => hero.setScroll(s.progress) });
  } catch (err) {
    console.warn('3D not available', err);
    document.querySelectorAll('#hero3d, #teaser3d').forEach(c => c.remove());
    teaserMetal('yellow-18k');
  }
  }

  if (!gsap || reduce) return;

  // hero video drifts
  gsap.to('#heroVideo', { scale: 1.2, yPercent: 8, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.hero-copy', { yPercent: -30, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '40% top', end: 'bottom top', scrub: true } });

  // manifesto words light up as you read
  const m = $('#manifesto');
  m.innerHTML = m.textContent.split(' ').map(w => `<span class="w">${w}</span>`).join(' ');
  gsap.to('#manifesto .w', { opacity: 1, stagger: 0.05, ease: 'none', scrollTrigger: { trigger: m, start: 'top 75%', end: 'bottom 45%', scrub: true } });

  // counters
  document.querySelectorAll('[data-count]').forEach(el => {
    const o = { v: +el.dataset.count };
    el.textContent = o.v;
    gsap.from(o, { v: 0, duration: 2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 95%' }, onUpdate: () => { el.textContent = Math.round(o.v); } });
  });

  // horizontal collection (desktop pin, mobile swipe)
  const track = $('#hTrack');
  if (desktop) {
    const dist = () => track.scrollWidth - innerWidth;
    gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: '#collections', start: 'top top', end: () => '+=' + dist(), pin: '#collections', scrub: 0.8, invalidateOnRefresh: true,
      onUpdate: s => gsap.set('#hProg', { scaleX: s.progress }) } });
    gsap.utils.toArray('.style-card img').forEach(img => gsap.fromTo(img, { xPercent: -6 }, { xPercent: 6, ease: 'none', scrollTrigger: { trigger: '#collections', start: 'top top', end: () => '+=' + dist(), scrub: true } }));
  } else {
    const hs = $('#hscroll'); hs.style.overflowX = 'auto'; hs.style.scrollSnapType = 'x mandatory';
    track.querySelectorAll('.style-card').forEach(c => { c.style.scrollSnapAlign = 'center'; c.style.width = '78vw'; });
    hs.addEventListener('scroll', () => gsap.set('#hProg', { scaleX: hs.scrollLeft / (hs.scrollWidth - hs.clientWidth) }), { passive: true });
  }

  // film opens to full screen
  gsap.timeline({ scrollTrigger: { trigger: '#film', start: 'top top', end: '+=120%', pin: true, scrub: 0.6 } })
    .to('#filmMask', { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none' })
    .from('.film-copy', { scale: 0.85, opacity: 0.4, ease: 'none' }, 0);

  // craft video parallax
  gsap.utils.toArray('.craft figure').forEach((f, i) => gsap.from(f, { y: 80 + i * 20, ease: 'none', scrollTrigger: { trigger: f, start: 'top bottom', end: 'top 40%', scrub: true } }));
}

if (window.gsap) boot(); else addEventListener('load', boot, { once: true });
