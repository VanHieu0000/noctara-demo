import { mountLayout, initMotion, toast, openAuth, esc } from './ui.js';
import * as S from './store.js';
import { money, STYLES } from '../../shared/pricing.js';

const $ = s => document.querySelector(s);
mountLayout({ withFooter: false });

const LABEL = { pending: 'Pending', paid: 'Paid', in_production: 'In production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded', failed: 'Payment failed' };
const ref = id => id.slice(0, 8).toUpperCase();
let filter = 'all', search = '', view = 'orders';

function csv(orders) {
  const rows = [['order', 'date', 'email', 'status', 'provider', 'total_gbp', 'items', 'postcode']].concat(orders.map(o => [
    ref(o.id), o.created_at.slice(0, 10), o.email, o.status, o.provider, (o.total / 100).toFixed(2), o.items.map(i => i.title + ' x' + i.qty).join(' | '), o.shipping?.postcode || '',
  ]));
  // quote every cell + neutralise spreadsheet formulas
  const cell = v => '"' + String(v).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&") + '"';
  const blob = new Blob([rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'noctara-orders.csv' });
  a.click(); URL.revokeObjectURL(a.href);
}

function render() {
  const me = S.currentUser();
  const root = $('#admRoot');
  if (!me || me.role !== 'admin') {
    $('#admActions').innerHTML = '';
    root.innerHTML = `<div class="gate"><h2 class="display h3">${me ? 'Admins only' : 'Admin login'}</h2>
      <p class="muted">${me ? 'You are logged in as ' + esc(me.email) + ', which is a customer account. Customers cannot open this page, and the server checks the same rule on every admin request.' : 'Use the demo admin account to see orders, customers and sales.'}</p>
      <p class="hint">Demo admin: <b>admin@noctara.demo</b> / <b>demo1234</b></p>
      <button class="btn" id="aLogin">${me ? 'Log in as admin' : 'Log in'}</button></div>`;
    $('#aLogin').onclick = () => { if (me) S.logout(); openAuth('login', render); };
    return;
  }
  $('#admActions').innerHTML = `<button class="btn small ghost" id="aOut">Log out</button>`;
  $('#aOut').onclick = () => S.logout();

  const all = S.allOrders().filter(o => o.status !== 'pending');
  const paidLike = all.filter(o => ['paid', 'in_production', 'shipped', 'delivered'].includes(o.status));
  const revenue = paidLike.reduce((s, o) => s + o.total, 0);
  const customers = S.allCustomers();

  // revenue by style
  const byStyle = Object.fromEntries(Object.keys(STYLES).map(k => [k, 0]));
  paidLike.forEach(o => o.items.forEach(i => { byStyle[i.config.style] += i.subtotal; }));
  const max = Math.max(1, ...Object.values(byStyle));

  const list = all.filter(o => (filter === 'all' || o.status === filter) && (!search || (o.email + ref(o.id)).toLowerCase().includes(search)));

  root.innerHTML = `
    <div class="kpis">
      <div class="kpi"><span>Revenue</span><b>${money(revenue)}</b></div>
      <div class="kpi"><span>Paid orders</span><b>${paidLike.length}</b></div>
      <div class="kpi"><span>Average order</span><b>${money(paidLike.length ? Math.round(revenue / paidLike.length) : 0)}</b></div>
      <div class="kpi"><span>Customers</span><b>${customers.filter(c => c.role === 'customer').length}</b></div>
    </div>
    <div class="panel" style="margin-bottom:24px"><h3 style="margin-bottom:6px">Sales by setting</h3>
      <div class="bars">${Object.entries(byStyle).map(([k, v]) => `<div><span>${v ? money(v) : ''}</span><i style="height:${Math.round(v / max * 100)}px"></i><span>${STYLES[k].name}</span></div>`).join('')}</div></div>
    <div class="tabs" style="max-width:360px;margin:0 0 20px"><button data-view="orders" class="${view === 'orders' ? 'on' : ''}">Orders</button><button data-view="customers" class="${view === 'customers' ? 'on' : ''}">Customers</button></div>
    ${view === 'orders' ? `
    <div class="filters dark-ui">
      ${['all', 'paid', 'in_production', 'shipped', 'delivered', 'failed'].map(f => `<button class="chip${filter === f ? ' on' : ''}" data-f="${f}">${f === 'all' ? 'All' : LABEL[f]}</button>`).join('')}
      <input class="input" id="aSearch" placeholder="Search email or order" value="${esc(search)}" style="max-width:260px;height:40px;margin-left:auto">
      <button class="btn small ghost" id="aCsv">Export CSV</button>
    </div>
    <div class="table-wrap"><table class="t"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Paid via</th><th>Total</th><th>Status</th></tr></thead><tbody>
      ${list.map(o => `<tr><td><b>${ref(o.id)}</b></td><td>${new Date(o.created_at).toLocaleDateString('en-GB')}</td><td>${esc(o.email)}${o.shipping ? '<br><span class="hint">' + esc(o.shipping.city) + ', ' + esc(o.shipping.postcode) + '</span>' : ''}</td>
        <td>${o.items.map(i => esc(i.title) + ' x' + i.qty).join('<br>')}</td><td>${o.provider === 'stripe' ? 'Stripe' : 'PayPal'}</td><td>${money(o.total)}</td>
        <td>${o.status === 'failed' ? `<span class="status failed">${LABEL.failed}</span>` : `<select data-id="${o.id}" aria-label="Status">${S.ADMIN_STATUSES.map(s => `<option value="${s}"${s === o.status ? ' selected' : ''}>${LABEL[s]}</option>`).join('')}</select>`}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No orders match.</td></tr>'}
    </tbody></table></div>` : `
    <div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Email</th><th>Sign-in</th><th>Role</th><th>Joined</th><th>Orders</th></tr></thead><tbody>
      ${customers.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${c.provider === 'google' ? 'Google' : 'Password'}</td><td>${c.role}</td><td>${new Date(c.created).toLocaleDateString('en-GB')}</td><td>${all.filter(o => o.user_id === c.id).length}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="hint" style="margin-top:14px">Password hashes are never sent to this page.</p>`}`;

  root.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; render(); });
  root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; render(); });
  const sIn = $('#aSearch');
  if (sIn) sIn.oninput = e => { search = e.target.value.toLowerCase(); const pos = e.target.selectionStart; render(); const n = $('#aSearch'); n.focus(); n.setSelectionRange(pos, pos); };
  const c = $('#aCsv'); if (c) c.onclick = () => csv(list);
  root.querySelectorAll('select[data-id]').forEach(sel => sel.onchange = () => {
    try { S.setOrderStatus(sel.dataset.id, sel.value); toast('Order ' + ref(sel.dataset.id) + ' set to ' + LABEL[sel.value]); }
    catch (err) { toast(err.message, true); render(); }
  });
}

S.ready.then(render);
S.onChange(render);
if (window.gsap) initMotion(); else addEventListener('load', initMotion, { once: true });
