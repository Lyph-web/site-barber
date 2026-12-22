export type DashboardData = {
  name: string
  role: 'owner' | 'manager'
  unit: string
  day: string
  revenue: number | null
  appointments: number
  occupancy: number | null
  plans: { name: string; count: number }[] | null
  daily: number[]
  previous: number[]
  upcoming: {
    time: string
    client: string
    barber: string
    service: string
    plan: string | null
    amount: number
  }[]
}

export type Access = { status: 'ready'; data: DashboardData } | { status: 'mfa' | 'denied' }
