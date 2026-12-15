create or replace function private.is_active_yootushii_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users where id = (select auth.uid())
  );
$$;

revoke all on function private.is_active_yootushii_user() from public, anon;
grant execute on function private.is_active_yootushii_user() to authenticated;

drop policy if exists "Authenticated members can view public Yootushii profiles" on public.yootushii_profiles;
drop policy if exists "Members can create their own Yootushii profile" on public.yootushii_profiles;
drop policy if exists "Members can update their own Yootushii profile" on public.yootushii_profiles;

create policy "Authenticated active members can view Yootushii profiles"
  on public.yootushii_profiles for select to authenticated
  using ((select private.is_active_yootushii_user()));
create policy "Active members can create their own Yootushii profile"
  on public.yootushii_profiles for insert to authenticated
  with check ((select private.is_active_yootushii_user()) and (select auth.uid()) = user_id);
create policy "Active members can update their own Yootushii profile"
  on public.yootushii_profiles for update to authenticated
  using ((select private.is_active_yootushii_user()) and (select auth.uid()) = user_id)
  with check ((select private.is_active_yootushii_user()) and (select auth.uid()) = user_id);
