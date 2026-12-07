// DEMO BACKEND (runs in the browser so the hosted demo works without a server).
// It follows the exact same rules as /server (real Node API):
//   - prices are re-calculated from shared/pricing.js, never taken from the page
//   - passwords are hashed (PBKDF2), never stored as plain text
//   - an order becomes "paid" only after the payment step confirms it
//   - customers only see their own orders, only admins see the admin page
// In production every function here is one fetch() to the API in /server.
import { priceRing, priceCart, STYLES, METALS, SHAPES } from '../../shared/pricing.js';

const K = { users: 'nx_users', session: 'nx_session', cart: 'nx_cart', orders: 'nx_orders', mail: 'nx_mail' };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const listeners = new Set();
const emit = () => listeners.forEach(fn => fn());
export const onChange = fn => (listeners.add(fn), () => listeners.delete(fn));

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function hashPassword(password, saltHex) {
  const salt = saltHex || hex(crypto.getRandomValues(new Uint8Array(16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 120000 }, key, 256);
  return { salt, hash: hex(bits) };
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------- seed demo admin + one past order so the admin page is not empty ----------
async function seed() {
  if (read('nx_seeded_v2', false)) return;
  const users = read(K.users, []);
  if (!users.find(u => u.email === 'admin@noctara.demo')) {
    const { salt, hash } = await hashPassword('demo1234');
    users.push({ id: 'admin-1', email: 'admin@noctara.demo', name: 'Studio Admin', salt, hash, role: 'admin', provider: 'password', created: new Date().toISOString() });
  }
  if (!users.find(u => u.email === 'olivia@example.com')) {
    const { salt, hash } = await hashPassword('demo1234');
    users.push({ id: 'cust-1', email: 'olivia@example.com', name: 'Olivia Hart', salt, hash, role: 'customer', provider: 'password', created: new Date().toISOString() });
  }
  write(K.users, users);
  const orders = read(K.orders, []);
  if (!orders.length) {
    const samples = [
      { style: 'halo', metal: 'platinum', shape: 'oval', carat: '1.5', size: 'L', birthstones: ['sapphire'], engraving: 'O & J' },
      { style: 'solitaire', metal: 'yellow-18k', shape: 'round', carat: '1', size: 'M', birthstones: [], engraving: '' },
      { style: 'trilogy', metal: 'white-18k', shape: 'emerald', carat: '2', size: 'K', birthstones: [], engraving: 'Forever' },
      { style: 'toi-et-moi', metal: 'rose-18k', shape: 'pear', carat: '1', size: 'N', birthstones: ['ruby', 'opal'], engraving: '' },
      { style: 'bezel', metal: 'yellow-18k', shape: 'cushion', carat: '0.75', size: 'J', birthstones: [], engraving: '' },
      { style: 'hidden-halo', metal: 'platinum', shape: 'radiant', carat: '2.5', size: 'L', birthstones: ['emerald'], engraving: '' },
    ];
    const statuses = ['delivered', 'shipped', 'in_production', 'paid', 'delivered', 'paid'];
    samples.forEach((config, i) => {
      const day = new Date(Date.now() - (i * 4 + 1) * 86400000).toISOString();
      orders.push(makeOrder(i < 2 ? 'cust-1' : 'guest-' + i, i < 2 ? 'olivia@example.com' : ['sam', 'priya', 'leo', 'ana'][i - 2] + '@example.com', [{ config, qty: 1 }], i % 2 ? 'paypal' : 'stripe', statuses[i], day));
    });
    write(K.orders, orders);
  }
  write('nx_seeded_v2', true);
}
export const ready = seed();

// ---------- auth ----------
export function currentUser() {
  const s = read(K.session, null);
  if (!s || s.exp < Date.now()) return null;
  const u = read(K.users, []).find(x => x.id === s.uid);
  return u ? { id: u.id, email: u.email, name: u.name, role: u.role, provider: u.provider, phone: u.phone || '' } : null;
}
function startSession(u) { write(K.session, { uid: u.id, exp: Date.now() + 7 * 86400000 }); emit(); }
export function logout() { localStorage.removeItem(K.session); emit(); }

export async function signUp({ name, email, password }) {
  await ready;
  email = String(email || '').trim().toLowerCase();
  name = String(name || '').trim().slice(0, 80);
  if (!name) throw new Error('Please enter your name');
  if (!EMAIL.test(email)) throw new Error('Please enter a valid email');
  if (String(password).length < 8) throw new Error('Password needs at least 8 characters');
  if (!/[0-9]/.test(password) || !/[A-Za-z]/.test(password)) throw new Error('Use letters and numbers in your password');
  const users = read(K.users, []);
  if (users.find(u => u.email === email)) throw new Error('This email already has an account. Please log in');
  const { salt, hash } = await hashPassword(password);
  const u = { id: uid(), email, name, salt, hash, role: 'customer', provider: 'password', created: new Date().toISOString() };
  users.push(u); write(K.users, users); startSession(u);
  return currentUser();
}

const attempts = new Map();
export async function logIn({ email, password }) {
  await ready;
  email = String(email || '').trim().toLowerCase();
  const a = attempts.get(email) || { n: 0, until: 0 };
  if (a.until > Date.now()) throw new Error('Too many tries. Please wait ' + Math.ceil((a.until - Date.now()) / 1000) + 's');
  const u = read(K.users, []).find(x => x.email === email);
  const ok = u && u.hash && (await hashPassword(String(password || ''), u.salt)).hash === u.hash;
  if (!ok) {
    a.n++; if (a.n >= 5) { a.until = Date.now() + 30000; a.n = 0; }
    attempts.set(email, a);
    throw new Error('Email or password is not correct'); // same message either way: no account fishing
  }
  attempts.delete(email); startSession(u);
  return currentUser();
}

// Production: supabase.auth.signInWithOAuth({ provider: 'google' }) -> Google consent -> back with session.
export async function googleLogin(profile) {
  await ready;
  const email = String(profile.email).trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error('Please enter a valid Google email');
  const users = read(K.users, []);
  let u = users.find(x => x.email === email);
  if (!u) { u = { id: uid(), email, name: profile.name || email.split('@')[0], role: 'customer', provider: 'google', created: new Date().toISOString() }; users.push(u); write(K.users, users); }
  startSession(u);
  return currentUser();
}

export function updateProfile({ name, phone }) {
  const me = currentUser(); if (!me) throw new Error('Please log in');
  name = String(name || '').trim().slice(0, 80);
  phone = String(phone || '').trim().slice(0, 30);
  if (!name) throw new Error('Name cannot be empty');
  if (!/^[0-9 +()-]*$/.test(phone)) throw new Error('Phone can only have numbers, spaces and + ( ) -');
  const users = read(K.users, []);
  const u = users.find(x => x.id === me.id); u.name = name; u.phone = phone; // role is never touched here
  write(K.users, users); emit();
}

export async function changePassword(oldPw, newPw) {
  const me = currentUser(); if (!me) throw new Error('Please log in');
  const users = read(K.users, []); const u = users.find(x => x.id === me.id);
  if (u.provider === 'google' && !u.hash) throw new Error('You sign in with Google, so there is no password to change');
  if ((await hashPassword(String(oldPw), u.salt)).hash !== u.hash) throw new Error('Current password is not correct');
  if (String(newPw).length < 8 || !/[0-9]/.test(newPw) || !/[A-Za-z]/.test(newPw)) throw new Error('New password: 8+ characters with letters and numbers');
  Object.assign(u, await hashPassword(String(newPw))); write(K.users, users);
}

// ---------- cart ----------
export const getCart = () => read(K.cart, []);
export function addToCart(config) {
  const p = priceRing(config); if (!p.ok) throw new Error(p.errors[0]);
  const cart = getCart();
  const key = JSON.stringify(config);
  const same = cart.find(i => JSON.stringify(i.config) === key);
  if (same) same.qty = Math.min(5, same.qty + 1); else cart.push({ id: uid(), config, qty: 1 });
  write(K.cart, cart); emit();
}
export function setQty(id, qty) {
  let cart = getCart();
  cart = qty <= 0 ? cart.filter(i => i.id !== id) : cart.map(i => i.id === id ? { ...i, qty: Math.min(5, qty) } : i);
  write(K.cart, cart); emit();
}
export function cartSummary() {
  const cart = getCart();
  if (!cart.length) return { items: [], total: 0, count: 0 };
  const priced = priceCart(cart.map(i => ({ config: i.config, qty: i.qty })));
  if (!priced.ok) { write(K.cart, []); emit(); return { items: [], total: 0, count: 0 }; }
  return { items: priced.items.map((p, i) => ({ ...p, id: cart[i].id })), total: priced.total, count: cart.reduce((s, i) => s + i.qty, 0) };
}
export const titleFor = c => `${STYLES[c.style].name} - ${c.carat}ct ${SHAPES[c.shape].name}`;
export const specFor = c => `${METALS[c.metal].name} | Size ${c.size}` + (c.birthstones.length ? ` | ${c.birthstones.length} birthstone${c.birthstones.length > 1 ? 's' : ''}` : '') + (c.engraving ? ` | "${c.engraving}"` : '');

// ---------- orders + payment ----------
function makeOrder(userId, email, cartItems, provider, status = 'pending', created = new Date().toISOString()) {
  const priced = priceCart(cartItems); // server-side style re-price
  return {
    id: uid(), user_id: userId, email, provider, status, created_at: created, paid_at: status === 'pending' ? null : created,
    total: priced.total, currency: 'GBP',
    items: priced.items.map(i => ({ config: i.config, qty: i.qty, unit: i.unit, subtotal: i.subtotal, title: titleFor(i.config) })),
  };
}

const POSTCODE = /^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$/i;
export function validateShipping(s) {
  const out = {};
  for (const k of ['name', 'line1', 'city', 'postcode']) out[k] = String(s[k] || '').trim().slice(0, 100);
  out.line2 = String(s.line2 || '').trim().slice(0, 100);
  out.phone = String(s.phone || '').trim().slice(0, 30);
  const errors = {};
  if (!out.name) errors.name = 'Required';
  if (!out.line1) errors.line1 = 'Required';
  if (!out.city) errors.city = 'Required';
  if (!POSTCODE.test(out.postcode)) errors.postcode = 'Enter a UK postcode, e.g. SW1A 1AA';
  if (out.phone && !/^[0-9 +()-]{7,}$/.test(out.phone)) errors.phone = 'Check the phone number';
  out.postcode = out.postcode.toUpperCase();
  return { ok: !Object.keys(errors).length, errors, value: out };
}

export function createPendingOrder(provider, shipping) {
  const me = currentUser(); if (!me) throw new Error('Please log in to checkout');
  const cart = getCart(); if (!cart.length) throw new Error('Your bag is empty');
  if (!['stripe', 'paypal'].includes(provider)) throw new Error('Choose a payment method');
  const ship = validateShipping(shipping || {}); if (!ship.ok) throw new Error('Please check your delivery address');
  const order = makeOrder(me.id, me.email, cart.map(i => ({ config: i.config, qty: i.qty })), provider);
  order.shipping = ship.value;
  const orders = read(K.orders, []); orders.push(order); write(K.orders, orders);
  return order;
}

// Simulates the provider's signed confirmation (Stripe webhook / PayPal capture).
// Runs once per order: a second call does nothing (no double emails, no double payment).
export function confirmPayment(orderId, { amount, ref }) {
  const orders = read(K.orders, []);
  const o = orders.find(x => x.id === orderId);
  if (!o) throw new Error('Order not found');
  if (o.status !== 'pending') return { ok: true, duplicate: true, order: o };
  if (amount !== o.total) { o.status = 'failed'; write(K.orders, orders); emit(); throw new Error('Amount mismatch, payment refused'); }
  o.status = 'paid'; o.paid_at = new Date().toISOString(); o.provider_ref = ref;
  write(K.orders, orders);
  write(K.cart, []);
  const mail = read(K.mail, []);
  mail.unshift({ id: uid(), to: o.email, order_id: o.id, subject: 'Your order is confirmed', at: o.paid_at });
  write(K.mail, mail);
  emit();
  return { ok: true, order: o };
}
export function failPayment(orderId) {
  const orders = read(K.orders, []); const o = orders.find(x => x.id === orderId);
  if (o && o.status === 'pending') { o.status = 'failed'; write(K.orders, orders); emit(); }
}

export function myOrders() {
  const me = currentUser(); if (!me) return [];
  return read(K.orders, []).filter(o => o.user_id === me.id && o.status !== 'pending' && o.status !== 'failed').sort((a, b) => b.created_at.localeCompare(a.created_at));
}
export function myMail() {
  const me = currentUser(); if (!me) return [];
  const orders = read(K.orders, []);
  return read(K.mail, []).filter(m => m.to === me.email).map(m => ({ ...m, order: orders.find(o => o.id === m.order_id) }));
}

// ---------- admin ----------
const ADMIN_STATUSES = ['paid', 'in_production', 'shipped', 'delivered', 'cancelled', 'refunded'];
function requireAdmin() { const me = currentUser(); if (!me || me.role !== 'admin') throw new Error('Admins only'); }
export function allOrders() { requireAdmin(); return read(K.orders, []).sort((a, b) => b.created_at.localeCompare(a.created_at)); }
export function allCustomers() { requireAdmin(); return read(K.users, []).map(({ salt, hash, ...u }) => u); }
export function setOrderStatus(id, status) {
  requireAdmin();
  if (!ADMIN_STATUSES.includes(status)) throw new Error('Invalid status');
  const orders = read(K.orders, []); const o = orders.find(x => x.id === id);
  if (!o) throw new Error('Order not found');
  if (o.status === 'pending' || o.status === 'failed') throw new Error('Unpaid orders can only be paid by the payment provider');
  o.status = status; write(K.orders, orders); emit();
}
export { ADMIN_STATUSES };
export function resetDemo() { Object.values(K).forEach(k => localStorage.removeItem(k)); localStorage.removeItem('nx_seeded_v2'); location.reload(); }
