import { describe, expect, it } from 'vitest'

import { formatInZone, zonedDateTime } from '@/lib/dates'

import { availableSlots, type SlotQuery } from './slots'

const day = '2026-12-21' // segunda-feira
const hhmm = (dates: Date[]) => dates.map((d) => formatInZone(d, 'HH:mm'))

const base: SlotQuery = {
  date: day,
  workingWindows: [{ start: '09:00', end: '11:00' }],
  busy: [],
  durationMin: 30,
  stepMin: 30,
  now: zonedDateTime('2026-12-20', '12:00'),
  minAdvanceMin: 30,
}

describe('availableSlots', () => {
  it('gera horários dentro do turno, cabendo a duração inteira', () => {
    expect(hhmm(availableSlots(base))).toEqual(['09:00', '09:30', '10:00', '10:30'])
  })

  it('não oferece horário que termina depois do fim do turno', () => {
    expect(hhmm(availableSlots({ ...base, durationMin: 45 }))).toEqual(['09:00', '09:30', '10:00'])
  })

  it('remove horários que conflitam com agendamentos existentes', () => {
    const busy = [{ start: zonedDateTime(day, '09:30'), end: zonedDateTime(day, '10:00') }]
    expect(hhmm(availableSlots({ ...base, busy }))).toEqual(['09:00', '10:00', '10:30'])
  })

  it('considera conflito parcial com serviço longo', () => {
    const busy = [{ start: zonedDateTime(day, '10:00'), end: zonedDateTime(day, '10:30') }]
    const slots = availableSlots({ ...base, busy, durationMin: 60, stepMin: 15 })
    expect(hhmm(slots)).toEqual(['09:00'])
  })

  it('respeita a antecedência mínima', () => {
    const now = zonedDateTime(day, '09:10')
    expect(hhmm(availableSlots({ ...base, now }))).toEqual(['10:00', '10:30'])
  })

  it('junta turnos diferentes (manhã e tarde) em ordem', () => {
    const workingWindows = [
      { start: '14:00', end: '15:00' },
      { start: '09:00', end: '10:00' },
    ]
    expect(hhmm(availableSlots({ ...base, workingWindows }))).toEqual([
      '09:00',
      '09:30',
      '14:00',
      '14:30',
    ])
  })

  it('retorna vazio em dia sem turno', () => {
    expect(availableSlots({ ...base, workingWindows: [] })).toEqual([])
  })

  it('rejeita duração inválida', () => {
    expect(() => availableSlots({ ...base, durationMin: 0 })).toThrow(RangeError)
  })
})
