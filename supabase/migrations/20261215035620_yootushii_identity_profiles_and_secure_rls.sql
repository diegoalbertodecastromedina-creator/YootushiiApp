create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.yootushii_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Miembro'
    check (char_length(btrim(full_name)) between 1 and 80),
  username text not null check (username ~ '^[a-z0-9_]{3,20}$'),
  clan text check (clan is null or clan in (
    'pushaina','uriana','epiayu','jinnu','ipuana','jusayu','jayaliyuu',
    'uraliyuu','aapushana','pausayuu','sapuana','sijuana','ulewana','arijuna'
  )),
  territory text check (territory is null or char_length(territory) <= 120),
  bio text check (bio is null or char_length(bio) <= 280),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index yootushii_profiles_username_lower_uidx
  on public.yootushii_profiles (lower(username));

alter table public.yootushii_profiles enable row level security;
revoke all on public.yootushii_profiles from anon, public;
grant usage on schema public to authenticated;
grant select, insert, update on public.yootushii_profiles to authenticated;

create policy "Authenticated members can view public Yootushii profiles"
  on public.yootushii_profiles for select to authenticated using (true);
create policy "Members can create their own Yootushii profile"
  on public.yootushii_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Members can update their own Yootushii profile"
  on public.yootushii_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function private.handle_new_yootushii_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested_username text;
begin
  requested_username := lower(regexp_replace(
    coalesce(metadata ->> 'yootushii_username', 'usuario_' || left(new.id::text, 8)),
    '^@', ''
  ));
  insert into public.yootushii_profiles (
    user_id, full_name, username, clan, territory, bio
  ) values (
    new.id,
    coalesce(nullif(btrim(metadata ->> 'full_name'), ''), 'Miembro'),
    requested_username,
    nullif(metadata ->> 'clan', ''),
    nullif(btrim(metadata ->> 'territory'), ''),
    nullif(btrim(metadata ->> 'bio'), '')
  ) on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_yootushii_user() from public, anon, authenticated;
drop trigger if exists yootushii_on_auth_user_created on auth.users;
create trigger yootushii_on_auth_user_created
  after insert on auth.users for each row
  execute function private.handle_new_yootushii_user();
