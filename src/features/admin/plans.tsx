'use client'

import { useEffect, useState } from 'react'
import { formatBRL } from '@/lib/utils/money'
import { Icon } from './icons'
import PlanEditor, { weekdays } from './plan-editor'
import {
  SUBSCRIPTIONS_PAGE_SIZE,
  type Plan,
  type PlanPage,
  type PlansProps,
  type SubscriptionStatus,
} from './plans-model'
import s from './plans.module.css'

const statuses: Record<SubscriptionStatus, string> = {
  active: 'Ativa',
  pending: 'Pendente',
  past_due: 'Em atraso',
  canceled: 'Cancelada',
  expired: 'Expirada',
}
const paths = {
  add: 'M4 12h16M12 4v16',
  edit: 'M4 16l13-13 4 4-13 13-5 1ZM14 6l4 4',
  forward: 'M9 5l7 7-7 7',
  check: 'M5 12l4 4L19 6',
  filter: 'M3 5h18M6 12h12M9 19h6',
}
function Glyph({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  )
}

const shortDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
function allowed(days: number[]) {
  const order = [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d))
  if (order.length === 7) return 'Todos os dias'
  if (order.length === 1) return weekdays[order[0]]
  if (order.length > 2 && order.every((day, i) => day === (order[0] + i) % 7))
    return weekdays[order[0]] + ' a ' + weekdays[order.at(-1)!].toLowerCase()
  return order.map((d) => weekdays[d].slice(0, 3)).join(' · ') || 'Sem dias definidos'
}

function Card({
  plan,
  services,
  expanded,
  expand,
  edit,
}: {
  plan: Plan
  services: PlanPage['services']
  expanded: boolean
  expand: () => void
  edit: () => void
}) {
  const names = services.filter((s) => plan.services.includes(s.id)).map((s) => s.name)
  const cutsOnly = names.length > 0 && names.every((name) => /^Corte (social|degradê)$/i.test(name))
  const unit = cutsOnly ? 'corte' : 'visita'
  const visits =
    plan.uses === null
      ? cutsOnly
        ? 'Cortes ilimitados'
        : 'Visitas ilimitadas'
      : plan.uses + ' ' + unit + (plan.uses === 1 ? '' : 's') + ' por mês'
  const count = plan.count + (plan.count === 1 ? ' ativo' : ' ativos')
  return (
    <section className={s.card} data-open={expanded} aria-label={plan.name}>
      <button className={s.summary} onClick={expand} aria-expanded={expanded}>
        <strong>{plan.name}</strong>
        <b>{formatBRL(plan.price)}/mês</b>
        <span>{plan.active ? count : 'Pausado'}</span>
        <span>{visits}</span>
        <Glyph name="forward" />
      </button>
      <div className={s.details}>
        <div className={s.cardTitle}>
          <Icon name="crown" />
          <h2>{plan.name}</h2>
          <span>{count}</span>
        </div>
        <div className={s.price}>
          <strong>{formatBRL(plan.price)}</strong> /mês
          {!plan.active && <b>Pausado</b>}
        </div>
        <ul>
          <li>
            <Glyph name="check" />
            {visits}
          </li>
          <li>
            <Glyph name="check" />
            {allowed(plan.days)}
          </li>
          <li>
            <Glyph name="check" />
            {names.join(' · ') || 'Sem serviços ativos'}
          </li>
          <li>
            <Glyph name="check" />
            10% de desconto nos extras
          </li>
        </ul>
        <button className={s.edit} disabled={!services.length} onClick={edit}>
          <Glyph name="edit" />
          Editar plano
        </button>
      </div>
    </section>
  )
}

