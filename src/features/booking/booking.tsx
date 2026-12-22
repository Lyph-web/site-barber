'use client'
import {
  extraPercent,
  serviceGroups,
  discount,
  includesService,
  quote,
  type Reservation,
} from './quote'
import Image from 'next/image'
import { useRef, useState } from 'react'
import { addDays } from 'date-fns'
import { formatInZone, zonedDateTime } from '@/lib/dates'
import { formatBRL } from '@/lib/utils/money'
import { plans, staff, services, price, key, readVisits, schedule, type Visit } from './demo'
const label = (d: string, pattern = "d 'de' MMMM") =>
  formatInZone(zonedDateTime(d, '12:00'), pattern)
export function Booking({ initial, onClose }: { initial: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState(0)
  return (
    <dialog
      ref={(node) => {
        ref.current = node
        if (node && !node.open) node.showModal()
      }}
      aria-labelledby="stepTitle"
      onClose={onClose}
    >
      <div className="bar">
        <Image
          unoptimized
          width={276}
          height={98}
          src="/marca.png"
          className="logo"
          alt="Barba Grossa"
        />
        <span id="progress">{step === 3 ? 'Demo' : step + 1 + ' / 3'}</span>
        <button id="close" aria-label="Fechar" onClick={() => ref.current?.close()}>
          ×
        </button>
      </div>
      <BookingForm initial={initial} onStep={setStep} finish={() => ref.current?.close()} />
      <p className="warning">Demonstração local sem reserva real ou cobrança</p>
    </dialog>
  )
}

export function BookingForm({
  initial,
  finish,
  onStep,
  member,
}: {
  initial: number
  finish: () => void
  onStep?: (step: number) => void
  member?: {
    moving?: Reservation
    plan: number
    visits: Reservation[]
    save: (visit: Reservation) => void
  }
}) {
  const ref = useRef<HTMLDivElement>(null)
  const read = () => (member ? member.visits.filter((v) => !v.canceled) : readVisits())
  const [step, setStep] = useState(0)
  const [service, setService] = useState(initial)
  const plan = member?.plan ?? -1
  const [coupon, setCoupon] = useState('')
  const [extras, setExtras] = useState<number[]>(member?.moving?.extras ?? [])
  const marina = service === 5 || extras.includes(5)
  const [person, setPerson] = useState(member?.moving?.person ?? (initial === 5 ? 4 : 0))
  const [days] = useState(() =>
    Array.from({ length: 63 }, (_, i) => formatInZone(addDays(new Date(), i), 'yyyy-MM-dd')),
  )
  function preferred(dates: string[], index: number, selected: number[], professional: number) {
    const now = new Date()
    const visits = member?.visits.filter((v) => !v.canceled) ?? []
    const available = (d: string) =>
      schedule(d, index, professional, visits, now, selected).length > 0
    if (includesService(plan, index)) {
      const included = dates.find(
        (d) =>
          quote(plan, { day: d, service: index, person: professional, time: '' }, visits)
            .coveredBy && available(d),
      )
      if (included) return included
    }
    return dates.find(available) ?? dates[0]
  }
  const [day, setDay] = useState(() => preferred(days, initial, extras, person))
  function selectServices(index: number, next: number[]) {
    const pro = index === 5 || next.includes(5) ? 4 : person
    setService(index)
    setExtras(next)
    setPerson(pro)
    choose(undefined)
    setDay(preferred(days, index, next, pro))
  }
  const week = Math.floor(days.indexOf(day) / 7) * 7
  function shiftWeek(delta: number) {
    const slice = days.slice(week + delta, week + delta + 7)
    choose(undefined)
    refresh(
      member
        ? preferred(slice, service, extras, person)
        : (slice.find((d) => schedule(d, service, person, read(), new Date()).length) ?? slice[0]),
    )
  }
  const [choice, choose] = useState<Visit>()
  const [slots, setSlots] = useState<[string, number][]>([])
  const [confirmed, setConfirmed] = useState<ReturnType<typeof quote>>()
  const [error, warn] = useState('')
  function go(n: number) {
    setStep(n)
    onStep?.(n)
    warn('')
    requestAnimationFrame(() => {
      ref.current?.querySelector('h2')?.focus()
      ref.current?.closest('dialog, .portal-content')?.scrollTo(0, 0)
    })
  }
  function refresh(d: string) {
    try {
      setSlots(schedule(d, service, person, read(), new Date(), extras))
      setDay(d)
      go(1)
    } catch {
      warn('Habilite o armazenamento local para simular o agendamento.')
    }
  }
  function next() {
    if (step === 0) return refresh(day)
    if (step === 3) return finish()
    if (!choice) return
    try {
      const visits = read()
      if (
        !schedule(day, service, choice.person, visits, new Date(), extras).some(
          ([t]) => t === choice.time,
        )
      ) {
        choose(undefined)
        refresh(day)
        warn('Horário indisponível. Escolha outra opção.')
        return
      }
      if (step === 2) {
        if (member) {
          member.save({
            ...choice,
            extras,
            id: member.moving?.id ?? crypto.randomUUID(),
            ...cost,
          })
          setConfirmed(cost)
        } else localStorage.setItem(key, JSON.stringify([...visits, choice]))
      }
      go(step + 1)
    } catch {
      warn('Confira o prazo de remarcação e o armazenamento deste navegador.')
    }
  }

  const actual = choice?.person ?? person
  const cost =
    confirmed ??
    quote(
      member?.plan ?? -1,
      { service, extras, person: actual, day, time: '' },
      member?.visits ?? [],
      coupon,
    )
  return (
    <div id="screen" ref={ref}>
      {member && (
        <small>{step === 3 ? 'Simulação' : 'Agendar · Etapa ' + (step + 1) + ' de 3'}</small>
      )}
      <h2 id="stepTitle" tabIndex={-1}>
        {['Seu serviço', 'Escolha seu horário', 'Revise a reserva', 'Simulação concluída'][step]}
      </h2>
      {member && (
        <p className="hint">
          {member.moving ? 'Remarcação · ' : ''}
          {plan >= 0
            ? plans[plan][0] +
              ' · ' +
              plans[plan][3] +
              (plan === 1
                ? ''
                : ' Fora dos dias ou da cota, o serviço incluído passa ao valor avulso.')
            : 'Avulso · Sem assinatura'}
        </p>
      )}
      <div className="columns">
        <div key={step}>
          {step === 0 && (
            <>
              {serviceGroups(plan).map((group) => (
                <div key={group.title}>
                  {member && <h3 className="booking-group">{group.title}</h3>}
                  {group.items.map((i) => {
                    const addon = includesService(plan, service) && !group.included && i !== 3
                    const checked = extras.includes(i)
                    const full = price(i, person)
                    return (
                      <button
                        key={i}
                        className="option service"
                        aria-pressed={i === service || checked}
                        onClick={() => {
                          if (!member) {
                            setService(i)
                            choose(undefined)
                            if (i === 5) setPerson(4)
                            return
                          }
                          if (addon)
                            selectServices(
                              service,
                              checked ? extras.filter((n) => n !== i) : [...extras, i],
                            )
                          else selectServices(i, group.included ? extras : [])
                        }}
                      >
                        {addon ? (checked ? '✓ ' : '+ ') : ''}
                        {services[i].name}
                        <b>
                          {group.included ? (
                            formatBRL(0)
                          ) : plan < 0 ? (
                            formatBRL(full)
                          ) : (
                            <>
                              <s>{formatBRL(full)}</s> {formatBRL(discount(full))}
                            </>
                          )}
                        </b>
                      </button>
                    )
                  })}
                  {plan >= 0 && !group.included && includesService(plan, service) && (
                    <p className="hint">
                      Use + para adicionar à visita.
                      {plan === 0 ? ' O combo substitui o corte.' : ''}
                    </p>
                  )}
                </div>
              ))}
              <label htmlFor="barber">Profissional</label>
              <select
                id="barber"
                value={person}
                onChange={(e) => {
                  setPerson(+e.target.value)
                  choose(undefined)
                }}
              >
                {staff.map((name, i) => (
                  <option value={i} key={name} disabled={marina && i !== 4}>
                    {name}
                  </option>
                ))}
              </select>
            </>
          )}
          {step === 1 && (
            <>
              <div className="week-control">
                <button
                  className="option"
                  disabled={!week}
                  aria-label="Semana anterior"
                  onClick={() => shiftWeek(-7)}
                >
                  ‹
                </button>
                <b>{label(day, 'dd MMM yyyy')}</b>
                <button
                  className="option"
                  aria-label="Próxima semana"
                  disabled={week + 7 >= days.length}
                  onClick={() => shiftWeek(7)}
                >
                  ›
                </button>
              </div>
              <div className="days sub grid">
                {days.slice(week, week + 7).map((d) => (
                  <button
                    className="option"
                    key={d}
                    aria-label={label(d)}
                    aria-pressed={d === day}
                    onClick={() => {
                      choose(undefined)
                      refresh(d)
                    }}
                  >
                    {label(d, 'EEE').slice(0, 3)}
                    <b>{d.slice(-2)}</b>
                  </button>
                ))}
              </div>
              <p className="sub">Horários disponíveis</p>
              <div className="grid">
                {slots.map(([time, id]) => (
                  <button
                    className="option"
                    key={time}
                    aria-pressed={choice?.time === time}
                    onClick={() => choose({ day, time, person: id, service })}
                  >
                    {time}
                  </button>
                ))}
              </div>
              {!slots.length && 'Sem vagas. Escolha outro dia.'}
            </>
          )}
          {step >= 2 && (
            <p>
              {step === 2
                ? 'Confira os dados antes de simular.'
                : 'Simulação salva neste navegador. Nenhuma reserva foi enviada à barbearia.'}
            </p>
          )}
          <p role="alert" id="notice">
            {error}
          </p>
          {(step === 1 || step === 2) && (
            <button className="back" onClick={() => go(step - 1)}>
              ‹ Voltar
            </button>
          )}
        </div>
        <aside>
          <h3>Sua reserva</h3>
          <p>Bistek Bela Vista</p>
          <p>
            {services[service].name} ·{' '}
            {formatBRL(
              cost.coveredBy
                ? 0
                : plan >= 0 && !includesService(plan, service)
                  ? discount(price(service, actual))
                  : price(service, actual),
            )}
          </p>
          {extras.map((i) => (
            <p key={i}>
              + {services[i].name} ·{' '}
              {formatBRL(plan < 0 ? price(i, actual) : discount(price(i, actual)))}
            </p>
          ))}
          <p>{staff[actual]}</p>
          {choice && (
            <p>
              {label(day)} às {choice.time}
            </p>
          )}
          {member && (
            <div className="total">
              {step === 0 && plan < 0 && (
                <details>
                  <summary>Tem um cupom?</summary>
                  <label>
                    Código do cupom
                    <input
                      value={coupon}
                      onChange={(e) => setCoupon(e.target.value)}
                      maxLength={40}
                    />
                  </label>
                  {coupon.trim() && !cost.coupon && (
                    <p role="status">Cupom inválido ou indisponível.</p>
                  )}
                </details>
              )}
              {cost.coupon ? (
                <>
                  Cupom {cost.coupon} <s>{formatBRL(cost.original!)}</s>
                </>
              ) : cost.coveredBy ? (
                'Incluso · ' + cost.coveredBy
              ) : cost.original && !includesService(plan, service) ? (
                <>
                  {cost.planName} · Extra com {extraPercent}% de desconto{' '}
                  <s>{formatBRL(cost.original)}</s>
                </>
              ) : (
                'Avulso · Valor integral'
              )}
              {extras.length > 0 && cost.original && (
                <span>Extras com {extraPercent}% de desconto</span>
              )}
              <strong>Total {formatBRL(cost.total)}</strong>
              {cost.total > 0 && <span>Pagamento na barbearia</span>}
              {member.plan >= 0 && includesService(plan, service) && !cost.coveredBy && (
                <p>Dia fora do plano ou limite mensal atingido. Valor avulso.</p>
              )}
              {!choice && member.plan >= 0 && 'Valor conforme a data escolhida.'}
            </div>
          )}
          <button id="next" disabled={step === 1 && !choice} onClick={next}>
            {
              [
                'Ver horários',
                'Revisar',
                'Simular confirmação',
                member ? 'Ver minha agenda' : 'Fechar',
              ][step]
            }
          </button>
        </aside>
      </div>
    </div>
  )
}
