'use client'
import { discount, includesService, quote, type Reservation } from './quote'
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
  const [person, setPerson] = useState(member?.moving?.person ?? (initial === 5 ? 4 : 0))
  const [days] = useState(() =>
    Array.from({ length: 63 }, (_, i) => formatInZone(addDays(new Date(), i), 'yyyy-MM-dd')),
  )
  const [day, setDay] = useState(
    () => days.find((d) => schedule(d, initial, person, [], new Date()).length) ?? days[0],
  )
  const week = Math.floor(days.indexOf(day) / 7) * 7
  function shiftWeek(delta: number) {
    const slice = days.slice(week + delta, week + delta + 7)
    choose(undefined)
    refresh(slice.find((d) => schedule(d, service, person, read(), new Date()).length) ?? slice[0])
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
      setSlots(schedule(d, service, person, read(), new Date()))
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
        !schedule(day, service, choice.person, visits, new Date()).some(([t]) => t === choice.time)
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
  const plan = member?.plan ?? -1
  const actual = choice?.person ?? person
  const cost =
    confirmed ??
    quote(member?.plan ?? -1, { service, person: actual, day, time: '' }, member?.visits ?? [])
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
              {services.map((s, i) => (
                <button
                  key={s.name}
                  className="option service"
                  aria-pressed={i === service}
                  onClick={() => {
                    setService(i)
                    choose(undefined)
                    if (i === 5) setPerson(4)
                  }}
                >
                  {s.name}
                  <b>
                    {plan >= 0 && !includesService(plan, i) ? (
                      <>
                        <s>{formatBRL(price(i, person))}</s> {formatBRL(discount(price(i, person)))}
                      </>
                    ) : (
                      formatBRL(price(i, person))
                    )}
                  </b>
                </button>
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
                  <option value={i} key={name} disabled={service === 5 && i !== 4}>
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
            {services[service].name} · {formatBRL(price(service, actual))}
          </p>
          <p>{staff[actual]}</p>
          {choice && (
            <p>
              {label(day)} às {choice.time}
            </p>
          )}
          {member && (
            <div className="total">
              {cost.coveredBy ? (
                'Incluso · ' + cost.coveredBy
              ) : cost.original ? (
                <>
                  {cost.planName} · Extra com 20% de desconto <s>{formatBRL(cost.original)}</s>
                </>
              ) : (
                'Avulso · Valor integral'
              )}
              <strong>Total {formatBRL(cost.total)}</strong>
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
