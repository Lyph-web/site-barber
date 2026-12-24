-- As alterações passam por funções privadas. Não expor dados de contato nem aceitar preços do navegador.
alter table public.appointments add column started_at timestamptz;

create function barber_private.agenda_units() returns uuid[]
language sql stable security definer set search_path='' as $$
  select case when barber_private.admin_assured() then (
    select case when p.role='owner' then array(select id from public.units where active)
      when p.role='manager' then (
        select array_agg(u.id) from public.units u join public.staff_units su on su.unit_id=u.id
        join public.staff s on s.id=su.staff_id where s.profile_id=p.id and s.active and u.active)
    end from public.profiles p where p.id=auth.uid()
  ) end
$$;
revoke all on function barber_private.agenda_units() from public,anon,authenticated;

create function barber_private.admin_agenda(p_start date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  units uuid[] := barber_private.agenda_units();
  tz constant text := 'America/Sao_Paulo';
begin
  if units is null or p_start is null or not isfinite(p_start) then return '{"status":"denied"}'; end if;
  return jsonb_build_object('status','ready','data',jsonb_build_object(
    'staff',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.display_name,
      'unitId',u.id,'unit',u.name,'services',coalesce((
        select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,
          'price',coalesce(ss.price_cents,v.price_cents)) order by v.sort_order,v.name)
        from public.staff_services ss join public.services v on v.id=ss.service_id
        where ss.staff_id=s.id and v.active),'[]')) order by u.name,s.sort_order,s.display_name)
      from public.staff_units su join public.units u on u.id=su.unit_id
      join public.staff s on s.id=su.staff_id where s.active and u.id=any(units)),'[]'),
    'visits',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'updatedAt',a.updated_at,'unitId',u.id,'unit',u.name,'staffId',s.id,
      'barber',s.display_name,'client',coalesce(nullif(trim(c.full_name),''),'Cliente'),
      'day',(a.starts_at at time zone tz)::date,'time',to_char(a.starts_at at time zone tz,'HH24:MI'),
      'end',to_char(a.ends_at at time zone tz,'HH24:MI'),'amount',a.total_cents,'plan',p.name,
      'status',case when a.status='scheduled' and a.started_at is not null then 'in_progress' else a.status::text end,
      'services',coalesce((select jsonb_agg(jsonb_build_object('name',v.name,'price',v.price_cents)
        order by v.price_cents,v.name) from public.appointment_services v where v.appointment_id=a.id),'[]')
      ) order by a.starts_at,s.display_name,a.id)
      from public.appointments a join public.profiles c on c.id=a.client_id
      join public.staff s on s.id=a.staff_id join public.units u on u.id=a.unit_id
      left join public.subscriptions sub on sub.id=a.subscription_id
      left join public.plans p on p.id=sub.plan_id
      where a.unit_id=any(units) and a.starts_at>=p_start::timestamp at time zone tz
        and a.starts_at<(p_start+7)::timestamp at time zone tz),'[]')));
end $$;

create function public.admin_agenda(p_start date) returns jsonb
language sql stable security invoker set search_path='' as $$
  select barber_private.admin_agenda(p_start)
$$;

