import { weekdayOf } from '@/lib/dates'
import { plans, price, type Visit } from './demo'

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
  if (covered && allowed) return { total: 0, coveredBy: planName, planName }
  const extra = !!planName && !covered
  return {
    total: extra ? discount(full) : full,
    original: extra ? full : undefined,
    planName,
    coveredBy: undefined,
  }
}

export function includesService(plan: number, service: number) {
  return plan === 1 ? service <= 4 : plan === 2 ? service <= 3 : plan === 0 && service <= 1
}
export const discount = (value: number) => Math.round(value * 0.8)
export const canMove = (start: number, now: number) => start - now >= 7 * 86400000
