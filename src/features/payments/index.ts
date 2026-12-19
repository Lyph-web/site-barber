import { SimulatedProvider } from './simulated-provider'
import type { PaymentProvider } from './types'

export type * from './types'

/** Ponto único de escolha do gateway. Na fase 10 entra o provedor real aqui. */
export function getPaymentProvider(): PaymentProvider {
  return new SimulatedProvider()
}
