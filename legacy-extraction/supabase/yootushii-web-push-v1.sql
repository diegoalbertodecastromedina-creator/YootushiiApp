-- YOOTUSHIIAPP · Suscripciones Web Push v1
-- Tabla aislada de YootushiiApp. No modifica tablas ni políticas de VANLUC MUSIC.
create table if not exists public.yootushii_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint yootushii_push_endpoint_length check (char_length(endpoint) between 1 and 2048),
  constraint yootushii_push_p256dh_length check (char_length(p256dh) between 1 and 256),
  constraint yootushii_push_auth_length check (char_length(auth) between 1 and 256)
);

create index if not exists yootushii_push_subscriptions_user_idx
  on public.yootushii_push_subscriptions(user_id);

alter table public.yootushii_push_subscriptions enable row level security;

drop policy if exists "Yootushii users read own push subscriptions" on public.yootushii_push_subscriptions;
create policy "Yootushii users read own push subscriptions"
  on public.yootushii_push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Yootushii users register own push subscriptions" on public.yootushii_push_subscriptions;
create policy "Yootushii users register own push subscriptions"
  on public.yootushii_push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Yootushii users update own push subscriptions" on public.yootushii_push_subscriptions;
create policy "Yootushii users update own push subscriptions"
  on public.yootushii_push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Yootushii users remove own push subscriptions" on public.yootushii_push_subscriptions;
create policy "Yootushii users remove own push subscriptions"
  on public.yootushii_push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.yootushii_push_subscriptions from public, anon;
grant select, insert, update, delete on public.yootushii_push_subscriptions to authenticated;

comment on table public.yootushii_push_subscriptions is
  'YootushiiApp-only Web Push endpoints. Private endpoint keys; visible only to the owning authenticated user and server-side service.';
