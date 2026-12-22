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
    email text,
    raw_user_meta_data jsonb default '{}'
  );
  create table auth.mfa_factors(user_id uuid, status text);
  create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal', current_setting('test.aal', true)) $$;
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
assert.equal((await as('authenticated', C2, 'select count(*)::int as n from appointments'))[0].n, 3)
await as('authenticated', C2, `update plans set price_cents = 9990 where name = 'Clube Light'`)
assert.equal(
  (await q(`select price_cents from plans where name = 'Clube Light'`))[0].price_cents,
  9990,
)
ok('dono vê todos os agendamentos e altera preços')

await db.exec("insert into auth.mfa_factors values ('" + C1 + "','verified')")
assert.equal((await as('authenticated', C1, 'select id from profiles')).length, 0)
await db.exec("set test.aal='aal2'")
assert.equal(
  (await as('authenticated', C1, 'update profiles set notify_news=true returning id')).length,
  1,
)
ok('segundo fator exigido e preferências restritas ao titular')

console.log(`\n${passed} verificações passaram.`)
