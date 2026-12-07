-- Run in Supabase SQL editor. Auth users (email + Google) live in auth.users.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text default '',
  phone text default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  updated_at timestamptz default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  email text not null,
  items jsonb not null,
  total integer not null check (total > 0),          -- pence
  currency text not null default 'GBP',
  provider text not null check (provider in ('stripe', 'paypal')),
  provider_ref text,
  status text not null default 'pending'
    check (status in ('pending','paid','in_production','shipped','delivered','cancelled','refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists orders_user_idx on public.orders(user_id, created_at desc);

-- Webhook event ids, so the same Stripe event is never processed twice
create table if not exists public.processed_events (
  id text primary key,
  created_at timestamptz default now()
);

-- New sign-ups get a profile automatically
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row Level Security: even with the public anon key, users only see their own rows
alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.processed_events enable row level security;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
drop policy if exists "own orders read" on public.orders;
create policy "own orders read" on public.orders for select using (auth.uid() = user_id);
-- No insert/update policies: only the server (service role) can create orders or mark them paid.
-- Users cannot make themselves admin; set role = 'admin' by hand in the dashboard.
