import { formatInZone, weekdayOf, zonedDateTime } from '@/lib/dates'
import { availableSlots } from './slots'

export const services = [
  {
    name: 'Corte degradê',
    price: 5000,
    duration: 40,
    detail: 'Degradê na máquina e acabamento na navalha.',
  },
  {
    name: 'Corte social',
    price: 4500,
    duration: 30,
    detail: 'Tesoura e máquina para o dia a dia.',
  },
  {
    name: 'Barba completa',
    price: 4000,
    duration: 30,
    detail: 'Desenho, toalha quente e hidratação.',
  },
  {
    name: 'Corte + barba',
    price: 8000,
    duration: 60,
    detail: 'Cabelo e barba no mesmo atendimento.',
  },
  { name: 'Sobrancelha', price: 1500, duration: 10, detail: 'Limpeza e acabamento na navalha.' },
  { name: 'Pigmentação', price: 3500, duration: 30, detail: 'Preenchimento com Marina.' },
]
export const staff = ['Sem preferência', 'Rafael', 'Diego', 'Lucas', 'Marina']
export const plans = [
  ['Clube Light', 8990, '4 cortes por mês', 'Segunda, terça e quarta · Degradê ou social.'],
  [
    'Clube Completo',
    16990,
    'Corte, barba e sobrancelha ilimitados',
    'Dia livre, de segunda a sábado · Inclui o combo.',
  ],
  [
    'Clube Duo',
    12990,
    '4 visitas de corte e barba por mês',
    'Segunda, terça e quarta · Corte, barba ou combo por visita.',
  ],
] as const
export type Visit = {
  extras?: number[]
  day: string
  time: string
  person: number
  service: number
}
export const key = 'barba-grossa-demo-v2'
export function readVisits(): Visit[] {
  return JSON.parse(localStorage.getItem(key) ?? '[]')
}
export function price(service: number, person: number) {
  return service === 0 && person === 1 ? 6000 : services[service].price
}
function duration(service: number, extras: number[] = []) {
  return extras.reduce((minutes, i) => minutes + services[i].duration, services[service].duration)
}
export function schedule(
  day: string,
  service: number,
  person: number,
  visits: Visit[],
  now: Date,
  extras: number[] = [],
) {
  const week = weekdayOf(day)
  const workingWindows =
    week === 0
      ? []
      : week === 6
        ? [{ start: '09:00', end: '17:00' }]
        : [
            { start: '09:00', end: '12:00' },
            { start: '13:00', end: '20:00' },
          ]
  const slots = new Map<string, number>()
  for (const id of [2, 3, 4, 1]) {
    if ((person && id !== person) || ((service === 5 || extras.includes(5)) && id !== 4)) continue
    const busy = visits
      .filter((v) => v.person === id && v.day === day)
      .map((v) => {
        const start = zonedDateTime(day, v.time)
        return { start, end: new Date(+start + 60000 * duration(v.service, v.extras)) }
      })
    for (const start of availableSlots({
      date: day,
      workingWindows,
      busy,
      durationMin: duration(service, extras),
      stepMin: 30,
      minAdvanceMin: 0,
      now,
    })) {
      const time = formatInZone(start, 'HH:mm')
      if (!slots.has(time)) slots.set(time, id)
    }
  }
  return [...slots].sort(([a], [b]) => a.localeCompare(b))
}
