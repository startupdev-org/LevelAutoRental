-- Lets logged-in admins do what the site used to do with the service_role key.
-- Run once in Supabase > SQL Editor BEFORE deploying the site without the key.
-- Safe to run again. Existing policies are kept.
begin;

-- 1. Who is an admin (same rule as the site: ADMIN or MODERATOR in "Profiles")
create or replace function public.lvl_is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public."Profiles" p
    where p.id::text = auth.uid()::text
      and upper(p.role::text) in ('ADMIN', 'MODERATOR')
  );
$$;
revoke all on function public.lvl_is_admin() from public;
grant execute on function public.lvl_is_admin() to anon, authenticated, service_role;

-- 2. Nobody can make themselves an admin
create or replace function public.lvl_guard_profile_role()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated')
     and not public.lvl_is_admin()
     and (
       (tg_op = 'INSERT' and upper(coalesce(new.role::text, 'USER')) <> 'USER')
       or (tg_op = 'UPDATE' and new.role is distinct from old.role)
     )
  then
    raise exception 'Not allowed to set the role';
  end if;
  return new;
end;
$$;
drop trigger if exists lvl_guard_profile_role on public."Profiles";
create trigger lvl_guard_profile_role
  before insert or update on public."Profiles"
  for each row execute function public.lvl_guard_profile_role();

-- 3. Cars: admins can add, edit and delete
do $$
begin
  -- If row security was off, anyone could edit cars: turn it on and keep public reading
  if not (select relrowsecurity from pg_class where oid = 'public."Cars"'::regclass) then
    drop policy if exists "lvl cars public read" on public."Cars";
    create policy "lvl cars public read" on public."Cars" for select using (true);
    alter table public."Cars" enable row level security;
  end if;
end $$;
grant select, insert, update, delete on public."Cars" to authenticated;
drop policy if exists "lvl admins manage cars" on public."Cars";
create policy "lvl admins manage cars" on public."Cars"
  for all to authenticated
  using ((select public.lvl_is_admin())) with check ((select public.lvl_is_admin()));

-- 4. Car photos and contracts: admins can upload, replace and delete
drop policy if exists "lvl admins manage car and contract files" on storage.objects;
create policy "lvl admins manage car and contract files" on storage.objects
  for all to authenticated
  using (bucket_id in ('cars', 'contracts') and (select public.lvl_is_admin()))
  with check (bucket_id in ('cars', 'contracts') and (select public.lvl_is_admin()));

-- 5. Sign-up: create the profile of an account that was just registered.
--    The email comes from the account and the role is always USER.
create or replace function public.register_profile(
  p_id uuid, p_first_name text, p_last_name text, p_phone_number text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_email text;
  v_profile jsonb;
begin
  select u.email into v_email
  from auth.users u
  where u.id = p_id and u.created_at > now() - interval '15 minutes';

  if v_email is null then
    raise exception 'Account not found';
  end if;

  insert into public."Profiles" (id, first_name, last_name, email, phone_number, role)
  values (p_id, left(coalesce(p_first_name, ''), 100), left(coalesce(p_last_name, ''), 100),
          v_email, left(coalesce(p_phone_number, ''), 30), 'USER')
  on conflict (id) do nothing;

  update public."BorrowRequest"
  set user_id = p_id, updated_at = now()
  where user_id is null and lower(customer_email) = lower(v_email);

  select to_jsonb(p) into v_profile from public."Profiles" p where p.id::text = p_id::text;
  return v_profile;
end;
$$;
revoke all on function public.register_profile(uuid, text, text, text) from public;
grant execute on function public.register_profile(uuid, text, text, text) to anon, authenticated;

-- 6. The old sign-up function lets the caller choose the role: keep it for the server key only
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'create_user_and_link_borrow_requests'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

commit;

-- Check: every admin must show can_log_in = true
select p.email, p.role, exists (select 1 from auth.users u where u.id::text = p.id::text) as can_log_in
from public."Profiles" p
where upper(p.role::text) in ('ADMIN', 'MODERATOR');
