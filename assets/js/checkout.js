import { mountLayout, initMotion, toast, openAuth, openModal, closeAll, imgFor, esc, ICON } from './ui.js';
import * as S from './store.js';
import { money } from '../../shared/pricing.js';

const $ = s => document.querySelector(s);
mountLayout({ withFooter: false });
$('#lockIcon').innerHTML = `<span class="secure-note" style="margin:0">${ICON.shield}</span>`;

let provider = 'stripe';
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem('nx_ship') || '{}'); } catch { return {}; } };

function render() {
  const sum = S.cartSummary();
  const me = S.currentUser();
  const root = $('#checkoutRoot');
  if (!sum.items.length) {
    root.innerHTML = `<div class="gate"><h2 class="display h3">Your bag is empty</h2><p class="muted">Design a ring first, then come back here to pay.</p><a class="btn" href="ring.html">Design a ring <span class="arrow">&rarr;</span></a></div>`;
    return;
  }
  const summary = `
    <div class="panel sticky-col">
      <h3>Your order</h3>
      ${sum.items.map(i => `<div class="line-item" style="grid-template-columns:64px 1fr auto"><img src="${imgFor(i.config.style)}" alt="" style="width:64px;height:76px"><div><h4 style="font-size:19px">${esc(S.titleFor(i.config))}</h4><div class="spec">${esc(S.specFor(i.config))} &middot; x${i.qty}</div></div><b>${money(i.subtotal)}</b></div>`).join('')}
      <div style="display:grid;gap:8px;margin-top:20px;font-size:14px">
        <div class="total-row"><span class="muted">Subtotal</span><span>${money(sum.total)}</span></div>
        <div class="total-row"><span class="muted">Insured UK delivery</span><span>Free</span></div>
        <div class="total-row" style="margin-top:10px"><span>Total</span><b>${money(sum.total)}</b></div>
      </div>
      <p class="secure-note">${ICON.shield}<span>This total is calculated again on the server when you pay. Prices from the page are never trusted.</span></p>
    </div>`;

  if (!me) {
    root.innerHTML = `<div class="two-col"><div class="panel"><h3>Log in to continue</h3><p class="muted" style="margin-top:0">Your account keeps your order history and lets you track your ring. Takes 20 seconds, or use Google.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:24px"><button class="btn" id="goLogin">Log in</button><button class="btn ghost" id="goSignup">Create account</button></div></div>${summary}</div>`;
    $('#goLogin').onclick = () => openAuth('login', render);
    $('#goSignup').onclick = () => openAuth('signup', render);
    return;
  }

  const v = { name: me.name, phone: me.phone, ...readDraft() };
  root.innerHTML = `<div class="two-col">
    <form id="shipForm" novalidate>
      <div class="panel">
        <h3>Delivery</h3>
        <p class="muted" style="margin:-10px 0 20px;font-size:14px">Logged in as <b style="color:var(--text)">${esc(me.email)}</b></p>
        <div class="field"><label for="sName">Full name</label><input class="input" id="sName" name="name" autocomplete="name" value="${esc(v.name || '')}"><span class="err" data-e="name"></span></div>
        <div class="field"><label for="sL1">Address</label><input class="input" id="sL1" name="line1" autocomplete="address-line1" value="${esc(v.line1 || '')}"><span class="err" data-e="line1"></span></div>
        <div class="field"><input class="input" name="line2" autocomplete="address-line2" placeholder="Flat, building (optional)" aria-label="Address line 2" value="${esc(v.line2 || '')}"></div>
        <div class="card-row">
          <div class="field"><label for="sCity">Town / city</label><input class="input" id="sCity" name="city" autocomplete="address-level2" value="${esc(v.city || '')}"><span class="err" data-e="city"></span></div>
          <div class="field"><label for="sPc">Postcode</label><input class="input" id="sPc" name="postcode" autocomplete="postal-code" value="${esc(v.postcode || '')}"><span class="err" data-e="postcode"></span></div>
        </div>
        <div class="field"><label for="sPh">Phone (for the courier)</label><input class="input" id="sPh" name="phone" autocomplete="tel" value="${esc(v.phone || '')}"><span class="err" data-e="phone"></span></div>
      </div>
      <div class="panel">
        <h3>Payment</h3>
        <div class="pay-options">
          <label class="pay-opt${provider === 'stripe' ? ' on' : ''}" data-p="stripe"><span class="dot"></span><span>Card, Apple Pay, Google Pay<br><small class="muted">Processed by Stripe</small></span><span class="logo-pay" style="color:#8f87ff">stripe</span></label>
          <label class="pay-opt${provider === 'paypal' ? ' on' : ''}" data-p="paypal"><span class="dot"></span><span>PayPal<br><small class="muted">Pay with your PayPal balance or card</small></span><span class="logo-pay"><span style="color:#2b6cd4">Pay</span><span style="color:#36a3e8">Pal</span></span></label>
        </div>
        <p class="secure-note">${ICON.shield}<span>We never see or store your card number. Your order is marked paid only after Stripe or PayPal confirms the payment to our server.</span></p>
        <button class="btn block" style="margin-top:22px" id="payBtn">Pay ${money(sum.total)} <span class="arrow">&rarr;</span></button>
      </div>
    </form>
    ${summary}
  </div>`;

  document.querySelectorAll('.pay-opt').forEach(o => o.onclick = () => { provider = o.dataset.p; document.querySelectorAll('.pay-opt').forEach(x => x.classList.toggle('on', x === o)); });
  const form = $('#shipForm');
  form.oninput = () => sessionStorage.setItem('nx_ship', JSON.stringify(Object.fromEntries(new FormData(form))));
  form.onsubmit = e => {
    e.preventDefault();
    const ship = S.validateShipping(Object.fromEntries(new FormData(form)));
    form.querySelectorAll('[data-e]').forEach(el => { el.textContent = ship.errors[el.dataset.e] || ''; });
    form.querySelectorAll('.input').forEach(i => i.classList.toggle('bad', !!ship.errors[i.name]));
    if (!ship.ok) { toast('Please check your delivery details', true); return; }
    try { startPayment(S.createPendingOrder(provider, ship.value)); }
    catch (err) { toast(err.message, true); }
  };
}

