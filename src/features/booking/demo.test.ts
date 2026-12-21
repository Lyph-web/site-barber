import { it, expect } from 'vitest'
import { schedule } from './demo'
const day = '2026-12-21',
  now = new Date('2026-12-20T00:00Z')
it('respeita a meia hora, almoço e a duração interna de visitas', () => {
  const times = schedule(day, 0, 2, [{ day, person: 2, service: 0, time: '09:00' }], now).map(
    ([time]) => time,
  )
  expect(times[0]).toBe('10:00')
  expect(times).not.toContain('11:30')
  expect(times).not.toContain('12:00')
  expect(times.every((t) => /:(00|30)$/.test(t))).toBe(true)
  expect(schedule('2026-12-20', 0, 1, [], now)).toEqual([])
  expect(schedule(day, 5, 0, [], now).every(([, id]) => id === 4)).toBe(true)
})
