import { describe, expect, it } from 'vitest'

import { cn } from './cn'

describe('cn', () => {
  it('junta classes e ignora valores falsos', () => {
    expect(cn('a', false, undefined, 'b')).toBe('a b')
  })

  it('a última classe conflitante do Tailwind vence', () => {
    expect(cn('p-2 text-sm', 'p-4')).toBe('text-sm p-4')
  })
})
