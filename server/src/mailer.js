// Order confirmation email via Resend. Without a key it only logs (local demo).
import { money } from '../../shared/pricing.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createMailer({ apiKey, from }) {
  return {
    async orderConfirmed(order) {
      const rows = order.items.map(i => `<tr><td>${esc(i.title)} x ${i.qty}</td><td align="right">${money(i.subtotal)}</td></tr>`).join('');
      const html = `<h2>Thank you, your order is confirmed</h2>
        <p>Order <b>${esc(order.id.slice(0, 8).toUpperCase())}</b></p>
        <table width="100%">${rows}<tr><td><b>Total</b></td><td align="right"><b>${money(order.total)}</b></td></tr></table>
        <p>We will email you again when your ring is ready to ship.</p>`;
      if (!apiKey) { console.log('[mail] order confirmed ->', order.email, order.id); return; }
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: order.email, subject: 'Your order is confirmed', html }),
      });
      if (!res.ok) console.error('[mail] failed', res.status);
    },
  };
}
