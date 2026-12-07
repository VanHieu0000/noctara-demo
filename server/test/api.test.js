import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createMemoryStore } from '../src/store/memory.js';
import { createSampleDiamonds } from '../src/nivoda.js';
import { priceRing } from '../../shared/pricing.js';

const users = { 'tok-alice': { id: 'u-alice', email: 'alice@test.dev' }, 'tok-bob': { id: 'u-bob', email: 'bob@test.dev' }, 'tok-admin': { id: 'u-admin', email: 'admin@test.dev' } };
const store = createMemoryStore();
const mails = [];
const paypalCaptures = {};

const stripe = {
  async createSession(order) { return { url: 'https://checkout.stripe.test/' + order.id, ref: 'cs_' + order.id }; },
  verifyWebhook(raw, sig) { if (sig !== 'valid') throw new Error('bad sig'); return JSON.parse(raw.toString()); },
};
const paypal = {
  async createOrder(order) { return { url: 'https://paypal.test/approve', ref: 'PP' + order.id.replace(/-/g, '').slice(0, 12).toUpperCase() }; },
  async capture(id) { return paypalCaptures[id]; },
};

let base, server;
before(async () => {
  await store.setRole('u-admin', 'admin');
  const app = createApp({
    store, stripe, paypal, diamonds: createSampleDiamonds(),
    verifyToken: async t => users[t] || null,
    mailer: { async orderConfirmed(o) { mails.push(o.id); } },
  });
  server = app.listen(0);
  base = 'http://localhost:' + server.address().port;
});
after(() => server.close());

const ring = { style: 'solitaire', metal: 'platinum', shape: 'oval', carat: '1', size: 'L', birthstones: ['ruby', 'sapphire'], engraving: 'Always' };
const call = (path, { token, body, method, headers } = {}) => fetch(base + path, {
  method: method || (body ? 'POST' : 'GET'),
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
  body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
});
const checkout = async (token = 'tok-alice', provider = 'stripe') =>
  (await call('/api/checkout', { token, body: { provider, items: [{ qty: 1, config: ring }] } })).json();
const stripeEvent = (id, order, amount = order.total) => JSON.stringify({
  id, type: 'checkout.session.completed',
  data: { object: { id: 'cs_x', payment_status: 'paid', amount_total: amount, currency: 'gbp', metadata: { order_id: order.id } } },
});

test('price rules: 1500 + 1092.50 + 380 + 2x100 + 30', () => {
  const p = priceRing(ring);
  assert.equal(p.ok, true);
  assert.equal(p.total, 125000 + 109250 + 38000 + 20000 + 3000);
});

test('price rules reject bad input', () => {
  assert.equal(priceRing({ ...ring, birthstones: ['ruby', 'ruby', 'ruby', 'ruby', 'ruby'] }).ok, false);
  assert.equal(priceRing({ ...ring, engraving: '<script>' }).ok, false);
  assert.equal(priceRing({ ...ring, carat: '9' }).ok, false);
});

test('checkout needs login', async () => {
  const r = await call('/api/checkout', { body: { provider: 'stripe', items: [{ qty: 1, config: ring }] } });
  assert.equal(r.status, 401);
});

test('browser cannot send its own price', async () => {
  const r = await call('/api/checkout', { token: 'tok-alice', body: { provider: 'stripe', items: [{ qty: 1, price: 1, config: ring }] } });
  assert.equal(r.status, 400);
});

test('order total is calculated on the server', async () => {
  const { orderId } = await checkout();
  const order = await store.getOrder(orderId);
  assert.equal(order.total, priceRing(ring).total);
  assert.equal(order.status, 'pending');
});

test('fake stripe webhook is rejected', async () => {
  const { orderId } = await checkout();
  const order = await store.getOrder(orderId);
  const r = await call('/api/webhooks/stripe', { body: stripeEvent('evt_fake', order), headers: { 'stripe-signature': 'forged' } });
  assert.equal(r.status, 400);
  assert.equal((await store.getOrder(orderId)).status, 'pending');
});

test('valid webhook marks paid once, duplicate is ignored', async () => {
  const { orderId } = await checkout();
  const order = await store.getOrder(orderId);
  const send = () => call('/api/webhooks/stripe', { body: stripeEvent('evt_1', order), headers: { 'stripe-signature': 'valid' } });
  assert.equal((await send()).status, 200);
  const dup = await (await send()).json();
  assert.equal(dup.duplicate, true);
  assert.equal((await store.getOrder(orderId)).status, 'paid');
  assert.equal(mails.filter(m => m === orderId).length, 1);
});

test('webhook with wrong amount does not mark paid', async () => {
  const { orderId } = await checkout();
  const order = await store.getOrder(orderId);
  await call('/api/webhooks/stripe', { body: stripeEvent('evt_2', order, 100), headers: { 'stripe-signature': 'valid' } });
  assert.equal((await store.getOrder(orderId)).status, 'pending');
});

test('paypal capture with wrong amount is refused', async () => {
  const { orderId } = await checkout('tok-alice', 'paypal');
  paypalCaptures.PPWRONGAMOUNT1 = { status: 'COMPLETED', amount: 100, currency: 'GBP', orderId, captureId: 'C1' };
  const r = await call('/api/paypal/capture', { token: 'tok-alice', body: { paypalOrderId: 'PPWRONGAMOUNT1' } });
  assert.equal(r.status, 402);
  paypalCaptures.PPRIGHTAMOUNT1 = { status: 'COMPLETED', amount: priceRing(ring).total, currency: 'GBP', orderId, captureId: 'C2' };
  const ok = await call('/api/paypal/capture', { token: 'tok-alice', body: { paypalOrderId: 'PPRIGHTAMOUNT1' } });
  assert.equal(ok.status, 200);
  assert.equal((await store.getOrder(orderId)).status, 'paid');
});

test('customers only see their own orders', async () => {
  const { orderId } = await checkout('tok-alice');
  assert.equal((await call('/api/orders/' + orderId, { token: 'tok-bob' })).status, 404);
  assert.equal((await call('/api/orders/' + orderId, { token: 'tok-alice' })).status, 200);
  const bobs = await (await call('/api/orders', { token: 'tok-bob' })).json();
  assert.equal(bobs.length, 0);
});

test('customer cannot make themselves admin', async () => {
  const r = await call('/api/me', { token: 'tok-bob', method: 'PATCH', body: { full_name: 'Bob', role: 'admin' } });
  assert.equal(r.status, 400);
  assert.equal((await call('/api/admin/orders', { token: 'tok-bob' })).status, 403);
});

test('admin updates paid orders, but cannot fake a payment', async () => {
  const { orderId } = await checkout();
  const toShipped = () => call('/api/admin/orders/' + orderId, { token: 'tok-admin', method: 'PATCH', body: { status: 'shipped' } });
  assert.equal((await toShipped()).status, 409);
  await store.markPaid(orderId, 'x');
  assert.equal((await toShipped()).status, 200);
  const stats = await (await call('/api/admin/stats', { token: 'tok-admin' })).json();
  assert.ok(stats.revenue > 0);
});

test('diamond search validates filters', async () => {
  assert.equal((await call('/api/diamonds?shape=heart')).status, 400);
  const d = await (await call('/api/diamonds?shape=oval&minCarat=1&maxCarat=2')).json();
  assert.ok(d.items.every(x => x.shape === 'oval' && x.carat >= 1 && x.carat <= 2));
});
