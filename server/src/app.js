import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { priceCart, STYLES, METALS, SHAPES, CURRENCY } from '../../shared/pricing.js';

const ADMIN_STATUSES = ['paid', 'in_production', 'shipped', 'delivered', 'cancelled', 'refunded'];

const cartSchema = z.object({
  provider: z.enum(['stripe', 'paypal']),
  items: z.array(z.object({
    qty: z.number().int().min(1).max(5),
    config: z.object({
      style: z.string().max(30), metal: z.string().max(30), shape: z.string().max(30),
      carat: z.union([z.string(), z.number()]).transform(String),
      size: z.string().max(3),
      birthstones: z.array(z.string().max(20)).max(4).default([]),
      engraving: z.string().max(40).default(''),
    }).strict(),
  }).strict()).min(1).max(20),
}).strict();

const profileSchema = z.object({
  full_name: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).regex(/^[0-9 +()-]*$/).optional(),
}).strict();

const diamondQuery = z.object({
  shape: z.enum(Object.keys(SHAPES)).optional(),
  minCarat: z.coerce.number().min(0.2).max(10).default(0.3),
  maxCarat: z.coerce.number().min(0.2).max(10).default(5),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
  limit: z.coerce.number().int().min(1).max(48).default(24),
});

export function createApp({ store, verifyToken, stripe, paypal, diamonds, mailer, allowedOrigins = [] }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: (o, cb) => cb(null, !o || allowedOrigins.includes(o)), allowedHeaders: ['Authorization', 'Content-Type'] }));
  app.use('/api/', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));

  const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  // ---- Stripe webhook: needs the RAW body to check the signature, so it comes before express.json()
  app.post('/api/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }), wrap(async (req, res) => {
    if (!stripe) return res.status(404).end();
    let event;
    try { event = stripe.verifyWebhook(req.body, req.get('stripe-signature')); }
    catch { return res.status(400).json({ error: 'Bad signature' }); }

    if (!(await store.claimEvent('stripe:' + event.id))) return res.json({ received: true, duplicate: true });

    if (event.type === 'checkout.session.completed') {
      const s = event.data.object;
      const order = await store.getOrder(s.metadata?.order_id);
      const amountOk = order && s.payment_status === 'paid' && s.amount_total === order.total && s.currency?.toUpperCase() === order.currency;
      if (amountOk && await store.markPaid(order.id, s.payment_intent || s.id)) {
        await mailer.orderConfirmed(order);
      } else if (order && !amountOk) {
        console.warn('[stripe] amount/currency mismatch for order', order.id);
      }
    }
    res.json({ received: true });
  }));

  app.use(express.json({ limit: '50kb' }));

  // ---- auth: every protected route needs a valid Supabase access token
  const requireUser = wrap(async (req, res, next) => {
    const h = req.get('authorization') || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    const user = token ? await verifyToken(token) : null;
    if (!user) return res.status(401).json({ error: 'Please log in' });
    req.user = user;
    next();
  });
  const requireAdmin = wrap(async (req, res, next) => {
    const profile = await store.getProfile(req.user.id);
    if (profile.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.get('/api/catalog', (req, res) => res.json({ styles: STYLES, metals: METALS, shapes: SHAPES, currency: CURRENCY }));

  // ---- price preview (no login). Same function the checkout uses.
  app.post('/api/cart/price', (req, res) => {
    const parsed = cartSchema.omit({ provider: true }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid cart' });
    const priced = priceCart(parsed.data.items);
    if (!priced.ok) return res.status(400).json({ error: priced.errors[0] });
    res.json(priced);
  });

  // ---- checkout: price is calculated HERE, browser prices are ignored
  app.post('/api/checkout', requireUser, wrap(async (req, res) => {
    const parsed = cartSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid cart' });
    const priced = priceCart(parsed.data.items);
    if (!priced.ok) return res.status(400).json({ error: priced.errors[0] });

    const gateway = parsed.data.provider === 'stripe' ? stripe : paypal;
    if (!gateway) return res.status(503).json({ error: 'Payment method not available' });

    const items = priced.items.map(i => ({
      config: i.config, qty: i.qty, unit: i.unit, subtotal: i.subtotal,
      title: `${STYLES[i.config.style].name} ring, ${i.config.carat}ct ${SHAPES[i.config.shape].name}, ${METALS[i.config.metal].name}`,
    }));
    const order = await store.createOrder({
      userId: req.user.id, email: req.user.email, items, total: priced.total, currency: CURRENCY, provider: parsed.data.provider,
    });
    const pay = parsed.data.provider === 'stripe' ? await stripe.createSession(order) : await paypal.createOrder(order);
    await store.setProviderRef(order.id, pay.ref);
    res.status(201).json({ orderId: order.id, redirectUrl: pay.url });
  }));

  // ---- PayPal: capture on the server after the buyer approves, then check amount
  app.post('/api/paypal/capture', requireUser, wrap(async (req, res) => {
    if (!paypal) return res.status(404).end();
    const ref = z.string().regex(/^[A-Z0-9]{8,40}$/).safeParse(req.body?.paypalOrderId);
    if (!ref.success) return res.status(400).json({ error: 'Invalid PayPal order' });
    const cap = await paypal.capture(ref.data);
    const order = await store.getOrder(cap.orderId);
    if (!order || order.user_id !== req.user.id) return res.status(404).json({ error: 'Order not found' });
    if (cap.status !== 'COMPLETED' || cap.amount !== order.total || cap.currency !== order.currency) {
      return res.status(402).json({ error: 'Payment not confirmed' });
    }
    if (await store.markPaid(order.id, cap.captureId)) await mailer.orderConfirmed(order);
    res.json({ orderId: order.id, status: 'paid' });
  }));

  // ---- customer account
  app.get('/api/me', requireUser, wrap(async (req, res) => {
    res.json({ email: req.user.email, ...(await store.getProfile(req.user.id)) });
  }));
  app.patch('/api/me', requireUser, wrap(async (req, res) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid details' });
    res.json(await store.updateProfile(req.user.id, parsed.data)); // role can never be changed here (strict schema)
  }));
  app.get('/api/orders', requireUser, wrap(async (req, res) => {
    res.json(await store.listOrdersForUser(req.user.id));
  }));
  app.get('/api/orders/:id', requireUser, wrap(async (req, res) => {
    const order = await store.getOrder(req.params.id);
    if (!order || order.user_id !== req.user.id) return res.status(404).json({ error: 'Order not found' }); // 404, not 403: don't leak that it exists
    res.json(order);
  }));

  // ---- diamonds (Nivoda or sample)
  app.get('/api/diamonds', wrap(async (req, res) => {
    const q = diamondQuery.safeParse(req.query);
    if (!q.success) return res.status(400).json({ error: 'Invalid filters' });
    res.set('Cache-Control', 'public, max-age=120');
    res.json(await diamonds.search(q.data));
  }));

  // ---- admin
  app.get('/api/admin/orders', requireUser, requireAdmin, wrap(async (req, res) => {
    res.json(await store.listAllOrders());
  }));
  app.patch('/api/admin/orders/:id', requireUser, requireAdmin, wrap(async (req, res) => {
    const status = z.enum(ADMIN_STATUSES).safeParse(req.body?.status);
    if (!status.success) return res.status(400).json({ error: 'Invalid status' });
    const current = await store.getOrder(req.params.id);
    if (!current) return res.status(404).json({ error: 'Order not found' });
    if (current.status === 'pending') return res.status(409).json({ error: 'Unpaid orders can only be paid by the payment provider' });
    res.json(await store.setStatus(req.params.id, status.data));
  }));
  app.get('/api/admin/stats', requireUser, requireAdmin, wrap(async (req, res) => {
    const all = await store.listAllOrders();
    const paid = all.filter(o => o.status !== 'pending' && o.status !== 'cancelled' && o.status !== 'refunded');
    res.json({ orders: all.length, paid: paid.length, revenue: paid.reduce((s, o) => s + o.total, 0) });
  }));

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' }); // never send stack traces to the browser
  });
  return app;
}
