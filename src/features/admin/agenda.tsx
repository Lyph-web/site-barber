import { useState, useEffect } from 'react'
import { formatBRL } from '@/lib/utils/money'
import type { AgendaVisit, AgendaProps, AgendaChange, AgendaData } from './agenda-model'
import AgendaActions, { labels } from './agenda-actions'
import s from './agenda.module.css'

const states = {
  scheduled: 'Confirmado',
  completed: 'Concluído',
  no_show: 'Falta',
  in_progress: 'Em atendimento',
  canceled: 'Cancelado',
}
const dt = (day: string) => new Date(day + 'T12:00:00Z')
const shift = (day: string, i: number) =>
  new Date(dt(day).getTime() + i * 86400000).toISOString().slice(0, 10)
const format = (day: string, opts: Intl.DateTimeFormatOptions) =>
  dt(day).toLocaleDateString('pt-BR', { ...opts, timeZone: 'UTC' })
type Action = AgendaChange['action']
function Detail({
  v,
  run,
  preview,
}: {
  v: AgendaVisit
  run: (action: Action) => void
  preview: boolean
}) {
  const scheduled = v.status === 'scheduled'
  return (
    <div className={s.detail}>
      <div className={s.line}>
        <small>Atendimento</small>
        <span className={s.badge} data-state={v.status}>
          {states[v.status]}
        </span>
      </div>
      <div className={s.line}>
        <strong className={s.hour}>{v.time}</strong>com {v.barber}
      </div>
      <p>
        {v.unit} · {format(v.day, { dateStyle: 'short' })}
      </p>
      <div className={s.person}>
        <b>{v.client.slice(0, 1)}</b>
        <div>
          <strong>{v.client}</strong>
          <p>{v.plan || 'Avulso'}</p>
        </div>
      </div>
      <small>Serviços e extras</small>
      {v.services.map((s1, i) => (
        <div className={s.line} key={i}>
          {s1.name}
          <b>{s1.price === 0 && v.plan ? 'Incluso' : formatBRL(s1.price)}</b>
        </div>
      ))}
      {!v.services.length && <p>Serviços não informados</p>}
      {preview && v.plan && v.amount > 0 && <p className={s.benefit}>10% nos extras do {v.plan}</p>}
      <div className={s.total}>
        {v.status === 'canceled' || v.status === 'no_show'
          ? 'Valor original'
          : scheduled || v.status === 'in_progress'
            ? 'A receber'
            : 'Valor agendado'}
        <strong>{formatBRL(v.amount)}</strong>
      </div>
      {scheduled && (
        <>
          <button onClick={() => run('start')}>{labels.start}</button>
          <div className={s.buttons}>
            <button className={s.outline} onClick={() => run('reschedule')}>
              Remarcar
            </button>
            <button className={s.outline} onClick={() => run('cancel')}>
              Cancelar
            </button>
          </div>
          <button className={s.plain} onClick={() => run('no_show')}>
            {labels.no_show}
          </button>
        </>
      )}
      {v.status === 'in_progress' && (
        <button onClick={() => run('complete')}>{labels.complete}</button>
      )}
    </div>
  )
}
const keyOf = (v: AgendaVisit) => v.staffId + v.unitId
function VisitButton({
  v,
  selected,
  select,
}: {
  v: AgendaVisit
  selected: boolean
  select: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={s.visit}
      data-state={v.status}
      onClick={select}
    >
      <time>{v.time}</time>
      <span>
        <b>{v.client}</b>
        <span className={s.by}>
          {v.barber} · {v.plan || 'Avulso'}
        </span>
        {v.services.map((s) => s.name).join(' + ') || 'Atendimento'}
      </span>
      <span className={s.amount}>{formatBRL(v.amount)}</span>
      <span className={s.state}>{states[v.status]}</span>
    </button>
  )
}
export default function Agenda({
  today,
  preview,
  loadWeek: load,
  change,
  booking,
  clearBooking,
}: AgendaProps) {
  const [day, setDay] = useState(today)
  const [scope, setScope] = useState<'day' | 'week'>('day')
  const [filter, setFilter] = useState('')
  const [selected, select] = useState('')
  const [action, run] = useState<Action | undefined>(booking ? 'create' : undefined)
  function closeForm() {
    run(undefined)
    clearBooking?.()
  }
  const [revision, refresh] = useState(0)
  const [result, setResult] = useState<{ query: string; data?: AgendaData }>()
  const [note, notify] = useState('')
  const start = shift(day, -((dt(day).getUTCDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => shift(start, i))
  const query = start + ':' + revision
  useEffect(() => {
    let ignore = false
    load(start).then(
      (data) => {
        if (!ignore) setResult({ query, data })
      },
      () => {
        if (!ignore) setResult({ query })
      },
    )
    return () => {
      ignore = true
    }
  }, [query, start, load])
  const data = result?.query === query ? result.data : undefined
  const staff = data?.staff ?? []
  const available = staff.filter((p) => p.services.length)
  const week = data?.visits.filter((v) => !filter || keyOf(v) === filter) ?? []
  const visits = week.filter((v) => v.day === day)
  const isOpen = (v: AgendaVisit) => v.status === 'scheduled' || v.status === 'in_progress'
  const ordered = [...visits.filter(isOpen), ...visits.filter((v) => !isOpen(v))]
  const byTime = new Map<string, AgendaVisit[]>()
  for (const v of visits) {
    const key = v.time + keyOf(v)
    const group = byTime.get(key) ?? []
    group.push(v)
    byTime.set(key, group)
  }
  const current = visits.find((v) => v.id === selected) ?? ordered[0]
  const team = new Map<string, string>()
  staff.forEach((p) => {
    if (!filter || filter === p.id + p.unitId) team.set(p.id + p.unitId, p.name)
  })
  visits.forEach((v) => team.set(keyOf(v), v.barber))
  const hours = Array.from(new Set(visits.map((v) => v.time))).sort()
  const count = scope === 'day' ? visits.length : week.length
  function go(d: string) {
    setDay(d)
    select('')
    notify('')
  }
  const detail = current && <Detail v={current} run={run} preview={preview} />
  async function submit(input: AgendaChange) {
    const outcome = await change(input)
    if (outcome === 'ok') {
      closeForm()
      if (input.day) {
        go(input.day)
        setScope('day')
      }
      if (input.action === 'create' && filter && input.staffId && input.unitId)
        setFilter(input.staffId + input.unitId)
      select(input.id ?? '')
      notify(preview ? 'Simulação atualizada nesta tela.' : 'Alteração salva.')
      refresh((n) => n + 1)
    }
    return outcome
  }
  return (
    <div className={s.shell}>
      <div className={s.heading}>
        <div>
          <h1>Agenda</h1>
          <p>{format(day, { dateStyle: 'full' })}</p>
        </div>
        {available.length > 0 && (
          <button onClick={() => run('create')}>
            <span>+</span> <b>Novo agendamento</b>
            <i>Agendar</i>
          </button>
        )}
      </div>
      <div role="status">
        {booking && data && !available.length
          ? 'Para agendar, é preciso ter um profissional com serviços disponíveis na unidade.'
          : note}
      </div>
      <div className={s.layout}>
        <div className={s.calendar}>
          <div className={s.toolbar}>
            <button
              className={s.outline}
              onClick={() => {
                setScope('day')
                go(today)
              }}
            >
              Hoje
            </button>
            <button
              aria-label="Semana anterior"
              className={s.plain}
              onClick={() => go(shift(day, -7))}
            >
              ‹
            </button>
            <input
              aria-label="Escolher data"
              type="date"
              value={day}
              onChange={(e) => {
                if (e.target.value && e.target.value.length === 10) go(e.target.value)
              }}
            />
            <button
              aria-label="Próxima semana"
              className={s.plain}
              onClick={() => go(shift(day, 7))}
            >
              ›
            </button>
            <div className={s.toggle}>
              <button aria-pressed={scope === 'day'} onClick={() => setScope('day')}>
                Dia
              </button>
              <button aria-pressed={scope === 'week'} onClick={() => setScope('week')}>
                Semana
              </button>
            </div>
          </div>
          <div className={s.days}>
            {days.map((d, i) => (
              <button
                key={d}
                aria-pressed={d === day}
                onClick={() => {
                  go(d)
                  setScope('day')
                }}
              >
                <span>{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][i]}</span>
                {d.slice(-2)}
              </button>
            ))}
          </div>
          <div className={s.filters}>
            <select
              aria-label="Filtrar por profissional"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                select('')
              }}
            >
              <option value="">Todos os profissionais</option>
              {staff.map((p) => (
                <option key={p.id + p.unitId} value={p.id + p.unitId}>
                  {p.name} · {p.unit}
                </option>
              ))}
            </select>
            {data && (
              <span>
                {count} {count === 1 ? 'registro' : 'registros'}
              </span>
            )}
            {!preview && (
              <button
                className={s.plain}
                onClick={() => {
                  notify('')
                  refresh((n) => n + 1)
                }}
              >
                Atualizar
              </button>
            )}
          </div>

          {result?.query !== query ? (
            <p className={s.empty}>Carregando agenda…</p>
          ) : !data ? (
            <p className={s.empty} role="alert">
              Não foi possível carregar esta semana. Toque em Atualizar.
            </p>
          ) : scope === 'week' ? (
            <div className={s.week}>
              {days.map((d) => {
                const entries = week.filter((v) => v.day === d)
                return (
                  <button
                    key={d}
                    onClick={() => {
                      go(d)
                      setScope('day')
                    }}
                  >
                    <b>{format(d, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
                    <span>
                      {entries
                        .slice(0, 3)
                        .map((v) => v.time + ' · ' + v.barber)
                        .join('  /  ') || 'Sem agendamentos'}
                    </span>
                    <strong>{entries.length}</strong>
                  </button>
                )
              })}
            </div>
          ) : !visits.length ? (
            <p className={s.empty}>
              {!staff.length
                ? 'Nenhum profissional cadastrado em uma unidade ativa.'
                : 'Nenhum agendamento nesta data.'}
            </p>
          ) : (
            <>
              <div className={s.grid}>
                <table>
                  <thead>
                    <tr>
                      <th>Hora</th>
                      {Array.from(team, ([id, name]) => (
                        <th key={id}>{name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {hours.map((time) => (
                      <tr key={time}>
                        <th>{time}</th>
                        {Array.from(team.keys(), (id) => (
                          <td key={id}>
                            {(byTime.get(time + id) ?? []).map((v) => (
                              <VisitButton
                                key={v.id}
                                v={v}
                                selected={current?.id === v.id}
                                select={() => select(v.id)}
                              />
                            ))}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={s.list}>
                {ordered.map((v) => (
                  <div key={v.id}>
                    <VisitButton
                      v={v}
                      selected={current?.id === v.id}
                      select={() => select(v.id)}
                    />
                    {current?.id === v.id && detail}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        {scope === 'day' && current && <div className={s.side}>{detail}</div>}
      </div>
      {action && (action !== 'create' || available.length > 0) && (
        <AgendaActions
          booking={booking}
          action={action}
          visit={action === 'create' ? undefined : current}
          staff={available.toSorted(
            (a, b) => Number(b.id + b.unitId === filter) - Number(a.id + a.unitId === filter),
          )}
          day={day}
          today={today}
          preview={preview}
          onClose={closeForm}
          onSubmit={submit}
        />
      )}
    </div>
  )
}
