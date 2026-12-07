// Payment gateways. The order total always comes from OUR database (server price),
// never from the browser. Payment is only confirmed by a signed Stripe webhook
// or a server-side PayPal capture, never by the "thank you" page.
import Stripe from 'stripe';

export function createStripeGateway({ secretKey, webhookSecret, siteUrl }) {
  const stripe = new Stripe(secretKey);
  return {
    async createSession(order) {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: order.email,
        client_reference_id: order.id,
        metadata: { order_id: order.id },
        line_items: order.items.map(it => ({
          quantity: it.qty,
          price_data: {
            currency: order.currency.toLowerCase(),
            unit_amount: it.unit,
            product_data: { name: it.title },
          },
        })),
        success_url: siteUrl + '/account.html?paid=' + order.id,
        cancel_url: siteUrl + '/checkout.html?cancelled=1',
      }, { idempotencyKey: 'order-' + order.id });
      return { url: session.url, ref: session.id };
    },
    // Throws if the signature is wrong, so fake webhooks are rejected
    verifyWebhook(rawBody, signature) {
      return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    },
  };
}

export function createPaypalGateway({ clientId, clientSecret, api, siteUrl }) {
  async function token() {
    const res = await fetch(api + '/v1/oauth2/token', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(clientId + ':' + clientSecret).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) throw new Error('PayPal auth failed');
    return (await res.json()).access_token;
  }
  async function call(path, body, extraHeaders = {}) {
    const res = await fetch(api + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json', ...extraHeaders },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    if (!res.ok) throw new Error('PayPal error: ' + (json.name || res.status));
    return json;
  }
  return {
    async createOrder(order) {
      const value = (order.total / 100).toFixed(2);
      const pp = await call('/v2/checkout/orders', {
        intent: 'CAPTURE',
        purchase_units: [{ custom_id: order.id, amount: { currency_code: order.currency, value } }],
        application_context: { return_url: siteUrl + '/checkout.html?paypal=return', cancel_url: siteUrl + '/checkout.html?cancelled=1', user_action: 'PAY_NOW' },
      }, { 'PayPal-Request-Id': 'order-' + order.id });
      const approve = pp.links.find(l => l.rel === 'approve' || l.rel === 'payer-action');
      return { url: approve.href, ref: pp.id };
    },
    async capture(paypalOrderId) {
      const pp = await call('/v2/checkout/orders/' + encodeURIComponent(paypalOrderId) + '/capture', null, { 'PayPal-Request-Id': 'capture-' + paypalOrderId });
      const unit = pp.purchase_units[0];
      const cap = unit.payments.captures[0];
      return { status: cap.status, amount: Math.round(Number(cap.amount.value) * 100), currency: cap.amount.currency_code, orderId: unit.custom_id || cap.custom_id, captureId: cap.id };
    },
  };
}
