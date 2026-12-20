create table if not exists public.yootushii_fcm_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fcm_token text not null unique,
  platform text not null default 'android' check (platform in ('android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists yootushii_fcm_tokens_user_idx
  on public.yootushii_fcm_tokens(user_id);

alter table public.yootushii_fcm_tokens enable row level security;

drop policy if exists "Users manage their own FCM tokens" on public.yootushii_fcm_tokens;
create policy "Users manage their own FCM tokens"
  on public.yootushii_fcm_tokens
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.yootushii_fcm_tokens to authenticated;
