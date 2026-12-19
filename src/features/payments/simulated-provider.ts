import type {
  CreateSubscriptionInput,
  PaymentProvider,
  ProviderResult,
  WebhookEvent,
} from './types'

/** Tokens especiais para testar os caminhos de erro na demo. */
export const SIMULATED_TOKENS = {
  approved: 'sim_ok',
  declined: 'sim_declined',
} as const

type Options = { generateId?: () => string }

/** Gateway falso usado na demo: aprova ou recusa na hora, sem cobrar nada. */
export class SimulatedProvider implements PaymentProvider {
  readonly name = 'simulated'
  private readonly generateId: () => string

  constructor(options: Options = {}) {
    this.generateId = options.generateId ?? (() => crypto.randomUUID())
  }

  async createSubscription(input: CreateSubscriptionInput): Promise<ProviderResult> {
    const providerRef = `sim_sub_${this.generateId()}`
    const payment = {
      amountCents: input.plan.priceCents,
      providerRef: `sim_pay_${this.generateId()}`,
    }

    if (input.paymentMethodToken === SIMULATED_TOKENS.declined) {
      return {
        status: 'pending',
        providerRef,
        payment: { ...payment, status: 'failed' },
        failureReason: 'Pagamento recusado (simulação).',
      }
    }

    return { status: 'active', providerRef, payment: { ...payment, status: 'paid' } }
  }

  async cancelSubscription(): Promise<void> {}

  async updatePaymentMethod(): Promise<void> {}

  async parseWebhook(request: Request): Promise<WebhookEvent> {
    return (await request.json()) as WebhookEvent
  }
}
