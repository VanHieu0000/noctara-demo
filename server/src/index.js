import { createApp } from './app.js';
import { createMemoryStore } from './store/memory.js';
import { createSupabaseStore, supabaseTokenVerifier } from './store/supabase.js';
import { createStripeGateway, createPaypalGateway } from './payments.js';
import { createNivoda, createSampleDiamonds } from './nivoda.js';
import { createMailer } from './mailer.js';

const env = process.env;
const siteUrl = env.PUBLIC_SITE_URL || 'http://localhost:5500';

let store, verifyToken;
if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
  store = createSupabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  verifyToken = supabaseTokenVerifier(store);
} else {
  if (env.NODE_ENV === 'production') throw new Error('Supabase settings are required in production');
  console.warn('No Supabase settings: using in-memory store (local only, all logins rejected)');
  store = createMemoryStore();
  verifyToken = async () => null;
}

const app = createApp({
  store,
  verifyToken,
  stripe: env.STRIPE_SECRET_KEY ? createStripeGateway({ secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET, siteUrl }) : null,
  paypal: env.PAYPAL_CLIENT_ID ? createPaypalGateway({ clientId: env.PAYPAL_CLIENT_ID, clientSecret: env.PAYPAL_CLIENT_SECRET, api: env.PAYPAL_API, siteUrl }) : null,
  diamonds: env.NIVODA_USERNAME ? createNivoda({ api: env.NIVODA_API, username: env.NIVODA_USERNAME, password: env.NIVODA_PASSWORD }) : createSampleDiamonds(),
  mailer: createMailer({ apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM }),
  allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
});

const port = Number(env.PORT) || 8787;
app.listen(port, () => console.log('API on http://localhost:' + port));
