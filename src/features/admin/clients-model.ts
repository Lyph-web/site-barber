export type ClientStatus = 'active' | 'pending' | 'past_due' | 'none' | 'lead'
export type ClientRow = {
  id: string
  name: string
  maskedPhone: string | null
  plan: string | null
  status: ClientStatus
  lastVisit: string | null
}
export type ClientVisit = {
  day: string
  time: string
  barber: string
  service: string
  unit: string
  amount: number
  plan: string | null
  status: 'scheduled' | 'completed' | 'canceled' | 'no_show' | 'in_progress'
}
export type ClientDetail = ClientRow & {
  since: string
  phone: string | null
  email: string | null
  updatedAt: string
  used: number | null
  limit: number | null
  periodEnd: string | null
  upcoming: ClientVisit | null
  history: ClientVisit[]
  historyTotal: number
}
export type ClientFilters = {
  search: string
  plan: string
  status: ClientStatus | ''
  page: number
}
export type ClientPage = { rows: ClientRow[]; total: number; active: number; plans: string[] }
export type ClientInput = {
  name: string
  phone: string
  email?: string
  id?: string
  updatedAt?: string
}
export type ClientSave =
  { status: 'ok'; id: string } | { status: 'invalid' | 'duplicate' | 'stale' | 'error' }
export type ClientsApi = {
  list: (filters: ClientFilters) => Promise<ClientPage>
  detail: (id: string, page: number) => Promise<ClientDetail | null>
  save: (input: ClientInput) => Promise<ClientSave>
}
export type ClientsProps = {
  initialClient?: string
  api: ClientsApi
  owner: boolean
  preview: boolean
  today: string
  unit: string
  onBook: (client: ClientDetail) => void
}
export const PAGE_SIZE = 7
export const HISTORY_SIZE = 5
