-- YootushiiApp notifications, per-device Web Push subscriptions and call signaling.
-- Isolated to the Yootushii project; no VANLUC project is touched.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.yootushii_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('message','contact_request','incoming_call','group_invitation')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 240),
  target_url text not null default './chat.html',
  related_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists yootushii_notifications_user_unread_idx
  on public.yootushii_notifications(user_id, created_at desc) where read_at is null;
create index if not exists yootushii_notifications_user_created_idx
  on public.yootushii_notifications(user_id, created_at desc);
create unique index if not exists yootushii_notifications_event_once_idx
  on public.yootushii_notifications(user_id, event_type, related_id)
  where related_id is not null;

alter table public.yootushii_notifications enable row level security;
drop policy if exists "Yootushii users read own notifications" on public.yootushii_notifications;
create policy "Yootushii users read own notifications"
  on public.yootushii_notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Yootushii users mark own notifications read" on public.yootushii_notifications;
create policy "Yootushii users mark own notifications read"
  on public.yootushii_notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke all on public.yootushii_notifications from public, anon;
grant select, update on public.yootushii_notifications to authenticated;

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

-- This table was referenced by the existing call runtime but was absent in the live Yootushii database.
create table if not exists public.vanluc_call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null,
  conversation_id uuid not null references public.vanluc_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  signal_type text not null check (signal_type in ('offer','answer','ice','reject')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint vanluc_call_signals_not_self check (sender_id <> recipient_id)
);
create index if not exists vanluc_call_signals_recipient_created_idx
  on public.vanluc_call_signals(recipient_id, created_at desc);
create index if not exists vanluc_call_signals_call_idx
  on public.vanluc_call_signals(call_id, created_at);
alter table public.vanluc_call_signals enable row level security;
drop policy if exists "Yootushii call participants read their signals" on public.vanluc_call_signals;
create policy "Yootushii call participants read their signals"
  on public.vanluc_call_signals for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));
drop policy if exists "Yootushii conversation members create call signals" on public.vanluc_call_signals;
create policy "Yootushii conversation members create call signals"
  on public.vanluc_call_signals for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.vanluc_conversation_members m
      where m.conversation_id = vanluc_call_signals.conversation_id and m.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.vanluc_conversation_members m
      where m.conversation_id = vanluc_call_signals.conversation_id and m.user_id = vanluc_call_signals.recipient_id
    )
  );
revoke all on public.vanluc_call_signals from public, anon;
grant select, insert on public.vanluc_call_signals to authenticated;

create or replace function private.yootushii_notify_message()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_sender_name text;
begin
  select coalesce(nullif(p.full_name,''), h.handle, 'Un contacto')
    into v_sender_name
  from public.yootushii_profiles p
  left join public.vanluc_handles h on h.user_id = p.user_id
  where p.user_id = new.sender_id;
  insert into public.yootushii_notifications(user_id, actor_id, event_type, title, body, target_url, related_id)
  select m.user_id, new.sender_id, 'message', 'Nuevo mensaje · YootushiiApp',
         coalesce(v_sender_name,'Un contacto') || ' te envió un mensaje.',
         './chat.html', new.id
  from public.vanluc_conversation_members m
  where m.conversation_id = new.conversation_id and m.user_id <> new.sender_id
  on conflict do nothing;
  return new;
end;
$$;

create or replace function private.yootushii_notify_contact_request()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_sender_name text;
begin
  if new.status <> 'pending' then return new; end if;
  select coalesce(nullif(p.full_name,''), h.handle, 'Una persona')
    into v_sender_name
  from public.yootushii_profiles p
  left join public.vanluc_handles h on h.user_id = p.user_id
  where p.user_id = new.sender_id;
  insert into public.yootushii_notifications(user_id, actor_id, event_type, title, body, target_url, related_id)
  values (new.recipient_id, new.sender_id, 'contact_request', 'Nueva solicitud de contacto',
          coalesce(v_sender_name,'Una persona') || ' quiere agregarte a sus contactos.',
          './chat.html', new.id)
  on conflict do nothing;
  return new;
end;
$$;

create or replace function private.yootushii_notify_call_offer()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_sender_name text;
  v_mode text;
begin
  if new.signal_type <> 'offer' then return new; end if;
  select coalesce(nullif(p.full_name,''), h.handle, 'Un contacto')
    into v_sender_name
  from public.yootushii_profiles p
  left join public.vanluc_handles h on h.user_id = p.user_id
  where p.user_id = new.sender_id;
  v_mode := case when new.payload->>'mode' = 'video' then 'Videollamada entrante' else 'Llamada entrante' end;
  insert into public.yootushii_notifications(user_id, actor_id, event_type, title, body, target_url, related_id)
  values (new.recipient_id, new.sender_id, 'incoming_call', v_mode,
          coalesce(v_sender_name,'Un contacto') || ' te está llamando.',
          './chat.html?incomingCall=' || new.call_id::text, new.call_id)
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function private.yootushii_notify_message() from public, anon, authenticated;
revoke all on function private.yootushii_notify_contact_request() from public, anon, authenticated;
revoke all on function private.yootushii_notify_call_offer() from public, anon, authenticated;

drop trigger if exists yootushii_message_notification on public.vanluc_messages;
create trigger yootushii_message_notification after insert on public.vanluc_messages
for each row execute function private.yootushii_notify_message();
drop trigger if exists yootushii_contact_request_notification on public.vanluc_contact_requests;
create trigger yootushii_contact_request_notification after insert or update of status on public.vanluc_contact_requests
for each row execute function private.yootushii_notify_contact_request();
drop trigger if exists yootushii_call_offer_notification on public.vanluc_call_signals;
create trigger yootushii_call_offer_notification after insert on public.vanluc_call_signals
for each row execute function private.yootushii_notify_call_offer();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='yootushii_notifications') then
    alter publication supabase_realtime add table public.yootushii_notifications;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='vanluc_call_signals') then
    alter publication supabase_realtime add table public.vanluc_call_signals;
  end if;
end $$;
