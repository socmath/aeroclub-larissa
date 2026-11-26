create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_name text := nullif(btrim(new.raw_user_meta_data ->> 'first_name'), '');
  last_name text := nullif(btrim(new.raw_user_meta_data ->> 'last_name'), '');
  legacy_parts text[];
begin
  if first_name is null and last_name is null then
    legacy_parts := regexp_match(
      btrim(regexp_replace(new.raw_user_meta_data ->> 'full_name', '[[:space:]]+', ' ', 'g')),
      '^([^ ]+)(?: (.*))?$'
    );
    first_name := legacy_parts[1];
    last_name := legacy_parts[2];
  end if;

  insert into public.profiles (id, first_name, last_name)
  values (new.id, first_name, last_name)
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'viewer'::public.app_role)
  on conflict (user_id) do nothing;

  return new;
end;
$$;
