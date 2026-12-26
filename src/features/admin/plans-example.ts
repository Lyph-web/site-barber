import type { createExampleClients } from './clients-example'
import { example } from './example'
import { SUBSCRIPTIONS_PAGE_SIZE, type Plan, type PlansApi } from './plans-model'

const services = [
  { id: 'social', name: 'Corte social' },
  { id: 'degrade', name: 'Corte degradê' },
  { id: 'barba', name: 'Barba completa' },
  { id: 'combo', name: 'Corte + barba' },
  { id: 'sobrancelha', name: 'Sobrancelha' },
  { id: 'pigmentacao', name: 'Pigmentação' },
]

export function exampleCatalog(): Plan[] {
  return (example.plans ?? []).map((p, i) => ({
    ...p,
    id: 'plan-' + i,
    revision: '0',
    price: [8990, 12990, 16990][i],
    uses: i === 2 ? null : 4,
    days: i === 2 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3],
    services: services.slice(0, [2, 4, 5][i]).map((service) => service.id),
    active: true,
  }))
}

export function createExamplePlans(
  catalog: Plan[],
  contacts: () => Promise<ReturnType<typeof createExampleClients>>,
): PlansApi {
  let revision = 0
  return {
    async load(status, page) {
      const directory = await contacts()
      const ids = directory.subscribers(status)
      const offset = (page - 1) * SUBSCRIPTIONS_PAGE_SIZE
      const subscriptions = await Promise.all(
        ids.slice(offset, offset + SUBSCRIPTIONS_PAGE_SIZE).map(async (id) => {
          const client = await directory.detail(id, 1)
          if (!client?.plan || client.status === 'lead' || client.status === 'none') throw Error()
          const { name, plan, used, limit, periodEnd, status } = client
          return { clientId: id, name, plan, used, limit, periodEnd, status }
        }),
      )
      return { services, plans: structuredClone(catalog), subscriptions, total: ids.length }
    },
    async save(input) {
      const directory = await contacts()
      const current = catalog.find((p) => p.id === input.id)
      if (input.id && (!current || current.revision !== input.revision)) return { status: 'stale' }
      const name = input.name.trim()
      const { price, days, uses, active } = input
      if (
        name.length < 2 ||
        name.length > 60 ||
        !Number.isInteger(price) ||
        price < 1 ||
        price > 9999999 ||
        (uses !== null && (!Number.isInteger(uses) || uses < 1 || uses > 31)) ||
        !days.length ||
        new Set(days).size !== days.length ||
        days.some((d) => !Number.isInteger(d) || d < 0 || d > 6) ||
        !input.services.length ||
        new Set(input.services).size !== input.services.length ||
        input.services.some((id) => !services.some((s) => s.id === id))
      )
        return { status: 'invalid' }
      if (catalog.some((p) => p !== current && p.name.toLowerCase() === name.toLowerCase())) {
        return { status: 'duplicate' }
      }
      const id = current?.id ?? 'plan-' + catalog.length
      const next = {
        id,
        name,
        revision: String(++revision),
        price,
        active,
        uses,
        days: [...days],
        services: [...input.services],
        count: current?.count ?? 0,
      }
      if (current) {
        directory.renamePlan(current.name, name)
        catalog[catalog.indexOf(current)] = next
      } else catalog.push(next)
      return { status: 'ok', id }
    },
  }
}
