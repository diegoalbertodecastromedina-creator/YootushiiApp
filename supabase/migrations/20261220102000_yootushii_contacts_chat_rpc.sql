-- YootushiiApp: RPCs de contactos y mensajería sobre el esquema propio de perfiles.
-- Mantiene los nombres vanluc_* heredados para compatibilidad del runtime extraído.
create or replace function public.vanluc_get_my_handle()
returns text language sql stable security definer set search_path = public, pg_temp
as $$ select h.handle from public.vanluc_handles h where h.user_id=(select auth.uid()); $$;

create or replace function public.vanluc_set_handle(p_handle text)
returns text language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_handle text;
begin
  if (select auth.uid()) is null then raise exception 'Inicia sesión para crear tu identificador.'; end if;
  v_handle:=lower(regexp_replace(trim(coalesce(p_handle,'')),'^@',''));
  if v_handle !~ '^[a-z0-9_]{3,20}$' then raise exception 'Usa de 3 a 20 caracteres: letras sin tilde, números o guion bajo.'; end if;
  begin
    insert into public.vanluc_handles(user_id,handle,updated_at) values((select auth.uid()),v_handle,now())
    on conflict(user_id) do update set handle=excluded.handle,updated_at=now();
  exception when unique_violation then raise exception 'Ese identificador ya está ocupado. Prueba con otro.';
  end;
  return v_handle;
end; $$;

