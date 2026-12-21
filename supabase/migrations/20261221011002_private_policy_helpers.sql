-- Retirar os auxiliares de autorização da API pública. As políticas mantêm as referências por OID.
create schema if not exists barber_private;
revoke all on schema barber_private from public;
grant usage on schema barber_private to authenticated, anon;
alter function public.current_user_role() set schema barber_private;
alter function public.current_staff_id() set schema barber_private;
alter function public.is_admin() set schema barber_private;
alter function public.is_staff() set schema barber_private;
create or replace function barber_private.is_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select coalesce(barber_private.current_user_role() in ('manager','owner'),false) $$;
create or replace function barber_private.is_staff() returns boolean
language sql stable security invoker set search_path = ''
as $$ select coalesce(barber_private.current_user_role() in ('barber','manager','owner'),false) $$;
