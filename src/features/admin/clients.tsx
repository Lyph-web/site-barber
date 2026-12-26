'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { formatBRL } from '@/lib/utils/money'
import { Icon } from './icons'
import ClientEditor from './client-editor'
import {
  HISTORY_SIZE,
  PAGE_SIZE,
  type ClientDetail,
  type ClientFilters,
  type ClientPage,
  type ClientStatus,
  type ClientVisit,
  type ClientsProps,
} from './clients-model'
import s from './clients.module.css'

const labels: Record<ClientStatus, string> = {
  active: 'Ativa',
  pending: 'Pendente',
  past_due: 'Em atraso',
  none: 'Sem plano',
  lead: 'Pré-cadastro',
}
const visits = {
  completed: 'Concluído',
  canceled: 'Cancelado',
  no_show: 'Falta',
  in_progress: 'Em atendimento',
  scheduled: 'Agendado',
}
const initial: ClientFilters = { search: '', plan: '', status: '', page: 1 }
const narrow = '(max-width: 1130px)'
const picture = {
  search: 'M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  add: 'M4 12h16M12 4v16',
  filter: 'M3 5h18M6 12h12M9 19h6',
  phone: 'M7 3H4q-2 0-1 4 3 12 15 14 3 1 3-1v-4l-5-2-2 2q-4-1-6-6l2-2z',
  email: 'M2 5h20v14H2ZM3 6l9 7 9-7',
  edit: 'M4 16l13-13 4 4-13 13-5 1ZM14 6l4 4',
  back: 'M20 12H4m7-7-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  previous: 'M15 5l-7 7 7 7',
}
function Glyph({ name }: { name: keyof typeof picture }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d={picture[name]} />
    </svg>
  )
}
function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/)
  return (
    <span className={s.avatar} aria-hidden="true">
      {(words[0].slice(0, 1) + (words.length > 1 ? words.at(-1)!.slice(0, 1) : '')).toUpperCase()}
    </span>
  )
}
function date(
  iso: string,
  options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' },
) {
  return new Date(iso.slice(0, 10) + 'T12:00:00Z')
    .toLocaleDateString('pt-BR', { ...options, timeZone: 'UTC' })
    .replace(/ de (?=[a-z]{3}\.)/, ' ')
    .replace('.', '')
}

