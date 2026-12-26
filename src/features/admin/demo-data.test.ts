import { expect, test } from 'vitest'
import { createDemo } from './demo-data'

const all = { search: '', status: '', plan: '', page: 1 } as const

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
