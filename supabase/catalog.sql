-- Catálogo provisório da prévia. Executar apenas em um catálogo vazio.
-- Independente do seed local de unidades, equipe e horários.
do $catalog$
begin
  if exists (select 1 from public.services) or exists (select 1 from public.plans) then
    raise exception 'Catálogo já preenchido. Nenhuma alteração aplicada.';
  end if;

  insert into public.services (id, name, description, duration_min, price_cents, is_featured, sort_order) values
    ('00000000-0000-4000-c000-000000000001', 'Corte degradê', 'Degradê na máquina e acabamento na navalha.', 40, 5000, true, 1),
    ('00000000-0000-4000-c000-000000000002', 'Corte social', 'Tesoura e máquina, visual alinhado para o dia a dia.', 30, 4500, false, 2),
    ('00000000-0000-4000-c000-000000000003', 'Barba completa', 'Desenho, toalha quente e hidratação.', 30, 4000, true, 3),
    ('00000000-0000-4000-c000-000000000004', 'Corte + barba', 'O combo completo.', 60, 8000, true, 4),
    ('00000000-0000-4000-c000-000000000005', 'Sobrancelha', 'Limpeza na navalha.', 10, 1500, false, 5),
    ('00000000-0000-4000-c000-000000000006', 'Pigmentação', 'Preenchimento de falhas no cabelo ou barba.', 30, 3500, false, 6);

  insert into public.plans(id, name, price_cents, is_featured, sort_order) values
    ('00000000-0000-4000-d000-000000000001', 'Clube Light', 8990, true, 1),
    ('00000000-0000-4000-d000-000000000003', 'Clube Duo', 12990, false, 2),
    ('00000000-0000-4000-d000-000000000002', 'Clube Completo', 16990, false, 3);

  insert into public.plan_rules(plan_id, uses_per_month, allowed_weekdays) values
    ('00000000-0000-4000-d000-000000000001', 4, '{1,2,3}'),
    ('00000000-0000-4000-d000-000000000003', 4, '{1,2,3}'),
    ('00000000-0000-4000-d000-000000000002', null, '{1,2,3,4,5,6}');

  insert into public.plan_services(plan_id, service_id) values
    ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001'),
    ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000002'),
    ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000001'),
    ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000002'),
    ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000003'),
    ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000004'),
    ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000001'),
    ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000002'),
    ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000003'),
    ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000004'),
    ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000005');
end $catalog$;
