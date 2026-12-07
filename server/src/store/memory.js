// In-memory store with the same interface as the Supabase store.
// Used for local runs and tests. Production uses store/supabase.js.
import { randomUUID } from 'node:crypto';

export function createMemoryStore() {
  const orders = new Map();
  const profiles = new Map();
  const events = new Set();

  return {
    async createOrder({ userId, email, items, total, currency, provider }) {
      const order = {
        id: randomUUID(), user_id: userId, email, items, total, currency, provider,
        status: 'pending', provider_ref: null, created_at: new Date().toISOString(), paid_at: null,
      };
      orders.set(order.id, order);
      return { ...order };
    },
    async getOrder(id) {
      const o = orders.get(id);
      return o ? { ...o } : null;
    },
    async setProviderRef(id, ref) {
      const o = orders.get(id);
      if (o) o.provider_ref = ref;
    },
    async listOrdersForUser(userId) {
      return [...orders.values()].filter(o => o.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async listAllOrders() {
      return [...orders.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    // Only moves pending -> paid once. Returns true if this call changed it.
    async markPaid(id, ref) {
      const o = orders.get(id);
      if (!o || o.status !== 'pending') return false;
      o.status = 'paid'; o.paid_at = new Date().toISOString(); o.provider_ref = ref || o.provider_ref;
      return true;
    },
    async setStatus(id, status) {
      const o = orders.get(id);
      if (!o) return null;
      o.status = status;
      return { ...o };
    },
    // Returns false if this webhook event was already handled (stops duplicate processing)
    async claimEvent(eventId) {
      if (events.has(eventId)) return false;
      events.add(eventId);
      return true;
    },
    async getProfile(userId) {
      return profiles.get(userId) || { id: userId, full_name: '', phone: '', role: 'customer' };
    },
    async updateProfile(userId, patch) {
      const p = { ...(await this.getProfile(userId)), ...patch, id: userId };
      profiles.set(userId, p);
      return p;
    },
    async setRole(userId, role) {
      const p = await this.getProfile(userId);
      profiles.set(userId, { ...p, role });
    },
  };
}