create or replace function public.vanluc_list_my_contacts()
returns table(contact_user_id uuid,display_name text,handle text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select c.contact_user_id,coalesce(nullif(trim(p.full_name),''),'Miembro Yootushii'),h.handle
  from public.vanluc_contacts c
  left join public.yootushii_profiles p on p.user_id=c.contact_user_id
  left join public.vanluc_handles h on h.user_id=c.contact_user_id
  where c.user_id=(select auth.uid()) order by p.full_name nulls last;
$$;

create or replace function public.vanluc_list_contact_requests()
returns table(request_id uuid,sender_id uuid,sender_name text,sender_handle text,requested_at timestamptz)
language sql stable security definer set search_path = public, pg_temp
as $$
  select r.id,r.sender_id,coalesce(nullif(trim(p.full_name),''),'Miembro Yootushii'),h.handle,r.created_at
  from public.vanluc_contact_requests r
  left join public.yootushii_profiles p on p.user_id=r.sender_id
  left join public.vanluc_handles h on h.user_id=r.sender_id
  where r.recipient_id=(select auth.uid()) and r.status='pending' order by r.created_at desc;
$$;

create or replace function public.vanluc_find_people(p_query text)
returns table(user_id uuid,display_name text,handle text,relationship_status text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select p.user_id,coalesce(nullif(trim(p.full_name),''),'Miembro Yootushii'),coalesce(h.handle,p.username),
    case
      when exists(select 1 from public.vanluc_contacts c where c.user_id=(select auth.uid()) and c.contact_user_id=p.user_id) then 'contact'
      when exists(select 1 from public.vanluc_contact_requests r where r.sender_id=(select auth.uid()) and r.recipient_id=p.user_id and r.status='pending') then 'outgoing_pending'
      when exists(select 1 from public.vanluc_contact_requests r where r.sender_id=p.user_id and r.recipient_id=(select auth.uid()) and r.status='pending') then 'incoming_pending'
      else 'none' end
  from public.yootushii_profiles p left join public.vanluc_handles h on h.user_id=p.user_id
  where (select auth.uid()) is not null and p.user_id<>(select auth.uid()) and length(trim(coalesce(p_query,'')))>=2
    and (p.full_name ilike '%'||trim(p_query)||'%' or p.username=lower(regexp_replace(trim(p_query),'^@','')) or h.handle=lower(regexp_replace(trim(p_query),'^@','')))
  order by p.full_name limit 20;
$$;

create or replace function public.vanluc_send_contact_request(p_target_user_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Inicia sesión para continuar.'; end if;
  if p_target_user_id is null or p_target_user_id=(select auth.uid()) then raise exception 'No puedes agregarte a ti mismo.'; end if;
  if not exists(select 1 from auth.users where id=p_target_user_id) then raise exception 'No encontramos esa cuenta.'; end if;
  if exists(select 1 from public.vanluc_contacts where user_id=(select auth.uid()) and contact_user_id=p_target_user_id) then raise exception 'Esta persona ya está en tus contactos.'; end if;
  if exists(select 1 from public.vanluc_contact_requests where sender_id=p_target_user_id and recipient_id=(select auth.uid()) and status='pending') then raise exception 'Esta persona ya te envió una solicitud. Revísala en Solicitudes recibidas.'; end if;
  insert into public.vanluc_contact_requests(sender_id,recipient_id) values((select auth.uid()),p_target_user_id) returning id into v_id;
  return v_id;
exception when unique_violation then raise exception 'Ya enviaste una solicitud a esta persona.';
end; $$;

create or replace function public.vanluc_respond_contact_request(p_request_id uuid,p_accept boolean)
returns boolean language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_sender uuid;
begin
  if (select auth.uid()) is null then raise exception 'Inicia sesión para continuar.'; end if;
  select sender_id into v_sender from public.vanluc_contact_requests
  where id=p_request_id and recipient_id=(select auth.uid()) and status='pending' for update;
  if v_sender is null then raise exception 'La solicitud ya no está disponible.'; end if;
  update public.vanluc_contact_requests set status=case when p_accept then 'accepted' else 'rejected' end,updated_at=now() where id=p_request_id;
  if p_accept then
    insert into public.vanluc_contacts(user_id,contact_user_id) values((select auth.uid()),v_sender),(v_sender,(select auth.uid())) on conflict do nothing;
  end if;
  return true;
end; $$;

create or replace function public.vanluc_start_direct_chat(p_target_user_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_conversation_id uuid; v_existing uuid;
begin
  if (select auth.uid()) is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_target_user_id is null or p_target_user_id=(select auth.uid()) then raise exception 'Selecciona otra cuenta.'; end if;
  if not exists(select 1 from public.vanluc_contacts where user_id=(select auth.uid()) and contact_user_id=p_target_user_id)
     or not exists(select 1 from public.vanluc_contacts where user_id=p_target_user_id and contact_user_id=(select auth.uid())) then
    raise exception 'Primero deben aceptar la solicitud de contacto.';
  end if;
  select c.id into v_existing from public.vanluc_conversations c
  join public.vanluc_conversation_members a on a.conversation_id=c.id and a.user_id=(select auth.uid())
  join public.vanluc_conversation_members b on b.conversation_id=c.id and b.user_id=p_target_user_id
  where c.is_group=false and (select count(*) from public.vanluc_conversation_members x where x.conversation_id=c.id)=2
  order by c.created_at desc limit 1;
  if v_existing is not null then return v_existing; end if;
  insert into public.vanluc_conversations(created_by,is_group) values((select auth.uid()),false) returning id into v_conversation_id;
  insert into public.vanluc_conversation_members(conversation_id,user_id) values(v_conversation_id,(select auth.uid())),(v_conversation_id,p_target_user_id);
  return v_conversation_id;
end; $$;

create or replace function public.vanluc_list_my_conversations()
returns table(conversation_id uuid,other_user_id uuid,other_name text,last_message text,last_at timestamptz)
language sql stable security definer set search_path = public, pg_temp
as $$
  select c.id,other_member.user_id,coalesce(nullif(trim(p.full_name),''),'Miembro Yootushii'),latest.body,coalesce(latest.created_at,c.created_at)
  from public.vanluc_conversations c
  join public.vanluc_conversation_members mine on mine.conversation_id=c.id and mine.user_id=(select auth.uid())
  join public.vanluc_conversation_members other_member on other_member.conversation_id=c.id and other_member.user_id<>(select auth.uid())
  left join public.yootushii_profiles p on p.user_id=other_member.user_id
  left join lateral (select m.body,m.created_at from public.vanluc_messages m where m.conversation_id=c.id order by m.created_at desc limit 1) latest on true
  where (select auth.uid()) is not null and c.is_group=false order by coalesce(latest.created_at,c.created_at) desc;
$$;

create or replace function public.vanluc_get_chat_peer(p_conversation_id uuid)
returns uuid language sql stable security definer set search_path = public, pg_temp
as $$
  select m.user_id from public.vanluc_conversation_members m
  where m.conversation_id=p_conversation_id and m.user_id<>(select auth.uid())
    and exists(select 1 from public.vanluc_conversation_members mine where mine.conversation_id=p_conversation_id and mine.user_id=(select auth.uid()))
  order by m.joined_at limit 1;
$$;

revoke all on function public.vanluc_get_my_handle() from public,anon;
revoke all on function public.vanluc_set_handle(text) from public,anon;
revoke all on function public.vanluc_list_my_contacts() from public,anon;
revoke all on function public.vanluc_list_contact_requests() from public,anon;
revoke all on function public.vanluc_find_people(text) from public,anon;
revoke all on function public.vanluc_send_contact_request(uuid) from public,anon;
revoke all on function public.vanluc_respond_contact_request(uuid,boolean) from public,anon;
revoke all on function public.vanluc_start_direct_chat(uuid) from public,anon;
revoke all on function public.vanluc_list_my_conversations() from public,anon;
revoke all on function public.vanluc_get_chat_peer(uuid) from public,anon;
grant execute on function public.vanluc_get_my_handle(),public.vanluc_set_handle(text),public.vanluc_list_my_contacts(),
  public.vanluc_list_contact_requests(),public.vanluc_find_people(text),public.vanluc_send_contact_request(uuid),
  public.vanluc_respond_contact_request(uuid,boolean),public.vanluc_start_direct_chat(uuid),
  public.vanluc_list_my_conversations(),public.vanluc_get_chat_peer(uuid) to authenticated;
notify pgrst,'reload schema';
