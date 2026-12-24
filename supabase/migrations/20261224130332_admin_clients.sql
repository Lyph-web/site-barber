-- Contatos da recepção não são contas de acesso. Nunca gerar credenciais
-- nem transferir os dados de um pré-cadastro para um perfil autenticado.
create table barber_private.client_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  phone text check (phone ~ '^[0-9]{10,11}$'),
  email text not null unique check (email=lower(email) and length(email)<=254),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table barber_private.client_leads enable row level security;
revoke all on barber_private.client_leads from public, anon, authenticated;

-- Somente funções internas usam esta consulta. O escopo é resolvido pelo
-- servidor, nunca por unidades, papéis ou identificadores de sessão do formulário.
create function barber_private.client_directory(units uuid[], is_owner boolean, wanted uuid)
returns table (
  id uuid, name text, phone text, email text, created_at timestamptz, updated_at timestamptz,
  status text, plan text, subscription_id uuid, plan_id uuid, period_end timestamptz
) language sql stable security invoker set search_path='' as $$
  select p.id,coalesce(nullif(trim(p.full_name),''),'Cliente'),p.phone,u.email::text,
    p.created_at,p.updated_at,
    case when sub.status='active' and sub.current_period_start>now() then 'pending'
      else coalesce(sub.status::text,'none') end,
    pl.name,sub.id,sub.plan_id,sub.current_period_end
  from public.profiles p join auth.users u on u.id=p.id
  left join public.subscriptions sub on sub.client_id=p.id
    and sub.status in ('active','pending','past_due')
    and (sub.status<>'active' or sub.current_period_end is null or sub.current_period_end>now())
  left join public.plans pl on pl.id=sub.plan_id
  where p.role='client' and u.deleted_at is null and u.email_confirmed_at is not null
    and (wanted is null or p.id=wanted)
    and (is_owner or exists(select 1 from public.appointments a
      where a.client_id=p.id and a.unit_id=any(units)))
  union all
  select l.id,l.name,l.phone,l.email,l.created_at,l.updated_at,'lead',null,null,null,null
  from barber_private.client_leads l
  where is_owner and (wanted is null or l.id=wanted)
    and not exists (select 1 from auth.users u where lower(u.email)=l.email
      and u.email_confirmed_at is not null and u.deleted_at is null)
$$;

create function barber_private.client_phone_mask(phone text)
returns text language sql immutable strict security invoker set search_path='' as $$
  select case when length(n) in (10,11) then '('||left(n,2)||') •••••-'||right(n,4)
    when length(n)>4 then '••••-'||right(n,4) end
  from (select regexp_replace(phone,'[^0-9]','','g') n) t
$$;

create function barber_private.client_search_name(value text)
returns text language sql immutable strict security invoker set search_path='' as $$
  select translate(lower(value),'áàãâäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc')
$$;

create function barber_private.admin_clients(p_filter jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  units uuid[] := barber_private.agenda_units();
  is_owner boolean := barber_private.current_user_role()='owner';
  term text := lower(trim(left(coalesce(p_filter->>'search',''),254)));
  digits text := regexp_replace(term,'[^0-9]','','g');
  skip_rows bigint := (greatest(1,(p_filter->>'page')::int)-1)::bigint*7;
begin
  if units is null then return '{"status":"denied"}'; end if;
  return (with directory as materialized (
    select * from barber_private.client_directory(units,is_owner,null)
  ), filtered as materialized (
    select c.id,c.name,c.status,c.plan,c.updated_at,c.phone from directory c
    where (coalesce(p_filter->>'status','')='' or c.status=p_filter->>'status')
      and (coalesce(p_filter->>'plan','')='' or c.plan=p_filter->>'plan')
      and (term='' or strpos(barber_private.client_search_name(c.name),barber_private.client_search_name(term))>0 or (is_owner and
        (strpos(lower(c.email),term)>0 or (digits<>'' and term ~ '^[0-9+() .-]+$'
          and strpos(regexp_replace(c.phone,'[^0-9]','','g'),digits)>0))))
  ), page as (
    select * from filtered order by updated_at desc,id limit 7 offset skip_rows
  )
  select jsonb_build_object('status','ready','data',jsonb_build_object(
    'total',(select count(*) from filtered),
    'active',(select count(*) from filtered where status='active'),
    'plans',coalesce((select jsonb_agg(distinct plan order by plan) from directory where plan is not null),'[]'),
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'name',p.name,'plan',p.plan,'status',p.status,
      'maskedPhone',barber_private.client_phone_mask(p.phone),
      'lastVisit',(select (a.starts_at at time zone 'America/Sao_Paulo')::date
        from public.appointments a where a.client_id=p.id and a.status='completed'
        and (is_owner or a.unit_id=any(units)) order by a.starts_at desc limit 1)
      ) order by p.updated_at desc,p.id) from page p),'[]')
  )));
