import type { DemoVisit } from './agenda-example'
import type { AgendaVisit } from './agenda-model'
import type { Plan, SubscriptionStatus } from './plans-model'
import {
  HISTORY_SIZE,
  PAGE_SIZE,
  type ClientDetail,
  type ClientRow,
  type ClientsApi,
  type ClientVisit,
} from './clients-model'
import { example } from './example'

const first =
  'Abel Adriano Alan Alex Alice Antônio Artur Augusto Beto Bianca Caio Camila Cátia Daniel Danilo David Denis Davi Eduardo Elias Eric Eva Fábio Fernando Gabriel Heitor Hugo Inácio Isabel Júlia Ícaro'.split(
    ' ',
  )
const last =
  'Alves Bastos Brito Castro Corrêa Duarte Farias Fernandes Ferreira Franco Gomes Guedes Lima Machado Martins Mendes Miranda Moraes Oliveira Peixoto Pereira Pinto Ramos Ribeiro Rocha Santos Sousa Teixeira Torres Vieira'.split(
    ' ',
  )
const fold = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const mask = (phone: string) =>
  phone
    ? '(' +
      phone.slice(0, 2) +
      ') ' +
      (phone.length === 11 ? phone[2] : '') +
      '••••-' +
      phone.slice(-4)
    : null

type Contact = ClientRow & Pick<ClientDetail, 'email' | 'phone' | 'updatedAt' | 'since'>
function row({ id, name, maskedPhone, plan, status, lastVisit }: Contact): ClientRow {
  return { id, name, maskedPhone, plan, status, lastVisit }
}
function visit(v: AgendaVisit): ClientVisit {
  const { day, time, barber, unit, amount, plan, status } = v
  return {
    day,
    time,
    barber,
    unit,
    amount,
    plan,
    status,
    service: v.services.map((s) => s.name).join(' + '),
  }
}

