import { describe, expect, it } from 'vitest'

import { formatInZone, weekdayOf, zonedDateTime } from './index'

describe('datas no fuso da barbearia', () => {
  it('converte horário local de São Paulo para UTC', () => {
    expect(zonedDateTime('2026-12-21', '17:30').toISOString()).toBe('2026-12-21T20:30:00.000Z')
  })

  it('calcula o dia da semana', () => {
    expect(weekdayOf('2026-12-21')).toBe(1) // segunda-feira
    expect(weekdayOf('2026-12-20')).toBe(0) // domingo
  })

  it('formata em português no fuso local', () => {
    expect(formatInZone(new Date('2026-12-21T20:30:00Z'))).toBe('21 de dezembro, 17:30')
  })
})
