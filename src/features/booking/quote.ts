import { weekdayOf } from '@/lib/dates'
import { plans, services, price, type Visit } from './demo'

export type Reservation = Visit & {
  id: string
  total: number
  planName?: string
  original?: number
  coveredBy?: string
  canceled?: boolean
}
export type Preview = { plan?: number; duo?: boolean; reservations: Reservation[] }

export function quote(plan: number, visit: Visit, reservations: Reservation[]) {
  const { service, person, day } = visit
  const full = price(service, person)
  const used = reservations.filter(
    (v) => !v.canceled && v.coveredBy === plans[plan]?.[0] && v.day.slice(0, 7) === day.slice(0, 7),
  ).length
  const covered = includesService(plan, service)
  const allowed = plan === 1 ? weekdayOf(day) !== 0 : [1, 2, 3].includes(weekdayOf(day)) && used < 4
  const planName = plans[plan]?.[0]
  const included = covered && allowed
  const base = included ? 0 : full
  const additions = (visit.extras ?? []).reduce((sum, i) => sum + price(i, person), 0)
  const original = base + additions
  const total = planName ? (covered ? base : discount(base)) + discount(additions) : original
  return {
    total,
    original: total < original ? original : undefined,
    planName,
    coveredBy: included ? planName : undefined,
  }
}

export function includesService(plan: number, service: number) {
  return plan === 1 ? service <= 4 : plan === 2 ? service <= 3 : plan === 0 && service <= 1
}
export const discount = (value: number) => Math.round(value * 0.8)
export const canMove = (start: number, now: number) => start - now >= 7 * 86400000

export function serviceGroups(plan: number) {
  const all = services.map((_, i) => i)
  if (plan < 0) return [{ title: 'Serviços avulsos', included: false, items: all }]
  return [
    {
      title: 'Inclusos no plano',
      included: true,
      items: all.filter((i) => includesService(plan, i)),
    },
    {
      title: 'Extras · Pague na barbearia',
      included: false,
      items: all.filter((i) => !includesService(plan, i)),
    },
  ]
}
