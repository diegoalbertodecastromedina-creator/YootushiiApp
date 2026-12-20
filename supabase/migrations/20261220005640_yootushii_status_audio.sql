-- Add soundtrack support to Yootushii 24-hour status publications.
-- A separate private bucket preserves the existing image/video MIME allowlist.
alter table public.yootushii_statuses
  add column if not exists audio_path text,
  add column if not exists audio_url text,
  add column if not exists audio_title text;
alter table public.yootushii_statuses
  drop constraint if exists yootushii_status_has_content,
  drop constraint if exists yootushii_status_media_consistency;
alter table public.yootushii_statuses
  add constraint yootushii_status_has_content check (
    nullif(trim(coalesce(body,'')), '') is not null or media_path is not null
    or audio_path is not null or audio_url is not null
  ),
  add constraint yootushii_status_media_consistency check (
    (media_type = 'text' and media_path is null and duration_seconds is null)
    or (media_type = 'image' and media_path is not null and duration_seconds is null)
    or (media_type = 'video' and media_path is not null and duration_seconds between 1 and 180)
  ),
  add constraint yootushii_status_audio_source check (
    (audio_path is null or audio_url is null)
    and (audio_url is null or audio_url ~ '^https://')
  );

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('yootushii-status-audio','yootushii-status-audio',false,20971520,
 array['audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/webm','audio/x-m4a','audio/flac']::text[])
on conflict (id) do nothing;

create policy "Yootushii status audio upload by owner"
on storage.objects for insert to authenticated with check (
 bucket_id='yootushii-status-audio'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists(select 1 from public.yootushii_statuses s
  where s.id::text=(storage.foldername(name))[2] and s.author_id=(select auth.uid())
  and s.audio_path=name)
);

create policy "Yootushii status audio read when status is visible"
on storage.objects for select to authenticated using (
 bucket_id='yootushii-status-audio'
 and exists(select 1 from public.yootushii_statuses s
  where s.audio_path=name and s.expires_at>now()
  and (s.author_id=(select auth.uid()) or s.audience='community'
   or (s.audience='contacts' and exists(select 1 from public.vanluc_contacts c
    where c.user_id=(select auth.uid()) and c.contact_user_id=s.author_id)))
 )
);

create policy "Yootushii status audio delete by owner"
on storage.objects for delete to authenticated using (
 bucket_id='yootushii-status-audio'
 and (storage.foldername(name))[1]=(select auth.uid())::text
);
