import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ActionProps, AgendaResult, AgendaChange } from './agenda-model'
import { formatBRL } from '@/lib/utils/money'
import s from './agenda.module.css'
export const labels = {
  start: 'Iniciar atendimento',
  complete: 'Concluir atendimento',
  no_show: 'Registrar falta',
  cancel: 'Cancelar agendamento',
  reschedule: 'Remarcar',
  create: 'Novo agendamento',
}
const errors: Record<Exclude<AgendaResult, 'ok'>, string> = {
  conflict: 'Há uma reserva nesse intervalo. Escolha outro horário.',
  invalid:
    'Confira os dados e o horário. Só é possível iniciar ou registrar falta após a hora marcada.',
  unavailable: 'Horário indisponível para este profissional. Escolha outro horário.',
  client: 'Confira o e-mail e se a conta do cliente está apta para agendar.',
  stale: 'Esta reserva mudou. Atualize a agenda antes de continuar.',
  plan: 'O plano não cobre esta data ou já atingiu o limite de usos.',
  denied: 'Acesso encerrado.',
  error: 'Não foi possível confirmar a alteração. Atualize a agenda antes de tentar novamente.',
}
export default function AgendaActions({
  action,
  booking,
  visit,
  staff,
  day,
  today,
  preview,
  onClose,
  onSubmit,
}: ActionProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [person, choose] = useState(0)
  const current = staff[person]
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const create = action === 'create'
  const scheduling = create || action === 'reschedule'
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const value = (n: string) => String(form.get(n) ?? '').trim()
    const input: AgendaChange = { action }
    if (create) {
      Object.assign(input, {
        staffId: current.id,
        unitId: current.unitId,
        serviceId: value('service'),
      })
      if (!preview) input.email = booking?.email ?? value('email')
      else if (booking) input.demoClient = { id: booking.id, name: booking.name }
    } else if (visit) Object.assign(input, { id: visit.id, updatedAt: visit.updatedAt })
    if (scheduling) Object.assign(input, { day: value('day'), time: value('time') })
    setBusy(true)
    try {
      const result = await onSubmit(input)
      if (result !== 'ok') setError(errors[result])
    } catch {
      setError(errors.error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      className={s.modal}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      aria-labelledby="action-name"
    >
      <form onSubmit={submit} autoComplete="off">
        <small>{preview ? 'Simulação local' : 'Agenda da equipe'}</small>
        <h2 id="action-name">{labels[action]}</h2>
        {visit && (
          <p>
            <strong>{visit.client}</strong> · {visit.barber} ·{' '}
            {visit.day.split('-').reverse().join('/')} às {visit.time}
          </p>
        )}
        {create && (
          <>
            <p>Encaixe avulso pelo valor integral, sem usar créditos de plano.</p>
            {booking ? (
              <strong>Cliente · {booking.name}</strong>
            ) : preview ? (
              <strong>Cliente de demonstração</strong>
            ) : (
              <label>
                E-mail do cliente cadastrado
                <input name="email" autoComplete="off" type="email" required maxLength={254} />
              </label>
            )}
            <label>
              Profissional e unidade
              <select value={person} onChange={(e) => choose(Number(e.target.value))}>
                {staff.map((p, i) => (
                  <option key={p.id + p.unitId} value={i}>
                    {p.name} · {p.unit}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Serviço avulso
              <select name="service" key={person} required>
                {current.services.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {formatBRL(v.price)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {scheduling && (
          <div className={s.fields}>
            <label>
              Data
              <input
                type="date"
                name="day"
                required
                min={today}
                defaultValue={day < today ? today : day}
              />
            </label>
            <label>
              Horário
              <select name="time" defaultValue={visit?.time ?? ''} required>
                <option value="" disabled>
                  Escolher
                </option>
                {Array.from({ length: preview ? 22 : 48 }, (_, index) => {
                  const i = index + (preview ? 18 : 0)
                  const time = String(Math.floor(i / 2)).padStart(2, '0') + (i % 2 ? ':30' : ':00')
                  return <option key={time}>{time}</option>
                })}
              </select>
            </label>
          </div>
        )}
        {scheduling && <p>Horário de Brasília. A disponibilidade será conferida ao confirmar.</p>}
        {action === 'cancel' && <p>O horário será liberado para outra reserva.</p>}
        {error && <p role="alert">{error}</p>}
        <div className={s.buttons}>
          <button className={s.outline} type="button" onClick={onClose} disabled={busy}>
            Voltar
          </button>
          <button disabled={busy}>{busy ? 'Salvando…' : 'Confirmar'}</button>
        </div>
      </form>
    </dialog>
  )
}