create function barber_private.admin_agenda_change(p_change jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  units uuid[] := barber_private.agenda_units();
  op text := p_change->>'action';
  a public.appointments%rowtype;
  item record;
  tz constant text := 'America/Sao_Paulo';
  d date;
  t time;
  begins timestamptz;
  finishes timestamptz;
begin
  if units is null then return '{"status":"denied"}'; end if;
  if op is null or op not in ('create','reschedule','start','complete','cancel','no_show') then
    return '{"status":"invalid"}';
  end if;
  if op='create' then
    a.staff_id := (p_change->>'staffId')::uuid;
    a.unit_id := (p_change->>'unitId')::uuid;
    if a.unit_id is null or not a.unit_id=any(units) then return '{"status":"denied"}'; end if;
    select s.id,s.name,coalesce(ss.duration_min,s.duration_min) duration,
      coalesce(ss.price_cents,s.price_cents) price into item
      from public.services s join public.staff_services ss on ss.service_id=s.id
      where s.active and s.id=(p_change->>'serviceId')::uuid and ss.staff_id=a.staff_id;
    if not found then return '{"status":"unavailable"}'; end if;
    select p.id into a.client_id from auth.users u join public.profiles p on p.id=u.id
      where lower(u.email)=lower(trim(p_change->>'email')) and p.role='client'
      and u.email_confirmed_at is not null and u.deleted_at is null
      and (p.penalty_until is null or p.penalty_until<=now());
    if not found then return '{"status":"client"}'; end if;
  else
    select * into a from public.appointments
      where id=(p_change->>'id')::uuid and unit_id=any(units) for update;
    if not found or a.updated_at is distinct from (p_change->>'updatedAt')::timestamptz
      or a.status<>'scheduled' then return '{"status":"stale"}'; end if;
    if (a.started_at is not null)<>(op='complete') then return '{"status":"invalid"}'; end if;
  end if;
  if op in ('create','reschedule') then
    if not coalesce((p_change->>'time') ~ '^([01][0-9]|2[0-3]):(00|30)$',false)
      or not coalesce((p_change->>'day') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',false)
      then return '{"status":"invalid"}'; end if;
    d := (p_change->>'day')::date;
    t := (p_change->>'time')::time;
    begins := (d+t) at time zone tz;
    if op='create' then finishes:=begins+make_interval(mins=>item.duration);
    else finishes:=begins+(a.ends_at-a.starts_at); end if;
    if begins<now() or not exists (
      select 1 from public.working_hours h join public.staff_units su using (staff_id,unit_id)
      join public.staff s on s.id=h.staff_id and s.active
      where h.unit_id=a.unit_id and h.staff_id=a.staff_id and h.weekday=extract(dow from d)
        and t>=h.start_time and finishes<=(d+h.end_time) at time zone tz)
      or exists(select 1 from public.time_off b where b.staff_id=a.staff_id
        and b.starts_at<finishes and b.ends_at>begins) then return '{"status":"unavailable"}'; end if;
    perform 1 from public.profiles where id=a.client_id for update;
    if exists(select 1 from public.appointments other where other.client_id=a.client_id
      and other.status in ('scheduled','completed') and other.id is distinct from a.id
      and other.starts_at<finishes and other.ends_at>begins) then return '{"status":"conflict"}'; end if;
    if a.subscription_id is not null and not exists(
      select 1 from public.subscriptions sub join public.plan_rules r on r.plan_id=sub.plan_id
      where sub.id=a.subscription_id and sub.client_id=a.client_id and sub.status='active'
        and (sub.current_period_start is null or begins>=sub.current_period_start)
        and (sub.current_period_end is null or begins<sub.current_period_end)
        and extract(dow from d)=any(r.allowed_weekdays)
        and (r.uses_per_month is null or (select count(*) from public.appointments v
          where v.subscription_id=sub.id and v.id<>a.id and v.status<>'canceled'
            and date_trunc('month',v.starts_at at time zone tz)=date_trunc('month',d::timestamp))<r.uses_per_month)
      ) then return '{"status":"plan"}'; end if;
    if op='create' then
      insert into public.appointments(client_id,unit_id,staff_id,starts_at,ends_at,total_cents)
        values(a.client_id,a.unit_id,a.staff_id,begins,finishes,item.price) returning id into a.id;
      insert into public.appointment_services(appointment_id,service_id,name,duration_min,price_cents)
        values(a.id,item.id,item.name,item.duration,item.price);
    else
      update public.appointments set starts_at=begins,ends_at=finishes where id=a.id;
    end if;
  elsif op='cancel' then
    update public.appointments set status='canceled',canceled_at=now() where id=a.id;
  elsif op='complete' then
    update public.appointments set status='completed' where id=a.id;
  elsif a.starts_at>now() then return '{"status":"invalid"}';
  elsif op='start' then
    if (a.starts_at at time zone tz)::date<>(now() at time zone tz)::date then return '{"status":"invalid"}'; end if;
    update public.appointments set started_at=now() where id=a.id;
  else
    update public.appointments set status='no_show' where id=a.id;
  end if;
  return '{"status":"ok"}';
exception when exclusion_violation then return '{"status":"conflict"}';
  when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then return '{"status":"invalid"}';
end $$;

create function public.admin_agenda_change(p_change jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select barber_private.admin_agenda_change(p_change)
$$;
revoke all on function barber_private.admin_agenda(date),public.admin_agenda(date),
  barber_private.admin_agenda_change(jsonb),public.admin_agenda_change(jsonb) from public,anon;
grant execute on function barber_private.admin_agenda(date),public.admin_agenda(date),
  barber_private.admin_agenda_change(jsonb),public.admin_agenda_change(jsonb) to authenticated;
