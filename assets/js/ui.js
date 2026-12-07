// Shared layout + motion: header, mobile menu, bag drawer, login modal, toasts, smooth scroll.
import * as S from './store.js';
import { money } from '../../shared/pricing.js';

const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 9h16M4 15h16"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  google: '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
};
export { ICON };

const IMG_FOR = { solitaire: 'ring-mexico', 'hidden-halo': 'ring-mexico2', bezel: 'ring-ruby', halo: 'ring-twist', trilogy: 'ring-vintage', 'toi-et-moi': 'ring-teal' };
export const imgFor = style => 'assets/img/' + (IMG_FOR[style] || 'ring-hand4') + '.jpg';

// ---------- layout ----------
function header(active) {
  const a = k => (k === active ? ' class="active"' : '');
  return `
  <header class="site-header" id="hdr">
    <nav class="nav">
      <a href="index.html#collections"${a('collections')}>Collections</a>
      <a href="ring.html"${a('design')}>Design a ring</a>
      <a href="index.html#diamonds"${a('diamonds')}>Diamonds</a>
    </nav>
    <button class="icon-btn burger" id="burger" aria-label="Menu">${ICON.menu}</button>
    <a class="logo" href="index.html" aria-label="Noctara home">NOCTARA<small>FINE JEWELLERY</small></a>
    <div class="header-actions">
      <a class="account-chip" id="accChip" href="account.html"></a>
      <button class="icon-btn" id="accBtn" aria-label="Account">${ICON.user}</button>
      <button class="icon-btn" id="bagBtn" aria-label="Shopping bag">${ICON.bag}<span class="badge" id="bagCount">0</span></button>
    </div>
  </header>
  <div class="mobile-nav" id="mnav">
    <a href="index.html#collections">Collections</a>
    <a href="ring.html">Design a ring</a>
    <a href="index.html#diamonds">Diamonds</a>
    <a href="account.html">My account</a>
    <a href="admin.html">Admin</a>
  </div>`;
}

function footer() {
  return `
  <footer class="site-footer">
    <div class="foot-grid">
      <div>
        <div class="logo" style="padding:0;text-align:left">NOCTARA</div>
        <p class="muted" style="max-width:36ch;margin-top:18px">Made-to-order engagement rings with lab-grown diamonds. Designed in London, finished by hand.</p>
        <form class="newsletter" id="newsForm"><input class="nl" type="email" required placeholder="Your email for new pieces" aria-label="Email"><button class="link" type="submit">Join</button></form>
      </div>
      <div><h5>Shop</h5><a href="ring.html">Design a ring</a><a href="index.html#collections">Collections</a><a href="index.html#diamonds">Loose diamonds</a></div>
      <div><h5>Account</h5><a href="account.html">My orders</a><a href="account.html#details">My details</a><a href="admin.html">Admin (demo)</a></div>
      <div><h5>Care</h5><a href="index.html#faq">FAQ</a><a href="index.html#hood">How it is built</a><a href="credits.html">Photo credits</a></div>
    </div>
    <div class="mega" aria-hidden="true">NOCTARA</div>
    <div class="foot-bottom"><span>Demo store - no real orders or payments.</span><span>Photos and video: Wikimedia Commons, see credits.</span></div>
  </footer>`;
}

