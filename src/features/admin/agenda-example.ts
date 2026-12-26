import { example } from './example'
import type { AgendaVisit, AgendaProps } from './agenda-model'
import type { Plan } from './plans-model'

export type DemoVisit = AgendaVisit & { demoClientId?: string }

export function createExampleAgenda(
  today: string,
  catalog: Plan[],
): Pick<AgendaProps, 'loadWeek' | 'change'> & {
  visits: DemoVisit[]
} {
  const services = [
    { id: 'corte', name: 'Corte social', price: 4500 },
    { id: 'barba', name: 'Barba completa', price: 4000 },
    { id: 'combo', name: 'Corte + barba', price: 8000 },
    { id: 'sobrancelha', name: 'Sobrancelha', price: 1500 },
  ]
  const staff = ['Diego', 'Rafael', 'Lucas', 'Marina'].map((name) => ({
    id: name,
    name,
    unit: example.unit,
    unitId: 'demo',
    services,
  }))
  const visits: DemoVisit[] = []
  function add(
    day: string,
    time: string,
    client: string,
    barber: string,
    items: AgendaVisit['services'],
    plan: string | null = null,
    status: AgendaVisit['status'] = 'scheduled',
    demoClientId?: string,
  ) {
    const minutes =
      Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + (items.length > 1 ? 60 : 30)
    const end =
      String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + (minutes % 60 ? '30' : '00')
    visits.push({
      day,
      time,
      end,
      client,
      demoClientId,
      barber,
      services: items,
      plan,
      amount: items.reduce((sum, v) => sum + v.price, 0),
      status,
      id: String(visits.length),
      staffId: barber,
      unitId: 'demo',
      unit: example.unit,
      updatedAt: 'demo',
    })
  }
  example.upcoming.forEach(({ client, time, barber, plan, amount, service }, i) => {
    add(
      today,
      time,
      client,
      barber,
      i === 0
        ? [
            { name: 'Corte social', price: 0 },
            { name: 'Barba completa', price: 3600 },
            { name: 'Sobrancelha', price: 1350 },
          ]
        : [{ name: service, price: amount }],
      plan,
    )
  })
  const names = [
    'Rui Freitas',
    'Henrique Vaz',
    'Léo Prado',
    'Paulo Melo',
    'Gustavo Leal',
    'Raul Reis',
    'Carlos Lima',
    'Ana Costa',
    'Luís Dias',
    'Bruno Rosa',
    'Marcelo Dias',
    'Pedro Melo',
    'Vitor Rocha',
    'Ítalo Prado',
    'Igor Lima',
    'César Vaz',
    'Yuri Cruz',
    'Diogo Leite',
    'Paulo Dias',
    'Edu Silva',
  ]
  names.forEach((name, i) =>
    add(
      today,
      ['09:00', '11:30', '13:00', '14:30', '16:00'][Math.floor(i / 4)],
      name,
      staff[i % 4].name,
      [services[(i + 1) % 4]],
      null,
      i < 4 ? 'completed' : 'scheduled',
    ),
  )
  return {
    visits,
    async loadWeek(start) {
      const limit = new Date(start + 'T00:00:00Z')
      limit.setUTCDate(limit.getUTCDate() + 7)
      return {
        staff,
        visits: visits
          .filter((v) => v.day >= start && v.day < limit.toISOString().slice(0, 10))
          .sort((a, b) => a.time.localeCompare(b.time))
          .map((v) => ({ ...v })),
      }
    },
    async change(c) {
      const v = visits.find((v) => v.id === c.id)
      if (c.action === 'create' || c.action === 'reschedule') {
        const { day, time } = c
        const barber = v?.barber ?? c.staffId
        if (!day || !time || !barber || time < '09:00' || time >= '20:00') return 'unavailable'
        const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
        const end = minutes(time) + (v ? minutes(v.end) - minutes(v.time) : 30)
        if (end > 1200) return 'unavailable'
        if (
          visits.some(
            (item) =>
              item !== v &&
              item.day === day &&
              item.barber === barber &&
              !['canceled', 'no_show'].includes(item.status) &&
              minutes(item.end) > minutes(time) &&
              minutes(item.time) < end,
          )
        )
          return 'conflict'
        if (v) {
          const plan = catalog.find((p) => p.name === v.plan)
          if (v.plan && !plan?.days.includes(new Date(day + 'T00:00:00Z').getUTCDay()))
            return 'plan'
          Object.assign(v, {
            day,
            time,
            end: String(Math.floor(end / 60)).padStart(2, '0') + ':' + (end % 60 ? '30' : '00'),
          })
        } else
          add(
            day,
            time,
            c.demoClient?.name ?? 'Cliente de demonstração',
            barber,
            [services.find((x) => x.id === c.serviceId) ?? services[0]],
            null,
            'scheduled',
            c.demoClient?.id,
          )
      } else if (v)
        v.status = (
          {
            start: 'in_progress',
            complete: 'completed',
            cancel: 'canceled',
            no_show: 'no_show',
          } as const
        )[c.action]
      else return 'invalid'
      return 'ok'
    },
  }
}
