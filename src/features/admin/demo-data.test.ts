import { expect, test } from 'vitest'
import { createDemo } from './demo-data'
import type { PlanInput } from './plans-model'

const all = { search: '', status: '', plan: '', page: 1 } as const

test('os planos da demonstração usam o mesmo catálogo nas fichas e no painel', async () => {
  const demo = createDemo()
  const page = await demo.plans.load('', 1)
  expect(page.plans.map((p) => [p.price, p.uses, p.days])).toEqual([
    [8990, 4, [1, 2, 3]],
    [12990, 4, [1, 2, 3]],
    [16990, null, [1, 2, 3, 4, 5, 6]],
  ])
  const active = await demo.plans.load('active', 1)
  expect(active.total).toBe(128)
  expect(active.subscriptions).toHaveLength(5)
  expect((await demo.plans.load('active', 26)).subscriptions).toHaveLength(3)
  const light = page.plans[0]
  const edit = { ...light, active: false, name: 'Novo nome', uses: 5, days: [1, 2, 3, 4] }
  const subscriber = active.subscriptions[0]
  const visit = demo.agenda.visits.find((v) => v.demoClientId === subscriber.clientId)!
  const reschedule = {
    action: 'reschedule',
    id: visit.id,
    day: '2026-12-17',
    time: '10:30',
  } as const
  expect(await demo.agenda.change(reschedule)).toBe('plan')
  expect(await demo.plans.save(edit)).toEqual({ status: 'ok', id: light.id })
  expect(await demo.plans.save(edit)).toEqual({ status: 'stale' })
  expect(await demo.agenda.change(reschedule)).toBe('ok')
  expect(await demo.clients.detail(subscriber.clientId, 1)).toMatchObject({
    plan: edit.name,
    status: 'active',
    limit: 5,
    upcoming: { plan: edit.name, amount: 4950 },
  })
  expect((await demo.plans.load('active', 1)).subscriptions[0]).toMatchObject({
    name: subscriber.name,
    plan: edit.name,
    limit: 5,
  })
  expect(demo.example.plans![0]).toEqual({ name: edit.name, count: light.count })
  expect(createDemo().example.plans![0].name).toBe(light.name)
})

test('novo plano valida dados, pode ser pausado e não cria assinaturas', async () => {
  const demo = createDemo()
  const input: PlanInput = {
    name: 'Clube de teste',
    active: true,
    price: 6990,
    uses: 2,
    days: [3],
    services: ['social'],
  }
  for (const change of [
    { services: [] },
    { days: [1, 1] },
    { uses: 0 },
    { price: 1.5 },
    { services: ['inexistente'] },
  ]) {
    expect(await demo.plans.save({ ...input, ...change })).toEqual({ status: 'invalid' })
  }
  expect((await demo.plans.save(input)).status).toBe('ok')
  expect((await demo.plans.save({ ...input, name: input.name.toUpperCase() })).status).toBe(
    'duplicate',
  )
  const created = (await demo.plans.load('', 1)).plans.at(-1)!
  expect(created).toMatchObject({ ...input, count: 0 })
  expect((await demo.plans.save({ ...created, active: false })).status).toBe('ok')
  expect((await demo.plans.load('active', 1)).total).toBe(128)
  expect((await demo.plans.load('', 1)).plans.at(-1)?.active).toBe(false)
})

test('a lista e o painel exibem o mesmo total de assinaturas ativas', async () => {
  const { clients, example } = createDemo()
  const list = await clients.list(all)
  expect(list.active).toBe(example.plans!.reduce((sum, plan) => sum + plan.count, 0))
  for (const plan of example.plans!) {
    const filtered = await clients.list({ ...all, plan: plan.name, status: 'active' })
    expect(filtered.total).toBe(plan.count)
  }
})

test('a ficha acompanha agendamentos de outro mês sem misturar homônimos', async () => {
  const { clients, agenda } = createDemo()
  const { rows } = await clients.list(all)
  const other = rows[0]
  const id = rows[1].id
  const account = await clients.detail(id, 1)
  expect(
    await clients.save({
      id,
      name: other.name,
      phone: '',
      updatedAt: account!.updatedAt,
    }),
  ).toEqual({ status: 'ok', id })
  const originalVisit = (await clients.detail(other.id, 1))!.upcoming
  const current = (await clients.detail(id, 1))!.upcoming!
  expect(current.barber).not.toBe(originalVisit!.barber)
  const day = '2027-01-20'
  const scheduled = agenda.visits.find((v) => v.demoClientId === id)!
  expect(await agenda.change({ action: 'reschedule', id: scheduled.id, day, time: '11:00' })).toBe(
    'ok',
  )
  expect((await clients.detail(id, 1))!.upcoming).toMatchObject({ day, time: '11:00' })
  expect((await clients.detail(other.id, 1))!.upcoming).toEqual(originalVisit)
  expect(await agenda.change({ action: 'cancel', id: scheduled.id })).toBe('ok')
  expect((await clients.detail(id, 1))!.history[0]).toMatchObject({ day, status: 'canceled' })
  expect((await createDemo().clients.detail(id, 1))!.name).toBe(rows[1].name)
})
