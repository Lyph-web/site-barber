import { addMinutes, isBefore } from 'date-fns'

import { APP_TIMEZONE, zonedDateTime } from '@/lib/dates'

export type TimeWindow = { start: string; end: string } // "HH:mm"
export type Interval = { start: Date; end: Date }

export type SlotQuery = {
  /** Dia no formato yyyy-MM-dd */
  date: string
  /** Turnos de trabalho do barbeiro nesse dia */
  workingWindows: TimeWindow[]
  /** Agendamentos ativos e bloqueios (folga, almoço) já existentes */
  busy: Interval[]
  /** Duração total dos serviços escolhidos */
  durationMin: number
  /** Intervalo entre opções de horário (ex.: 15 em 15 min) */
  stepMin: number
  /** Instante atual, injetado para facilitar testes */
  now: Date
  /** Antecedência mínima para agendar */
  minAdvanceMin: number
  timeZone?: string
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}

/**
 * Calcula os horários de início possíveis para um barbeiro em um dia.
 * Mesma regra da função SQL `available_slots` (fase 5): o banco continua sendo
 * a garantia final contra conflitos (exclusion constraint em `appointments`).
 */
export function availableSlots(query: SlotQuery): Date[] {
  const { date, workingWindows, busy, durationMin, stepMin, now, minAdvanceMin } = query
  const timeZone = query.timeZone ?? APP_TIMEZONE

  if (durationMin <= 0 || stepMin <= 0) {
    throw new RangeError('durationMin e stepMin precisam ser maiores que zero')
  }

  const earliest = addMinutes(now, minAdvanceMin)
  const slots: Date[] = []

  for (const window of workingWindows) {
    const windowStart = zonedDateTime(date, window.start, timeZone)
    const windowEnd = zonedDateTime(date, window.end, timeZone)

    for (
      let start = windowStart;
      !isBefore(windowEnd, addMinutes(start, durationMin));
      start = addMinutes(start, stepMin)
    ) {
      const candidate = { start, end: addMinutes(start, durationMin) }
      if (isBefore(start, earliest)) continue
      if (busy.some((interval) => overlaps(candidate, interval))) continue
      slots.push(start)
    }
  }

  return slots.sort((a, b) => a.getTime() - b.getTime())
}