function overlays() {
  return `
  <div class="scrim" id="scrim"></div>
  <aside class="drawer" id="bag" aria-label="Shopping bag">
    <div class="drawer-head"><h3>Your bag</h3><button class="icon-btn" data-close aria-label="Close">${ICON.close}</button></div>
    <div class="drawer-body" id="bagBody"></div>
    <div class="drawer-foot" id="bagFoot"></div>
  </aside>
  <div class="modal" id="auth" role="dialog" aria-modal="true" aria-labelledby="authTitle">
    <div class="modal-card" style="position:relative">
      <button class="icon-btn close-x" data-close aria-label="Close">${ICON.close}</button>
      <p class="eyebrow">Members</p>
      <h3 id="authTitle">Welcome</h3>
      <p class="muted" style="margin:6px 0 0;font-size:14px">Save your designs, check out faster and follow your ring from bench to box.</p>
      <div class="tabs"><button data-tab="login" class="on">Log in</button><button data-tab="signup">Create account</button></div>
      <button class="google-btn" id="gBtn" type="button">${ICON.google} Continue with Google</button>
      <div class="or">OR</div>
      <form id="authForm" novalidate>
        <div class="field" data-only="signup" hidden><label for="aName">Full name</label><input class="input" id="aName" autocomplete="name"></div>
        <div class="field"><label for="aEmail">Email</label><input class="input" id="aEmail" type="email" autocomplete="email" required></div>
        <div class="field"><label for="aPass">Password</label><input class="input" id="aPass" type="password" autocomplete="current-password" required minlength="8"><span class="hint" data-only="signup" hidden>8+ characters, letters and numbers</span></div>
        <p class="err" id="aErr"></p>
        <button class="btn block" type="submit" id="aSubmit">Log in</button>
      </form>
      <p class="hint" style="margin-top:16px;text-align:center">Demo: <b>olivia@example.com</b> / <b>demo1234</b> &nbsp;|&nbsp; Admin: <b>admin@noctara.demo</b> / <b>demo1234</b></p>
    </div>
  </div>
  <div class="modal" id="gModal" role="dialog" aria-modal="true">
    <div class="modal-card" style="background:#fff;color:#1f1f1f;position:relative">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px">${ICON.google}<span style="font-size:14px;color:#444">Sign in with Google</span></div>
      <h3 style="font-family:var(--sans);font-weight:500;font-size:24px">Choose an account</h3>
      <p style="font-size:13px;color:#5f6368;margin:8px 0 18px">to continue to <b>noctara.demo</b>. Demo screen: on the live site this is Google's real sign-in page (Supabase OAuth).</p>
      <form id="gForm">
        <input class="input" id="gEmail" type="email" placeholder="you@gmail.com" required style="border-color:#dadce0;background:#fff;color:#1f1f1f">
        <p class="err" id="gErr"></p>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px"><button type="button" class="btn small ghost" data-close style="color:#1a73e8;border-color:#dadce0">Cancel</button><button class="btn small" style="--bg:#1a73e8;--fg:#fff">Continue</button></div>
      </form>
    </div>
  </div>
  <div class="toast-stack" id="toasts"></div>
  <div class="demo-pill"><b>Demo store</b> test payments only <button id="resetDemo">reset</button></div>
  <canvas class="smoke" id="smoke" aria-hidden="true"></canvas>`;
}

// ---------- toasts ----------
export function toast(msg, bad = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 400); }, 2800);
}

// ---------- overlays ----------
let openEl = null;
function open(el) { closeAll(); openEl = el; el.classList.add('on'); $('#scrim').classList.add('on'); window.__lenis?.stop(); }
export function closeAll() {
  document.querySelectorAll('.drawer.on, .modal.on').forEach(e => e.classList.remove('on'));
  $('#scrim')?.classList.remove('on'); openEl = null; window.__lenis?.start();
}
export const openModal = el => open(el);
export function openBag() { renderBag(); open($('#bag')); }

