// Nivoda diamond feed. Called only from the server so the Nivoda login is never in the website code.
// Results are cached for 5 minutes to keep the site fast and stay inside API limits.
// Field names follow Nivoda's GraphQL schema; adjust to the fields enabled on the client's account.
import { sampleDiamonds } from './sample-diamonds.js';

export function createNivoda({ api, username, password }) {
  let tokenCache = { token: null, exp: 0 };
  const cache = new Map();

  async function gql(query, variables, token) {
    const res = await fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json();
    if (json.errors) throw new Error('Nivoda: ' + json.errors[0].message);
    return json.data;
  }

  async function auth() {
    if (tokenCache.token && Date.now() < tokenCache.exp) return tokenCache.token;
    const d = await gql(`query($u:String!,$p:String!){ authenticate { username_and_password(username:$u, password:$p) { token } } }`, { u: username, p: password });
    tokenCache = { token: d.authenticate.username_and_password.token, exp: Date.now() + 5 * 60 * 60 * 1000 };
    return tokenCache.token;
  }

  return {
    async search(f) {
      const key = JSON.stringify(f);
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.data;
      const token = await auth();
      const d = await gql(`query($q: DiamondQuery, $offset: Int, $limit: Int) {
        diamonds_by_query(query: $q, offset: $offset, limit: $limit) {
          total_count
          items { id price diamond { image video certificate { shape carats color clarity cut lab certNumber } } }
        } }`, {
        q: { labgrown: true, shapes: f.shape ? [f.shape.toUpperCase()] : undefined, sizes: [{ from: f.minCarat, to: f.maxCarat }] },
        offset: f.offset, limit: f.limit,
      }, token);
      const r = d.diamonds_by_query;
      const data = {
        total: r.total_count,
        items: r.items.map(i => ({
          id: i.id, price: i.price, image: i.diamond.image, video: i.diamond.video,
          shape: i.diamond.certificate.shape.toLowerCase(), carat: i.diamond.certificate.carats,
          color: i.diamond.certificate.color, clarity: i.diamond.certificate.clarity, cut: i.diamond.certificate.cut,
          lab: i.diamond.certificate.lab, cert: i.diamond.certificate.certNumber,
        })),
      };
      cache.set(key, { at: Date.now(), data });
      return data;
    },
  };
}

// Used when no Nivoda login is set (local demo)
export function createSampleDiamonds() {
  return {
    async search(f) {
      const all = sampleDiamonds().filter(d =>
        (!f.shape || d.shape === f.shape) && d.carat >= f.minCarat && d.carat <= f.maxCarat);
      return { total: all.length, items: all.slice(f.offset, f.offset + f.limit) };
    },
  };
}
