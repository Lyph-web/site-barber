'use client'
import Image from 'next/image'
import { useRef, useState } from 'react'
import { addDays } from 'date-fns'
import { formatInZone, zonedDateTime } from '@/lib/dates'
import { formatBRL } from '@/lib/utils/money'
import { staff, services, price, key, readVisits, schedule, type Visit } from './demo'
const label = (d: string, pattern = "d 'de' MMMM") =>
  formatInZone(zonedDateTime(d, '12:00'), pattern)
export function Booking({ initial, onClose }: { initial: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState(0)
  const [service, setService] = useState(initial)
  const [person, setPerson] = useState(initial === 5 ? 4 : 0)
  const [days] = useState(() =>
    Array.from({ length: 7 }, (_, i) => formatInZone(addDays(new Date(), i), 'yyyy-MM-dd')),
  )
  const [day, setDay] = useState(
    () => days.find((d) => schedule(d, initial, person, [], new Date()).length) ?? days[0],
  )
  const [choice, choose] = useState<Visit>()
  const [slots, setSlots] = useState<[string, number][]>([])
  const [error, warn] = useState('')
  function go(n: number) {
    setStep(n)
    warn('')
    requestAnimationFrame(() => {
      ref.current?.querySelector('h2')?.focus()
      ref.current?.scrollTo(0, 0)
    })
  }
  function refresh(d: string) {
    try {
      setSlots(schedule(d, service, person, readVisits(), new Date()))
      setDay(d)
      go(1)
    } catch {
      warn('Habilite o armazenamento local para simular o agendamento.')
    }
  }
  function next() {
    if (step === 0) return refresh(day)
    if (step === 3) return ref.current?.close()
    if (!choice) return
    try {
      const visits = readVisits()
      if (
        !schedule(day, service, choice.person, visits, new Date()).some(([t]) => t === choice.time)
      ) {
        choose(undefined)
        refresh(day)
        warn('Horário indisponível. Escolha outra opção.')
        return
      }
      if (step === 2) localStorage.setItem(key, JSON.stringify([...visits, choice]))
      go(step + 1)
    } catch {
      warn('Confira o armazenamento do navegador e tente novamente.')
    }
  }
  const actual = choice?.person ?? person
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
      <div id="screen">
        <h2 id="stepTitle" tabIndex={-1}>
          {['Seu serviço', 'Escolha seu horário', 'Revise a reserva', 'Simulação concluída'][step]}
        </h2>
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
                    <b>{formatBRL(price(i, person))}</b>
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
                <b>{label(day)}</b>
                <div className="days sub grid">
                  {days.map((d) => (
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
                      {label(d, 'EEE')}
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
            <button id="next" disabled={step === 1 && !choice} onClick={next}>
              {['Ver horários', 'Revisar', 'Simular confirmação', 'Fechar'][step]}
            </button>
          </aside>
        </div>
      </div>
      <p className="warning">Demonstração local sem reserva real ou cobrança</p>
    </dialog>
  )
}
