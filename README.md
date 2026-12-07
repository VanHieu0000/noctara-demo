# NOCTARA - secure e-commerce demo

A demo jewellery store (fictional brand) that shows a complete, secure e-commerce flow on a plain HTML / CSS / JS frontend:

- Sign up / log in with email + password, or Google
- 3D ring builder (Three.js) with live price: setting, diamond shape, carat, metal, size, hidden birthstones, engraving
- Bag, checkout, Stripe and PayPal payment, order confirmation email
- Customer account: order history with stages, edit details, change password
- Admin: sales numbers, all orders, status updates, customers, CSV export
- Loose diamond search shaped like a Nivoda API feed

## Two parts

| Folder | What it is |
|---|---|
| `/` (html, `assets/`) | The website. Runs as a static site. In this hosted demo the "backend" runs in the browser (`assets/js/store.js`) with test payments, so anyone can click through it. |
| `/server` | The real backend: Node.js + Express + Supabase (Postgres + Auth) + Stripe + PayPal + Nivoda. |
| `/shared` | Price rules used by BOTH the page and the server. |

## Security rules (enforced in `/server`, tested in `server/test`)

1. **Server-side price.** The browser sends only the ring options. The server re-prices with `shared/pricing.js`. Requests with extra fields like `price` are rejected.
2. **Payment is confirmed by the provider, not the page.** An order becomes `paid` only from a Stripe webhook with a valid signature, or a server-side PayPal capture. Both check that the amount and currency match the order.
3. **No double processing.** Webhook event ids are stored, so a repeated event is ignored. The pending-to-paid update is atomic.
4. **Customers see only their own orders** (API check + Postgres Row Level Security). Other people's orders return 404.
5. **Admin role is checked on the server.** Customers cannot give themselves a role (strict schema). Admins cannot mark an unpaid order as paid.
6. **Input validation** with zod, helmet headers, CORS allow-list, rate limiting, small body limits, no stack traces to the client.
7. Secrets only in `.env` on the server (see `.env.example`). The Nivoda login and Stripe secret key never reach the browser.

```bash
cd server
npm install
npm test        # 13 tests: pricing, auth, fake webhook, duplicate webhook, wrong amount, order privacy, admin rules
cp .env.example .env   # add Supabase, Stripe, PayPal keys
npm start
```

Database: run `server/supabase/schema.sql` in the Supabase SQL editor.
Stripe webhook (local): `stripe listen --forward-to localhost:8787/api/webhooks/stripe`

## Demo logins

- Customer: `olivia@example.com` / `demo1234`
- Admin: `admin@noctara.demo` / `demo1234`
- Test card: `4242 4242 4242 4242` (success), `4000 0000 0000 0002` (declined)

Press "reset" in the corner to clear the demo data.

## Credits

NOCTARA is not a real company. Photos and videos are from Wikimedia Commons under CC licences. See `credits.html`.
