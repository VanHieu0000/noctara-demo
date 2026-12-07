// Supabase (Postgres) store. Uses the service role key, so it only runs on the server.
// Row Level Security in supabase/schema.sql still protects data if the anon key is used from the browser.
import { createClient } from '@supabase/supabase-js';

export function createSupabaseStore(url, serviceKey) {
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const one = ({ data, error }) => { if (error) throw error; return data; };

  return {
    db,
    async createOrder({ userId, email, items, total, currency, provider }) {
      return one(await db.from('orders')
        .insert({ user_id: userId, email, items, total, currency, provider, status: 'pending' })
        .select().single());
    },
    async getOrder(id) {
      return one(await db.from('orders').select('*').eq('id', id).maybeSingle());
    },
    async setProviderRef(id, ref) {
      one(await db.from('orders').update({ provider_ref: ref }).eq('id', id).select('id'));
    },
    async listOrdersForUser(userId) {
      return one(await db.from('orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }));
    },
    async listAllOrders() {
      return one(await db.from('orders').select('*').order('created_at', { ascending: false }).limit(500));
    },
    async markPaid(id, ref) {
      // the status filter makes this atomic: only one caller can move pending -> paid
      const rows = one(await db.from('orders')
        .update({ status: 'paid', paid_at: new Date().toISOString(), provider_ref: ref })
        .eq('id', id).eq('status', 'pending').select('id'));
      return rows.length === 1;
    },
    async setStatus(id, status) {
      return one(await db.from('orders').update({ status }).eq('id', id).select().maybeSingle());
    },
    async claimEvent(eventId) {
      const { error } = await db.from('processed_events').insert({ id: eventId });
      if (!error) return true;
      if (error.code === '23505') return false; // unique violation = already handled
      throw error;
    },
    async getProfile(userId) {
      const p = one(await db.from('profiles').select('*').eq('id', userId).maybeSingle());
      return p || { id: userId, full_name: '', phone: '', role: 'customer' };
    },
    async updateProfile(userId, patch) {
      return one(await db.from('profiles').upsert({ id: userId, ...patch }).select().single());
    },
  };
}

export function supabaseTokenVerifier(store) {
  return async token => {
    const { data, error } = await store.db.auth.getUser(token);
    if (error || !data?.user) return null;
    return { id: data.user.id, email: data.user.email };
  };
}
