import { test, expect } from 'vitest'
import { quote, canMove, type Reservation } from './quote'
const visit = { service: 0, person: 1, day: '2026-12-21', time: '09:00' }
test('avulso usa valor integral inclusive para profissional e combo', () => {
  expect(quote(-1, visit, []).total).toBe(6000)
  expect(quote(-1, { ...visit, service: 3 }, []).total).toBe(8000)
})
test('Light respeita dia, limite mensal e cancelamento', () => {
  const history: Reservation[] = Array.from({ length: 4 }, (_, i) => ({
    ...visit,
    id: String(i),
    total: 0,
    coveredBy: 'Clube Light',
  }))
  expect(quote(0, visit, history).total).toBe(6000)
  history[0].canceled = true
  expect(quote(0, visit, history).total).toBe(0)
  expect(quote(0, { ...visit, day: '2026-12-24' }, []).total).toBe(6000)
  expect(quote(0, { ...visit, service: 3 }, []).total).toBe(7200)
})
test('Duo cobre combo nos dias fixos e Completo tem dia livre', () => {
  expect(quote(2, { ...visit, service: 2 }, []).total).toBe(0)
  expect(quote(2, visit, []).total).toBe(0)
  expect(quote(1, { ...visit, service: 3 }, []).total).toBe(0)
  expect(quote(1, { ...visit, service: 5 }, []).total).toBe(3150)
})

test('dias fixos, extras e limite de remarcação', () => {
  expect(quote(2, { ...visit, service: 3, day: '2026-12-24' }, []).total).toBe(8000)
  expect(quote(1, { ...visit, service: 4, day: '2026-12-26' }, []).total).toBe(0)
  expect(quote(0, { ...visit, service: 2 }, [])).toMatchObject({
    total: 3600,
    original: 4000,
    planName: 'Clube Light',
  })
  expect(canMove(604800000, 0)).toBe(true)
  expect(canMove(604800000, 1)).toBe(false)
})

test('extras são somados à visita sem cobrar o serviço coberto', () => {
  const combined = { ...visit, extras: [2, 4] }
  expect(quote(0, combined, [])).toMatchObject({
    coveredBy: 'Clube Light',
    original: 5500,
    total: 4950,
  })
  expect(quote(0, { ...combined, day: '2026-12-24' }, []).total).toBe(10950)
  expect(quote(-1, combined, []).total).toBe(11500)
})

test('sobrancelha custa 15 no avulso, 13,50 como extra e zero no Completo', () => {
  const brow = { ...visit, service: 4 }
  expect(quote(-1, brow, []).total).toBe(1500)
  for (const plan of [0, 2]) expect(quote(plan, brow, []).total).toBe(1350)
  expect(quote(1, brow, []).total).toBe(0)
})
test('somente cupom cadastrado reduz o avulso e não acumula com o plano', () => {
  const brow = { ...visit, service: 4 }
  const catalog = [{ code: 'TESTE', percent: 20 }]
  expect(quote(-1, brow, [], 'TESTE').total).toBe(1500)
  expect(quote(-1, brow, [], 'outro', catalog).total).toBe(1500)
  expect(quote(-1, brow, [], ' teste ', catalog).total).toBe(1200)
  expect(quote(0, brow, [], 'TESTE', catalog).total).toBe(1350)
})
