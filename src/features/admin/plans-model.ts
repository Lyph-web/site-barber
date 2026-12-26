export type PlanInput = {
  id?: string
  revision?: string
  name: string
  price: number
  uses: number | null
  days: number[]
  services: string[]
  active: boolean
}
export type Plan = Required<PlanInput> & { count: number }
export type SubscriptionStatus = 'active' | 'pending' | 'past_due' | 'canceled' | 'expired'
export type PlanPage = {
  services: { id: string; name: string }[]
  plans: Plan[]
  subscriptions: {
    clientId: string
    name: string
    plan: string
    used: number | null
    limit: number | null
    periodEnd: string | null
    status: SubscriptionStatus
  }[]
  total: number
}
export type PlanSave =
  { status: 'ok'; id: string } | { status: 'invalid' | 'duplicate' | 'stale' | 'error' }
export type PlansApi = {
  load: (status: SubscriptionStatus | '', page: number) => Promise<PlanPage>
  save: (input: PlanInput) => Promise<PlanSave>
}
export type PlansProps = {
  api: PlansApi
  unit: string
  preview: boolean
  onClient: (id: string) => void
}
export const SUBSCRIPTIONS_PAGE_SIZE = 5
