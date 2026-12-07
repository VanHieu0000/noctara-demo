import { mountLayout, initMotion, toast, openAuth, imgFor, esc } from './ui.js';
import * as S from './store.js';
import { money } from '../../shared/pricing.js';

const $ = s => document.querySelector(s);
mountLayout({ withFooter: false });

const STAGES = ['paid', 'in_production', 'shipped', 'delivered'];
const LABEL = { paid: 'Paid', in_production: 'In production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded', failed: 'Payment failed' };
const date = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const ref = id => id.slice(0, 8).toUpperCase();
let tab = location.hash === '#details' ? 'details' : 'orders';

function orderCard(o) {
  const stage = STAGES.indexOf(o.status);
  return `<article class="order-card">
    <div class="order-top"><div><span class="muted" style="font-size:12px;letter-spacing:.16em;text-transform:uppercase">Order ${ref(o.id)} &middot; ${date(o.created_at)}</span><br><b>${money(o.total)}</b></div>
      <span class="status ${o.status}">${LABEL[o.status] || o.status}</span></div>
    ${stage >= 0 ? `<div class="timeline">${STAGES.map((s, i) => `<i class="${i <= stage ? 'done' : ''}" title="${LABEL[s]}"></i>`).join('')}</div>
      <div style="display:flex;justify-content:space-between;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)">${STAGES.map(s => `<span>${LABEL[s]}</span>`).join('')}</div>` : ''}
    ${o.items.map(i => `<div class="line-item" style="grid-template-columns:64px 1fr auto;padding:12px 0;border-bottom:0"><img src="${imgFor(i.config.style)}" alt="" style="width:64px;height:76px"><div><h4 style="font-size:20px">${esc(i.title)}</h4><div class="spec">${esc(S.specFor(i.config))} &middot; x${i.qty}</div></div><span>${money(i.subtotal)}</span></div>`).join('')}
    <div class="hint">Paid with ${o.provider === 'stripe' ? 'card (Stripe)' : 'PayPal'}${o.shipping ? ' &middot; Delivering to ' + esc(o.shipping.city) + ', ' + esc(o.shipping.postcode) : ''}</div>
  </article>`;
}

function render() {
  const me = S.currentUser();
  const root = $('#accRoot');
  if (!me) {
    $('#accTitle').textContent = 'My account';
    $('#accActions').innerHTML = '';
    root.innerHTML = `<div class="gate"><h2 class="display h3">Log in to see your orders</h2><p class="muted">Track your ring, update your details and see every confirmation email in one place.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center"><button class="btn" id="gLogin">Log in</button><button class="btn ghost" id="gSign">Create account</button></div></div>`;
    $('#gLogin').onclick = () => openAuth('login', render);
    $('#gSign').onclick = () => openAuth('signup', render);
    return;
  }
  $('#accTitle').innerHTML = `Hello, <em>${esc(me.name.split(' ')[0])}</em>`;
  $('#accActions').innerHTML = `${me.role === 'admin' ? '<a class="btn small ghost" href="admin.html">Admin</a> ' : ''}<button class="btn small ghost" id="logout">Log out</button>`;
  $('#logout').onclick = () => { S.logout(); toast('You are logged out'); };

  const orders = S.myOrders();
  const mails = S.myMail();
  const body = {
    orders: orders.length ? orders.map(orderCard).join('') : `<div class="panel"><h3>No orders yet</h3><p class="muted">When you buy a ring it shows up here, with every stage from payment to delivery.</p><a class="btn" href="ring.html">Design a ring <span class="arrow">&rarr;</span></a></div>`,
    details: `<form class="panel" id="detForm" style="max-width:640px"><h3>My details</h3>
        <div class="field"><label>Email</label><input class="input" value="${esc(me.email)}" disabled><span class="hint">Signed in with ${me.provider === 'google' ? 'Google' : 'email and password'}</span></div>
        <div class="field"><label for="dName">Full name</label><input class="input" id="dName" value="${esc(me.name)}" autocomplete="name"></div>
        <div class="field"><label for="dPhone">Phone</label><input class="input" id="dPhone" value="${esc(me.phone)}" autocomplete="tel"></div>
        <p class="err" id="dErr"></p><button class="btn">Save details</button></form>
      ${me.provider === 'password' ? `<form class="panel" id="pwForm" style="max-width:640px"><h3>Change password</h3>
        <div class="field"><label for="pOld">Current password</label><input class="input" id="pOld" type="password" autocomplete="current-password"></div>
        <div class="field"><label for="pNew">New password</label><input class="input" id="pNew" type="password" autocomplete="new-password"><span class="hint">8+ characters, letters and numbers</span></div>
        <p class="err" id="pErr"></p><button class="btn ghost">Update password</button></form>` : ''}`,
    mail: mails.length ? mails.map(m => `<div class="mail"><div class="mail-head"><span><b>${esc(m.subject)}</b> &middot; to ${esc(m.to)}</span><span class="muted">${new Date(m.at).toLocaleString('en-GB')}</span></div>
        <div class="mail-body"><h4>Thank you, your order is confirmed</h4><p style="margin:0 0 12px">Order <b>${ref(m.order_id)}</b> &middot; ${m.order ? money(m.order.total) : ''}</p>
        ${m.order ? m.order.items.map(i => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid #0001"><span>${esc(i.title)} x ${i.qty}</span><b>${money(i.subtotal)}</b></div>`).join('') : ''}
        <p style="margin:14px 0 0;color:#6b6257">We will email you again when your ring is ready to ship.</p></div></div>`).join('')
      : `<div class="panel"><h3>No emails yet</h3><p class="muted">Order confirmation emails appear here (demo inbox). On the live site they are sent by the server after payment is confirmed.</p></div>`,
  };

  root.innerHTML = `<div class="acc-layout">
    <nav class="acc-nav">${[['orders', 'My orders (' + orders.length + ')'], ['details', 'My details'], ['mail', 'Emails (' + mails.length + ')']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
    <div id="tabBody">${body[tab]}</div></div>`;
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });

  const det = $('#detForm');
  if (det) det.onsubmit = e => { e.preventDefault(); try { S.updateProfile({ name: $('#dName').value, phone: $('#dPhone').value }); toast('Details saved'); } catch (err) { $('#dErr').textContent = err.message; } };
  const pw = $('#pwForm');
  if (pw) pw.onsubmit = async e => { e.preventDefault(); $('#pErr').textContent = ''; try { await S.changePassword($('#pOld').value, $('#pNew').value); pw.reset(); toast('Password updated'); } catch (err) { $('#pErr').textContent = err.message; } };
}

const paid = new URLSearchParams(location.search).get('paid');
S.ready.then(() => {
  render();
  if (paid) {
    const o = S.myOrders().find(x => x.id === paid);
    if (o) toast('Payment confirmed. Order ' + ref(o.id) + ' is in production soon.');
    history.replaceState(null, '', 'account.html');
  }
});
S.onChange(render);
if (window.gsap) initMotion(); else addEventListener('load', initMotion, { once: true });