// Somente na demonstração. As alterações são descartadas quando se encerra a sessão.
export function createExampleClients(
  today: string,
  visits: DemoVisit[],
  catalog: Plan[],
): ClientsApi & {
  subscribers: (status: SubscriptionStatus | '') => string[]
  renamePlan: (previous: string, name: string) => void
} {
  const date = new Date(today + 'T12:00:00Z')
  const ago = (n: number) => new Date(date.getTime() - n * 86400000).toISOString().slice(0, 10)
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
    .toISOString()
    .slice(0, 10)
  const [light, duo, complete] = catalog.map((p) => p.name)
  const priority = [
    'João Silva',
    'Pedro Reis',
    'Felipe Costa',
    'André Costa',
    'Bruno Rosa',
    'Carlos Lima',
    'Luís Dias',
  ]
  const suffix = ['3180', '7223', '3411', '8432', '7122', '6577', '9922']
  const offsets = [6, 14, 17, 7, 3, 22, 8]
  let revision = 0
  const names = [
    ...new Set([
      ...priority,
      ...visits.map((v) => v.client).filter((name) => name !== 'Cliente de demonstração'),
    ]),
  ]
  const assigned = [light, null, null, duo, complete, light, duo]
  const rest = catalog.flatMap(({ name, count }) =>
    Array<string>(count - assigned.filter((p, i) => p === name && i !== 5).length).fill(name),
  )
  const contacts = Array.from({ length: 846 }, (_, i): Contact => {
    const name = names[i] ?? first[i % first.length] + ' ' + last[Math.floor(i / first.length)]
    const phone = '4890000' + (suffix[i] ?? String(1000 + i))
    const plan =
      i < names.length ? (assigned[i] ?? (i === 8 ? duo : null)) : (rest[i - names.length] ?? null)
    return {
      id: 'demo-' + i,
      name,
      phone,
      maskedPhone: mask(phone),
      email: fold(name).replaceAll(' ', '.') + '@example.com',
      status: i === 5 ? 'pending' : i === 8 ? 'past_due' : plan ? 'active' : 'none',
      plan,
      since: ago(125 + (i % 100)),
      updatedAt: '0',
      lastVisit: ago(offsets[i] ?? (i % 21) + 1),
    }
  })
  // Vincule os exemplos iniciais uma vez. Homônimos e alterações de nome não misturam fichas.
  for (const visit of visits) {
    const index = names.indexOf(visit.client)
    if (index >= 0) visit.demoClientId = contacts[index].id
  }
  const members = contacts.filter((c) => c.plan).map(({ id, status }) => ({ id, status }))
  return {
    subscribers(status) {
      return members.filter((c) => !status || c.status === status).map((c) => c.id)
    },
    renamePlan(previous, name) {
      for (const c of contacts) if (c.plan === previous) c.plan = name
      for (const v of visits) if (v.plan === previous) v.plan = name
    },
    async list({ search, plan, status, page }) {
      const term = fold(search.trim())
      const digits = /^[\d\s()+-]+$/.test(term) ? term.replace(/\D/g, '') : ''
      const matches = contacts.filter(
        (c) =>
          (!status || status === c.status) &&
          (!plan || c.plan === plan) &&
          (!term ||
            fold(c.name).includes(term) ||
            c.email?.includes(term) ||
            (digits && c.phone?.includes(digits))),
      )
      const start = (page - 1) * PAGE_SIZE
      const completed = new Map<string, string>()
      for (const v of visits) {
        if (
          v.demoClientId &&
          v.status === 'completed' &&
          v.day > (completed.get(v.demoClientId) ?? '')
        )
          completed.set(v.demoClientId, v.day)
      }
      return {
        rows: matches.slice(start, start + PAGE_SIZE).map((c) => ({
          ...row(c),
          lastVisit: c.status === 'lead' ? null : (completed.get(c.id) ?? c.lastVisit),
        })),
        total: matches.length,
        active: matches.filter((c) => c.status === 'active').length,
        plans: catalog.filter((p) => p.count > 0).map((p) => p.name),
      }
    },
    async detail(id, page) {
      const c = contacts.find((item) => item.id === id)
      if (!c) return null
      const active = c.status === 'active'
      const next = visits.filter((v) => v.demoClientId === id)
      next.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))
      const upcoming = next.find((v) => v.status === 'scheduled' || v.status === 'in_progress')
      const history = next
        .filter((v) => !['scheduled', 'in_progress'].includes(v.status))
        .reverse()
        .map(visit)
      if (c.lastVisit) {
        const lastDay = Date.parse(c.lastVisit + 'T12:00:00Z')
        for (let n = 0; n < (id === 'demo-0' ? 8 : 3); n++) {
          const extra = n % 2 === 1
          history.push({
            day: new Date(lastDay - n * 7 * 86400000).toISOString().slice(0, 10),
            time: '10:00',
            barber: 'Diego',
            unit: example.unit,
            service: extra ? 'Degradê + sobrancelha' : 'Corte social',
            amount: active ? (extra && c.plan !== catalog[2].name ? 1350 : 0) : extra ? 6500 : 4500,
            plan: active ? c.plan : null,
            status: n === 4 ? 'canceled' : n === 6 ? 'no_show' : 'completed',
          })
        }
      }
      const start = (page - 1) * HISTORY_SIZE
      return {
        ...row(c),
        lastVisit: history.find((v) => v.status === 'completed')?.day ?? null,
        phone: c.phone,
        email: c.email,
        updatedAt: c.updatedAt,
        since: c.since,
        limit: active ? (catalog.find((p) => p.name === c.plan)?.uses ?? null) : null,
        periodEnd: active ? end : null,
        used: active
          ? history.filter(
              (v) => v.status === 'completed' && v.plan && v.day.slice(0, 7) === today.slice(0, 7),
            ).length
          : null,
        upcoming: upcoming ? visit(upcoming) : null,
        history: history.slice(start, start + HISTORY_SIZE),
        historyTotal: history.length,
      }
    },
    async save(input) {
      const index = contacts.findIndex((c) => c.id === input.id)
      const existing = contacts[index]
      if (input.id && (!existing || existing.updatedAt !== input.updatedAt))
        return { status: 'stale' }
      const name = input.name.trim()
      const phone = input.phone.replace(/\D/g, '')
      const email =
        existing && existing.status !== 'lead' ? existing.email : input.email?.trim().toLowerCase()
      if (
        name.length < 2 ||
        name.length > 120 ||
        (input.phone && !/^\d{10,11}$/.test(phone)) ||
        !email ||
        email.length > 254 ||
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
      )
        return { status: 'invalid' }
      if (contacts.some((c) => c !== existing && c.email === email)) return { status: 'duplicate' }
      const id = existing?.id ?? 'demo-' + contacts.length
      if (existing) contacts.splice(index, 1)
      for (const v of visits) if (v.demoClientId === id) v.client = name
      contacts.unshift({
        ...(existing ?? {
          since: today,
          status: 'lead',
          plan: null,
          lastVisit: null,
        }),
        name,
        id,
        email,
        phone: phone || null,
        maskedPhone: mask(phone),
        updatedAt: String(++revision),
      })
      return { status: 'ok', id }
    },
  }
}
