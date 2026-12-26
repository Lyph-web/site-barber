'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import dynamic from 'next/dynamic'
import type { ClientsApi } from './clients-model'
import type { PlansApi } from './plans-model'
import type { AgendaProps } from './agenda-model'
import Image from 'next/image'
import Link from 'next/link'
import { formatBRL } from '@/lib/utils/money'
import { Icon, type IconName } from './icons'
import type { DashboardData } from './model'
import s from './dashboard.module.css'

const Plans = dynamic(() => import('./plans'), {
  loading: () => <p role="status">Abrindo planos…</p>,
})
const Clients = dynamic(() => import('./clients'), {
  loading: () => <p role="status">Abrindo clientes…</p>,
})
const Agenda = dynamic(() => import('./agenda'), {
  loading: () => <p role="status">Abrindo agenda…</p>,
})
type Props = Pick<AgendaProps, 'loadWeek' | 'change'> & {
  data: DashboardData
  clients: ClientsApi
  planApi: PlansApi
  onRefresh: () => void
  onExit: () => void
  busy: boolean
  preview: boolean
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return (parts[0].slice(0, 1) + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

function Navigation({
  plans,
  onExit,
  active,
}: {
  plans: boolean
  onExit: () => void
  active: string
}) {
  const links: (readonly [IconName, string, string?])[] = [
    ['grid', 'Visão geral', 'resumo'],
    ['calendar', 'Agenda', 'agenda'],
    ['people', 'Clientes', 'clientes'],
    ...(plans ? [['crown', 'Planos', 'assinaturas'] as const] : []),
    ['ticket', 'Cupons'],
  ]
  const later: [IconName, string][] = [
    ['scissors', 'Serviços'],
    ['people', 'Equipe'],
    ['money', 'Financeiro'],
    ['adjust', 'Configurações'],
  ]
  return (
    <nav aria-label="Painel administrativo" className={s.nav}>
      <small>Administração</small>
      {links.map(([icon, label, anchor]) =>
        anchor ? (
          <a key={label} aria-current={active === anchor ? 'page' : undefined} href={'#' + anchor}>
            <Icon name={icon} />
            {label}
          </a>
        ) : (
          <span key={label} aria-disabled="true" title="Em breve">
            <Icon name={icon} />
            {label}
            <small>Em breve</small>
          </span>
        ),
      )}
      <div className={s.future}>
        <small>Em breve</small>
        {later.map(([icon, label]) => (
          <span key={label} aria-disabled="true">
            <Icon name={icon} />
            {label}
          </span>
        ))}
      </div>
      <Link href="/" onNavigate={onExit} prefetch={false} className={s.site}>
        <Icon name="out" />
        Voltar ao site
      </Link>
    </nav>
  )
}

function Metric({
  icon,
  title,
  value,
  detail,
}: {
  icon: IconName
  title: string
  value: string | number
  detail: string
}) {
  return (
    <div className={s.metric}>
      <div>
        <Icon name={icon} />
        {title}
      </div>
      <strong>{value}</strong>
      <p>{detail}</p>
    </div>
  )
}

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
function Revenue({ data, date }: { data: DashboardData; date: Date }) {
  const { daily, previous } = data
  const days = date.getUTCDate()
  const current = daily.slice(0, days)
  const prev = previous.slice(0, days)
  const lastMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1))
  const month = (d: Date) => d.toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' })
  const peak = Math.max(0, ...current, ...prev)
  const step = 10 ** Math.floor(Math.log10(Math.max(1, peak)))
  const max = Math.ceil(peak / step) * step || 1
  const x = (j: number) => (days === 1 ? 50 : (100 * j) / (days - 1))
  const y = (v: number) => 100 - (100 * v) / max
  const line = (values: number[]) => values.map((v, j) => x(j) + ',' + y(v)).join(' ')
  const last = current.length - 1
  const labels = Math.min(days, 6)
  return (
    <section className={s.panel} aria-labelledby="receita">
      <div className={s.sectionTitle}>
        <h2 id="receita">Faturamento acumulado</h2>
        <b>
          {days === 1 ? '1' : '1 a ' + days} {month(date).slice(0, 3)}
        </b>
      </div>
      <div className={s.legend}>
        <span>{month(date)}</span>
        {prev.length > 0 && <span>{month(lastMonth)}</span>}
      </div>
      {peak > 0 && current.length > 0 ? (
        <div
          className={s.graph}
          role="img"
          aria-label={
            'Mensalidades até o dia ' +
            days +
            ' em ' +
            month(date) +
            ': ' +
            formatBRL(current[last]) +
            (prev.length
              ? ', em ' + month(lastMonth) + ': ' + formatBRL(prev[prev.length - 1])
              : '')
          }
        >
          <div className={s.axis}>
            {[4, 3, 2, 1, 0].map((j) => (
              <span key={j}>{compact.format((max * j) / 400)}</span>
            ))}
          </div>
          <div className={s.plot}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="ganhos" x2="0" y2="1">
                  <stop stopColor="#edb83e" stopOpacity=".44" />
                  <stop offset="1" stopColor="#edb83e" stopOpacity=".02" />
                </linearGradient>
              </defs>
              {[0, 25, 50, 75, 100].map((v) => (
                <line
                  key={v}
                  x1={0}
                  x2={100}
                  y1={v}
                  y2={v}
                  stroke="#dfd7ca"
                  strokeDasharray="3 4"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="1"
                />
              ))}
              <polygon
                points={'0,100 ' + line(current) + ' ' + x(last) + ',100'}
                fill="url(#ganhos)"
                stroke="none"
              />
              {prev.length > 0 && (
                <polyline
                  points={line(prev)}
                  strokeDasharray="4 5"
                  stroke="#857769"
                  strokeWidth="1.7"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              <polyline
                points={line(current)}
                stroke="#bd7906"
                strokeWidth="2.6"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <i style={{ top: y(current[last]) + '%', left: x(last) + '%' }} />
            {Array.from({ length: labels }, (_, j) => {
              const d = Math.round((j * (days - 1)) / Math.max(1, labels - 1))
              return (
                <span key={d} style={{ left: x(d) + '%' }}>
                  {String(d + 1).padStart(2, '0')}
                </span>
              )
            })}
          </div>
        </div>
      ) : (
        <p className={s.empty}>Nenhuma mensalidade recebida no período.</p>
      )}
    </section>
  )
}

const palette = ['#f4c255', '#a07532', '#211e1a', '#e09a74', '#7b8360']
function Memberships({
  plans,
  total,
}: {
  plans: NonNullable<DashboardData['plans']>
  total: number
}) {
  let offset = 0
  const slices =
    total === 0
      ? []
      : plans.map(({ count }, j) => {
          const from = offset
          offset += count
          return (
            palette[j % palette.length] + ' ' + from / total + 'turn ' + offset / total + 'turn'
          )
        })
  return (
    <section id="assinaturas" aria-labelledby="titulo-planos" className={s.panel}>
      <h2 id="titulo-planos">Assinaturas</h2>
      {total === 0 ? (
        <p className={s.empty}>Nenhuma assinatura ativa.</p>
      ) : (
        <div className={s.plans}>
          <div
            className={s.ring}
            style={{ background: 'conic-gradient(' + slices.join(',') + ')' }}
          >
            <div>
              <strong>{total}</strong>ativos
            </div>
          </div>
          <ul>
            {plans.map(({ name, count }, j) => (
              <li key={name}>
                <i style={{ background: palette[j % palette.length] }} />
                {name.replace(/^Clube /i, '')}
                <b>{count}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function Upcoming({ visits }: { visits: DashboardData['upcoming'] }) {
  return (
    <section id="atendimentos" aria-labelledby="titulo-agenda" className={s.agenda}>
      <h2 id="titulo-agenda">Próximos atendimentos</h2>
      {visits.length === 0 ? (
        <p className={s.empty}>Nenhum atendimento previsto.</p>
      ) : (
        <table aria-labelledby="titulo-agenda">
          <thead>
            <tr>
              {['Hora', 'Cliente', 'Profissional', 'Serviço', 'Plano', 'A receber'].map((v) => (
                <th scope="col" key={v}>
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visits.map(({ client, barber, time, service, plan, amount }, j) => (
              <tr key={time + barber + j}>
                <td>{time}</td>
                <td>
                  <div>
                    <span className={s.avatar} aria-hidden="true">
                      {initials(client)}
                    </span>
                    {client}
                  </div>
                </td>
                <td>{barber}</td>
                <td>{service}</td>
                <td>
                  <span className={plan ? s.badge : s.single}>
                    {plan?.replace(/^Clube /i, '') || 'Avulso'}
                  </span>
                </td>
                <td>{formatBRL(amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

export default function Dashboard({
  data,
  onRefresh,
  onExit,
  busy,
  preview,
  loadWeek,
  clients,
  planApi,
  change,
}: Props) {
  const [active, select] = useState('resumo')
  const [booking, setBooking] = useState<AgendaProps['booking']>()
  const [clientId, setClientId] = useState('')
  const needsRefresh = useRef(false)
  const catalog = useMemo<PlansApi>(
    () => ({
      load: planApi.load,
      async save(input) {
        const result = await planApi.save(input)
        if (result.status === 'ok') needsRefresh.current = true
        return result
      },
    }),
    [planApi],
  )
  useEffect(() => {
    function navigate() {
      const target = window.location.hash.slice(1)
      if (target !== 'agenda') setBooking(undefined)
      if (target !== 'clientes') setClientId('')
      select(
        target === 'clientes' ||
          target === 'agenda' ||
          (target === 'assinaturas' && data.role === 'owner')
          ? target
          : 'resumo',
      )
    }
    navigate()
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [data.role])
  useEffect(() => {
    document.getElementById('resumo')?.scrollIntoView({ block: 'start' })
  }, [active])
  useEffect(() => {
    if (active === 'resumo' && needsRefresh.current) {
      needsRefresh.current = false
      onRefresh()
    }
  }, [active, onRefresh])

  const date = new Date(data.day + 'T12:00:00Z')
  const { role, name, unit, occupancy, appointments, upcoming } = data
  const revenue = role === 'owner' ? data.revenue : null
  const plans = role === 'owner' ? data.plans : null
  const total = plans?.reduce((n, p) => n + p.count, 0) ?? 0
  return (
    <div className={s.dashboard} id="resumo">
      <header className={s.top}>
        <Link
          href="/"
          onNavigate={onExit}
          prefetch={false}
          aria-label="Voltar ao início da Barba Grossa"
        >
          <Image unoptimized src="/marca.png" alt="Barba Grossa" width={214} height={76} />
        </Link>
        <div className={s.unit}>
          <Icon name="shop" />
          {unit}
        </div>
        <div className={s.identity}>
          <span className={s.avatar} aria-hidden="true">
            {initials(name)}
          </span>
          <div>
            {name}
            <p>{role === 'owner' ? 'Proprietário' : 'Gerente'}</p>
          </div>
        </div>
        <button onClick={onExit}>
          <Icon name="exit" />
          {preview ? 'Voltar' : 'Sair'}
        </button>
      </header>
      <div className={s.body}>
        <Navigation active={active} plans={plans !== null} onExit={onExit} />
        <main aria-busy={busy}>
          {preview && <p className={s.demo}>Prévia · Dados fictícios</p>}
          {active === 'assinaturas' && role === 'owner' ? (
            <Plans
              api={catalog}
              unit={unit}
              preview={preview}
              onClient={(id) => {
                setClientId(id)
                window.location.hash = 'clientes'
              }}
            />
          ) : active === 'clientes' ? (
            <Clients
              initialClient={clientId}
              api={clients}
              owner={role === 'owner'}
              preview={preview}
              today={data.day}
              unit={unit}
              onBook={(client) => {
                if (role !== 'owner' || !client.email || client.status === 'lead') return
                setBooking({ id: client.id, name: client.name, email: client.email })
                window.location.hash = 'agenda'
              }}
            />
          ) : active === 'agenda' ? (
            <Agenda
              booking={booking}
              clearBooking={() => setBooking(undefined)}
              today={data.day}
              preview={preview}
              loadWeek={loadWeek}
              change={async (input) => {
                const outcome = await change(input)
                if (!preview && outcome === 'ok') onRefresh()
                return outcome
              }}
            />
          ) : (
            <>
              <div className={s.title}>
                <small>{unit}</small>
                <h1>Visão geral</h1>
                <time dateTime={data.day}>
                  {date.toLocaleDateString('pt-BR', { dateStyle: 'full', timeZone: 'UTC' })}
                </time>
                {!preview && (
                  <button type="button" onClick={onRefresh} disabled={busy}>
                    <Icon name="refresh" />
                    {busy ? 'Atualizando…' : 'Atualizar'}
                  </button>
                )}
              </div>
              <div className={s.metrics}>
                {revenue !== null && (
                  <Metric
                    icon="money"
                    title="Faturamento no mês"
                    value={formatBRL(revenue).replace(/,00$/, '')}
                    detail="Mensalidades pagas"
                  />
                )}
                <Metric
                  icon="calendar"
                  title="Agendamentos hoje"
                  value={appointments}
                  detail={
                    upcoming.length ? 'Próximo às ' + upcoming[0].time : 'Sem horários a seguir'
                  }
                />
                {plans && (
                  <Metric
                    icon="crown"
                    title="Assinantes ativos"
                    value={total}
                    detail={plans.length === 1 ? '1 plano' : plans.length + ' planos'}
                  />
                )}
                <Metric
                  icon="chart"
                  title="Ocupação do dia"
                  value={
                    occupancy === null
                      ? '—'
                      : occupancy.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
                  }
                  detail={occupancy === null ? 'Sem expediente' : 'Tempo reservado'}
                />
              </div>
              {(revenue !== null || plans) && (
                <div className={s.charts}>
                  {revenue !== null && <Revenue data={data} date={date} />}
                  {plans && <Memberships plans={plans} total={total} />}
                </div>
              )}
              <Upcoming visits={upcoming} />
            </>
          )}
        </main>
      </div>
    </div>
  )
}