end $$;

create function barber_private.admin_client(p_id uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  units uuid[] := barber_private.agenda_units();
  is_owner boolean := barber_private.current_user_role()='owner';
  tz constant text := 'America/Sao_Paulo';
  month_start timestamp := date_trunc('month',now() at time zone tz);
  skip_rows bigint := (greatest(1,p_page)-1)::bigint*5;
  c record;
  history jsonb;
  upcoming jsonb;
  total bigint;
  last_day date;
  used_count bigint;
  monthly_limit integer;
begin
  if units is null then return '{"status":"denied"}'; end if;
  select * into c from barber_private.client_directory(units,is_owner,p_id) where id=p_id;
  if not found then return '{"status":"ready","data":null}'; end if;
  if is_owner and c.status='active' then
    select uses_per_month into monthly_limit from public.plan_rules where plan_id=c.plan_id;
    select count(*) into used_count from public.appointments a
      where a.client_id=c.id and a.subscription_id=c.subscription_id and a.status='completed'
        and a.starts_at>=month_start at time zone tz
        and a.starts_at<(month_start+interval '1 month') at time zone tz;
  end if;
  -- Detalhes dos serviços apenas para a página solicitada e a próxima visita.
  with visits as materialized (
    select a.id,a.starts_at,a.staff_id,a.unit_id,a.total_cents,a.subscription_id,
      case when a.status='scheduled' and a.started_at is not null then 'in_progress'
        else a.status::text end state
    from public.appointments a where a.client_id=c.id and (is_owner or a.unit_id=any(units))
  ), recent as (
    select * from visits where state in ('completed','no_show','canceled')
    order by starts_at desc,id limit 5 offset skip_rows
  ), next_visit as (
    select * from visits where state='in_progress' or (state='scheduled' and starts_at>=now())
    order by starts_at,id limit 1
  ), cards as (
    select v.id,v.starts_at,v.state,jsonb_build_object(
      'day',(v.starts_at at time zone tz)::date,'time',to_char(v.starts_at at time zone tz,'HH24:MI'),
      'barber',s.display_name,'unit',u.name,'amount',v.total_cents,'status',v.state,'plan',p.name,
      'service',coalesce((select string_agg(av.name,' + ' order by av.price_cents,av.name)
        from public.appointment_services av where av.appointment_id=v.id),'Atendimento')
    ) as card
    from (select * from recent union all select * from next_visit) v
    join public.staff s on s.id=v.staff_id join public.units u on u.id=v.unit_id
    left join public.subscriptions sub on sub.id=v.subscription_id
    left join public.plans p on p.id=sub.plan_id
  )
  select (select count(*) from visits where state in ('completed','no_show','canceled')),
    (select (max(starts_at) at time zone tz)::date from visits where state='completed'),
    (select card from cards where state in ('scheduled','in_progress')),
    (select jsonb_agg(card order by starts_at desc,id) from cards where state in ('completed','no_show','canceled'))
  into total,last_day,upcoming,history;
  return jsonb_build_object('status','ready','data',jsonb_build_object(
    'id',c.id,'name',c.name,'maskedPhone',barber_private.client_phone_mask(c.phone),
    'email',case when is_owner then c.email end,'phone',case when is_owner then c.phone end,
    'since',(c.created_at at time zone tz)::date,'updatedAt',c.updated_at,
    'status',c.status,'plan',c.plan,'periodEnd',case when is_owner then (c.period_end at time zone tz)::date end,
    'used',used_count,'limit',monthly_limit,'lastVisit',last_day,'upcoming',upcoming,
    'history',coalesce(history,'[]'),'historyTotal',total));
end $$;

create function barber_private.admin_client_save(p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  wanted uuid;
  version timestamptz;
  label text := trim(p_input->>'name');
  number_text text := nullif(trim(p_input->>'phone'),'');
  address text := lower(trim(p_input->>'email'));
begin
  if not coalesce(barber_private.is_admin(),false) then return '{"status":"denied"}'; end if;
  if jsonb_typeof(p_input) is distinct from 'object'
     or (p_input - array['id','updatedAt','name','phone','email']) <> '{}'::jsonb
     or label is null or length(label) not between 2 and 120 or label ~ '[[:cntrl:]]'
     or number_text !~ '^[0-9]{10,11}$'
  then return '{"status":"invalid"}'; end if;
  wanted := (p_input->>'id')::uuid;
  version := (p_input->>'updatedAt')::timestamptz;
  if wanted is not null then
    if version is null then return '{"status":"stale"}'; end if;
    if not exists (select 1 from barber_private.client_leads l where l.id=wanted) then
      -- Credenciais e função do usuário permanecem sob os fluxos próprios.
      if p_input ? 'email' then return '{"status":"invalid"}'; end if;
      update public.profiles p set full_name=label,phone=number_text
        from auth.users u where p.id=wanted and p.role='client' and p.updated_at=version
        and u.id=p.id and u.email_confirmed_at is not null and u.deleted_at is null;
      if not found then return '{"status":"stale"}'; end if;
      return jsonb_build_object('status','ok','id',wanted);
    end if;
  end if;
  if address is null or length(address)>254 or address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    then return '{"status":"invalid"}'; end if;
  if exists(select 1 from auth.users u where lower(u.email)=address and u.deleted_at is null and u.email_confirmed_at is not null)
    then return '{"status":"duplicate"}'; end if;
  if wanted is null then
    insert into barber_private.client_leads(name,email,phone) values(label,address,number_text)
      returning id into wanted;
  else
    update barber_private.client_leads l set name=label,email=address,phone=number_text,updated_at=now()
    where l.id=wanted and l.updated_at=version and not exists (
      select 1 from auth.users u where lower(u.email)=l.email and u.deleted_at is null and u.email_confirmed_at is not null);
    if not found then return '{"status":"stale"}'; end if;
  end if;
  return jsonb_build_object('status','ok','id',wanted);
exception when unique_violation then return '{"status":"duplicate"}';
  when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then return '{"status":"invalid"}';
end $$;

create function public.admin_clients(p_filter jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$
  select barber_private.admin_clients(p_filter)
$$;
create function public.admin_client(p_id uuid,p_page integer) returns jsonb
language sql stable security invoker set search_path='' as $$
  select barber_private.admin_client(p_id,p_page)
$$;
create function public.admin_client_save(p_input jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select barber_private.admin_client_save(p_input)
$$;

revoke all on function barber_private.client_directory(uuid[],boolean,uuid),
  barber_private.client_phone_mask(text),barber_private.client_search_name(text) from public,anon,authenticated;
revoke all on function barber_private.admin_clients(jsonb),barber_private.admin_client(uuid,integer),
  barber_private.admin_client_save(jsonb),public.admin_clients(jsonb),
  public.admin_client(uuid,integer),public.admin_client_save(jsonb) from public,anon;
grant execute on function barber_private.admin_clients(jsonb),barber_private.admin_client(uuid,integer),
  barber_private.admin_client_save(jsonb),public.admin_clients(jsonb),
  public.admin_client(uuid,integer),public.admin_client_save(jsonb) to authenticated;