let authDone = null;
let mode = 'login';
function setMode(m) {
  mode = m;
  document.querySelectorAll('#auth [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === m));
  document.querySelectorAll('#auth [data-only]').forEach(e => { e.hidden = e.dataset.only !== m; });
  $('#authTitle').textContent = m === 'login' ? 'Welcome back' : 'Create account';
  $('#aSubmit').textContent = m === 'login' ? 'Log in' : 'Create account';
  $('#aPass').autocomplete = m === 'login' ? 'current-password' : 'new-password';
  $('#aErr').textContent = '';
}
export function openAuth(m = 'login', done) {
  authDone = done || null; setMode(m); open($('#auth'));
  setTimeout(() => $('#aEmail').focus(), 300);
}
function afterLogin(u) {
  closeAll(); toast('Hello ' + u.name.split(' ')[0] + ', you are logged in');
  const cb = authDone; authDone = null; cb?.(u);
}

function renderBag() {
  const sum = S.cartSummary();
  const body = $('#bagBody'), foot = $('#bagFoot');
  if (!sum.items.length) {
    body.innerHTML = `<div class="empty"><p class="serif" style="font-size:28px;margin:0;color:var(--text)">Your bag is empty</p><p style="margin:0">Every NOCTARA ring is made for one person. Start with yours.</p><a class="btn" href="ring.html">Design a ring <span class="arrow">&rarr;</span></a></div>`;
    foot.innerHTML = ''; return;
  }
  body.innerHTML = sum.items.map(i => `
    <div class="line-item">
      <img src="${imgFor(i.config.style)}" alt="">
      <div><h4>${esc(S.titleFor(i.config))}</h4><div class="spec">${esc(S.specFor(i.config))}</div>
        <div class="qty"><button data-q="${i.id}" data-d="-1" aria-label="Less">-</button><span>${i.qty}</span><button data-q="${i.id}" data-d="1" aria-label="More">+</button></div>
        <button class="remove" data-rm="${i.id}">Remove</button></div>
      <b>${money(i.subtotal)}</b>
    </div>`).join('');
  foot.innerHTML = `<div class="total-row"><span class="muted">Total</span><b>${money(sum.total)}</b></div>
    <p class="hint" style="margin:0">Free insured UK delivery. Price checked again on the server at checkout.</p>
    <a class="btn block" href="checkout.html">Checkout <span class="arrow">&rarr;</span></a>`;
}

function refreshHeader() {
  const u = S.currentUser();
  const n = S.cartSummary().count;
  const b = $('#bagCount'); if (b) { b.textContent = n; b.classList.toggle('on', n > 0); }
  const chip = $('#accChip'); if (chip) chip.textContent = u ? 'Hi, ' + u.name.split(' ')[0] : '';
}

// ---------- motion ----------
function splitLines(el) {
  // wrap each word, then group by line for a film-like line reveal
  const words = el.innerHTML.trim().split(/(\s+|<br\s*\/?>)/).filter(Boolean);
  el.innerHTML = words.map(w => /^\s+$/.test(w) ? ' ' : /^<br/.test(w) ? '<br>' : `<span class="wd" style="display:inline-block">${w}</span>`).join('');
  const lines = []; let top = null;
  el.querySelectorAll('.wd').forEach(w => { if (w.offsetTop !== top) { top = w.offsetTop; lines.push([]); } lines[lines.length - 1].push(w); });
  el.innerHTML = lines.map(l => `<span class="reveal-line"><span>${l.map(w => w.innerHTML).join(' ')}</span></span>`).join('');
  return el.querySelectorAll('.reveal-line > span');
}

export function initMotion() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { gsap, ScrollTrigger, Lenis } = window;
  if (!gsap) return;
  gsap.registerPlugin(ScrollTrigger);
  if (Lenis && !reduce) {
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    window.__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"], a[href^="index.html#"]').forEach(a => a.addEventListener('click', e => {
      const id = a.getAttribute('href').split('#')[1];
      const t = id && document.getElementById(id);
      if (t) { e.preventDefault(); closeAll(); $('#mnav')?.classList.remove('on'); lenis.scrollTo(t, { offset: -40, duration: 1.6 }); }
    }));
  }
  if (reduce) return;

  document.querySelectorAll('[data-split]').forEach(el => {
    const parts = splitLines(el);
    gsap.from(parts, { yPercent: 115, rotate: 3, duration: 1.3, ease: 'expo.out', stagger: 0.09, delay: el.dataset.delay ? +el.dataset.delay : 0,
      scrollTrigger: el.hasAttribute('data-now') ? undefined : { trigger: el, start: 'top 88%' } });
  });
  document.querySelectorAll('[data-fade]').forEach(el => {
    gsap.from(el, { y: 50, opacity: 0, duration: 1.2, ease: 'expo.out', delay: +(el.dataset.fade || 0), scrollTrigger: { trigger: el, start: 'top 90%' } });
  });
  document.querySelectorAll('[data-stagger]').forEach(el => {
    gsap.from(el.children, { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: el, start: 'top 85%' } });
  });
  document.querySelectorAll('[data-parallax]').forEach(el => {
    gsap.fromTo(el, { yPercent: -(+el.dataset.parallax) }, { yPercent: +el.dataset.parallax, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  document.querySelectorAll('[data-zoom]').forEach(el => {
    gsap.fromTo(el, { scale: 1.25 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  addEventListener('load', () => ScrollTrigger.refresh());
}

// soft gold smoke that drifts after the mouse (no visible pointer dot)
function initCursor() {
  const cv = $('#smoke');
  if (!cv || matchMedia('(hover: none)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) { cv?.remove(); return; }
  const ctx = cv.getContext('2d');
  const SCALE = 0.5; // draw at half resolution, CSS blur hides it
  const fit = () => { cv.width = innerWidth * SCALE; cv.height = innerHeight * SCALE; };
  fit(); addEventListener('resize', fit);
  const puffs = [];
  let lx = null, ly = null, running = false;
  addEventListener('pointermove', e => {
    const x = e.clientX * SCALE, y = e.clientY * SCALE;
    if (lx === null) { lx = x; ly = y; }
    const dist = Math.hypot(x - lx, y - ly);
    const steps = Math.min(6, Math.floor(dist / 6));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      puffs.push({
        x: lx + (x - lx) * t, y: ly + (y - ly) * t,
        vx: (x - lx) * 0.012 + (Math.random() - 0.5) * 0.25, vy: (y - ly) * 0.012 - 0.12 - Math.random() * 0.15,
        r: 12 + Math.random() * 10, grow: 0.45 + Math.random() * 0.35, life: 0, max: 90 + Math.random() * 60,
        hue: Math.random() < 0.5 ? '234,210,160' : '201,169,110',
      });
    }
    if (puffs.length > 160) puffs.splice(0, puffs.length - 160);
    lx = x; ly = y;
    if (!running) { running = true; requestAnimationFrame(loop); }
  }, { passive: true });
  function loop() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life++; p.x += p.vx; p.y += p.vy; p.vx *= 0.985; p.vy *= 0.985; p.r += p.grow;
      const k = p.life / p.max;
      if (k >= 1) { puffs.splice(i, 1); continue; }
      const a = 0.16 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, `rgba(${p.hue},${a})`); g.addColorStop(1, `rgba(${p.hue},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    if (puffs.length) requestAnimationFrame(loop); else running = false;
  }
}

// ---------- boot ----------
export function mountLayout({ active = '', withFooter = true } = {}) {
  document.body.insertAdjacentHTML('afterbegin', header(active));
  if (withFooter) document.body.insertAdjacentHTML('beforeend', footer());
  document.body.insertAdjacentHTML('beforeend', overlays());

  $('#bagBtn').onclick = openBag;
  $('#accBtn').onclick = () => S.currentUser() ? (location.href = 'account.html') : openAuth('login');
  $('#burger').onclick = () => $('#mnav').classList.toggle('on');
  $('#scrim').onclick = closeAll;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) closeAll();
    const q = e.target.closest('[data-q]');
    if (q) { const it = S.getCart().find(i => i.id === q.dataset.q); S.setQty(q.dataset.q, it.qty + +q.dataset.d); renderBag(); }
    const rm = e.target.closest('[data-rm]');
    if (rm) { S.setQty(rm.dataset.rm, 0); renderBag(); }
  });
  document.querySelectorAll('#auth [data-tab]').forEach(b => b.onclick = () => setMode(b.dataset.tab));

  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    const btn = $('#aSubmit'); btn.disabled = true; $('#aErr').textContent = '';
    try {
      const data = { name: $('#aName').value, email: $('#aEmail').value, password: $('#aPass').value };
      afterLogin(mode === 'login' ? await S.logIn(data) : await S.signUp(data));
      e.target.reset();
    } catch (err) { $('#aErr').textContent = err.message; }
    btn.disabled = false;
  };
  $('#gBtn').onclick = () => { const keep = authDone; open($('#gModal')); authDone = keep; setTimeout(() => $('#gEmail').focus(), 300); };
  $('#gForm').onsubmit = async e => {
    e.preventDefault();
    try { const em = $('#gEmail').value; afterLogin(await S.googleLogin({ email: em, name: em.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) })); }
    catch (err) { $('#gErr').textContent = err.message; }
  };
  $('#resetDemo').onclick = () => S.resetDemo();
  const nf = $('#newsForm'); if (nf) nf.onsubmit = e => { e.preventDefault(); e.target.reset(); toast('Thank you, you are on the list'); };

  // header: solid when scrolled, hides on scroll down, shows on scroll up
  const hdr = $('#hdr'); let last = 0;
  const onScroll = () => {
    const y = window.scrollY || document.documentElement.scrollTop;
    hdr.classList.toggle('scrolled', y > 40 || !document.querySelector('.hero'));
    if (y > 300 && y > last + 4 && !openEl) hdr.classList.add('hide');
    else if (y < last - 4 || y <= 300) hdr.classList.remove('hide');
    last = y;
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // demo pill steps aside on phones after a few seconds
  if (matchMedia('(max-width: 900px)').matches) setTimeout(() => document.querySelector('.demo-pill')?.classList.add('tuck'), 5000);

  S.onChange(refreshHeader);
  addEventListener('storage', refreshHeader);
  S.ready.then(refreshHeader);
  refreshHeader();
  initCursor();
}

export function gemSvg(shape) {
  const p = {
    round: '<circle cx="50" cy="50" r="38"/><circle cx="50" cy="50" r="20"/><path d="M50 12v18M50 70v18M12 50h18M70 50h18M23 23l13 13M64 64l13 13M77 23L64 36M36 64L23 77"/>',
    oval: '<ellipse cx="50" cy="50" rx="28" ry="40"/><ellipse cx="50" cy="50" rx="14" ry="22"/><path d="M50 10v18M50 72v18M22 50h14M64 50h14"/>',
    emerald: '<path d="M32 12h36l14 14v48L68 88H32L18 74V26z"/><rect x="32" y="26" width="36" height="48"/><path d="M18 26l14 0M68 26l14 0M18 74h14M68 74h14"/>',
    cushion: '<rect x="14" y="14" width="72" height="72" rx="20"/><rect x="32" y="32" width="36" height="36" rx="8"/><path d="M14 50h18M68 50h18M50 14v18M50 68v18"/>',
    pear: '<path d="M50 8C38 30 22 46 22 62a28 28 0 0 0 56 0C78 46 62 30 50 8z"/><path d="M50 32c-6 12-14 20-14 30a14 14 0 0 0 28 0c0-10-8-18-14-30z"/>',
    princess: '<rect x="16" y="16" width="68" height="68"/><path d="M16 16l68 68M84 16L16 84"/><rect x="34" y="34" width="32" height="32"/>',
    marquise: '<path d="M50 6C70 26 78 40 78 50S70 74 50 94C30 74 22 60 22 50S30 26 50 6z"/><path d="M50 30c8 8 12 14 12 20s-4 12-12 20c-8-8-12-14-12-20s4-12 12-20z"/>',
    radiant: '<path d="M30 12h40l16 16v44L70 88H30L14 72V28z"/><path d="M30 12l20 38 20-38M30 88l20-38 20 38M14 28l36 22 36-22M14 72l36-22 36 22"/>',
  }[shape] || '';
  return `<svg viewBox="0 0 100 100" fill="none" stroke="#9a7a40" stroke-width="1.2">${p}</svg>`;
}
