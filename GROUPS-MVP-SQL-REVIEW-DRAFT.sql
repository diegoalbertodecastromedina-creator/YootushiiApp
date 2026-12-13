-- YootUSHIIAPP GROUPS MVP — SQL REVIEW DRAFT ONLY
-- Status: NOT EXECUTED. NOT A DEPLOYABLE MIGRATION.
-- Target project is shared with VANLUC MUSIC. Do not run without explicit approval.
-- Base schema inspected read-only on 2026-12-13.
--
-- This first tranche is intentionally limited to:
--   1) auxiliary member-role table (no direct client table access),
--   2) new direct-chat list RPC (old RPC remains untouched),
--   3) group list RPC,
--   4) create-group RPC.
--
-- Still required before deployment:
--   * verify owner/role behavior and effective grants in a disposable Supabase project,
--   * inspect all function/table dependencies and current ACLs again,
--   * implement + test detail/member-management RPCs,
--   * implement a private group-change notification design,
--   * run two-member, non-member, anon, direct-chat and call regression tests.
--
-- Design constraints from live schema:
--   vanluc_conversation_members PK (conversation_id,user_id)
--   RLS only exposes a user's own membership row.
--   Existing list_my_conversations() is SECURITY DEFINER and returns each
--   other member without filtering is_group; preserve its signature/behavior.
--   Existing direct call flow uses vanluc_get_chat_peer(); do not pass groups to it.
--
-- SECURITY NOTE:
-- Existing SECURITY DEFINER functions in public were observed EXECUTABLE by
-- anon and authenticated. Several bodies check auth.uid(), but this draft does
-- not copy that broad ACL. Every new RPC below checks auth.uid(), sets an empty
-- search_path, qualifies object names, revokes PUBLIC/anon, and grants only
-- authenticated. This does not remediate any pre-existing function ACL.

begin;

-- A. Roles are stored separately so existing direct-chat membership rows and
-- their constraints/consumers remain unchanged.
create table public.vanluc_conversation_member_roles (
  conversation_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vanluc_conversation_member_roles_pkey
    primary key (conversation_id, user_id),
  constraint vanluc_conversation_member_roles_membership_fkey
    foreign key (conversation_id, user_id)
    references public.vanluc_conversation_members (conversation_id, user_id)
    on delete cascade
);

-- Database-level guard: no group can have two admin rows, even if a future
-- write path accidentally bypasses the reviewed RPC checks. The RPC contract
-- separately preserves at least one admin during normal member operations.
create unique index vanluc_group_single_admin_uidx
  on public.vanluc_conversation_member_roles (conversation_id)
  where role = 'admin';

alter table public.vanluc_conversation_member_roles enable row level security;
-- Deliberately no direct SELECT/INSERT/UPDATE/DELETE policy. Access is via
-- narrowly scoped RPCs only. No grants to client roles.
revoke all on table public.vanluc_conversation_member_roles from public, anon, authenticated;

