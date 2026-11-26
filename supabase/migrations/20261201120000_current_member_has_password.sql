create or replace function public.current_member_has_password()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(u.encrypted_password <> '', false)
  from auth.users as u
  where u.id = (select auth.uid());
$$;

revoke all on function public.current_member_has_password() from public, anon;
grant execute on function public.current_member_has_password() to authenticated;
