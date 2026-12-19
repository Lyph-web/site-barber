import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export const APP_TIMEZONE = 'America/Sao_Paulo'

/** Cria o instante correspondente a uma data (yyyy-MM-dd) e hora (HH:mm) no fuso informado. */
export function zonedDateTime(date: string, time: string, timeZone: string = APP_TIMEZONE): Date {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(new TZDate(year, month - 1, day, hours, minutes, timeZone).getTime())
}

/** Dia da semana (0 = domingo) de uma data yyyy-MM-dd. */
export function weekdayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/** Formata um instante no fuso da barbearia. Ex.: "21 de dezembro, 17:30". */
export function formatInZone(
  instant: Date,
  pattern = "d 'de' MMMM, HH:mm",
  timeZone: string = APP_TIMEZONE,
): string {
  return format(new TZDate(instant, timeZone), pattern, { locale: ptBR })
}
