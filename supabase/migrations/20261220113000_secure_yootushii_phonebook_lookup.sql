-- Secure phonebook lookup for YootushiiApp.
-- The public RPC is SECURITY INVOKER; the private helper is the only
-- privileged path to auth.users and requires an authenticated caller.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.yootushii_resolve_phonebook_contacts(p_phone_numbers text[])
returns table (
  normalized_phone text,
  is_contact boolean,
  user_id uuid,
  display_name text,
  handle text,
  has_pending_request boolean
)
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para buscar contactos.';
  end if;

  if p_phone_numbers is null or cardinality(p_phone_numbers) = 0 then
    return;
  end if;

  if cardinality(p_phone_numbers) > 500 then
    raise exception 'Puedes comprobar hasta 500 números por búsqueda.';
  end if;

  return query
  with requested as (
    select distinct
      case
        when length(regexp_replace(coalesce(raw_phone, ''), '[^0-9]', '', 'g')) = 10
          then '57' || regexp_replace(raw_phone, '[^0-9]', '', 'g')
        else regexp_replace(raw_phone, '[^0-9]', '', 'g')
      end as phone_digits
    from unnest(p_phone_numbers) as raw_phone
    where length(regexp_replace(coalesce(raw_phone, ''), '[^0-9]', '', 'g')) between 10 and 15
  ),
  matched as (
    select
      regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') as phone_digits,
      u.id as matched_user_id
    from auth.users u
    join requested r
      on regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') = r.phone_digits
    where u.id <> v_uid
  )
  select
    m.phone_digits,
    exists (
      select 1 from public.vanluc_contacts c
      where c.user_id = v_uid and c.contact_user_id = m.matched_user_id
    ),
    m.matched_user_id,
    coalesce(nullif(p.full_name, ''), nullif(p.username, ''), 'Usuario de Yootushii'),
    h.handle,
    exists (
      select 1 from public.vanluc_contact_requests cr
      where cr.status = 'pending'
        and (
          (cr.sender_id = v_uid and cr.recipient_id = m.matched_user_id)
          or (cr.sender_id = m.matched_user_id and cr.recipient_id = v_uid)
        )
    )
  from matched m
  left join public.yootushii_profiles p on p.user_id = m.matched_user_id
  left join public.vanluc_handles h on h.user_id = m.matched_user_id;
end;
$$;

revoke all on function private.yootushii_resolve_phonebook_contacts(text[]) from public, anon;
grant execute on function private.yootushii_resolve_phonebook_contacts(text[]) to authenticated;

create or replace function public.vanluc_resolve_phonebook_contacts(p_phone_numbers text[])
returns table (
  normalized_phone text,
  is_contact boolean,
  user_id uuid,
  display_name text,
  handle text,
  has_pending_request boolean
)
language sql
security invoker
set search_path = pg_catalog, public, private, pg_temp
as $$
  select * from private.yootushii_resolve_phonebook_contacts(p_phone_numbers);
$$;

revoke all on function public.vanluc_resolve_phonebook_contacts(text[]) from public, anon;
grant execute on function public.vanluc_resolve_phonebook_contacts(text[]) to authenticated;
notify pgrst, 'reload schema';
