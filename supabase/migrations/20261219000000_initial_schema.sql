-- =============================================================================
-- Site Barber: schema inicial (Fase 1)
-- Modelo descrito em docs/architecture.md, seção 5.
-- Valores monetários em centavos (integer). Instantes em timestamptz (UTC).
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.user_role as enum ('client', 'barber', 'manager', 'owner');
create type public.appointment_status as enum ('scheduled', 'completed', 'canceled', 'no_show');
create type public.appointment_origin as enum ('plan', 'single');
create type public.subscription_status as enum ('pending', 'active', 'past_due', 'canceled');
create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded');

-- -----------------------------------------------------------------------------
-- Utilitário: updated_at automático
-- -----------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Pessoas
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (char_length(phone) <= 20),
  birth_date date,
  cpf text check (cpf ~ '^\d{11}$'),
  lead_source text check (char_length(lead_source) <= 40),
  avatar_url text,
  address jsonb,
  role public.user_role not null default 'client',
  accepted_terms_at timestamptz,
  penalty_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.profiles.penalty_until is 'Bloqueio de novos agendamentos após falta (no-show).';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente quando alguém se cadastra no Supabase Auth.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, lead_source, accepted_terms_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'phone',
    new.raw_user_meta_data ->> 'lead_source',
    case when (new.raw_user_meta_data ->> 'accepted_terms')::boolean then now() end
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Barbearia: unidades, equipe, serviços, jornada
-- -----------------------------------------------------------------------------
create table public.units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  address_line text,
  neighborhood text,
  city text,
  state char(2),
  postal_code text,
  phone text,
  whatsapp text,
  timezone text not null default 'America/Sao_Paulo',
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  display_name text not null,
  bio text,
  photo_url text,
  instagram text,
  active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);
comment on column public.staff.profile_id is 'Conta de login do barbeiro (opcional).';

create table public.staff_units (
  staff_id uuid not null references public.staff (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete cascade,
  primary key (staff_id, unit_id)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  duration_min smallint not null check (duration_min between 5 and 480),
  price_cents integer not null check (price_cents >= 0),
  is_featured boolean not null default false,
  active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.staff_services (
  staff_id uuid not null references public.staff (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  duration_min smallint check (duration_min between 5 and 480),
  price_cents integer check (price_cents >= 0),
  primary key (staff_id, service_id)
);
comment on table public.staff_services is 'Serviços que cada barbeiro faz; duração/preço próprios são opcionais.';

create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index working_hours_staff_weekday_idx on public.working_hours (staff_id, weekday);

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index time_off_staff_range_idx on public.time_off using gist (staff_id, tstzrange(starts_at, ends_at));

-- -----------------------------------------------------------------------------
-- Planos e assinaturas
-- -----------------------------------------------------------------------------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price_cents integer not null check (price_cents > 0),
  slots_total integer check (slots_total > 0),
  is_featured boolean not null default false,
  benefits text[] not null default '{}',
  active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);
comment on column public.plans.slots_total is 'Vagas de assinantes; null = ilimitado.';

create table public.plan_rules (
  plan_id uuid primary key references public.plans (id) on delete cascade,
  uses_per_month smallint check (uses_per_month > 0),
  allowed_weekdays smallint[] not null default '{0,1,2,3,4,5,6}'
    check (allowed_weekdays <@ '{0,1,2,3,4,5,6}'::smallint[])
);
comment on column public.plan_rules.uses_per_month is 'null = uso ilimitado.';

create table public.plan_services (
  plan_id uuid not null references public.plans (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  primary key (plan_id, service_id)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  status public.subscription_status not null default 'pending',
  current_period_start timestamptz,
  current_period_end timestamptz,
  seller_staff_id uuid references public.staff (id) on delete set null,
  provider text not null default 'simulated',
  provider_ref text,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (current_period_end is null or current_period_end > current_period_start)
);
-- No máximo uma assinatura "viva" por cliente.
create unique index subscriptions_one_live_per_client
  on public.subscriptions (client_id) where status in ('pending', 'active', 'past_due');

create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

create table public.plan_waitlist (
  plan_id uuid not null references public.plans (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (plan_id, client_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  status public.payment_status not null default 'pending',
  provider text not null,
  provider_ref text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_subscription_idx on public.payments (subscription_id);

-- -----------------------------------------------------------------------------
-- Agendamentos
-- -----------------------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  staff_id uuid not null references public.staff (id),
  unit_id uuid not null references public.units (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  origin public.appointment_origin not null default 'single',
  subscription_id uuid references public.subscriptions (id) on delete set null,
  total_cents integer not null default 0 check (total_cents >= 0),
  notes text check (char_length(notes) <= 500),
  canceled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((origin = 'plan') = (subscription_id is not null)),
  -- Garantia final contra horário duplicado: o mesmo barbeiro não pode ter
  -- dois agendamentos ativos que se sobreponham.
  constraint appointments_no_overlap exclude using gist (
    staff_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('scheduled', 'completed'))
);
create index appointments_client_idx on public.appointments (client_id, starts_at desc);
create index appointments_unit_day_idx on public.appointments (unit_id, starts_at);

create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

create table public.appointment_services (
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  service_id uuid not null references public.services (id),
  name text not null,
  duration_min smallint not null,
  price_cents integer not null check (price_cents >= 0),
  primary key (appointment_id, service_id)
);
comment on table public.appointment_services is 'Nome, duração e preço congelados no momento do agendamento.';

create table public.subscription_usages (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  used_at timestamptz not null default now()
);
create index subscription_usages_sub_idx on public.subscription_usages (subscription_id, used_at);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
comment on column public.reviews.is_public is 'Aprovado pela barbearia para aparecer no site.';

-- -----------------------------------------------------------------------------
-- Configurações (linha única)
-- -----------------------------------------------------------------------------
create table public.settings (
  id boolean primary key default true check (id),
  business_name text not null default 'Navalha & Co.',
  cancel_tolerance_min integer not null default 60 check (cancel_tolerance_min >= 0),
  no_show_penalty_min integer not null default 720 check (no_show_penalty_min >= 0),
  min_advance_min integer not null default 30 check (min_advance_min >= 0),
  max_advance_days integer not null default 30 check (max_advance_days > 0),
  slot_step_min integer not null default 15 check (slot_step_min between 5 and 60),
  updated_at timestamptz not null default now()
);
insert into public.settings default values;

create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();
