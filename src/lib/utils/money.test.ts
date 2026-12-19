import { describe, expect, it } from 'vitest'

import { formatBRL } from './money'

describe('formatBRL', () => {
  it('formata centavos em reais', () => {
    expect(formatBRL(8990)).toBe('R$\u00a089,90')
  })

  it('formata zero', () => {
    expect(formatBRL(0)).toBe('R$\u00a00,00')
  })
})