// ---------- test payment sheets (stand-ins for Stripe Checkout / PayPal approval pages) ----------
function startPayment(order) {
  const card = $('#payCard');
  card.style.background = ''; card.style.color = '';
  if (order.provider === 'stripe') {
    card.innerHTML = `
      <div class="brand-line"><span class="logo-pay" style="color:#8f87ff;font-weight:800;font-size:20px">stripe</span><span>TEST MODE</span></div>
      <span class="muted" style="font-size:13px">Pay NOCTARA</span><div class="amount">${money(order.total)}</div>
      <div class="test-cards">Test cards (click to fill):<span><code data-card="4242 4242 4242 4242">4242 4242 4242 4242</code> success</span><span><code data-card="4000 0000 0000 0002">4000 0000 0000 0002</code> declined</span></div>
      <form id="cardForm" novalidate>
        <div class="field"><label for="cNum">Card number</label><input class="input" id="cNum" inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234" maxlength="19"></div>
        <div class="card-row"><div class="field"><label for="cExp">Expiry</label><input class="input" id="cExp" placeholder="MM / YY" maxlength="7" autocomplete="cc-exp"></div><div class="field"><label for="cCvc">CVC</label><input class="input" id="cCvc" inputmode="numeric" placeholder="123" maxlength="4" autocomplete="cc-csc"></div></div>
        <p class="err" id="cErr"></p>
        <button class="btn block" id="cPay">Pay ${money(order.total)}</button>
        <button type="button" class="link" data-cancel style="margin:18px auto 0;display:block;color:var(--muted)">Cancel</button>
      </form>`;
    card.querySelectorAll('[data-card]').forEach(c => c.onclick = () => { $('#cNum').value = c.dataset.card; $('#cExp').value = '12 / 30'; $('#cCvc').value = '123'; });
    $('#cNum').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim(); };
    $('#cardForm').onsubmit = async e => {
      e.preventDefault();
      const num = $('#cNum').value.replace(/\s/g, ''), exp = $('#cExp').value.replace(/\s/g, ''), cvc = $('#cCvc').value;
      if (!/^\d{16}$/.test(num) || !/^\d{2}\/\d{2}$/.test(exp) || !/^\d{3,4}$/.test(cvc)) { $('#cErr').textContent = 'Please complete your card details'; return; }
      $('#cPay').innerHTML = '<span class="spinner"></span> Processing';
      $('#cPay').disabled = true;
      await new Promise(r => setTimeout(r, 1300));
      if (num !== '4242424242424242') {
        S.failPayment(order.id);
        $('#cErr').textContent = 'Your card was declined. No money was taken, your bag is saved.';
        $('#cPay').disabled = false; $('#cPay').textContent = 'Try again';
        $('#cardForm').onsubmit = ev => { ev.preventDefault(); closeAll(); render(); toast('Payment declined, please try another card', true); };
        return;
      }
      finish(order, 'pi_test_' + Math.random().toString(36).slice(2, 12));
    };
  } else {
    card.style.background = '#fff'; card.style.color = '#1f1f1f';
    card.innerHTML = `
      <div class="brand-line"><span class="logo-pay" style="font-size:24px"><span style="color:#2b6cd4">Pay</span><span style="color:#36a3e8">Pal</span></span><span style="color:#666">SANDBOX</span></div>
      <p style="margin:0;color:#555;font-size:14px">Pay NOCTARA</p><div class="amount" style="color:#1f1f1f">${money(order.total)}</div>
      <div style="border:1px solid #e3e3e3;border-radius:12px;padding:16px;font-size:14px;color:#444;margin-bottom:20px">Paying with <b>PayPal balance</b><br><span style="color:#888">sandbox-buyer@personal.example.com</span></div>
      <button class="btn block" id="ppPay" style="--bg:#0070e0;--fg:#fff">Complete purchase</button>
      <button type="button" class="link" data-cancel style="margin:18px auto 0;display:block;color:#666">Cancel and return</button>`;
    $('#ppPay').onclick = async () => {
      $('#ppPay').innerHTML = '<span class="spinner"></span> Capturing payment';
      await new Promise(r => setTimeout(r, 1300));
      finish(order, 'CAPTURE-' + Math.random().toString(36).slice(2, 10).toUpperCase());
    };
  }
  card.querySelector('[data-cancel]').onclick = () => { S.failPayment(order.id); closeAll(); toast('Payment cancelled. Your bag is still here.'); };
  openModal($('#paySheet'));
}

function finish(order, ref) {
  try {
    // = provider calls our server: amount must match the server price, runs once only
    S.confirmPayment(order.id, { amount: order.total, ref });
    sessionStorage.removeItem('nx_ship');
    location.href = 'account.html?paid=' + order.id;
  } catch (err) { toast(err.message, true); closeAll(); }
}

render();
S.onChange(() => { if (!document.querySelector('.modal.on')) render(); });
if (window.gsap) initMotion(); else addEventListener('load', initMotion, { once: true });
