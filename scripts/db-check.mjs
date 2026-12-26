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
const q = async (sql, params) => (await db.query(sql, params)).rows
let passed = 0
const ok = (label) => {
  passed++
  console.log(`  ✓ ${label}`)
}

const C1 = '11111111-1111-4111-8111-111111111111'
const C2 = '22222222-2222-4222-8222-222222222222'
const BARBER = '00000000-0000-4000-b000-000000000002'
const UNIT = '00000000-0000-4000-a000-000000000001'

async function as(role, sub, sql, params) {
  await db.exec(
    `select set_config('request.jwt.claim.sub', '${sub ?? ''}', false); set role ${role};`,
  )
  try {
    return await q(sql, params)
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
const catalogSql = readFileSync(join(root, 'catalog.sql'), 'utf8')
await db.exec(catalogSql)
await rejects(db.exec(catalogSql), /Catálogo já preenchido/)
assert.deepEqual(
  await q(`select name,price_cents from services order by sort_order`),
  [
    ['Corte degradê', 5000],
    ['Corte social', 4500],
    ['Barba completa', 4000],
    ['Corte + barba', 8000],
    ['Sobrancelha', 1500],
    ['Pigmentação', 3500],
  ].map(([name, price_cents]) => ({ name, price_cents })),
)
assert.deepEqual(
  await q(`select p.name,p.price_cents,r.uses_per_month,r.allowed_weekdays,
    array(select s.sort_order from plan_services ps join services s on ps.service_id=s.id
      where ps.plan_id=p.id order by s.sort_order) services
    from plans p join plan_rules r on r.plan_id=p.id order by p.sort_order`),
  [
    ['Clube Light', 8990, 4, [1, 2, 3], [1, 2]],
    ['Clube Duo', 12990, 4, [1, 2, 3], [1, 2, 3, 4]],
    ['Clube Completo', 16990, null, [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5]],
  ].map(([name, price_cents, uses_per_month, allowed_weekdays, services]) => ({
    name,
    price_cents,
    uses_per_month,
    allowed_weekdays,
    services,
  })),
)
ok('catálogo provisório com seis serviços, três planos, preços, dias e coberturas sem duplicação')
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

await rejects(as('authenticated', C1, 'update plans set price_cents=1'), /permission denied/)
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
for (const sql of [
  'update plans set price_cents=9990',
  'update plan_rules set uses_per_month=1',
  'delete from plan_services',
]) {
  await rejects(as('authenticated', C2, sql), /permission denied/)
}
ok('dono vê todos os agendamentos e só edita o catálogo pela operação validada')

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

console.log('Gestão de clientes')
const rpc = async (sub, sql, params) =>
  (await as(sub ? 'authenticated' : 'anon', sub, 'select public.' + sql + ' as result', params))[0]
    .result
const list = (filters = {}, sub = C2) =>
  rpc(sub, 'admin_clients($1::jsonb)', [JSON.stringify({ page: 1, ...filters })])
const detail = (id, page = 1, sub = C2) => rpc(sub, 'admin_client($1::uuid, $2::int)', [id, page])
const save = (input, sub = C2) => rpc(sub, 'admin_client_save($1::jsonb)', [JSON.stringify(input)])
const lead = { name: "Teste D'Ávila", email: 'contato@example.com', phone: '11900001111' }
const checkBlocked = async (sub) => {
  assert.deepEqual(await list({}, sub), { status: 'denied' })
  assert.deepEqual(await detail(C1, 1, sub), { status: 'denied' })
  assert.deepEqual(await save(lead, sub), { status: 'denied' })
}
await rejects(list({}, null), /permission denied/)
await rejects(detail(C1, 1, null), /permission denied/)
await rejects(save(lead, null), /permission denied/)
await db.exec(`insert into auth.sessions values ('${C1}','${C1}')`)
await checkBlocked(C1)
await db.exec(`update profiles set role='barber' where id='${C2}'`)
await checkBlocked(C2)
await db.exec(`update profiles set role='owner' where id='${C2}'; set test.aal='aal1'`)
await checkBlocked(C2)
await db.exec(`set test.aal='aal2'; delete from auth.sessions where user_id='${C2}'`)
await checkBlocked(C2)
ok('lista, ficha e edição recusam visitante, cliente, barbeiro, sessão revogada e acesso sem MFA')

await db.exec(`
  insert into auth.sessions values ('${C2}', '${C2}');
  update appointments set status='completed' where id='${otherVisit.id}';
  insert into appointments(client_id,staff_id,unit_id,starts_at,ends_at,status,notes)
    select '${C1}', '${BARBER}', '${UNIT}', now()-n*interval '1 day',
      now()-n*interval '1 day'+interval '30 minutes','completed','nota privada'
    from generate_series(1,6) n;
  insert into auth.users(email,raw_user_meta_data)
    select 'teste'||n||'@example.com',jsonb_build_object('full_name','Pessoa '||n)
    from generate_series(1,7) n;
  insert into appointments(client_id,staff_id,unit_id,starts_at,ends_at,status)
    select id,'${otherVisit.staffId}','${otherVisit.unitId}',now()-interval '2 days',
      now()-interval '2 days'+interval '30 minutes','completed'
    from auth.users where email='teste1@example.com';
`)
const outside = (await q("select id from auth.users where email='teste1@example.com'"))[0].id
const firstPage = (await list()).data
const nextPage = (await list({ page: 2 })).data
assert.equal(firstPage.total, 8)
assert.equal(firstPage.active, 1)
assert.equal(firstPage.rows.length, 7)
assert.equal(nextPage.rows.length, 1)
assert.equal(new Set([...firstPage.rows, ...nextPage.rows].map((r) => r.id)).size, 8)
assert.equal((await list({ status: 'none' })).data.total, 7)
assert.equal((await list({ plan: 'Clube Light' })).data.total, 1)
assert.equal((await list({ status: 'active', plan: 'Clube Completo' })).data.total, 0)
for (const search of ['CLIENTE UM', '9999900', 'C1@EXAMPLE']) {
  const result = (await list({ search })).data
  assert.deepEqual(
    result.rows.map((r) => r.id),
    [C1],
  )
  assert.doesNotMatch(JSON.stringify(result), /@|11999990000/)
  assert.match(result.rows[0].maskedPhone, /0000$/)
}
ok('paginação sem repetição e filtros por plano, situação e contato com retorno mascarado')

const card = (await detail(C1)).data
assert.equal(card.email, 'c1@example.com')
assert.equal(card.phone, '11999990000')
assert.equal(card.plan, 'Clube Light')
assert.equal(card.limit, 4)
assert.equal(card.upcoming.day, tomorrow)
assert.equal(card.upcoming.time, '14:00')
assert.equal(card.upcoming.plan, 'Clube Light')
assert.equal(card.history.length, 5)
const history = [...card.history, ...(await detail(C1, 2)).data.history]
assert.equal(history.length, card.historyTotal)
assert.ok(history.some((v) => v.unit === otherVisit.unit))
assert.doesNotMatch(JSON.stringify(card), /nota privada|cpf|birth_date|address|provider_ref/)
ok('ficha do cliente exibe plano, próxima visita e histórico paginado sem dados extras')

assert.equal((await save({ ...lead, email: 'C1@example.com' })).status, 'duplicate')
assert.equal((await save({ ...lead, phone: '12' })).status, 'invalid')
assert.equal((await save({ ...lead, email: 'invalido' })).status, 'invalid')
const createdLead = await save(lead)
assert.equal(createdLead.status, 'ok')
assert.equal((await save({ ...lead, email: lead.email.toUpperCase() })).status, 'duplicate')
assert.equal((await list({ search: 'avila' })).data.total, 1)
await rejects(
  as('authenticated', C2, 'select * from barber_private.client_leads'),
  /permission denied/,
)
await rejects(
  as('authenticated', C1, "select * from barber_private.client_directory('{}',true,null)"),
  /permission denied/,
)
const leadCard = (await detail(createdLead.id)).data
assert.equal(leadCard.status, 'lead')
assert.equal((await list({ status: 'lead' })).data.total, 1)
const leadEdit = { ...lead, id: createdLead.id, updatedAt: leadCard.updatedAt, name: 'Novo nome' }
assert.equal((await save(leadEdit)).status, 'ok')
assert.equal((await save(leadEdit)).status, 'stale')
assert.equal((await detail(createdLead.id)).data.name, 'Novo nome')
assert.equal((await q('select id from auth.users where email=$1', [lead.email])).length, 0)
ok('pré-cadastro validado e editável, sem duplicar e-mail nem criar credenciais')

const edit = { id: C1, updatedAt: card.updatedAt, name: 'Novo cliente', phone: '11900002222' }
await db.exec(`update profiles set role='manager' where id='${C2}'`)
assert.deepEqual(
  (await list()).data.rows.map((r) => r.id),
  [C1],
)
for (const search of ['11999990000', 'c1@example.com']) {
  assert.equal((await list({ search })).data.total, 0)
}
for (const id of [outside, createdLead.id]) assert.equal((await detail(id)).data, null)
const scoped = (await detail(C1)).data
assert.equal(scoped.phone, null)
assert.equal(scoped.email, null)
assert.equal(scoped.used, null)
assert.equal(scoped.historyTotal, card.historyTotal - 1)
assert.ok(scoped.history.every((v) => v.unit === at.unit))
assert.equal((await save(edit)).status, 'denied')
assert.equal((await save(lead)).status, 'denied')
ok('gerente só consulta clientes e visitas da unidade, sem busca por contato nem acesso à edição')

await db.exec(`update profiles set role='owner' where id='${C2}'`)
assert.equal((await save(edit)).status, 'ok')
assert.equal((await save(edit)).status, 'stale')
const edited = (await detail(C1)).data
assert.equal(edited.name, edit.name)
assert.equal(edited.phone, edit.phone)
await save({ ...edit, updatedAt: edited.updatedAt, role: 'owner', email: 'alterado@example.com' })
assert.equal((await detail(C1)).data.email, card.email)
assert.equal((await q(`select role from profiles where id='${C1}'`))[0].role, 'client')
ok('edição do cliente preserva e-mail, função e alterações concorrentes')

await db.exec(`insert into auth.users(email,email_confirmed_at,raw_user_meta_data)
  values ('contato@example.com',null,'{"full_name":"Nome da conta"}')`)
assert.deepEqual(
  (await list({ search: lead.email })).data.rows.map((r) => r.id),
  [createdLead.id],
)
await db.exec("update auth.users set email_confirmed_at=now() where email='contato@example.com'")
const matched = (await list({ search: lead.email })).data.rows
assert.equal(matched.length, 1)
assert.equal(matched[0].name, 'Nome da conta')
assert.equal(matched[0].status, 'none')
assert.equal((await detail(createdLead.id)).data, null)
ok('ao confirmar o e-mail, a conta substitui o pré-cadastro sem sobrescrever o perfil')

console.log('Gestão de planos')
const catalog = (status = '', page = 1, sub = C2) =>
  rpc(sub, 'admin_plans($1::text,$2::integer)', [status, page])
const savePlan = (input, sub = C2) =>
  rpc(sub, 'admin_plan_save($1::jsonb)', [JSON.stringify(input)])
const input = {
  name: 'Clube de Teste',
  price: 12990,
  active: true,
  days: [1, 2, 3],
  services: [service.id],
  uses: 4,
}
const plansBlocked = async (sub) => {
  assert.deepEqual(await catalog('', 1, sub), { status: 'denied' })
  assert.deepEqual(await savePlan(input, sub), { status: 'denied' })
}
await rejects(catalog('', 1, null), /permission denied/)
await rejects(savePlan(input, null), /permission denied/)
await plansBlocked(C1)
for (const role of ['barber', 'manager']) {
  await db.exec(`update profiles set role='${role}' where id='${C2}'`)
  await plansBlocked(C2)
}
await db.exec(`update profiles set role='owner' where id='${C2}'; set test.aal='aal1'`)
await plansBlocked(C2)
await db.exec(`set test.aal='aal2'; delete from auth.sessions where user_id='${C2}'`)
await plansBlocked(C2)
await db.exec(`insert into auth.sessions values ('${C2}','${C2}')`)
ok('gestão de planos restrita ao proprietário com sessão válida e segundo fator')

const beforePlans = (await catalog()).data
assert.equal(beforePlans.plans.length, 3)
assert.equal(beforePlans.services.length, 6)
const light = beforePlans.plans.find((p) => p.name === 'Clube Light')
assert.equal(light.count, 1)
assert.equal(beforePlans.subscriptions[0].clientId, C1)
assert.equal(beforePlans.subscriptions[0].limit, 4)
assert.equal(beforePlans.subscriptions[0].used, edited.used)
assert.doesNotMatch(JSON.stringify(beforePlans), /@|11900002222|provider|payment|nota privada/)
const inactive = beforePlans.services.find((v) => v.id !== service.id).id
await q('update public.services set active=false where id=$1', [inactive])
assert.equal((await catalog()).data.services.length, 5)
for (const override of [
  { name: ' x ' },
  { name: 'a'.repeat(61) },
  { name: 12 },
  { active: 'true' },
  { price: 0 },
  { price: 10000000 },
  { price: '100' },
  { price: 9850.5 },
  { days: [] },
  { days: [0, 7] },
  { days: ['1'] },
  { days: [1, 2, 2] },
  { uses: undefined },
  { uses: 0 },
  { uses: 32 },
  { uses: '5' },
  { services: [] },
  { services: null },
  { services: [service.id, service.id] },
  { services: [inactive] },
  { services: [C1] },
  { services: ['inexistente'] },
  { id: light.id },
  { revision: light.revision },
  { role: 'owner' },
]) {
  assert.equal(
    (await savePlan({ ...input, ...override })).status,
    'invalid',
    JSON.stringify(override),
  )
}
assert.equal((await catalog()).data.plans.length, 3)
ok('recusa campos extras, preço, limites, agenda ou serviços inválidos sem gravação parcial')

const added = await savePlan(input)
assert.equal(added.status, 'ok')
assert.equal((await savePlan({ ...input, name: ' clube de TESTE ' })).status, 'duplicate')
const readPlan = async (id) => (await catalog()).data.plans.find((p) => p.id === id)
const stored = await readPlan(added.id)
assert.deepEqual(stored, { ...input, id: added.id, revision: stored.revision, count: 0 })
const replacement = beforePlans.services.find((v) => ![service.id, inactive].includes(v.id)).id
const patch = {
  ...input,
  id: stored.id,
  revision: stored.revision,
  active: false,
  price: 14990,
  days: [6, 0, 1],
  services: [replacement],
  uses: null,
}
assert.equal((await savePlan({ ...patch, name: light.name })).status, 'duplicate')
assert.equal((await savePlan({ ...patch, services: [inactive] })).status, 'invalid')
assert.deepEqual(await readPlan(added.id), stored)
assert.equal((await savePlan(patch)).status, 'ok')
assert.equal((await savePlan(patch)).status, 'stale')
const paused = await readPlan(added.id)
assert.notEqual(paused.revision, stored.revision)
assert.deepEqual(paused, { ...patch, revision: paused.revision, days: [0, 1, 6], count: 0 })
const publicPlan = () => as('anon', null, 'select id from plans where id=$1', [stored.id])
assert.equal((await publicPlan()).length, 0)
assert.equal((await savePlan({ ...patch, revision: paused.revision, active: true })).status, 'ok')
assert.equal((await publicPlan()).length, 1)
ok('cria, edita, pausa e reativa planos, rejeita nomes duplicados e versões antigas')

await q(
  "update appointments set origin='plan',subscription_id=(select id from subscriptions) where id=$1",
  [at.id],
)
const existingRecords = () =>
  q(`select
    (select jsonb_agg(a order by a.id) from appointments a) as visits,
    (select jsonb_agg(s order by s.id) from subscriptions s) as subscriptions,
    (select jsonb_agg(p order by p.id) from payments p) as payments`)
const records = await existingRecords()
const priced = {
  id: light.id,
  revision: light.revision,
  name: light.name,
  price: 9990,
  days: light.days,
  services: (await readPlan(light.id)).services,
  uses: 4,
  active: false,
}
assert.equal((await savePlan(priced)).status, 'ok')
const changed = await readPlan(light.id)
assert.equal(changed.count, 1)
assert.equal(changed.price, 9990)
assert.equal(changed.active, false)
assert.equal((await catalog()).data.subscriptions[0].used, 1)
assert.equal((await detail(C1)).data.used, 1)
assert.deepEqual(await existingRecords(), records)
ok('pausar e editar o preço preserva pagamentos, agendamentos, assinaturas e uso no mês')

await db.exec(`
  insert into subscriptions(client_id,plan_id,status,current_period_start,current_period_end)
  select u.id,'${added.id}',
    case when u.email='teste3@example.com' then 'past_due'::subscription_status
      when u.email='teste4@example.com' then 'canceled'::subscription_status
      else 'active'::subscription_status end,
    case when u.email='teste1@example.com' then now()+interval '1 day' end,
    case when u.email='teste2@example.com' then now()-interval '1 day' end
    from auth.users u where u.email like 'teste%@example.com';
`)
const recent = (await catalog()).data
const older = (await catalog('', 2)).data
assert.equal(recent.total, 8)
assert.equal(recent.subscriptions.length, 5)
assert.equal(older.subscriptions.length, 3)
assert.equal(
  new Set([...recent.subscriptions, ...older.subscriptions].map((s) => s.clientId)).size,
  8,
)
assert.equal((await readPlan(added.id)).count, 3)
for (const filter of ['active', 'past_due', 'canceled', 'expired', 'pending']) {
  const result = (await catalog(filter)).data
  assert.equal(result.total, filter === 'active' ? 4 : 1)
  assert.ok(result.subscriptions.every((s) => s.status === filter))
  if (filter !== 'active') assert.equal(result.subscriptions[0].used, null)
}
assert.equal((await catalog('outro')).status, 'invalid')
ok(
  'paginação e filtros diferenciam assinaturas vigentes, futuras, expiradas, atrasadas e canceladas',
)

console.log(`\n${passed} verificações passaram.`)
