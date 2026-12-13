-- YootushiiApp GROUPS MVP — SECOND-TRANCHE MANAGEMENT RPC REVIEW DRAFT
-- STATUS: NOT EXECUTED. NOT DEPLOYABLE. REVIEW ONLY.
-- Depends on GROUPS-MVP-SQL-REVIEW-DRAFT.sql being reviewed and approved first.
-- Target Supabase project is shared with VANLUC MUSIC. Never run without
-- explicit user approval after disposable-environment tests.
--
-- Adds:
--   vanluc_get_group_details(uuid)
--   vanluc_update_group_title(uuid,text)
--   vanluc_add_group_members(uuid,uuid[])
--   vanluc_remove_group_member(uuid,uuid)
--   vanluc_transfer_group_admin(uuid,uuid)
--   vanluc_leave_group(uuid)
--
-- Security/ownership gate:
--   Existing chat SECURITY DEFINER functions were observed owned by postgres,
--   whose role currently has BYPASSRLS. This draft requires privileged reads
--   of membership rows because current RLS exposes only the caller's own row.
--   Before deployment, prove the migration/function owner and its privileges
--   in a disposable project. Do not assume the owner will be postgres.
--   Do not solve an ownership failure by weakening table RLS or broadening
--   client table grants.
--
-- Product decisions still provisional:
--   * maximum 50 participants total (creator included);
--   * group title length 2..60 characters;
--   * exactly one administrator at a time;
--   * creator cannot be removed; creator may leave only after handoff.
--
-- This file intentionally does not alter existing RPCs, RLS policies,
-- table grants, Realtime publications, triggers, or client code.

begin;