type Query = { page: number; status: SubscriptionStatus | '' }
function Subscriptions({
  data,
  query,
  update,
  onClient,
  pending,
}: Pick<PlansProps, 'onClient'> & {
  data: PlanPage
  query: Query
  update: (query: Query) => void
  pending: boolean
}) {
  const [open, show] = useState(false)
  const { page, status } = query
  return (
    <section className={s.panel} data-open={open} aria-label="Assinaturas recentes">
      <button
        className={s.reveal}
        aria-controls="plan-members"
        aria-expanded={open}
        aria-label={open ? 'Ocultar assinaturas' : 'Ver assinaturas'}
        onClick={() => show(!open)}
      >
        <Icon name="people" />
        <span>
          {open ? 'Ocultar assinaturas' : 'Ver assinaturas'}
          <span>Consultar uso e renovação</span>
        </span>
        <Glyph name="forward" />
      </button>
      <div className={s.members} id="plan-members">
        <div className={s.filters}>
          <h2>Assinaturas recentes</h2>
          <div>
            <Glyph name="filter" />
            <select
              aria-label="Filtrar por situação"
              value={status}
              onChange={(e) => update({ page: 1, status: e.target.value as Query['status'] })}
            >
              <option value="">Todas as situações</option>
              {Object.entries(statuses).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        </div>
        {pending ? (
          <p role="status" className={s.empty}>
            Carregando assinaturas…
          </p>
        ) : !data.subscriptions.length ? (
          <p className={s.empty}>Nenhuma assinatura encontrada.</p>
        ) : (
          <>
            <div className={s.head} aria-hidden="true">
              <span>Cliente</span>
              <span>Plano</span>
              <span>Uso no mês</span>
              <span>Renovação</span>
              <span>Situação</span>
            </div>
            {data.subscriptions.map((sub, i) => {
              const words = sub.name.trim().split(/\s+/)
              const initials = (
                words[0].slice(0, 1) + (words.length > 1 ? words.at(-1)!.slice(0, 1) : '')
              ).toUpperCase()
              return (
                <button
                  className={s.row}
                  key={sub.clientId + i}
                  onClick={() => onClient(sub.clientId)}
                  aria-label={'Abrir ficha de ' + sub.name}
                >
                  <b>
                    <span aria-hidden="true">{initials}</span>
                    {sub.name}
                  </b>
                  <span>{sub.plan}</span>
                  <span>
                    {sub.used === null
                      ? '—'
                      : sub.limit === null
                        ? 'Ilimitado'
                        : sub.used + ' de ' + sub.limit}
                  </span>
                  <span>
                    {sub.periodEnd
                      ? shortDate
                          .format(new Date(sub.periodEnd.slice(0, 10) + 'T12:00:00Z'))
                          .replaceAll(' de ', ' ')
                          .replace('.', '')
                      : '—'}
                  </span>
                  <span className={s.badge} data-status={sub.status}>
                    {statuses[sub.status]}
                  </span>
                  <Glyph name="forward" />
                </button>
              )
            })}
          </>
        )}
        {!pending && (data.total > SUBSCRIPTIONS_PAGE_SIZE || page > 1) && (
          <div className={s.pager}>
            <span>
              Página {page} de {Math.max(page, Math.ceil(data.total / SUBSCRIPTIONS_PAGE_SIZE))}
            </span>
            <button
              className={s.outline}
              aria-label="Página anterior"
              disabled={page === 1}
              onClick={() => update({ status, page: page - 1 })}
            >
              <Glyph name="forward" />
            </button>
            <button
              className={s.outline}
              aria-label="Próxima página"
              disabled={page * SUBSCRIPTIONS_PAGE_SIZE >= data.total}
              onClick={() => update({ status, page: page + 1 })}
            >
              <Glyph name="forward" />
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

export default function Plans({ api, unit, preview, onClient }: PlansProps) {
  const [query, update] = useState<Query>({ status: '', page: 1 })
  const [result, receive] = useState<{ query: Query; data: PlanPage | null }>()
  const [selected, select] = useState('')
  const [editing, edit] = useState<Plan | null | undefined>()
  const [notice, notify] = useState('')
  const pending = query !== result?.query
  const data = result?.data
  useEffect(() => {
    let current = true
    api.load(query.status, query.page).then(
      (data) => {
        if (current) receive({ query, data })
      },
      () => {
        if (current) receive({ query, data: null })
      },
    )
    return () => {
      current = false
    }
  }, [api, query])
  function saved(id: string) {
    notify(editing ? 'Plano atualizado.' : 'Plano criado.')
    edit(undefined)
    select(id)
    update({ ...query })
  }
  const active = data?.plans.filter((plan) => plan.active).length ?? 0
  const count = data?.plans.reduce((sum, p) => sum + p.count, 0) ?? 0
  const focus = data?.plans.find((plan) => plan.id === selected) ?? data?.plans[0]
  return (
    <div className={s.plans}>
      <div className={s.heading}>
        <div>
          <small>{unit}</small>
          <h1>
            Planos<span> e assinaturas</span>
          </h1>
          {data && (
            <p>
              <span>
                {active} {active === 1 ? 'plano disponível' : 'planos disponíveis'} ·{' '}
              </span>
              {count} {count === 1 ? 'assinatura ativa' : 'assinaturas ativas'}
            </p>
          )}
        </div>
        <button disabled={!data?.services.length || pending} onClick={() => edit(null)}>
          <Glyph name="add" />
          Novo plano
        </button>
      </div>
      {notice && (
        <p className={s.notice} role="status">
          {notice}
        </p>
      )}
      {!data ? (
        pending ? (
          <p role="status">Carregando planos…</p>
        ) : (
          <div className={s.empty} role="alert">
            Não foi possível carregar os planos.
            <button className={s.outline} onClick={() => update({ ...query })}>
              Tentar novamente
            </button>
          </div>
        )
      ) : (
        <>
          {!data.services.length ? (
            <p className={s.empty}>
              Cadastre um serviço ativo na unidade antes de criar ou editar planos.
            </p>
          ) : (
            !data.plans.length && (
              <p className={s.empty}>Nenhum plano cadastrado. Selecione Novo plano para começar.</p>
            )
          )}
          {!!data.plans.length && (
            <div className={s.cards}>
              {data.plans.map((plan) => (
                <Card
                  key={plan.id}
                  plan={plan}
                  services={data.services}
                  expanded={focus?.id === plan.id}
                  expand={() => select(plan.id)}
                  edit={() => edit(plan)}
                />
              ))}
            </div>
          )}
          <Subscriptions
            data={data}
            query={query}
            update={update}
            onClient={onClient}
            pending={pending}
          />
          {editing !== undefined && (
            <PlanEditor
              plan={editing}
              services={data.services}
              preview={preview}
              save={api.save}
              close={() => {
                edit(undefined)
                update({ ...query })
              }}
              saved={saved}
            />
          )}
        </>
      )}
    </div>
  )
}
