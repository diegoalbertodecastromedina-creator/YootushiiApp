create table if not exists public.vanluc_group_invitation_batches (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 60),
  conversation_id uuid null references public.vanluc_conversations(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.vanluc_group_invitations (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.vanluc_group_invitation_batches(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz null,
  unique(batch_id, recipient_id),
  check (sender_id <> recipient_id)
);

create index if not exists vanluc_group_invites_recipient_status_idx
  on public.vanluc_group_invitations(recipient_id,status,created_at desc);
create index if not exists vanluc_group_invites_batch_idx
  on public.vanluc_group_invitations(batch_id,created_at);

create table if not exists public.vanluc_group_roles (
  conversation_id uuid not null,
  user_id uuid not null,
  role text not null default 'member' check (role in ('admin','member')),
  created_at timestamptz not null default now(),
  primary key(conversation_id,user_id),
  foreign key(conversation_id,user_id)
    references public.vanluc_conversation_members(conversation_id,user_id) on delete cascade
);

alter table public.vanluc_group_invitation_batches enable row level security;
alter table public.vanluc_group_invitations enable row level security;
alter table public.vanluc_group_roles enable row level security;

drop policy if exists "Group invitation batches visible to participants" on public.vanluc_group_invitation_batches;
create policy "Group invitation batches visible to participants"
on public.vanluc_group_invitation_batches for select to authenticated
using (
  creator_id = (select auth.uid())
  or exists (
    select 1 from public.vanluc_group_invitations i
    where i.batch_id = id and i.recipient_id = (select auth.uid())
  )
);

drop policy if exists "Group invitations visible to sender or recipient" on public.vanluc_group_invitations;
create policy "Group invitations visible to sender or recipient"
on public.vanluc_group_invitations for select to authenticated
using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

drop policy if exists "Users can read their own group role" on public.vanluc_group_roles;
create policy "Users can read their own group role"
on public.vanluc_group_roles for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.vanluc_group_invitation_batches, public.vanluc_group_invitations, public.vanluc_group_roles to authenticated;

create or replace function public.vanluc_create_group_invites(p_title text, p_contact_user_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_batch_id uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para crear un grupo.'; end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 60 then
    raise exception 'El nombre del grupo debe tener entre 1 y 60 caracteres.';
  end if;
  if p_contact_user_ids is null or cardinality(p_contact_user_ids) < 1 or cardinality(p_contact_user_ids) > 30 then
    raise exception 'Selecciona entre 1 y 30 contactos.';
  end if;
  if exists (select 1 from unnest(p_contact_user_ids) x group by x having count(*) > 1) then
    raise exception 'Hay contactos repetidos en la selección.';
  end if;
  if exists (select 1 from unnest(p_contact_user_ids) x where x is null or x = auth.uid()) then
    raise exception 'La selección contiene un contacto no válido.';
  end if;
  if exists (
    select 1 from unnest(p_contact_user_ids) x
    where not exists (select 1 from auth.users u where u.id=x)
       or not exists (select 1 from public.vanluc_contacts c where c.user_id=auth.uid() and c.contact_user_id=x)
       or not exists (select 1 from public.vanluc_contacts c where c.user_id=x and c.contact_user_id=auth.uid())
  ) then
    raise exception 'Solo puedes invitar contactos que hayan aceptado tu solicitud.';
  end if;

  insert into public.vanluc_group_invitation_batches(creator_id,title)
  values(auth.uid(),trim(p_title))
  returning id into v_batch_id;

  insert into public.vanluc_group_invitations(batch_id,sender_id,recipient_id)
  select v_batch_id,auth.uid(),x from unnest(p_contact_user_ids) x;

  return v_batch_id;
end;
$$;

create or replace function public.vanluc_respond_group_invite(p_invitation_id uuid, p_accept boolean)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.vanluc_group_invitations%rowtype;
  v_batch public.vanluc_group_invitation_batches%rowtype;
  v_conversation_id uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para responder.'; end if;
  select * into v_inv from public.vanluc_group_invitations
   where id=p_invitation_id and recipient_id=auth.uid() and status='pending'
   for update;
  if not found then raise exception 'La invitación ya no está disponible.'; end if;

  select * into v_batch from public.vanluc_group_invitation_batches
   where id=v_inv.batch_id for update;
  if not found then raise exception 'El grupo ya no está disponible.'; end if;

  if not p_accept then
    update public.vanluc_group_invitations set status='rejected',responded_at=now() where id=v_inv.id;
    return null;
  end if;

  v_conversation_id := v_batch.conversation_id;
  if v_conversation_id is null then
    insert into public.vanluc_conversations(created_by,is_group,title)
    values(v_batch.creator_id,true,v_batch.title)
    returning id into v_conversation_id;

    insert into public.vanluc_conversation_members(conversation_id,user_id)
    values(v_conversation_id,v_batch.creator_id)
    on conflict do nothing;

    insert into public.vanluc_group_roles(conversation_id,user_id,role)
    values(v_conversation_id,v_batch.creator_id,'admin')
    on conflict (conversation_id,user_id) do update set role='admin';

    update public.vanluc_group_invitation_batches
      set conversation_id=v_conversation_id where id=v_batch.id;
  end if;

  insert into public.vanluc_conversation_members(conversation_id,user_id)
  values(v_conversation_id,auth.uid())
  on conflict do nothing;

  insert into public.vanluc_group_roles(conversation_id,user_id,role)
  values(v_conversation_id,auth.uid(),'member')
  on conflict do nothing;

  update public.vanluc_group_invitations
    set status='accepted',responded_at=now() where id=v_inv.id;

  return v_conversation_id;
end;
$$;

create or replace function public.vanluc_list_my_group_invites()
returns table(
  invitation_id uuid,batch_id uuid,conversation_id uuid,title text,
  sender_id uuid,sender_name text,recipient_id uuid,recipient_name text,
  status text,direction text,created_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select i.id,i.batch_id,b.conversation_id,b.title,
    i.sender_id,coalesce(nullif(trim(sp.display_name),''),'Usuario Yootushii'),
    i.recipient_id,coalesce(nullif(trim(rp.display_name),''),'Usuario Yootushii'),
    i.status,
    case when i.recipient_id=auth.uid() then 'incoming' else 'outgoing' end,
    i.created_at
  from public.vanluc_group_invitations i
  join public.vanluc_group_invitation_batches b on b.id=i.batch_id
  left join public.profiles sp on sp.user_id=i.sender_id
  left join public.profiles rp on rp.user_id=i.recipient_id
  where auth.uid() is not null and (i.sender_id=auth.uid() or i.recipient_id=auth.uid())
  order by i.created_at desc;
$$;

create or replace function public.vanluc_list_my_groups()
returns table(
  conversation_id uuid,title text,created_at timestamptz,last_message text,last_at timestamptz,
  member_count bigint,my_role text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id,c.title,c.created_at,latest.body,
    coalesce(latest.created_at,c.created_at),
    (select count(*) from public.vanluc_conversation_members m2 where m2.conversation_id=c.id),
    coalesce(r.role,'member')
  from public.vanluc_conversations c
  join public.vanluc_conversation_members mine on mine.conversation_id=c.id and mine.user_id=auth.uid()
  left join public.vanluc_group_roles r on r.conversation_id=c.id and r.user_id=auth.uid()
  left join lateral (
    select m.body,m.created_at from public.vanluc_messages m
    where m.conversation_id=c.id order by m.created_at desc limit 1
  ) latest on true
  where auth.uid() is not null and c.is_group=true
  order by coalesce(latest.created_at,c.created_at) desc;
$$;

create or replace function public.vanluc_list_group_members(p_conversation_id uuid)
returns table(user_id uuid,display_name text,avatar_url text,role text,joined_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.user_id,coalesce(nullif(trim(p.display_name),''),'Participante'),
    p.avatar_url,coalesce(r.role,'member'),m.joined_at
  from public.vanluc_conversation_members m
  join public.vanluc_conversations c on c.id=m.conversation_id and c.is_group=true
  left join public.profiles p on p.user_id=m.user_id
  left join public.vanluc_group_roles r on r.conversation_id=m.conversation_id and r.user_id=m.user_id
  where m.conversation_id=p_conversation_id
    and auth.uid() is not null
    and exists(select 1 from public.vanluc_conversation_members mine
      where mine.conversation_id=p_conversation_id and mine.user_id=auth.uid())
  order by case when r.role='admin' then 0 else 1 end,m.joined_at;
$$;

revoke all on function public.vanluc_create_group_invites(text,uuid[]) from public,anon;
revoke all on function public.vanluc_respond_group_invite(uuid,boolean) from public,anon;
revoke all on function public.vanluc_list_my_group_invites() from public,anon;
revoke all on function public.vanluc_list_my_groups() from public,anon;
revoke all on function public.vanluc_list_group_members(uuid) from public,anon;
grant execute on function public.vanluc_create_group_invites(text,uuid[]) to authenticated;
grant execute on function public.vanluc_respond_group_invite(uuid,boolean) to authenticated;
grant execute on function public.vanluc_list_my_group_invites() to authenticated;
grant execute on function public.vanluc_list_my_groups() to authenticated;
grant execute on function public.vanluc_list_group_members(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='vanluc_group_invitations') then
    alter publication supabase_realtime add table public.vanluc_group_invitations;
  end if;
end $$;
