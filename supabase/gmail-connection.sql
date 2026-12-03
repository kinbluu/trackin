begin;

create table if not exists public.gmail_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null
);

alter table public.gmail_connections enable row level security;
revoke all on public.gmail_connections from public, anon, authenticated;
grant select, insert, update, delete on public.gmail_connections to service_role;

commit;
