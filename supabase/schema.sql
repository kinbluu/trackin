-- trackin: skema untuk menyimpan mutasi di Supabase.
-- Jalankan sekali di SQL editor project Supabase-mu.
-- Semua baris dipisah per pengguna lewat RLS; anon key tidak bisa membaca data orang lain.

begin;

create table if not exists public.transactions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  transaction_time text,
  amount bigint not null,
  direction text not null check (direction in ('in', 'out')),
  merchant text not null,
  category text not null,
  internal boolean not null default false,
  source text not null,
  transfer_override boolean,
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

alter table public.transactions alter column user_id set default auth.uid();
alter table public.transactions add column if not exists transfer_override boolean;
alter table public.transactions add column if not exists transaction_time text;
alter table public.transactions drop column if exists raw;
drop table if exists public.app_state;

commit;
