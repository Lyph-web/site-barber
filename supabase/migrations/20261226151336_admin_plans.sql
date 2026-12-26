-- A revisão representa o conjunto do plano, das regras e dos serviços incluídos.
-- A edição autenticada passa pela mesma transação para as três tabelas.
alter table public.plans add column revision uuid not null default gen_random_uuid();
create unique index plans_name_normalized on public.plans (lower(btrim(name)));
revoke insert, update, delete, truncate on public.plans, public.plan_rules, public.plan_services
  from public, anon, authenticated;
-- A política administrativa separada permite a consulta de planos pausados.
-- Visitantes não têm permissão para executar os auxiliares privados de MFA.
alter policy "planos: leitura pública" on public.plans using (active);

create function barber_private.admin_plans(p_status text, p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  tz constant text := 'America/Sao_Paulo';
  month_start timestamp := date_trunc('month', now() at time zone tz);
  skip_rows bigint := (greatest(1, p_page)-1)::bigint * 5;
begin
  if not coalesce(barber_private.is_admin(), false) then return '{"status":"denied"}'; end if;
  if p_status is null or p_status not in ('','active','pending','past_due','canceled','expired')
    then return '{"status":"invalid"}'; end if;

  return (with memberships as materialized (
    select s.id, s.plan_id, s.client_id, s.created_at, s.current_period_end,
      case when s.status='active' and s.current_period_end <= now() then 'expired'
        when s.status='active' and s.current_period_start > now() then 'pending'
        else s.status::text end as state
    from public.subscriptions s
  ), active_counts as (
    select plan_id, count(*) as n from memberships where state='active' group by plan_id
  ), filtered as (
    select * from memberships where p_status='' or state=p_status
  ), page as (
    select * from filtered order by created_at desc, id limit 5 offset skip_rows
  )
  select jsonb_build_object('status','ready','data',jsonb_build_object(
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name)
      order by v.sort_order,v.name,v.id) from public.services v where v.active),'[]'),
    'plans',coalesce((select jsonb_agg(jsonb_build_object(
        'id',p.id,'revision',p.revision,'name',p.name,'price',p.price_cents,
        'uses',r.uses_per_month,'days',coalesce(r.allowed_weekdays,'{}'),
        'services',coalesce((select jsonb_agg(v.id order by v.sort_order,v.name,v.id)
          from public.plan_services ps join public.services v on v.id=ps.service_id
          where ps.plan_id=p.id and v.active),'[]'),
        'active',p.active,'count',coalesce(c.n,0))
      order by p.sort_order,p.created_at,p.id)
      from public.plans p left join public.plan_rules r on r.plan_id=p.id
      left join active_counts c on c.plan_id=p.id),'[]'),
    'total',(select count(*) from filtered),
    -- Nomes e uso do mês apenas para as cinco assinaturas da página, sem dados de contato.
    'subscriptions',coalesce((select jsonb_agg(jsonb_build_object(
        'clientId',s.client_id,'name',coalesce(nullif(trim(c.full_name),''),'Cliente'),
        'plan',p.name,'status',s.state,'periodEnd',(s.current_period_end at time zone tz)::date,
        'limit',case when s.state='active' then r.uses_per_month end,
        'used',case when s.state='active' then (select count(*) from public.appointments a
          where a.client_id=s.client_id and a.subscription_id=s.id and a.status='completed'
            and a.starts_at >= month_start at time zone tz
            and a.starts_at < (month_start+interval '1 month') at time zone tz) end)
      order by s.created_at desc,s.id)
      from page s join public.profiles c on c.id=s.client_id
      join public.plans p on p.id=s.plan_id left join public.plan_rules r on r.plan_id=p.id),'[]')
  )));
end $$;