-- B. Separate direct-chat list. Same output contract the current chat UI reads.
-- SECURITY DEFINER is required for this query because membership RLS exposes
-- only the caller's own membership row. The body enforces auth.uid() membership.
create or replace function public.vanluc_list_my_direct_conversations()
returns table (
  conversation_id uuid,
  other_user_id uuid,
  other_name text,
  last_message text,
  last_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    c.id,
    other_member.user_id,
    coalesce(nullif(trim(p.display_name), ''), 'Usuario Yootushii'),
    latest.body,
    coalesce(latest.created_at, c.created_at)
  from public.vanluc_conversations as c
  join public.vanluc_conversation_members as mine
    on mine.conversation_id = c.id
   and mine.user_id = (select auth.uid())
  join public.vanluc_conversation_members as other_member
    on other_member.conversation_id = c.id
   and other_member.user_id <> (select auth.uid())
  left join public.profiles as p
    on p.user_id = other_member.user_id
  left join lateral (
    select m.body, m.created_at
    from public.vanluc_messages as m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) as latest on true
  where (select auth.uid()) is not null
    and c.is_group = false
    and (select count(*)
         from public.vanluc_conversation_members as member_count
         where member_count.conversation_id = c.id) = 2
  order by coalesce(latest.created_at, c.created_at) desc;
$function$;

revoke all on function public.vanluc_list_my_direct_conversations()
  from public, anon;
grant execute on function public.vanluc_list_my_direct_conversations()
  to authenticated;

-- C. Group list. It returns only groups where caller is a member AND has a
-- role row. A missing role row must be repaired before enabling the UI; it is
-- not silently treated as membership/admin authority.
create or replace function public.vanluc_list_my_groups()
returns table (
  conversation_id uuid,
  title text,
  my_role text,
  participant_count bigint,
  last_message text,
  last_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    c.id,
    c.title,
    mine_role.role,
    (select count(*)
     from public.vanluc_conversation_members as member_count
     where member_count.conversation_id = c.id),
    latest.body,
    coalesce(latest.created_at, c.created_at)
  from public.vanluc_conversations as c
  join public.vanluc_conversation_members as mine
    on mine.conversation_id = c.id
   and mine.user_id = (select auth.uid())
  join public.vanluc_conversation_member_roles as mine_role
    on mine_role.conversation_id = c.id
   and mine_role.user_id = (select auth.uid())
  left join lateral (
    select m.body, m.created_at
    from public.vanluc_messages as m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) as latest on true
  where (select auth.uid()) is not null
    and c.is_group = true
  order by coalesce(latest.created_at, c.created_at) desc;
$function$;

revoke all on function public.vanluc_list_my_groups()
  from public, anon;
grant execute on function public.vanluc_list_my_groups()
  to authenticated;

-- D. Create a group. p_member_ids contains OTHER users only (not the creator).
-- Temporary MVP rule: 1..49 other users (2..50 total including creator).
-- This cap is provisional and must be approved before deployment.
-- Each invited user must already be a reciprocal accepted contact.
create or replace function public.vanluc_create_group(
  p_title text,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid := (select auth.uid());
  v_group_id uuid;
  v_title text := nullif(trim(p_title), '');
  v_count integer;
  v_unique_count integer;
begin
  if v_creator is null then
    raise exception 'Debes iniciar sesión para crear un grupo.';
  end if;

  if v_title is null or char_length(v_title) < 2 or char_length(v_title) > 60 then
    raise exception 'El nombre del grupo debe tener entre 2 y 60 caracteres.';
  end if;

  if p_member_ids is null then
    raise exception 'Selecciona al menos dos contactos.';
  end if;

  select count(*), count(distinct member_id)
    into v_count, v_unique_count
  from unnest(p_member_ids) as ids(member_id);

  if v_count < 1 or v_count > 49 or v_count <> v_unique_count then
    raise exception 'Selecciona entre 1 y 49 contactos distintos.';
  end if;

  if exists (
    select 1
    from unnest(p_member_ids) as ids(member_id)
    where ids.member_id is null or ids.member_id = v_creator
  ) then
    raise exception 'La lista de participantes no es válida.';
  end if;

  if exists (
    select 1
    from unnest(p_member_ids) as ids(member_id)
    where not exists (
      select 1
      from public.vanluc_contacts as own_contact
      join public.vanluc_contacts as reciprocal_contact
        on reciprocal_contact.user_id = own_contact.contact_user_id
       and reciprocal_contact.contact_user_id = own_contact.user_id
      where own_contact.user_id = v_creator
        and own_contact.contact_user_id = ids.member_id
    )
  ) then
    raise exception 'Todos los participantes deben ser contactos aceptados.';
  end if;

  insert into public.vanluc_conversations (created_by, is_group, title)
  values (v_creator, true, v_title)
  returning id into v_group_id;

  insert into public.vanluc_conversation_members (conversation_id, user_id)
  select v_group_id, v_creator
  union all
  select v_group_id, ids.member_id
  from unnest(p_member_ids) as ids(member_id);

  insert into public.vanluc_conversation_member_roles
    (conversation_id, user_id, role)
  select v_group_id, v_creator, 'admin'
  union all
  select v_group_id, ids.member_id, 'member'
  from unnest(p_member_ids) as ids(member_id);

  return v_group_id;
end;
$function$;

revoke all on function public.vanluc_create_group(text, uuid[])
  from public, anon;
grant execute on function public.vanluc_create_group(text, uuid[])
  to authenticated;

commit;

-- READ-ONLY POST-DEPLOYMENT CHECKS (run only after an approved deployment):
-- select * from public.vanluc_list_my_direct_conversations();
-- select * from public.vanluc_list_my_groups();
-- select has_function_privilege('anon',
--   'public.vanluc_create_group(text,uuid[])', 'EXECUTE') as anon_can_execute;
-- select has_function_privilege('authenticated',
--   'public.vanluc_create_group(text,uuid[])', 'EXECUTE') as auth_can_execute;
--
-- Required expected ACL: anon_can_execute=false, auth_can_execute=true.
-- Negative tests must prove non-members cannot list/read groups and an
-- unauthenticated caller cannot create groups. Do not test writes in production.
