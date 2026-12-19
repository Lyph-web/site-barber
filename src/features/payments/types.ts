export type SubscriptionStatus = 'pending' | 'active' | 'past_due' | 'canceled'
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

export type CreateSubscriptionInput = {
  subscriptionId: string
  customer: { id: string; name: string; email: string }
  plan: { id: string; name: string; priceCents: number }
  /** Token do meio de pagamento gerado pelo checkout do gateway. Nunca dados de cartão crus. */
  paymentMethodToken: string
}

export type ProviderResult = {
  status: SubscriptionStatus
  providerRef: string
  payment: { status: PaymentStatus; amountCents: number; providerRef: string }
  failureReason?: string
}

export type WebhookEvent = {
  type: 'payment.paid' | 'payment.failed' | 'subscription.canceled'
  providerRef: string
}

/**
 * Contrato único de cobrança (ADR-0003). Trocar de gateway = nova implementação desta interface.
 */
export interface PaymentProvider {
  readonly name: string
  createSubscription(input: CreateSubscriptionInput): Promise<ProviderResult>
  cancelSubscription(providerRef: string): Promise<void>
  updatePaymentMethod(providerRef: string, paymentMethodToken: string): Promise<void>
  parseWebhook(request: Request): Promise<WebhookEvent>
}
