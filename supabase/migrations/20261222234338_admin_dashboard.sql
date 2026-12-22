-- Acesso global da equipe exige proprietário, segundo fator e sessão vigente.
-- Os demais perfis continuam com o acesso individual previsto nas políticas.
create function barber_private.admin_assured()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt()->>'aal') = 'aal2', false)
    and exists (select 1 from auth.sessions s where s.user_id = auth.uid()
      and s.id = (auth.jwt()->>'session_id')::uuid)
    and exists (select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified')
$$;
revoke all on function barber_private.admin_assured() from public, anon;
grant execute on function barber_private.admin_assured() to authenticated;

create or replace function barber_private.is_admin()
returns boolean language sql stable security invoker set search_path = '' as $$
  select case when barber_private.current_user_role() = 'owner'
    then barber_private.admin_assured() else false end
$$;
-- is_staff é usado nas permissões globais (inclusive leitura de todos os perfis).
create or replace function barber_private.is_staff()
returns boolean language sql stable security invoker set search_path = '' as $$
  select barber_private.is_admin()
$$;
create or replace function barber_private.current_staff_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.staff where active and profile_id = auth.uid()
    and barber_private.current_user_role() = 'barber'
$$;

-- Leitura limitada a um resumo por sessão. A função não recebe IDs do navegador.
-- O gerente não tem acesso direto aos clientes nem às métricas financeiras globais.
create function barber_private.admin_dashboard()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  viewer public.profiles%rowtype;
  units uuid[];
  label text;
  zone constant text := 'America/Sao_Paulo';
  today date := (now() at time zone zone)::date;
  today_start timestamptz := today::timestamp at time zone zone;
  tomorrow timestamptz := (today+1)::timestamp at time zone zone;
  month_start date := date_trunc('month', today::timestamp)::date;
  prev_start date := (month_start - interval '1 month')::date;
  visit_count int;
  upcoming jsonb;
  occupancy numeric;
  memberships jsonb;
  received bigint;
  daily bigint[] := '{}';
  previous bigint[] := '{}';
begin
  select * into viewer from public.profiles where id = uid;
  if uid is null or not found or viewer.role not in ('owner','manager') then
    return '{"status":"denied"}';
  end if;
  select coalesce(array_agg(u.id), '{}'),
    case count(*) when 0 then 'Sem unidade cadastrada'
      when 1 then min(u.name) else 'Todas as unidades autorizadas' end
    into units, label
  from public.units u
  where u.active and (viewer.role = 'owner' or exists (
    select 1 from public.staff_units su join public.staff st on st.id=su.staff_id
    where su.unit_id=u.id and st.active and st.profile_id=uid
  ));
  if viewer.role='manager' and cardinality(units)=0 then
    return '{"status":"denied"}';
  end if;
  if not barber_private.admin_assured() then
    return '{"status":"mfa"}';
  end if;

  with visits as materialized (
    select a.* from public.appointments a
    where a.unit_id=any(units) and a.starts_at>=today_start and a.starts_at<tomorrow
      and a.status in ('scheduled','completed')
  ), next_visits as (
    select * from visits where status='scheduled' and starts_at>=now()
    order by starts_at,id limit 8
  ), shifts as (
    select h.staff_id, range_agg(tstzrange(
      (today + h.start_time) at time zone zone,
      (today + h.end_time) at time zone zone)) as hours
    from public.working_hours h
    join public.staff_units su using(staff_id,unit_id)
    join public.staff st on st.id=h.staff_id and st.active
    where h.unit_id=any(units) and h.weekday=extract(dow from today)
    group by h.staff_id
  ), capacity as (
    select sh.staff_id, sh.hours - coalesce((
      select range_agg(tstzrange(t.starts_at,t.ends_at))
      from public.time_off t where t.staff_id=sh.staff_id
      and t.starts_at<tomorrow and t.ends_at>today_start
    ), '{}'::tstzmultirange) as hours from shifts sh
  ), minutes as (
    select c.staff_id, slot,
      (select sum(extract(epoch from upper(b) - lower(b))) from (
        select slot * tstzrange(v.starts_at,v.ends_at) as b
        from visits v where v.staff_id=c.staff_id
      ) busy) as booked
    from capacity c cross join lateral unnest(c.hours) as slot
  )
  select (select count(*) from visits),
    (select round(100 * coalesce(sum(booked),0) /
      nullif(sum(extract(epoch from upper(slot)-lower(slot))),0),1) from minutes),
    (select coalesce(jsonb_agg(jsonb_build_object(
      'time',to_char(v.starts_at at time zone zone,'HH24:MI'),
      'client',coalesce(nullif(trim(p.full_name),''),'Cliente'),
      'barber',st.display_name,
      'service',coalesce((select string_agg(s.name,' + ' order by s.name)
         from public.appointment_services s where s.appointment_id=v.id),'Atendimento'),
      'plan',pl.name,'amount',v.total_cents) order by v.starts_at,v.id),'[]')
      from next_visits v join public.profiles p on p.id=v.client_id
      join public.staff st on st.id=v.staff_id
      left join public.subscriptions sub on sub.id=v.subscription_id
      left join public.plans pl on pl.id=sub.plan_id)
    into visit_count,occupancy,upcoming;

  if viewer.role='owner' then
    select coalesce(jsonb_agg(jsonb_build_object('name',name,'count',n) order by n desc,name),'[]')
    into memberships from (
      select p.name,count(*) n from public.subscriptions s join public.plans p on p.id=s.plan_id
      where s.status='active' and (s.current_period_start is null or s.current_period_start<=now())
        and (s.current_period_end is null or s.current_period_end>now()) group by p.id,p.name
    ) totals;

    with receipts as (
      select (p.paid_at at time zone zone)::date d, sum(p.amount_cents) cents
      from public.payments p where p.status='paid' and p.paid_at<=now()
        and p.paid_at >= (prev_start::timestamp at time zone zone)
      group by 1
    ), series as (
      select n, sum(coalesce(curr.cents,0)) over (order by n) as actual,
        sum(coalesce(prev.cents,0)) over (order by n) as prior
      from generate_series(0,today-month_start) n
      left join receipts curr on curr.d=month_start+n
      left join receipts prev on prev.d=prev_start+n and prev.d<month_start
    )
    select max(actual),array_agg(actual::bigint order by n),
      array_agg(prior::bigint order by n) filter(where prev_start+n<month_start)
      into received,daily,previous from series;
  end if;
  return jsonb_build_object('status','ready','data',jsonb_build_object(
    'role',viewer.role,'name',coalesce(nullif(trim(viewer.full_name),''),'Equipe'),
    'unit',label,'day',today,'revenue',received,'appointments',visit_count,
    'occupancy',occupancy,'plans',memberships,'daily',daily,'previous',previous,
    'upcoming',upcoming));
end
$$;

create function public.admin_dashboard()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select barber_private.admin_dashboard()
$$;
revoke all on function barber_private.admin_dashboard(), public.admin_dashboard() from public, anon;
grant execute on function barber_private.admin_dashboard(), public.admin_dashboard() to authenticated;