create function barber_private.admin_plan_save(p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  wanted uuid;
  label text := btrim(p_input->>'name');
  weekdays smallint[];
  service_ids uuid[];
  price integer;
  uses smallint;
  enabled boolean;
begin
  if not coalesce(barber_private.is_admin(), false) then return '{"status":"denied"}'; end if;
  if jsonb_typeof(p_input) is distinct from 'object'
    or not (p_input ?& array['name','price','uses','days','services','active'])
    or (p_input - array['id','revision','name','price','uses','days','services','active']) <> '{}'::jsonb
    or (p_input ? 'id') <> (p_input ? 'revision')
    or (p_input ? 'id' and (jsonb_typeof(p_input->'id') <> 'string'
      or jsonb_typeof(p_input->'revision') <> 'string'))
    or jsonb_typeof(p_input->'name') <> 'string' or length(label) not between 2 and 60
    or label ~ '[[:cntrl:]]'
    or jsonb_typeof(p_input->'price') <> 'number' or p_input->>'price' !~ '^[1-9][0-9]{0,6}$'
    or (p_input->'uses' <> 'null'::jsonb and (jsonb_typeof(p_input->'uses') <> 'number'
      or p_input->>'uses' !~ '^([1-9]|[12][0-9]|3[01])$'))
    or jsonb_typeof(p_input->'active') <> 'boolean'
    or jsonb_typeof(p_input->'days') <> 'array'
    or jsonb_typeof(p_input->'services') <> 'array'
    then return '{"status":"invalid"}'; end if;

  select array_agg(distinct value::smallint order by value::smallint) into weekdays
    from jsonb_array_elements(p_input->'days') where value::text ~ '^[0-6]$';
  if weekdays is null or cardinality(weekdays) <> jsonb_array_length(p_input->'days')
    or exists(select 1 from jsonb_array_elements(p_input->'services') where jsonb_typeof(value)<>'string')
    then return '{"status":"invalid"}'; end if;

  -- Verificação e bloqueio dos serviços impedem desativação durante o salvamento.
  select array_agg(v.id) into service_ids from (
    select s.id from public.services s
    where s.active and s.id in (select value::uuid from jsonb_array_elements_text(p_input->'services'))
    order by s.id for share
  ) v;
  if service_ids is null or cardinality(service_ids) <> jsonb_array_length(p_input->'services')
    then return '{"status":"invalid"}'; end if;

  wanted := (p_input->>'id')::uuid;
  price := (p_input->>'price')::integer;
  uses := (p_input->>'uses')::smallint;
  enabled := (p_input->>'active')::boolean;
  if wanted is null then
    insert into public.plans(name,price_cents,active) values(label,price,enabled)
      returning id into wanted;
  else
    update public.plans set name=label,price_cents=price,active=enabled,revision=gen_random_uuid()
      where id=wanted and revision=(p_input->>'revision')::uuid;
    if not found then return '{"status":"stale"}'; end if;
  end if;
  insert into public.plan_rules(plan_id,uses_per_month,allowed_weekdays) values(wanted,uses,weekdays)
    on conflict (plan_id) do update set uses_per_month=excluded.uses_per_month,
      allowed_weekdays=excluded.allowed_weekdays;
  delete from public.plan_services where plan_id=wanted and service_id <> all(service_ids);
  insert into public.plan_services(plan_id,service_id) select wanted, unnest(service_ids)
    on conflict do nothing;
  return jsonb_build_object('status','ok','id',wanted);
exception when unique_violation then return '{"status":"duplicate"}';
  when invalid_text_representation then return '{"status":"invalid"}';
end $$;

create function public.admin_plans(p_status text, p_page integer) returns jsonb
language sql stable security invoker set search_path='' as $$
  select barber_private.admin_plans(p_status,p_page)
$$;
create function public.admin_plan_save(p_input jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select barber_private.admin_plan_save(p_input)
$$;
revoke all on function barber_private.admin_plans(text,integer),barber_private.admin_plan_save(jsonb),
  public.admin_plans(text,integer),public.admin_plan_save(jsonb) from public,anon;
grant execute on function barber_private.admin_plans(text,integer),barber_private.admin_plan_save(jsonb),
  public.admin_plans(text,integer),public.admin_plan_save(jsonb) to authenticated;
