-- YootushiiApp · Novedades / estados de 24 horas
-- Applied to the shared VANLUC/Yootushii Supabase project as migration
-- 20261220003711_yootushii_statuses_and_media.
-- This migration creates only yootushii_status_* objects and a private media bucket.
-- It does not alter VANLUC music tables or existing chat/call tables.

create table if not exists public.yootushii_status_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  invisible_mode boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.yootushii_statuses (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  body text,
  media_type text not null default 'text' check (media_type in ('text','image','video')),
  media_path text,
  audience text not null default 'contacts' check (audience in ('contacts','community')),
  duration_seconds integer,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint yootushii_status_body_length check (body is null or char_length(body) <= 1000),
  constraint yootushii_status_has_content check (
    nullif(trim(coalesce(body,'')), '') is not null or media_path is not null
  ),
  constraint yootushii_status_media_consistency check (
    (media_type = 'text' and media_path is null and duration_seconds is null)
    or (media_type = 'image' and media_path is not null and duration_seconds is null)
    or (media_type = 'video' and media_path is not null and duration_seconds between 1 and 180)
  ),
  constraint yootushii_status_expiry_window check (
    expires_at > created_at and expires_at <= created_at + interval '24 hours'
  )
);
create index if not exists yootushii_statuses_feed_idx
  on public.yootushii_statuses (audience, expires_at desc, created_at desc);
create index if not exists yootushii_statuses_author_idx
  on public.yootushii_statuses (author_id, created_at desc);

create table if not exists public.yootushii_status_views (
  id uuid primary key default gen_random_uuid(),
  status_id uuid not null references public.yootushii_statuses(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (status_id, viewer_id)
);
create index if not exists yootushii_status_views_status_idx
  on public.yootushii_status_views (status_id, viewed_at desc);

create table if not exists public.yootushii_status_reactions (
  id uuid primary key default gen_random_uuid(),
  status_id uuid not null references public.yootushii_statuses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (char_length(reaction) between 1 and 16),
  created_at timestamptz not null default now(),
  unique (status_id, user_id)
);

alter table public.yootushii_status_preferences enable row level security;
alter table public.yootushii_statuses enable row level security;
alter table public.yootushii_status_views enable row level security;
alter table public.yootushii_status_reactions enable row level security;

create policy "Yootushii users manage own status preferences"
on public.yootushii_status_preferences for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Yootushii visible statuses can be read"
on public.yootushii_statuses for select to authenticated
using (
  expires_at > now()
  and (
    author_id = (select auth.uid())
    or audience = 'community'
    or (
      audience = 'contacts'
      and exists (
        select 1 from public.vanluc_contacts c
        where c.user_id = (select auth.uid()) and c.contact_user_id = author_id
      )
    )
  )
);

create policy "Yootushii users create own statuses"
on public.yootushii_statuses for insert to authenticated
with check (
  author_id = (select auth.uid())
  and created_at <= now() + interval '1 minute'
  and expires_at > now()
  and expires_at <= now() + interval '24 hours'
);

create policy "Yootushii users update own statuses"
on public.yootushii_statuses for update to authenticated
using (author_id = (select auth.uid()))
with check (
  author_id = (select auth.uid())
  and expires_at > created_at
  and expires_at <= created_at + interval '24 hours'
);

create policy "Yootushii users delete own statuses"
on public.yootushii_statuses for delete to authenticated
using (author_id = (select auth.uid()));

create policy "Yootushii invisible viewers are not recorded"
on public.yootushii_status_views for insert to authenticated
with check (
  viewer_id = (select auth.uid())
  and not exists (
    select 1 from public.yootushii_status_preferences p
    where p.user_id = (select auth.uid()) and p.invisible_mode = true
  )
  and exists (
    select 1 from public.yootushii_statuses s
    where s.id = status_id and s.author_id <> (select auth.uid()) and s.expires_at > now()
      and (
        s.audience = 'community'
        or (s.audience = 'contacts' and exists (
          select 1 from public.vanluc_contacts c
          where c.user_id = (select auth.uid()) and c.contact_user_id = s.author_id
        ))
      )
  )
);

create policy "Authors can see views unless invisible mode is on"
on public.yootushii_status_views for select to authenticated
using (
  exists (
    select 1 from public.yootushii_statuses s
    where s.id = status_id and s.author_id = (select auth.uid())
  )
  and not exists (
    select 1 from public.yootushii_status_preferences p
    where p.user_id = (select auth.uid()) and p.invisible_mode = true
  )
);

create policy "Visible status reactions can be read"
on public.yootushii_status_reactions for select to authenticated
using (
  exists (
    select 1 from public.yootushii_statuses s
    where s.id = status_id and s.expires_at > now()
      and (
        s.author_id = (select auth.uid())
        or s.audience = 'community'
        or (s.audience = 'contacts' and exists (
          select 1 from public.vanluc_contacts c
          where c.user_id = (select auth.uid()) and c.contact_user_id = s.author_id
        ))
      )
  )
);

create policy "Users react to visible statuses"
on public.yootushii_status_reactions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.yootushii_statuses s
    where s.id = status_id and s.author_id <> (select auth.uid()) and s.expires_at > now()
      and (
        s.audience = 'community'
        or (s.audience = 'contacts' and exists (
          select 1 from public.vanluc_contacts c
          where c.user_id = (select auth.uid()) and c.contact_user_id = s.author_id
        ))
      )
  )
);

create policy "Users update or remove own status reactions"
on public.yootushii_status_reactions for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users delete own status reactions"
on public.yootushii_status_reactions for delete to authenticated
using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.yootushii_status_preferences to authenticated;
grant select, insert, update, delete on public.yootushii_statuses to authenticated;
grant select, insert on public.yootushii_status_views to authenticated;
grant select, insert, update, delete on public.yootushii_status_reactions to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'yootushii-status-media',
  'yootushii-status-media',
  false,
  52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Yootushii status media upload by owner"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'yootushii-status-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.yootushii_statuses s
    where s.id::text = (storage.foldername(name))[2]
      and s.author_id = (select auth.uid())
  )
);

create policy "Yootushii status media read when status is visible"
on storage.objects for select to authenticated
using (
  bucket_id = 'yootushii-status-media'
  and exists (
    select 1 from public.yootushii_statuses s
    where s.media_path = name and s.expires_at > now()
      and (
        s.author_id = (select auth.uid())
        or s.audience = 'community'
        or (s.audience = 'contacts' and exists (
          select 1 from public.vanluc_contacts c
          where c.user_id = (select auth.uid()) and c.contact_user_id = s.author_id
        ))
      )
  )
);

create policy "Yootushii status media delete by owner"
on storage.objects for delete to authenticated
using (
  bucket_id = 'yootushii-status-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'yootushii_statuses'
  ) then
    alter publication supabase_realtime add table public.yootushii_statuses;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'yootushii_status_reactions'
  ) then
    alter publication supabase_realtime add table public.yootushii_status_reactions;
  end if;
end $$;
