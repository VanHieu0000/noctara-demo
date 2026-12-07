// Shared price rules. The browser uses this to show a live price,
// the server uses the SAME file to re-check the price before payment.
// All money is in pence (integers) so there are no rounding bugs.

export const CURRENCY = 'GBP';

export const STYLES = {
  solitaire:     { name: 'Solitaire',     base: 125000 },
  'hidden-halo': { name: 'Hidden Halo',   base: 145000 },
  bezel:         { name: 'Bezel',         base: 135000 },
  halo:          { name: 'Halo',          base: 165000 },
  trilogy:       { name: 'Trilogy',       base: 195000 },
  'toi-et-moi':  { name: 'Toi et Moi',    base: 185000 },
};

export const METALS = {
  'yellow-18k': { name: '18k Yellow Gold', add: 0,     color: '#d9b26a' },
  'white-18k':  { name: '18k White Gold',  add: 0,     color: '#dcdcdc' },
  'rose-18k':   { name: '18k Rose Gold',   add: 0,     color: '#e0a48a' },
  platinum:     { name: 'Platinum',        add: 38000, color: '#e6e8ea' },
};

export const SHAPES = {
  round:    { name: 'Round',    factor: 1.0 },
  oval:     { name: 'Oval',     factor: 0.95 },
  emerald:  { name: 'Emerald',  factor: 0.92 },
  cushion:  { name: 'Cushion',  factor: 0.93 },
  pear:     { name: 'Pear',     factor: 0.94 },
  princess: { name: 'Princess', factor: 0.9 },
  marquise: { name: 'Marquise', factor: 0.9 },
  radiant:  { name: 'Radiant',  factor: 0.93 },
};

// Lab-grown centre stone price by carat (round, before shape factor)
export const CARATS = { '0.5': 45000, '0.75': 78000, '1': 115000, '1.5': 190000, '2': 285000, '2.5': 390000, '3': 510000 };

export const BIRTHSTONE_PRICE = 10000; // per stone
export const MAX_BIRTHSTONES = 4;
export const ENGRAVING_PRICE = 3000;
export const MAX_ENGRAVING = 15;
export const BIRTHSTONES = ['garnet', 'amethyst', 'aquamarine', 'diamond', 'emerald', 'pearl', 'ruby', 'peridot', 'sapphire', 'opal', 'topaz', 'tanzanite'];
export const RING_SIZES = ['H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'];

const ENGRAVE_OK = /^[A-Za-z0-9 &.,'+\-]*$/;

// Returns { ok, errors, lines, total } - never trusts any price sent by the browser.
export function priceRing(input = {}) {
  const errors = [];
  const style = STYLES[input.style];
  const metal = METALS[input.metal];
  const shape = SHAPES[input.shape];
  const caratBase = CARATS[String(input.carat)];
  if (!style) errors.push('Unknown style');
  if (!metal) errors.push('Unknown metal');
  if (!shape) errors.push('Unknown shape');
  if (caratBase === undefined) errors.push('Unknown carat');
  if (input.size !== undefined && !RING_SIZES.includes(input.size)) errors.push('Unknown ring size');

  const stones = Array.isArray(input.birthstones) ? input.birthstones : [];
  if (stones.length > MAX_BIRTHSTONES) errors.push('Max ' + MAX_BIRTHSTONES + ' birthstones');
  if (stones.some(s => !BIRTHSTONES.includes(s))) errors.push('Unknown birthstone');

  const engraving = typeof input.engraving === 'string' ? input.engraving.trim() : '';
  if (engraving.length > MAX_ENGRAVING) errors.push('Engraving max ' + MAX_ENGRAVING + ' characters');
  if (!ENGRAVE_OK.test(engraving)) errors.push('Engraving has characters we cannot engrave');

  if (errors.length) return { ok: false, errors, lines: [], total: 0 };

  const stone = Math.round(caratBase * shape.factor);
  const lines = [
    { label: style.name + ' setting', amount: style.base },
    { label: input.carat + 'ct ' + shape.name + ' lab-grown diamond', amount: stone },
  ];
  if (metal.add) lines.push({ label: metal.name, amount: metal.add });
  if (stones.length) lines.push({ label: stones.length + ' hidden birthstone' + (stones.length > 1 ? 's' : ''), amount: stones.length * BIRTHSTONE_PRICE });
  if (engraving) lines.push({ label: 'Engraving "' + engraving + '"', amount: ENGRAVING_PRICE });

  const total = lines.reduce((s, l) => s + l.amount, 0);
  return { ok: true, errors: [], lines, total };
}

export function priceCart(items = []) {
  if (!Array.isArray(items) || items.length === 0) return { ok: false, errors: ['Cart is empty'], items: [], total: 0 };
  if (items.length > 20) return { ok: false, errors: ['Too many items'], items: [], total: 0 };
  const out = [];
  for (const it of items) {
    const qty = Number.isInteger(it.qty) && it.qty > 0 && it.qty <= 5 ? it.qty : null;
    if (!qty) return { ok: false, errors: ['Bad quantity'], items: [], total: 0 };
    const p = priceRing(it.config);
    if (!p.ok) return { ok: false, errors: p.errors, items: [], total: 0 };
    out.push({ config: it.config, qty, unit: p.total, lines: p.lines, subtotal: p.total * qty });
  }
  return { ok: true, errors: [], items: out, total: out.reduce((s, i) => s + i.subtotal, 0) };
}

export function money(pence) {
  const d = pence % 100 === 0 ? 0 : 2;
  return '£' + (pence / 100).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
}