-- 1. Read group metadata and participants.
create or replace function public.vanluc_get_group_details(
  p_conversation_id uuid
)
returns table (
  conversation_id uuid,
  title text,
  created_by uuid,
  created_at timestamptz,
  member_id uuid,
  display_name text,
  role text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  if not exists (
    select 1
    from public.vanluc_conversations c
    join public.vanluc_conversation_members m
      on m.conversation_id = c.id
    join public.vanluc_conversation_member_roles r
      on r.conversation_id = m.conversation_id
     and r.user_id = m.user_id
    where c.id = p_conversation_id
      and c.is_group = true
      and m.user_id = v_actor
  ) then
    raise exception 'No tienes acceso a este grupo.';
  end if;

  return query
  select
    c.id,
    c.title,
    c.created_by,
    c.created_at,
    m.user_id,
    coalesce(nullif(trim(p.display_name), ''), 'Usuario Yootushii'),
    r.role,
    m.joined_at
  from public.vanluc_conversations c
  join public.vanluc_conversation_members m
    on m.conversation_id = c.id
  join public.vanluc_conversation_member_roles r
    on r.conversation_id = m.conversation_id
   and r.user_id = m.user_id
  left join public.profiles p
    on p.user_id = m.user_id
  where c.id = p_conversation_id
    and c.is_group = true
  order by
    case when r.role = 'admin' then 0 else 1 end,
    m.joined_at,
    m.user_id;
end;
$function$;

revoke all on function public.vanluc_get_group_details(uuid)
  from public, anon;
grant execute on function public.vanluc_get_group_details(uuid)
  to authenticated;


-- 2. Rename a group. Only its current administrator may do so.
create or replace function public.vanluc_update_group_title(
  p_conversation_id uuid,
  p_title text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_title text := nullif(trim(p_title), '');
  v_locked_id uuid;
begin
  if v_actor is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  if v_title is null or char_length(v_title) < 2 or char_length(v_title) > 60 then
    raise exception 'El nombre del grupo debe tener entre 2 y 60 caracteres.';
  end if;

  select c.id into v_locked_id
  from public.vanluc_conversations c
  where c.id = p_conversation_id
    and c.is_group = true
  for update;

  if v_locked_id is null then
    raise exception 'No se encontró el grupo.';
  end if;

  if not exists (
    select 1
    from public.vanluc_conversation_members m
    join public.vanluc_conversation_member_roles r
      on r.conversation_id = m.conversation_id
     and r.user_id = m.user_id
    where m.conversation_id = p_conversation_id
      and m.user_id = v_actor
      and r.role = 'admin'
  ) then
    raise exception 'Solo el administrador puede cambiar el nombre.';
  end if;

  update public.vanluc_conversations
  set title = v_title
  where id = p_conversation_id
    and is_group = true;

  return true;
end;
$function$;

revoke all on function public.vanluc_update_group_title(uuid, text)
  from public, anon;
grant execute on function public.vanluc_update_group_title(uuid, text)
  to authenticated;


-- 3. Add accepted contacts atomically. p_member_ids contains other users only.
create or replace function public.vanluc_add_group_members(
  p_conversation_id uuid,
  p_member_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_locked_id uuid;
  v_input_count integer;
  v_unique_count integer;
  v_current_count integer;
  v_added_count integer;
begin
  if v_actor is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  if p_member_ids is null then
    raise exception 'Selecciona al menos un contacto.';
  end if;

  select count(*), count(distinct x.member_id)
    into v_input_count, v_unique_count
  from unnest(p_member_ids) as x(member_id);

  if v_input_count < 1
     or v_input_count <> v_unique_count
     or exists (
       select 1 from unnest(p_member_ids) as x(member_id)
       where x.member_id is null or x.member_id = v_actor
     ) then
    raise exception 'La lista de participantes no es válida.';
  end if;

  select c.id into v_locked_id
  from public.vanluc_conversations c
  where c.id = p_conversation_id
    and c.is_group = true
  for update;

  if v_locked_id is null then
    raise exception 'No se encontró el grupo.';
  end if;

  if not exists (
    select 1
    from public.vanluc_conversation_members m
    join public.vanluc_conversation_member_roles r
      on r.conversation_id = m.conversation_id
     and r.user_id = m.user_id
    where m.conversation_id = p_conversation_id
      and m.user_id = v_actor
      and r.role = 'admin'
  ) then
    raise exception 'Solo el administrador puede añadir participantes.';
  end if;

  if exists (
    select 1
    from unnest(p_member_ids) as x(member_id)
    join public.vanluc_conversation_members existing_member
      on existing_member.conversation_id = p_conversation_id
     and existing_member.user_id = x.member_id
  ) then
    raise exception 'Uno o más contactos ya pertenecen al grupo.';
  end if;

  if exists (
    select 1
    from unnest(p_member_ids) as x(member_id)
    where not exists (
      select 1
      from public.vanluc_contacts own_contact
      join public.vanluc_contacts reciprocal_contact
        on reciprocal_contact.user_id = own_contact.contact_user_id
       and reciprocal_contact.contact_user_id = own_contact.user_id
      where own_contact.user_id = v_actor
        and own_contact.contact_user_id = x.member_id
    )
  ) then
    raise exception 'Todos los participantes deben ser contactos aceptados.';
  end if;

  select count(*) into v_current_count
  from public.vanluc_conversation_members m
  where m.conversation_id = p_conversation_id;

  -- 50 total including current members; product cap is still provisional.
  if v_current_count + v_input_count > 50 then
    raise exception 'El grupo no puede superar 50 participantes.';
  end if;

  insert into public.vanluc_conversation_members (conversation_id, user_id)
  select p_conversation_id, x.member_id
  from unnest(p_member_ids) as x(member_id);

  insert into public.vanluc_conversation_member_roles
    (conversation_id, user_id, role)
  select p_conversation_id, x.member_id, 'member'
  from unnest(p_member_ids) as x(member_id);

  get diagnostics v_added_count = row_count;
  return v_added_count;
end;
$function$;

revoke all on function public.vanluc_add_group_members(uuid, uuid[])
  from public, anon;
grant execute on function public.vanluc_add_group_members(uuid, uuid[])
  to authenticated;


-- 4. Remove an ordinary member. Creator and administrator cannot be removed.
create or replace function public.vanluc_remove_group_member(
  p_conversation_id uuid,
  p_member_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_creator uuid;
  v_locked_id uuid;
  v_target_role text;
begin
  if v_actor is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  if p_member_id is null or p_member_id = v_actor then
    raise exception 'El participante seleccionado no es válido.';
  end if;

  select c.id, c.created_by into v_locked_id, v_creator
  from public.vanluc_conversations c
  where c.id = p_conversation_id
    and c.is_group = true
  for update;

  if v_locked_id is null then
    raise exception 'No se encontró el grupo.';
  end if;

  if not exists (
    select 1
    from public.vanluc_conversation_members m
    join public.vanluc_conversation_member_roles r
      on r.conversation_id = m.conversation_id
     and r.user_id = m.user_id
    where m.conversation_id = p_conversation_id
      and m.user_id = v_actor
      and r.role = 'admin'
  ) then
    raise exception 'Solo el administrador puede retirar participantes.';
  end if;

  select r.role into v_target_role
  from public.vanluc_conversation_members m
  join public.vanluc_conversation_member_roles r
    on r.conversation_id = m.conversation_id
   and r.user_id = m.user_id
  where m.conversation_id = p_conversation_id
    and m.user_id = p_member_id;

  if not found then
    raise exception 'El participante no pertenece al grupo.';
  end if;

  if p_member_id = v_creator or v_target_role <> 'member' then
    raise exception 'El creador o administrador no puede ser retirado.';
  end if;

  delete from public.vanluc_conversation_members
  where conversation_id = p_conversation_id
    and user_id = p_member_id;

  return true;
end;
$function$;

revoke all on function public.vanluc_remove_group_member(uuid, uuid)
  from public, anon;
grant execute on function public.vanluc_remove_group_member(uuid, uuid)
  to authenticated;


-- 5. Transfer the single administrator role to an existing ordinary member.
create or replace function public.vanluc_transfer_group_admin(
  p_conversation_id uuid,
  p_new_admin_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_locked_id uuid;
  v_target_role text;
  v_updated_count integer;
begin
  if v_actor is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  if p_new_admin_id is null or p_new_admin_id = v_actor then
    raise exception 'Selecciona otro participante para transferir la administración.';
  end if;

  select c.id into v_locked_id
  from public.vanluc_conversations c
  where c.id = p_conversation_id
    and c.is_group = true
  for update;

  if v_locked_id is null then
    raise exception 'No se encontró el grupo.';
  end if;

  if not exists (
    select 1
    from public.vanluc_conversation_members m
    join public.vanluc_conversation_member_roles r
      on r.conversation_id = m.conversation_id
     and r.user_id = m.user_id
    where m.conversation_id = p_conversation_id
      and m.user_id = v_actor
      and r.role = 'admin'
  ) then
    raise exception 'Solo el administrador actual puede transferir el cargo.';
  end if;

  select r.role into v_target_role
  from public.vanluc_conversation_members m
  join public.vanluc_conversation_member_roles r
    on r.conversation_id = m.conversation_id
   and r.user_id = m.user_id
  where m.conversation_id = p_conversation_id
    and m.user_id = p_new_admin_id;

  if not found or v_target_role <> 'member' then
    raise exception 'El nuevo administrador debe ser un miembro actual.';
  end if;

  -- The intended model has exactly one administrator. If historical or
  -- manual changes left inconsistent roles, stop instead of compounding it.
  if (
    select count(*)
    from public.vanluc_conversation_member_roles r
    where r.conversation_id = p_conversation_id
      and r.role = 'admin'
  ) <> 1 then
    raise exception 'La administración del grupo requiere revisión antes de transferirse.';
  end if;

  -- Demote first, then promote. This ordering is required by the partial
  -- unique index that enforces at most one admin per conversation. Both
  -- updates run in this function's transaction: if promotion fails, the
  -- demotion rolls back and the original admin remains in place.
  update public.vanluc_conversation_member_roles
  set role = 'member', updated_at = now()
  where conversation_id = p_conversation_id
    and user_id = v_actor
    and role = 'admin';

  get diagnostics v_updated_count = row_count;
  if v_updated_count <> 1 then
    raise exception 'No fue posible liberar la administración actual.';
  end if;

  update public.vanluc_conversation_member_roles
  set role = 'admin', updated_at = now()
  where conversation_id = p_conversation_id
    and user_id = p_new_admin_id
    and role = 'member';

  get diagnostics v_updated_count = row_count;
  if v_updated_count <> 1 then
    raise exception 'No fue posible asignar la nueva administración.';
  end if;

  return true;
end;
$function$;

revoke all on function public.vanluc_transfer_group_admin(uuid, uuid)
  from public, anon;
grant execute on function public.vanluc_transfer_group_admin(uuid, uuid)
  to authenticated;


-- 6. Leave a group. Never deletes the group or its message history.
create or replace function public.vanluc_leave_group(
  p_conversation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_locked_id uuid;
  v_actor_role text;
  v_admin_count integer;
begin
  if v_actor is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  select c.id into v_locked_id
  from public.vanluc_conversations c
  where c.id = p_conversation_id
    and c.is_group = true
  for update;

  if v_locked_id is null then
    raise exception 'No se encontró el grupo.';
  end if;

  select r.role into v_actor_role
  from public.vanluc_conversation_members m
  join public.vanluc_conversation_member_roles r
    on r.conversation_id = m.conversation_id
   and r.user_id = m.user_id
  where m.conversation_id = p_conversation_id
    and m.user_id = v_actor;

  if not found then
    raise exception 'No perteneces a este grupo.';
  end if;

  if v_actor_role = 'admin' then
    select count(*) into v_admin_count
    from public.vanluc_conversation_member_roles r
    where r.conversation_id = p_conversation_id
      and r.role = 'admin';

    if v_admin_count <= 1 then
      raise exception 'Transfiere la administración antes de salir del grupo.';
    end if;
  end if;

  delete from public.vanluc_conversation_members
  where conversation_id = p_conversation_id
    and user_id = v_actor;

  return true;
end;
$function$;

revoke all on function public.vanluc_leave_group(uuid)
  from public, anon;
grant execute on function public.vanluc_leave_group(uuid)
  to authenticated;

commit;

-- READ-ONLY ACL CHECKS (only after an approved deployment):
-- select has_function_privilege('anon',
--   'public.vanluc_get_group_details(uuid)', 'EXECUTE') as anon_can_execute;
-- select has_function_privilege('authenticated',
--   'public.vanluc_get_group_details(uuid)', 'EXECUTE') as auth_can_execute;
-- Repeat for each RPC. Expected: anon=false, authenticated=true.
--
-- Required before deployment:
-- 1. Validate compilation in a disposable project with the same schema.
-- 2. Verify SECURITY DEFINER owner, BYPASSRLS, table ownership and ACLs.
-- 3. Test with real JWTs for admin, member, non-member and anonymous users.
-- 4. Test concurrent add/transfer/leave operations and role consistency.
-- 5. Verify direct chats, one-to-one calls, RLS and message history regressions.
-- 6. Review the provisional cap/title constraints with product owner.
--
-- IMPORTANT: no SQL in this file has been executed.
