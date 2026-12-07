// Deterministic sample stock shaped like a Nivoda lab-grown feed (demo data only).
const SHAPES = ['round', 'oval', 'emerald', 'cushion', 'pear', 'princess', 'marquise', 'radiant'];
const COLORS = ['D', 'E', 'F', 'G', 'H'];
const CLARITY = ['IF', 'VVS1', 'VVS2', 'VS1', 'VS2'];
const CUTS = ['Ideal', 'Excellent', 'Very Good'];

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

let cached;
export function sampleDiamonds() {
  if (cached) return cached;
  const r = rng(20261207);
  cached = Array.from({ length: 72 }, (_, i) => {
    const shape = SHAPES[i % SHAPES.length];
    const carat = Math.round((0.5 + r() * 2.6) * 100) / 100;
    const color = COLORS[Math.floor(r() * COLORS.length)];
    const clarity = CLARITY[Math.floor(r() * CLARITY.length)];
    const cut = CUTS[Math.floor(r() * CUTS.length)];
    const quality = 1 + (4 - COLORS.indexOf(color)) * 0.06 + (4 - CLARITY.indexOf(clarity)) * 0.05;
    const price = Math.round((carat * carat * 520 + carat * 380) * quality) * 100; // pence
    return {
      id: 'LG-' + (480120 + i * 37),
      shape, carat, color, clarity, cut,
      lab: i % 3 === 0 ? 'GIA' : 'IGI',
      cert: 'LG' + (612000000 + Math.floor(r() * 900000)),
      price,
    };
  });
  return cached;
}
