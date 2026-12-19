-- =============================================================================
-- Dados da demo (fictícios). Rodado por `npm run db:reset`.
-- Nome da marca provisório: definido de vez na Fase 2 (identidade visual).
-- =============================================================================

update public.settings set business_name = 'Navalha & Co.';

-- Unidades ---------------------------------------------------------------------
insert into public.units (id, name, slug, address_line, neighborhood, city, state, postal_code, whatsapp, latitude, longitude) values
  ('00000000-0000-4000-a000-000000000001', 'Navalha & Co. Centro', 'centro',
   'Rua das Tesouras, 120', 'Centro', 'São Paulo', 'SP', '01001-000', '5511900000001', -23.550520, -46.633308),
  ('00000000-0000-4000-a000-000000000002', 'Navalha & Co. Jardins', 'jardins',
   'Alameda dos Pentes, 45', 'Jardins', 'São Paulo', 'SP', '01401-000', '5511900000002', -23.567000, -46.664000);

-- Equipe -----------------------------------------------------------------------
insert into public.staff (id, display_name, bio, instagram, sort_order) values
  ('00000000-0000-4000-b000-000000000001', 'Rafael', 'Especialista em degradê e navalhado. 10 anos de cadeira.', 'rafael.navalha', 1),
  ('00000000-0000-4000-b000-000000000002', 'Diego', 'Barba desenhada e terapia de toalha quente.', 'diego.barba', 2),
  ('00000000-0000-4000-b000-000000000003', 'Lucas', 'Cortes clássicos e social executivo.', 'lucas.classic', 3),
  ('00000000-0000-4000-b000-000000000004', 'Marina', 'Visagismo, pigmentação e cortes texturizados.', 'marina.visagismo', 4);

insert into public.staff_units (staff_id, unit_id) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000001'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000002');

-- Serviços ---------------------------------------------------------------------
insert into public.services (id, name, description, duration_min, price_cents, is_featured, sort_order) values
  ('00000000-0000-4000-c000-000000000001', 'Corte degradê', 'Degradê na máquina e acabamento na navalha.', 40, 5000, true, 1),
  ('00000000-0000-4000-c000-000000000002', 'Corte social', 'Tesoura e máquina, visual alinhado para o dia a dia.', 30, 4500, false, 2),
  ('00000000-0000-4000-c000-000000000003', 'Barba completa', 'Desenho, toalha quente e hidratação.', 30, 4000, true, 3),
  ('00000000-0000-4000-c000-000000000004', 'Corte + barba', 'O combo completo.', 60, 8000, true, 4),
  ('00000000-0000-4000-c000-000000000005', 'Sobrancelha', 'Limpeza na navalha.', 10, 1500, false, 5),
  ('00000000-0000-4000-c000-000000000006', 'Pigmentação', 'Preenchimento de falhas no cabelo ou barba.', 30, 3500, false, 6);

-- Todos fazem tudo, exceto pigmentação (só Marina) e um preço próprio para o Rafael.
insert into public.staff_services (staff_id, service_id)
select s.id, sv.id
from public.staff s cross join public.services sv
where sv.id <> '00000000-0000-4000-c000-000000000006'
   or s.id = '00000000-0000-4000-b000-000000000004';

update public.staff_services set price_cents = 6000
where staff_id = '00000000-0000-4000-b000-000000000001'
  and service_id = '00000000-0000-4000-c000-000000000001';

-- Jornada: seg a sex 09-12 e 13-20, sábado 09-17 ---------------------------------
insert into public.working_hours (staff_id, unit_id, weekday, start_time, end_time)
select su.staff_id, su.unit_id, d.weekday, t.start_time, t.end_time
from public.staff_units su
cross join generate_series(1, 5) as d(weekday)
cross join (values (time '09:00', time '12:00'), (time '13:00', time '20:00')) as t(start_time, end_time)
-- Rafael atende Jardins só às terças e quintas
where not (su.staff_id = '00000000-0000-4000-b000-000000000001'
           and su.unit_id = '00000000-0000-4000-a000-000000000002')
union all
select su.staff_id, su.unit_id, 6, time '09:00', time '17:00'
from public.staff_units su
where su.unit_id = '00000000-0000-4000-a000-000000000001'
   or su.staff_id <> '00000000-0000-4000-b000-000000000001';

insert into public.working_hours (staff_id, unit_id, weekday, start_time, end_time)
select '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000002', d, time '09:00', time '18:00'
from unnest(array[2, 4]) as d;

-- Remove o Rafael do Centro nas terças e quintas (está nos Jardins)
delete from public.working_hours
where staff_id = '00000000-0000-4000-b000-000000000001'
  and unit_id = '00000000-0000-4000-a000-000000000001'
  and weekday in (2, 4);

-- Planos -----------------------------------------------------------------------
insert into public.plans (id, name, description, price_cents, slots_total, is_featured, benefits, sort_order) values
  ('00000000-0000-4000-d000-000000000001', 'Clube Light',
   '4 cortes por mês, de segunda a quarta.', 8990, 60, true,
   '{"4 cortes por mês","Segunda a quarta","Agendamento prioritário"}', 1),
  ('00000000-0000-4000-d000-000000000002', 'Clube Completo',
   'Corte e barba ilimitados, qualquer dia.', 16990, 30, false,
   '{"Corte e barba ilimitados","Todos os dias","10% em produtos","Sobrancelha inclusa"}', 2),
  ('00000000-0000-4000-d000-000000000003', 'Clube Barba',
   '4 barbas por mês, qualquer dia.', 7990, null, false,
   '{"4 barbas por mês","Todos os dias","Toalha quente"}', 3);

insert into public.plan_rules (plan_id, uses_per_month, allowed_weekdays) values
  ('00000000-0000-4000-d000-000000000001', 4, '{1,2,3}'),
  ('00000000-0000-4000-d000-000000000002', null, '{1,2,3,4,5,6}'),
  ('00000000-0000-4000-d000-000000000003', 4, '{1,2,3,4,5,6}');

insert into public.plan_services (plan_id, service_id) values
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001'),
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000002'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000001'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000002'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000003'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000004'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000005'),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000003');
