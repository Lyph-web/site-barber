alter table public.profiles
  add column notify_news boolean not null default false,
  add column notify_contact boolean not null default false;
grant update (notify_news,notify_contact) on public.profiles to authenticated;

create function barber_private.customer_assured() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    coalesce(auth.jwt()->>'aal','')='aal2' or not exists (
      select 1 from auth.mfa_factors
      where user_id = auth.uid() and status = 'verified'
    )
  )
$$;
revoke all on function barber_private.customer_assured() from public, anon;
grant execute on function barber_private.customer_assured() to authenticated;
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname='public' and rowsecurity loop
    execute format('create policy require_enrolled_factor on public.%I as restrictive for all to authenticated using ((select barber_private.customer_assured())) with check ((select barber_private.customer_assured()))', t);
  end loop;
end $$;
