export type AgendaService = { id: string; name: string; price: number }
export type AgendaStaff = {
  id: string
  name: string
  unitId: string
  unit: string
  services: AgendaService[]
}
export type AgendaVisit = {
  id: string
  staffId: string
  unitId: string
  barber: string
  unit: string
  client: string
  day: string
  time: string
  end: string
  status: 'scheduled' | 'in_progress' | 'completed' | 'canceled' | 'no_show'
  plan: string | null
  amount: number
  services: { name: string; price: number }[]
  updatedAt: string
}
export type AgendaData = { staff: AgendaStaff[]; visits: AgendaVisit[] }
export type AgendaChange = {
  action: 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule' | 'create'
  id?: string
  updatedAt?: string
  day?: string
  time?: string
  staffId?: string
  unitId?: string
  serviceId?: string
  demoClient?: { id: string; name: string }
  email?: string
}
export type AgendaResult =
  'ok' | 'denied' | 'conflict' | 'invalid' | 'unavailable' | 'client' | 'stale' | 'plan' | 'error'
export type AgendaProps = {
  booking?: { id: string; name: string; email: string }
  clearBooking?: () => void
  today: string
  preview: boolean
  loadWeek: (monday: string) => Promise<AgendaData>
  change: (change: AgendaChange) => Promise<AgendaResult>
}
export type ActionProps = {
  booking?: AgendaProps['booking']
  action: AgendaChange['action']
  visit?: AgendaVisit
  staff: AgendaStaff[]
  day: string
  today: string
  preview: boolean
  onClose: () => void
  onSubmit: (change: AgendaChange) => Promise<AgendaResult>
}
