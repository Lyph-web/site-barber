import { createExampleAgenda } from './agenda-example'
import type { ClientsApi } from './clients-model'
import { example } from './example'

// Uma agenda por sessão de demonstração. Nenhum cliente real é consultado.
export function createDemo() {
  const agenda = createExampleAgenda(example.day)
  let directory: Promise<ClientsApi> | undefined
  function contacts() {
    directory ??= import('./clients-example').then(({ createExampleClients }) =>
      createExampleClients(example.day, agenda.visits),
    )
    return directory
  }
  const clients: ClientsApi = {
    list: async (filters) => (await contacts()).list(filters),
    detail: async (id, page) => (await contacts()).detail(id, page),
    save: async (input) => (await contacts()).save(input),
  }
  return { example, agenda, clients }
}
export type DemoData = ReturnType<typeof createDemo>