function subscribe(callback: () => void) {
  const query = matchMedia(narrow)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

function Pager({
  page,
  total,
  size,
  go,
}: {
  page: number
  total: number
  size: number
  go: (page: number) => void
}) {
  const last = Math.ceil(total / size)
  const first = Math.max(1, Math.min(last - 2, page - 1))
  const many = last > 1
  return (
    <div className={s.pager}>
      <span>
        {(page - 1) * size + 1}–{Math.min(page * size, total)} de {total}
      </span>
      {many && (
        <>
          <button aria-label="Página anterior" disabled={page <= 1} onClick={() => go(page - 1)}>
            <Glyph name="previous" />
          </button>
          {Array.from({ length: Math.min(last, 3) }, (_, i) => first + i).map((n) => (
            <button
              key={n}
              aria-label={'Página ' + n}
              aria-current={n === page ? 'page' : undefined}
              onClick={() => go(n)}
            >
              {n}
            </button>
          ))}
          <button aria-label="Próxima página" disabled={page >= last} onClick={() => go(page + 1)}>
            <Glyph name="forward" />
          </button>
        </>
      )}
    </div>
  )
}

function Membership({ client: c }: { client: ClientDetail }) {
  if (c.status === 'lead') return null
  const segments = Math.min(c.limit ?? 0, 24)
  const filled = c.used && c.limit ? (segments * c.used) / c.limit : 0
  return (
    <div className={s.pass}>
      <div className={s.line}>
        <b>
          <Icon name="crown" />
          {c.plan || 'Sem plano'}
        </b>
        {c.plan && <span>{c.status === 'active' ? 'Ativo' : labels[c.status]}</span>}
      </div>
      {c.plan ? (
        <>
          {c.used !== null && (
            <>
              <p>
                {c.limit === null
                  ? c.used + ' usos · ilimitado'
                  : c.used + ' de ' + c.limit + ' usos no período'}
              </p>
              {c.limit !== null && c.limit > 0 && (
                <div className={s.track} aria-hidden="true">
                  {Array.from({ length: segments }, (_, i) => (
                    <i key={i} data-used={i < filled} />
                  ))}
                </div>
              )}
            </>
          )}
          {c.periodEnd && (
            <p>
              Fim do período em{' '}
              {date(c.periodEnd, { day: '2-digit', month: 'short', year: 'numeric' })}
            </p>
          )}
        </>
      ) : (
        <p>Atendimentos avulsos</p>
      )}
    </div>
  )
}
function Visit({
  item: v,
  expanded = false,
  today,
}: {
  item: ClientVisit
  expanded?: boolean
  today: string
}) {
  const next = v.status === 'scheduled' || v.status === 'in_progress'
  return (
    <div className={s.visit} data-next={next}>
      <time dateTime={v.day}>
        {v.day === today ? 'Hoje' : date(v.day, expanded ? { dateStyle: 'short' } : undefined)}
        {next ? ', ' + v.time + ' · ' + v.barber : ''}
      </time>
      <div>
        {v.service}
        {expanded && <p>{[v.time, v.barber, v.unit, v.plan || 'Avulso'].join(' · ')}</p>}
      </div>
      {v.status === 'canceled' || v.status === 'no_show' ? (
        <b>{visits[v.status]}</b>
      ) : v.amount === 0 && v.plan ? (
        <b className={s.included}>Incluso</b>
      ) : (
        <b>{formatBRL(v.amount)}</b>
      )}
    </div>
  )
}
function Registration() {
  const [message, setMessage] = useState('')
  async function copy() {
    const link = window.location.origin + '/'
    try {
      await navigator.clipboard.writeText(link)
      setMessage('Link do site copiado.')
    } catch {
      setMessage('Copie o endereço do site — ' + link)
    }
  }
  return (
    <div className={s.register}>
      <small>Pré-cadastro</small>
      <p>
        O cliente poderá agendar depois de criar e confirmar a conta com o mesmo e-mail. No site,
        escolha Login e Criar conta.
      </p>
      <button onClick={copy}>Copiar link do site</button>
      <p role="status">{message}</p>
    </div>
  )
}

type RecordProps = ClientsProps & {
  id: string
  edit: (c: ClientDetail) => void
  back: () => void
  mobile: boolean
}
function ClientRecord({ api, today, owner, onBook, id, edit, back, mobile }: RecordProps) {
  const [history, setHistory] = useState(0)
  const [attempt, retry] = useState(0)
  const [response, setResponse] = useState<{
    page: number
    attempt: number
    detail: ClientDetail | null
  } | null>(null)
  const page = Math.max(1, history)
  const heading = useRef<HTMLElement>(null)
  useEffect(() => {
    let current = true
    api.detail(id, page).then(
      (detail) => {
        if (current) setResponse({ page, attempt, detail })
      },
      () => {
        if (current) setResponse({ page, attempt, detail: null })
      },
    )
    return () => {
      current = false
    }
  }, [api, id, page, attempt])
  useEffect(() => {
    if (!mobile) return
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start' })
  }, [mobile])
  const c = response?.detail
  const busy = response?.page !== page || response.attempt !== attempt
  const recent = history ? c?.history : c?.history.slice(0, 2)
  return (
    <section
      className={s.record}
      aria-label="Ficha do cliente"
      aria-busy={busy}
      ref={heading}
      tabIndex={-1}
    >
      {mobile && (
        <button className={s.back} onClick={back}>
          <Glyph name="back" />
          Lista de clientes
        </button>
      )}
      {!c ? (
        busy ? (
          <p role="status">Abrindo ficha…</p>
        ) : (
          <div className={s.empty} role="alert">
            Ficha indisponível.
            <button className={s.link} onClick={() => retry(attempt + 1)}>
              Tentar novamente
            </button>
          </div>
        )
      ) : (
        <>
          <div className={s.profile}>
            <Avatar name={c.name} />
            <div>
              <h2>{c.name}</h2>
              <p>
                {c.status === 'lead' ? 'Pré-cadastro de ' : 'Cliente desde '}
                {date(c.since, { month: 'long', year: 'numeric' })}
              </p>
            </div>
            {owner && (
              <button
                className={s.square}
                aria-label="Editar cliente"
                title="Editar cliente"
                onClick={() => edit(c)}
              >
                <Glyph name="edit" />
              </button>
            )}
          </div>
          {(c.maskedPhone || (owner && c.email)) && (
            <div className={s.contact}>
              {c.maskedPhone && (
                <p>
                  <Glyph name="phone" />
                  {c.maskedPhone}
                </p>
              )}
              {owner && c.email && (
                <p>
                  <Glyph name="email" />
                  {c.email}
                </p>
              )}
            </div>
          )}
          {c.status === 'lead' ? (
            <Registration />
          ) : (
            <>
              <Membership client={c} />
              <div className={s.next}>
                <small>
                  {c.upcoming?.status === 'in_progress' ? 'Em atendimento' : 'Próximo atendimento'}
                </small>
                {c.upcoming ? (
                  <Visit item={c.upcoming} today={today} />
                ) : (
                  <p>Nenhum horário agendado.</p>
                )}
              </div>
              <div className={s.history}>
                <div className={s.line}>
                  <small>{history ? 'Histórico' : 'Últimas visitas'}</small>
                  {c.historyTotal > 0 && (
                    <button className={s.link} onClick={() => setHistory(history ? 0 : 1)}>
                      {history ? 'Resumo' : 'Histórico'}
                      <Glyph name={history ? 'previous' : 'forward'} />
                    </button>
                  )}
                </div>
                {busy ? (
                  <p role="status">Carregando histórico…</p>
                ) : recent?.length ? (
                  recent.map((v, i) => (
                    <Visit key={i} item={v} expanded={history > 0} today={today} />
                  ))
                ) : (
                  <p>Nenhum atendimento anterior.</p>
                )}
                {history > 0 && c.historyTotal > HISTORY_SIZE && (
                  <Pager
                    page={history}
                    size={HISTORY_SIZE}
                    total={c.historyTotal}
                    go={setHistory}
                  />
                )}
              </div>
              {owner && c.email && (
                <button className={s.book} onClick={() => onBook(c)}>
                  <Glyph name="add" />
                  Novo agendamento
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}

export default function Clients(props: ClientsProps) {
  const { api, owner, preview, unit } = props
  const mobile = useSyncExternalStore(
    subscribe,
    () => matchMedia(narrow).matches,
    () => true,
  )
  const [editing, setEditing] = useState<ClientDetail | null | undefined>(undefined)
  const [selected, select] = useState(props.initialClient ?? '')
  const [filters, filter] = useState<ClientFilters>(initial)
  const [result, setResult] = useState<{ filters: ClientFilters; list: ClientPage | null }>()
  const [notice, notify] = useState('')
  const [version, refresh] = useState(0)
  const search = useRef<HTMLInputElement>(null)
  const listPanel = useRef<HTMLElement>(null)
  const { status, page, plan } = filters
  useEffect(() => {
    let active = true
    const timer = setTimeout(
      () => {
        api.list(filters).then(
          (list) => {
            if (active) setResult({ filters, list })
          },
          () => {
            if (active) setResult({ filters, list: null })
          },
        )
      },
      filters.search ? 275 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [api, filters])
  function update(change: Partial<ClientFilters>) {
    notify('')
    select('')
    filter({ ...filters, page: 1, ...change })
  }
  function saved(id: string) {
    notify(editing ? 'Dados atualizados.' : 'Pré-cadastro salvo.')
    setEditing(undefined)
    select(id)
    refresh((v) => v + 1)
    filter({ ...initial })
  }
  function showList(focusSearch = false) {
    select('')
    requestAnimationFrame(() => {
      const target = focusSearch ? search.current : listPanel.current
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'start' })
    })
  }
  const pending = result?.filters !== filters
  const list = pending ? undefined : result?.list
  const open = selected || (!mobile && list?.rows[0]?.id) || ''
  const hasFilters = !!(filters.search || plan || status)
  const options = result?.list?.plans ?? []
  return (
    <div className={s.clients}>
      <div className={s.title}>
        <div>
          <small>{unit}</small>
          <h1>Clientes</h1>
          {result?.list && (
            <p>
              {result.list.total} {result.list.total === 1 ? 'cliente' : 'clientes'}
              {hasFilters ? ' na seleção' : ''} · {result.list.active}{' '}
              {result.list.active === 1 ? 'assinatura ativa' : 'assinaturas ativas'}
            </p>
          )}
        </div>
        {owner && (
          <button className={s.add} aria-label="Novo cliente" onClick={() => setEditing(null)}>
            <Glyph name="add" />
            <span>Novo cliente</span>
          </button>
        )}
        {mobile && (
          <button className={s.square} aria-label="Buscar na lista" onClick={() => showList(true)}>
            <Glyph name="search" />
          </button>
        )}
      </div>
      {notice && (
        <p className={s.notice} role="status">
          {notice}
        </p>
      )}
      <div className={s.layout}>
        {(!mobile || !selected) && (
          <section aria-label="Lista de clientes" className={s.list} tabIndex={-1} ref={listPanel}>
            <div className={s.tools}>
              <div className={s.search}>
                <Glyph name="search" />
                <input
                  aria-label="Buscar clientes"
                  ref={search}
                  type="search"
                  placeholder={owner ? 'Buscar por nome, telefone ou e-mail' : 'Buscar por nome'}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={120}
                  value={filters.search}
                  onChange={(e) => update({ search: e.target.value })}
                />
              </div>
              <select
                aria-label="Filtrar por plano"
                value={plan}
                onChange={(e) => update({ plan: e.target.value })}
              >
                <option value="">Todos os planos</option>
                {options.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <div className={s.statusFilter} data-filter={!!status}>
                <Glyph name="filter" />
                <select
                  aria-label="Filtrar por assinatura"
                  title="Filtrar por assinatura"
                  value={status}
                  onChange={(e) => update({ status: e.target.value as ClientFilters['status'] })}
                >
                  <option value="">Todas as assinaturas</option>
                  {Object.entries(labels).map(([value, label]) =>
                    value === 'lead' && !owner ? null : (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>
            {hasFilters && (
              <div className={s.reset}>
                {status && <span>Filtro · {labels[status]}</span>}
                <button className={s.link} onClick={() => update(initial)}>
                  Limpar filtros
                </button>
              </div>
            )}
            {pending ? (
              <p className={s.empty} role="status">
                Buscando clientes…
              </p>
            ) : !list ? (
              <div className={s.empty} role="alert">
                Não foi possível carregar os clientes.
                <button className={s.link} onClick={() => update({ page })}>
                  Tentar novamente
                </button>
              </div>
            ) : !list.rows.length ? (
              <div className={s.empty} role="status">
                {hasFilters ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado.'}
                {page > 1 && (
                  <button className={s.link} onClick={() => update({ page: 1 })}>
                    Primeira página
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className={s.head} aria-hidden="true">
                  <span>Cliente</span>
                  <span>Plano</span>
                  <span>Assinatura</span>
                  <span>Última visita</span>
                </div>
                {list.rows.map((row) => (
                  <button
                    className={s.row}
                    key={row.id}
                    aria-label={'Abrir ficha de ' + row.name}
                    aria-pressed={open === row.id}
                    onClick={() => select(row.id)}
                  >
                    <span className={s.identity}>
                      <Avatar name={row.name} />
                      <span>
                        <b>{row.name}</b>
                        <span>{row.maskedPhone}</span>
                      </span>
                    </span>
                    <span className={s.plan}>{row.plan?.replace(/^Clube /i, '') || '—'}</span>
                    <span className={s.badge} data-status={row.status}>
                      {labels[row.status]}
                    </span>
                    <span className={s.last}>{row.lastVisit ? date(row.lastVisit) : '—'}</span>
                    <Glyph name="forward" />
                  </button>
                ))}
                <Pager
                  page={page}
                  size={PAGE_SIZE}
                  total={list.total}
                  go={(n) => update({ page: n })}
                />
              </>
            )}
          </section>
        )}
        {open && (
          <ClientRecord
            key={open + ':' + version}
            {...props}
            id={open}
            mobile={mobile}
            back={() => showList()}
            edit={setEditing}
          />
        )}
      </div>
      {owner && editing !== undefined && (
        <ClientEditor
          client={editing}
          save={api.save}
          preview={preview}
          onClose={() => setEditing(undefined)}
          onSaved={saved}
        />
      )}
    </div>
  )
}
