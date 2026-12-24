/**
 * Valida migrations, seed e regras de segurança (RLS) num Postgres embutido (PGlite),
 * sem precisar de Docker. Imita o mínimo do Supabase: schema `auth`, papéis anon/authenticated.
 * A validação completa continua sendo `npm run db:reset` no Supabase local.
 *
 * Uso: npm run db:check
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'

const root = join(import.meta.dirname, '..', 'supabase')
const db = new PGlite({ extensions: { btree_gist } })
const q = async (sql) => (await db.query(sql)).rows
let passed = 0
const ok = (label) => {
  passed++
  console.log(`  ✓ ${label}`)
}

const C1 = '11111111-1111-4111-8111-111111111111'
const C2 = '22222222-2222-4222-8222-222222222222'
const BARBER = '00000000-0000-4000-b000-000000000002'
const UNIT = '00000000-0000-4000-a000-000000000001'

async function as(role, sub, sql) {
  await db.exec(
    `select set_config('request.jwt.claim.sub', '${sub ?? ''}', false); set role ${role};`,
  )
  try {
    return await q(sql)
  } finally {
    await db.exec('reset role')
  }
}

async function rejects(promise, pattern) {
  await assert.rejects(promise, (error) => pattern.test(error.message))
}

// Esqueleto do Supabase ----------------------------------------------------------
await db.exec(`
  create schema extensions;
  create schema auth;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text, email_confirmed_at timestamptz default now(), deleted_at timestamptz,
    raw_user_meta_data jsonb default '{}'
  );
  create table auth.sessions(id uuid primary key,user_id uuid);
  create table auth.mfa_factors(user_id uuid, status text);
  create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal', current_setting('test.aal', true),'session_id',current_setting('request.jwt.claim.sub',true)) $$;
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
`)

console.log('Migrations e seed')
for (const file of readdirSync(join(root, 'migrations')).sort()) {
  await db.exec(readFileSync(join(root, 'migrations', file), 'utf8'))
  ok(file)
}
await db.exec(readFileSync(join(root, 'seed.sql'), 'utf8'))
ok('seed.sql')

const [counts] = await q(`select
  (select count(*)::int from units) as units,
  (select count(*)::int from staff) as staff,
  (select count(*)::int from services) as services,
  (select count(*)::int from plans) as plans`)
assert.deepEqual(counts, { units: 2, staff: 4, services: 6, plans: 3 })
ok('dados da demo carregados')

console.log('Cadastro')
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${C1}', 'c1@example.com', '{"full_name": "Cliente Um", "accepted_terms": true}'),
  ('${C2}', 'c2@example.com', '{"full_name": "Cliente Dois"}')`)
const profiles = await q(
  `select full_name, role, accepted_terms_at is not null as terms from profiles order by full_name`,
)
assert.deepEqual(profiles, [
  { full_name: 'Cliente Dois', role: 'client', terms: false },
  { full_name: 'Cliente Um', role: 'client', terms: true },
])
ok('perfil criado automaticamente no cadastro, com aceite de termos')

console.log('Agenda')
const appt = (start, end, status = 'scheduled') => `
  insert into appointments (client_id, staff_id, unit_id, starts_at, ends_at, status)
  values ('${C1}', '${BARBER}', '${UNIT}', '${start}', '${end}', '${status}')`
await db.exec(appt('2026-12-21 17:30-03', '2026-12-21 18:10-03'))
await rejects(
  db.exec(appt('2026-12-21 18:00-03', '2026-12-21 18:30-03')),
  /appointments_no_overlap/,
)
ok('mesmo barbeiro não pode ter horários sobrepostos')
await db.exec(appt('2026-12-21 18:10-03', '2026-12-21 18:40-03'))
ok('horário que começa quando o anterior termina é aceito')
await db.exec(appt('2026-12-21 17:30-03', '2026-12-21 18:00-03', 'canceled'))
ok('agendamento cancelado libera o horário')

console.log('Segurança (RLS)')
assert.equal((await as('anon', null, 'select count(*)::int as n from plans'))[0].n, 3)
ok('visitante vê os planos')
assert.equal((await as('anon', null, 'select count(*)::int as n from profiles'))[0].n, 0)
ok('visitante não vê perfis')
assert.equal((await as('authenticated', C2, 'select count(*)::int as n from appointments'))[0].n, 0)
ok('cliente não vê agendamentos de outro cliente')
assert.equal((await as('authenticated', C1, 'select count(*)::int as n from appointments'))[0].n, 3)
ok('cliente vê os próprios agendamentos')
assert.equal((await as('authenticated', C1, 'select count(*)::int as n from profiles'))[0].n, 1)
ok('cliente vê só o próprio perfil')

await rejects(
  as('authenticated', C1, `update profiles set role = 'owner' where id = '${C1}'`),
  /permission denied/,
)
assert.equal((await q(`select role from profiles where id = '${C1}'`))[0].role, 'client')
ok('cliente não consegue mudar o próprio papel')

await as('authenticated', C1, `update profiles set phone = '11999990000' where id = '${C1}'`)
assert.equal((await q(`select phone from profiles where id = '${C1}'`))[0].phone, '11999990000')
ok('cliente edita o próprio telefone')

await rejects(
  as(
    'authenticated',
    C1,
    `insert into appointments (client_id, staff_id, unit_id, starts_at, ends_at)
    values ('${C1}', '${BARBER}', '${UNIT}', '2026-12-22 10:00-03', '2026-12-22 10:30-03')`,
  ),
  /row-level security/,
)
ok('cliente não cria agendamento direto na tabela')

await as('authenticated', C1, `update plans set price_cents = 1`)
assert.ok((await q(`select min(price_cents)::int as m from plans`))[0].m > 1)
ok('cliente não altera preços')

await db.exec(`update profiles set role = 'owner' where id = '${C2}'`)
const panel = async (sub = C2) =>
  (await as('authenticated', sub, 'select public.admin_dashboard() as response'))[0].response
await rejects(as('anon', null, 'select public.admin_dashboard()'), /permission denied/)
assert.equal((await panel(C1)).status, 'denied')
assert.equal((await panel()).status, 'mfa')
assert.equal((await as('authenticated', C2, 'select id from appointments')).length, 0)
ok('visitante, cliente e proprietário sem MFA não recebem dados administrativos')

await db.exec(`
  insert into auth.sessions(id,user_id) values ('${C2}','${C2}');
  insert into auth.mfa_factors values ('${C2}','verified');
  set test.aal='aal2';
`)
assert.equal((await panel()).status, 'ready')
assert.equal((await as('authenticated', C2, 'select count(*)::int as n from appointments'))[0].n, 3)
await as('authenticated', C2, `update plans set price_cents = 9990 where name = 'Clube Light'`)
assert.equal(
  (await q(`select price_cents from plans where name = 'Clube Light'`))[0].price_cents,
  9990,
)
ok('dono vê todos os agendamentos e altera preços')

await db.exec("set test.aal='aal1'")
await db.exec("insert into auth.mfa_factors values ('" + C1 + "','verified')")
assert.equal((await as('authenticated', C1, 'select id from profiles')).length, 0)
await db.exec("set test.aal='aal2'")
assert.equal(
  (await as('authenticated', C1, 'update profiles set notify_news=true returning id')).length,
  1,
)
ok('segundo fator exigido e preferências restritas ao titular')

await db.exec(`
  delete from appointments;
  delete from working_hours;
  insert into working_hours(staff_id,unit_id,weekday,start_time,end_time)
  values ('${BARBER}','${UNIT}',extract(dow from now() at time zone 'America/Sao_Paulo'),'09:00','11:00');
  insert into time_off(staff_id,starts_at,ends_at)
  select '${BARBER}',d+interval '10 hours',d+interval '11 hours' from
    (select date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' d) a;
  insert into appointments(client_id,staff_id,unit_id,starts_at,ends_at)
  select '${C1}',st.staff_id,st.unit_id,d+interval '9 hours',d+interval '9 hours 30 minutes'
  from staff_units st cross join
    (select date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' d) a
  where st.staff_id='${BARBER}' or st.staff_id='00000000-0000-4000-b000-000000000003';
  insert into subscriptions(client_id,plan_id,status)
  select '${C1}',id,'active' from plans where name='Clube Light';
  insert into payments(subscription_id,amount_cents,provider,status,paid_at)
  select id,8990,'simulated','paid',now() from subscriptions;
  insert into payments(subscription_id,amount_cents,provider,status)
  select id,10000,'simulated','pending' from subscriptions;
`)
const { data: summary } = await panel()
assert.equal(summary.appointments, 2)
assert.equal(summary.revenue, 8990)
assert.equal(summary.daily.at(-1), 8990)
assert.equal(summary.occupancy, 50)
assert.deepEqual(summary.plans, [{ name: 'Clube Light', count: 1 }])
ok('resumo do dono inclui somente valores pagos e desconta os bloqueios da capacidade')
await db.exec(`update profiles set role='manager' where id='${C2}'`)
assert.equal((await panel()).status, 'denied')
await db.exec(`update staff set profile_id='${C2}' where id='${BARBER}'`)
const { data: unitSummary } = await panel()
assert.equal(unitSummary.appointments, 1)
assert.equal(unitSummary.revenue, null)
assert.equal(unitSummary.plans, null)
assert.deepEqual(unitSummary.daily, [])
assert.equal((await as('authenticated', C2, 'select id from profiles')).length, 1)
assert.equal((await as('authenticated', C2, 'select id from payments')).length, 0)
ok('gerente só vê o resumo de sua unidade e não vê financeiro nem cadastros globais')
await db.exec(`update profiles set role='barber' where id='${C2}'`)
assert.equal((await panel()).status, 'denied')
assert.equal((await as('authenticated', C2, 'select id from profiles')).length, 1)
await db.exec(`update profiles set role='owner' where id='${C2}'; delete from auth.sessions`)
assert.equal((await panel()).status, 'mfa')
ok('barbeiro e sessão revogada sem acesso ao painel')

const day = "(now() at time zone 'America/Sao_Paulo')::date"
const agenda = async (sub = C2) =>
  (await as('authenticated', sub, 'select public.admin_agenda(' + day + ') as response'))[0]
    .response
const change = async (data, sub = C2) =>
  (
    await as(
      'authenticated',
      sub,
      "select public.admin_agenda_change('" + JSON.stringify(data) + "') as response",
    )
  )[0].response.status
await rejects(as('anon', null, 'select public.admin_agenda(current_date)'), /permission denied/)
await rejects(as('anon', null, "select public.admin_agenda_change('{}')"), /permission denied/)
assert.equal((await agenda()).status, 'denied')
assert.equal(await change({ action: 'create' }), 'denied')
await db.exec("insert into auth.sessions values ('" + C2 + "','" + C2 + "'); set test.aal='aal1'")
assert.equal((await agenda()).status, 'denied')
assert.equal(await change({ action: 'create' }), 'denied')
await db.exec("set test.aal='aal2'")
assert.equal((await agenda(C1)).status, 'denied')
ok('agenda bloqueada para visitante, cliente, sessão revogada e acesso sem segundo fator')
const first = (await agenda()).data
assert.equal(first.visits.length, 2)
assert.ok(!JSON.stringify(first).includes('@'))
const otherVisit = first.visits.find((v) => v.unitId !== UNIT)
await db.exec("update profiles set role='manager' where id='" + C2 + "'")
const managed = (await agenda()).data
assert.equal(managed.visits.length, 1)
assert.ok(managed.staff.every((s) => s.unitId === UNIT))
assert.equal(await change({ ...otherVisit, action: 'cancel' }), 'stale')
assert.equal(await change({ unitId: otherVisit.unitId, action: 'create' }), 'denied')
ok('gerente só lê e opera na própria unidade')
const tomorrow = (await q('select (' + day + '+1)::text as d'))[0].d
await db.exec(
  "insert into working_hours(staff_id,unit_id,weekday,start_time,end_time) values ('" +
    BARBER +
    "','" +
    UNIT +
    "',extract(dow from date '" +
    tomorrow +
    "'),'09:00','18:00')",
)
const service = managed.staff.find((s) => s.id === BARBER).services[0]
const booking = {
  staffId: BARBER,
  unitId: UNIT,
  serviceId: service.id,
  email: 'c1@example.com',
  day: tomorrow,
  time: '10:00',
  action: 'create',
  amount: 1,
}
assert.equal(await change({ ...booking, time: '10:01' }), 'invalid')
assert.equal(await change({ ...booking, time: '23:30' }), 'unavailable')
assert.equal(await change({ ...booking, email: 'outro@example.com' }), 'client')
assert.equal(await change(booking), 'ok')
assert.equal(await change(booking), 'conflict')
const visit = async () => (await agenda()).data.visits.find((v) => v.day === tomorrow)
const created = await visit()
assert.equal(created.amount, service.price)
assert.equal(created.services[0].price, service.price)
assert.equal(await change({ ...created, action: 'start' }), 'invalid')
assert.equal(await change({ ...created, action: 'reschedule', time: '14:30' }), 'ok')
assert.equal(await change({ ...created, action: 'cancel' }), 'stale')
assert.equal((await visit()).time, '14:30')
assert.equal(await change({ ...(await visit()), action: 'cancel' }), 'ok')
assert.equal((await visit()).status, 'canceled')
ok(
  'encaixe avulso em meia hora, preço do banco, conflito, remarcação, versão vencida e cancelamento',
)
const at = managed.visits[0]
await db.exec(
  "update appointments set starts_at=now(),ends_at=now()+interval '1 minute' where id='" +
    at.id +
    "'",
)
const current = async () => (await agenda()).data.visits.find((v) => v.id === at.id)

assert.equal(await change({ ...(await current()), action: 'start' }), 'ok')
assert.equal((await current()).status, 'in_progress')
assert.equal(await change({ ...(await current()), action: 'cancel' }), 'invalid')
assert.equal(await change({ ...(await current()), action: 'complete' }), 'ok')
assert.equal((await current()).status, 'completed')
ok('início e conclusão seguem a ordem correta')
assert.equal(await change(booking), 'ok')
const another = (await agenda()).data.visits.find(
  (v) => v.day === tomorrow && v.status === 'scheduled',
)
await db.exec(
  "update appointments set origin='plan', subscription_id=(select id from subscriptions limit 1) where id='" +
    another.id +
    "';update plan_rules set allowed_weekdays='{}'",
)
const planned = async () => (await agenda()).data.visits.find((v) => v.id === another.id)
assert.equal(await change({ ...(await planned()), action: 'reschedule', time: '11:00' }), 'plan')
await db.exec(
  "update plan_rules set allowed_weekdays='{0,1,2,3,4,5,6}';insert into time_off(staff_id,starts_at,ends_at) values ('" +
    BARBER +
    "','" +
    tomorrow +
    " 12:00-03','" +
    tomorrow +
    " 14:00-03')",
)
assert.equal(
  await change({ ...(await planned()), action: 'reschedule', time: '12:30' }),
  'unavailable',
)
assert.equal(await change({ ...(await planned()), action: 'reschedule', time: '14:00' }), 'ok')
assert.equal((await planned()).plan, 'Clube Light')
ok('remarcação preserva plano e respeita dias e horários bloqueados')

console.log(`\n${passed} verificações passaram.`)
