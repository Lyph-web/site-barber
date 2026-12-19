import { describe, expect, it } from 'vitest'

import { SIMULATED_TOKENS, SimulatedProvider } from './simulated-provider'
import type { CreateSubscriptionInput } from './types'

const provider = new SimulatedProvider({ generateId: () => 'abc' })

const input = (token: string): CreateSubscriptionInput => ({
  subscriptionId: 'sub-1',
  customer: { id: 'c-1', name: 'Cliente Teste', email: 'cliente@example.com' },
  plan: { id: 'p-1', name: 'Plano Mensal', priceCents: 8990 },
  paymentMethodToken: token,
})

describe('SimulatedProvider', () => {
  it('ativa a assinatura e registra o pagamento como pago', async () => {
    const result = await provider.createSubscription(input(SIMULATED_TOKENS.approved))
    expect(result).toEqual({
      status: 'active',
      providerRef: 'sim_sub_abc',
      payment: { status: 'paid', amountCents: 8990, providerRef: 'sim_pay_abc' },
    })
  })

  it('mantém a assinatura pendente quando o pagamento é recusado', async () => {
    const result = await provider.createSubscription(input(SIMULATED_TOKENS.declined))
    expect(result.status).toBe('pending')
    expect(result.payment.status).toBe('failed')
    expect(result.failureReason).toMatch(/recusado/)
  })
})
