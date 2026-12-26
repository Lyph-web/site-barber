import { createExampleAgenda } from './agenda-example'
import type { ClientsApi } from './clients-model'
import type { createExampleClients } from './clients-example'
import { createExamplePlans, exampleCatalog } from './plans-example'
import { example } from './example'

// Uma agenda por sessão de demonstração. Nenhum cliente real é consultado.
export function createDemo() {
  const catalog = exampleCatalog()
  const agenda = createExampleAgenda(example.day, catalog)
  let directory: Promise<ReturnType<typeof createExampleClients>> | undefined
  function contacts() {
    directory ??= import('./clients-example').then(({ createExampleClients }) =>
      createExampleClients(example.day, agenda.visits, catalog),
    )
    return directory
  }
  const clients: ClientsApi = {
    list: async (filters) => (await contacts()).list(filters),
    detail: async (id, page) => (await contacts()).detail(id, page),
    save: async (input) => (await contacts()).save(input),
  }
  return {
    get example() {
      return {
        ...example,
        plans: catalog.filter((p) => p.count > 0).map(({ name, count }) => ({ name, count })),
        upcoming: example.upcoming.map((visit) => {
          const index = example.plans?.findIndex((p) => p.name === visit.plan) ?? -1
          return index < 0 ? visit : { ...visit, plan: catalog[index].name }
        }),
      }
    },
    agenda,
    clients,
    plans: createExamplePlans(catalog, contacts),
  }
}
export type DemoData = ReturnType<typeof createDemo>
