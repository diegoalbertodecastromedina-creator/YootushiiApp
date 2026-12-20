create or replace function public.vanluc_list_my_conversations()
returns table(conversation_id uuid, other_user_id uuid, other_name text, last_message text, last_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id,
         other_member.user_id,
         coalesce(nullif(trim(p.display_name), ''), 'Usuario VANLUC'),
         latest.body,
         coalesce(latest.created_at, c.created_at)
  from public.vanluc_conversations c
  join public.vanluc_conversation_members mine
    on mine.conversation_id = c.id and mine.user_id = auth.uid()
  join public.vanluc_conversation_members other_member
    on other_member.conversation_id = c.id and other_member.user_id <> auth.uid()
  left join public.profiles p on p.user_id = other_member.user_id
  left join lateral (
    select m.body, m.created_at
    from public.vanluc_messages m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) latest on true
  where auth.uid() is not null and c.is_group = false
  order by coalesce(latest.created_at, c.created_at) desc;
$$;
revoke all on function public.vanluc_list_my_conversations() from public,anon;
grant execute on function public.vanluc_list_my_conversations() to authenticated;
