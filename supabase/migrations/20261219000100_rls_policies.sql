-- =============================================================================
-- Site Barber: Row Level Security (Fase 1)
-- Regra: toda tabela tem RLS. Escritas sensíveis (criar agendamento, assinar
-- plano, registrar pagamento) passam por funções security definer / service
-- role nas fases 5 e 6, nunca por insert direto do navegador.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Funções auxiliares de papel (security definer para não recursar no RLS)
-- -----------------------------------------------------------------------------
create function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid())
$$;

create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('barber', 'manager', 'owner'), false)
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('manager', 'owner'), false)
$$;

create function public.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.staff where profile_id = (select auth.uid())
$$;

revoke execute on function public.current_user_role, public.is_staff, public.is_admin,
  public.current_staff_id from public;
grant execute on function public.current_user_role, public.is_staff, public.is_admin,
  public.current_staff_id to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Ativar RLS em todas as tabelas
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.units enable row level security;
alter table public.staff enable row level security;
alter table public.staff_units enable row level security;
alter table public.services enable row level security;
alter table public.staff_services enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.plans enable row level security;
alter table public.plan_rules enable row level security;
alter table public.plan_services enable row level security;
alter table public.subscriptions enable row level security;
alter table public.plan_waitlist enable row level security;
alter table public.payments enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_services enable row level security;
alter table public.subscription_usages enable row level security;
alter table public.reviews enable row level security;
alter table public.settings enable row level security;

-- -----------------------------------------------------------------------------
-- Perfis
-- -----------------------------------------------------------------------------
create policy "perfil: ver o próprio; equipe vê todos" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_staff());

create policy "perfil: editar o próprio" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- O cliente só pode alterar estas colunas; role e penalty_until ficam com a barbearia.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, birth_date, cpf, lead_source, avatar_url, address, accepted_terms_at)
  on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- Catálogo público (site): leitura aberta, escrita só admin
-- -----------------------------------------------------------------------------
create policy "unidades: leitura pública" on public.units
  for select to anon, authenticated using (active or public.is_admin());
create policy "unidades: admin gerencia" on public.units
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "equipe: leitura pública" on public.staff
  for select to anon, authenticated using (active or public.is_admin());
create policy "equipe: admin gerencia" on public.staff
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "equipe x unidade: leitura pública" on public.staff_units
  for select to anon, authenticated using (true);
create policy "equipe x unidade: admin gerencia" on public.staff_units
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "serviços: leitura pública" on public.services
  for select to anon, authenticated using (active or public.is_admin());
create policy "serviços: admin gerencia" on public.services
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "equipe x serviço: leitura pública" on public.staff_services
  for select to anon, authenticated using (true);
create policy "equipe x serviço: admin gerencia" on public.staff_services
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "jornada: leitura pública" on public.working_hours
  for select to anon, authenticated using (true);
create policy "jornada: admin gerencia" on public.working_hours
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "planos: leitura pública" on public.plans
  for select to anon, authenticated using (active or public.is_admin());
create policy "planos: admin gerencia" on public.plans
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "regras do plano: leitura pública" on public.plan_rules
  for select to anon, authenticated using (true);
create policy "regras do plano: admin gerencia" on public.plan_rules
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "serviços do plano: leitura pública" on public.plan_services
  for select to anon, authenticated using (true);
create policy "serviços do plano: admin gerencia" on public.plan_services
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "configurações: leitura pública" on public.settings
  for select to anon, authenticated using (true);
create policy "configurações: admin altera" on public.settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- Bloqueios de agenda (o cliente vê só os horários livres, via função na fase 5)
-- -----------------------------------------------------------------------------
create policy "bloqueios: equipe vê" on public.time_off
  for select to authenticated using (public.is_staff());
create policy "bloqueios: admin ou o próprio barbeiro gerencia" on public.time_off
  for all to authenticated
  using (public.is_admin() or staff_id = public.current_staff_id())
  with check (public.is_admin() or staff_id = public.current_staff_id());

-- -----------------------------------------------------------------------------
-- Agendamentos
-- -----------------------------------------------------------------------------
create policy "agendamentos: cliente vê os seus; barbeiro os dele; admin todos" on public.appointments
  for select to authenticated
  using (
    client_id = (select auth.uid())
    or staff_id = public.current_staff_id()
    or public.is_admin()
  );

-- Cliente cria/cancela via função `book_appointment` / `cancel_appointment` (fase 5).
create policy "agendamentos: equipe cria encaixes" on public.appointments
  for insert to authenticated with check (public.is_staff());
create policy "agendamentos: barbeiro altera os dele; admin todos" on public.appointments
  for update to authenticated
  using (staff_id = public.current_staff_id() or public.is_admin())
  with check (staff_id = public.current_staff_id() or public.is_admin());

create policy "serviços do agendamento: segue o agendamento" on public.appointment_services
  for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_id));
create policy "serviços do agendamento: equipe gerencia" on public.appointment_services
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- -----------------------------------------------------------------------------
-- Assinaturas e pagamentos: leitura do dono; escrita pelo servidor (service role)
-- -----------------------------------------------------------------------------
create policy "assinaturas: cliente vê as suas; admin todas" on public.subscriptions
  for select to authenticated using (client_id = (select auth.uid()) or public.is_admin());
create policy "assinaturas: admin gerencia" on public.subscriptions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "pagamentos: cliente vê os seus; admin todos" on public.payments
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.subscriptions s
      where s.id = subscription_id and s.client_id = (select auth.uid())
    )
  );

create policy "uso do plano: cliente vê o seu; admin todos" on public.subscription_usages
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.subscriptions s
      where s.id = subscription_id and s.client_id = (select auth.uid())
    )
  );

create policy "lista de espera: cliente gerencia a sua" on public.plan_waitlist
  for all to authenticated
  using (client_id = (select auth.uid()))
  with check (client_id = (select auth.uid()));
create policy "lista de espera: admin vê" on public.plan_waitlist
  for select to authenticated using (public.is_admin());

-- -----------------------------------------------------------------------------
-- Avaliações
-- -----------------------------------------------------------------------------
create policy "avaliações: públicas aprovadas, as próprias, ou admin" on public.reviews
  for select to anon, authenticated
  using (is_public or client_id = (select auth.uid()) or public.is_admin());

create policy "avaliações: cliente avalia atendimento concluído" on public.reviews
  for insert to authenticated
  with check (
    client_id = (select auth.uid())
    and not is_public
    and exists (
      select 1 from public.appointments a
      where a.id = appointment_id
        and a.client_id = (select auth.uid())
        and a.status = 'completed'
    )
  );

create policy "avaliações: admin modera" on public.reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
