create or replace function public.vanluc_resolve_phonebook_contacts(p_phone_numbers text[])
returns table(user_id uuid,display_name text,handle text,is_contact boolean,has_pending_request boolean,normalized_phone text)
language plpgsql stable security definer set search_path=public,pg_temp
as $$
declare v_numbers text[];
begin
  if auth.uid() is null then raise exception 'Inicia sesión para buscar contactos.'; end if;
  if p_phone_numbers is null or cardinality(p_phone_numbers)=0 or cardinality(p_phone_numbers)>200 then
    raise exception 'Selecciona entre 1 y 200 números de teléfono.';
  end if;
  select array_agg(distinct normalized) into v_numbers from (
    select case when length(digits)=10 then '57'||digits else digits end normalized
    from unnest(p_phone_numbers) raw_phone
    cross join lateral (select regexp_replace(coalesce(raw_phone,''),'[^0-9]','','g') digits) d
    where length(digits) between 7 and 15
  ) normalized_values;
  if coalesce(cardinality(v_numbers),0)=0 then return; end if;
  return query
  select u.id,coalesce(nullif(trim(p.display_name),''),'Usuario Yootushii'),h.handle,
    exists(select 1 from public.vanluc_contacts c where c.user_id=auth.uid() and c.contact_user_id=u.id),
    exists(select 1 from public.vanluc_contact_requests r where r.status='pending'
      and ((r.sender_id=auth.uid() and r.recipient_id=u.id) or (r.sender_id=u.id and r.recipient_id=auth.uid()))),
    regexp_replace(coalesce(u.phone,''),'[^0-9]','','g')
  from auth.users u
  left join public.profiles p on p.user_id=u.id
  left join public.vanluc_handles h on h.user_id=u.id
  where u.id<>auth.uid() and regexp_replace(coalesce(u.phone,''),'[^0-9]','','g')=any(v_numbers);
end;
$$;
revoke all on function public.vanluc_resolve_phonebook_contacts(text[]) from public,anon;
grant execute on function public.vanluc_resolve_phonebook_contacts(text[]) to authenticated;