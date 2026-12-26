import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Plan, PlanPage, PlansApi } from './plans-model'
import s from './plans.module.css'

export const weekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const messages = {
  invalid: 'Confira os campos e escolha ao menos um dia e um serviço ativo.',
  duplicate: 'Já existe um plano com esse nome.',
  stale: 'Esse plano mudou. Cancele e atualize a lista antes de editar novamente.',
  error: 'Não foi possível confirmar o salvamento. Confira a lista e tente novamente.',
}

type Props = {
  plan: Plan | null
  services: PlanPage['services']
  save: PlansApi['save']
  close: () => void
  saved: (id: string) => void
  preview: boolean
}

export default function PlanEditor({ plan, services, save, close, saved, preview }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [unlimited, setUnlimited] = useState(plan?.uses === null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const name = String(data.get('name')).trim()
    const value = String(data.get('price')).trim()
    const days = data
      .getAll('days')
      .map(Number)
      .sort((a, b) => a - b)
    const included = data.getAll('service').map(String)
    const uses = unlimited ? null : Number(data.get('uses'))
    if (name.length < 2 || name.length > 60)
      return setError('Informe um nome com 2 a 60 caracteres.')
    const invalidPrice = 'Informe uma mensalidade de R$ 0,01 a R$ 99.999,99.'
    if (!/^(?:\d+|\d{1,2}\.\d{3}(?=,))(?:[.,]\d{1,2})?$/.test(value)) return setError(invalidPrice)
    const price = Math.round(
      100 * Number(value.includes(',') ? value.replace('.', '').replace(',', '.') : value),
    )
    if (price < 1 || price > 9999999) return setError(invalidPrice)
    if (uses !== null && (!Number.isInteger(uses) || uses < 1 || uses > 31))
      return setError('Escolha de 1 a 31 visitas ou marque visitas ilimitadas.')
    if (!days.length) return setError('Escolha ao menos um dia da semana.')
    if (!included.length) return setError('Escolha ao menos um serviço incluso.')
    if (plan?.count && !data.has('confirm'))
      return setError('Confirme a alteração para os assinantes atuais.')
    setBusy(true)
    setError('')
    try {
      const result = await save({
        ...(plan && { id: plan.id, revision: plan.revision }),
        name,
        price,
        uses,
        days,
        services: included,
        active: data.has('active'),
      })
      if (result.status === 'ok') saved(result.id)
      else setError(messages[result.status])
    } catch {
      setError(messages.error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="plan-editor-title"
      className={s.editor}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form onSubmit={submit} autoComplete="off">
        <small>{preview ? 'Demonstração · Alterações temporárias' : 'Clube Barba Grossa'}</small>
        <h2 id="plan-editor-title">{plan ? 'Editar plano' : 'Novo plano'}</h2>
        <fieldset disabled={busy} className={s.fields}>
          <label>
            Nome do plano
            <input name="name" required minLength={2} maxLength={60} defaultValue={plan?.name} />
          </label>
          <div className={s.values}>
            <label>
              Mensalidade (R$)
              <input
                name="price"
                required
                inputMode="decimal"
                placeholder="0,00"
                defaultValue={plan ? (plan.price / 100).toFixed(2).replace('.', ',') : ''}
              />
            </label>
            <label>
              Visitas por mês
              <input
                name="uses"
                required
                disabled={unlimited}
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                defaultValue={plan?.uses ?? 4}
              />
            </label>
          </div>
          <label className={s.toggle}>
            <input
              type="checkbox"
              checked={unlimited}
              onChange={(e) => setUnlimited(e.target.checked)}
            />
            Visitas ilimitadas
          </label>
          <fieldset>
            <legend>Dias permitidos</legend>
            <div className={s.days}>
              {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                <label key={day}>
                  <input
                    type="checkbox"
                    name="days"
                    value={day}
                    aria-label={weekdays[day]}
                    defaultChecked={(plan?.days ?? [1, 2, 3]).includes(day)}
                  />
                  <span>{weekdays[day].slice(0, 3)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Serviços inclusos</legend>
            <div className={s.services}>
              {services.map((service) => (
                <label className={s.toggle} key={service.id}>
                  <input
                    type="checkbox"
                    name="service"
                    value={service.id}
                    defaultChecked={plan?.services.includes(service.id)}
                  />
                  {service.name}
                </label>
              ))}
            </div>
            <p>Assinantes ativos têm 10% de desconto nos serviços extras.</p>
          </fieldset>
          <label className={s.toggle}>
            <input type="checkbox" name="active" defaultChecked={plan?.active ?? true} />
            Disponível para novas assinaturas
          </label>
          {plan && plan.count > 0 && (
            <div className={s.warning}>
              <p>
                As novas regras de uso valem para{' '}
                {plan.count === 1 ? '1 assinante ativo' : plan.count + ' assinantes ativos'}.
                Nenhuma cobrança será feita e os horários marcados serão mantidos.
              </p>
              <label className={s.toggle}>
                <input type="checkbox" name="confirm" required />
                Confirmo as alterações para os assinantes atuais
              </label>
            </div>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className={s.actions}>
          <button className={s.outline} type="button" disabled={busy} onClick={close}>
            Cancelar
          </button>
          <button disabled={busy}>
            {busy ? 'Salvando…' : plan ? 'Salvar alterações' : 'Criar plano'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
