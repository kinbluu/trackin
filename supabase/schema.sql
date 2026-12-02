-- trackin: skema untuk menyimpan mutasi di Supabase.
-- Jalankan sekali di SQL editor project Supabase-mu.
-- Semua baris dipisah per pengguna lewat RLS; anon key tidak bisa membaca data orang lain.

create table if not exists public.transactions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  amount bigint not null,
  direction text not null check (direction in ('in', 'out')),
  merchant text not null,
  category text not null,
  internal boolean not null default false,
  source text not null,
  raw text,
  pair_id text,
  created_at bigint not null,
  updated_at bigint not null
);

create index if not exists transactions_user_date on public.transactions (user_id, date desc);

alter table public.transactions enable row level security;

drop policy if exists "transactions are private" on public.transactions;
create policy "transactions are private" on public.transactions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.app_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  budgets jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  updated_at bigint not null default 0
);

alter table public.app_state enable row level security;

drop policy if exists "app state is private" on public.app_state;
create policy "app state is private" on public.app_state
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
