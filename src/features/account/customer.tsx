'use client'

import { useState, useEffect, useRef, useImperativeHandle, type Ref, type FormEvent } from 'react'
import Image from 'next/image'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { getSupabaseConfig } from '@/lib/env'
import { BookingForm } from '../booking/booking'
import { services, plans, staff } from '../booking/demo'
import {
  canMove,
  serviceGroups,
  discount,
  extraPercent,
  includesService,
  type Reservation,
  type Preview,
} from '../booking/quote'
import { formatInZone, zonedDateTime } from '@/lib/dates'
import { formatBRL } from '@/lib/utils/money'
import { Security, VerifyCode, requiredFactor } from './security'
import './customer.css'

const titles = {
  verify: 'Verificar acesso',
  login: 'Entrar',
  signup: 'Criar conta',
  forgot: 'Recuperar senha',
  reset: 'Nova senha',
  panel: 'Minha área',
  preview: 'Prévia da área',
}
type View = keyof typeof titles
const pages = ['Agenda', 'Histórico', 'Clube', 'Perfil'] as const
type Page = (typeof pages)[number] | 'Agendar'
type Destination = { page: Page; index?: number }
export type AccountHandle = {
  openAccount: () => void
  schedule: (service: number) => void
  club: (plan: number) => void
}
type Props = {
  onClose: () => void
  ref: Ref<AccountHandle>
  onSession: (signed: boolean) => void
}
const enabled = !!getSupabaseConfig()

function PasswordField({ login = false, repeat = false }: { login?: boolean; repeat?: boolean }) {
  const [visible, setVisible] = useState(false)
  const name = repeat ? 'repeat' : 'password'
  const id = 'customer-' + name
  return (
    <div className="password-field">
      <label htmlFor={id}>{repeat ? 'Confirmar senha' : 'Senha'}</label>
      <div className="password-control">
        <input
          id={id}
          name={name}
          required
          type={visible ? 'text' : 'password'}
          minLength={login ? 1 : 8}
          autoComplete={login ? 'current-password' : 'new-password'}
          placeholder={login || repeat ? undefined : 'Pelo menos 8 caracteres'}
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={
            (visible ? 'Ocultar' : 'Mostrar') + (repeat ? ' confirmação de senha' : ' senha')
          }
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible(!visible)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3L21 21" />}
          </svg>
        </button>
      </div>
    </div>
  )
}

export function Customer({ onClose, ref, onSession }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [view, setView] = useState<View>('login')
  const [user, setUser] = useState<User | null>(null)
  const [challenge, setChallenge] = useState<{ factor: string; user: User; reset: boolean }>()
  const [feedback, setFeedback] = useState('')
  const [emailDraft, setEmailDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [formId, setFormId] = useState(0)
  useEffect(() => {
    if (view !== 'panel' || !feedback) return
    const timer = window.setTimeout(() => setFeedback(''), 4500)
    return () => window.clearTimeout(timer)
  }, [view, feedback])
  useEffect(() => {
    const viewport = window.visualViewport
    const modal = dialog.current
    if (!viewport || !modal) return
    const resize = () => {
      modal.style.setProperty('--visible-height', viewport.height + 'px')
      modal.style.setProperty('--visible-top', viewport.offsetTop + 'px')
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
    }
  }, [])
  const [destination, route] = useState<Destination>({ page: 'Agenda' })
  useImperativeHandle(ref, () => ({
    openAccount: () => show(user ? 'panel' : 'login'),
    schedule: (index) => show('panel', { page: 'Agendar', index }),
    club: (index) => show('panel', { page: 'Clube', index }),
  }))
  function show(next: View, target: Destination = { page: 'Agenda' }) {
    route(target)
    setFeedback('')
    setView(next)
    onClose()
    if (!dialog.current?.open) dialog.current?.showModal()
    requestAnimationFrame(() => {
      dialog.current?.scrollTo(0, 0)
      dialog.current?.querySelector('h2')?.focus({ preventScroll: true })
    })
  }
  useEffect(() => {
    if (!enabled) return
    const api = createClient()
    let current = 0
    // Supabase also emits SIGNED_IN on tab focus. Respect an explicit return to the home page.
    let openedFor: string | undefined
    const {
      data: { subscription },
    } = api.auth.onAuthStateChange((event, session) => {
      const version = ++current
      if (!session) {
        openedFor = undefined
        setUser(null)
        onSession(false)
        if (event === 'SIGNED_OUT') dialog.current?.close()
        return
      }
      // Wait until Supabase releases the auth event lock before fetching identity.
      setTimeout(async () => {
        if (version !== current) return
        const { data } = await api.auth.getUser().catch(() => ({ data: { user: null } }))
        if (version !== current) return

        if (!data.user) {
          setUser(null)
          onSession(false)
          dialog.current?.close()
          return
        }
        const params = new URLSearchParams(location.search)
        const recovering = event === 'PASSWORD_RECOVERY' || params.get('recuperar') === '1'
        const factor = await requiredFactor(data.user)
        if (version !== current) return
        if (factor) {
          setChallenge({ factor, user: data.user, reset: recovering })
          setView('verify')
          setUser(null)
          onSession(false)
          if (!dialog.current?.open) dialog.current?.showModal()
          return
        }
        setUser(data.user)
        onSession(true)
        const firstAccess = openedFor !== data.user.id
        openedFor = data.user.id
        if (recovering || params.has('confirmado')) {
          history.replaceState(null, '', location.pathname)
        }
        if (recovering) {
          setView('reset')
          dialog.current?.showModal()
        } else if (firstAccess && !dialog.current?.open) {
          route({ page: 'Agenda' })
          setView('panel')
          dialog.current?.showModal()
        }
      }, 0)
    })
    return () => {
      current++
      subscription.unsubscribe()
    }
  }, [onSession])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!enabled || busy) return
    const fields = new FormData(e.currentTarget)
    const value = (key: string) => String(fields.get(key) ?? '')
    const email = value('email').trim(),
      password = value('password')
    if (['signup', 'reset'].includes(view) && password !== value('repeat'))
      return setFeedback('As senhas precisam ser iguais.')
    const name = value('name').trim()
    if (view === 'signup' && name.length < 2) return setFeedback('Informe seu nome.')
    setBusy(true)
    setFeedback('')
    try {
      const api = createClient()
      const redirectTo = location.origin + '/'
      if (view === 'forgot') {
        const { error } = await api.auth.resetPasswordForEmail(email, {
          redirectTo: redirectTo + '?recuperar=1',
        })
        setFeedback(
          error
            ? 'Não foi possível enviar agora. Tente novamente.'
            : 'Se houver uma conta, confira seu e-mail e abra o link neste navegador.',
        )
        return
      }
      if (view === 'reset') {
        const { error } = await api.auth.updateUser({ password })
        if (error)
          return setFeedback(
            'Não foi possível alterar. Tente uma senha diferente ou solicite um novo link.',
          )
        show('panel')
        setFeedback('Senha atualizada com sucesso.')
        return
      }
      const { data, error } =
        view === 'signup'
          ? await api.auth.signUp({
              email,
              password,
              options: {
                emailRedirectTo: redirectTo + '?confirmado=1',
                data: { full_name: name, phone: value('phone').trim() || null },
              },
            })
          : await api.auth.signInWithPassword({ email, password })
      if (error)
        return setFeedback(
          error.status === 429
            ? 'Muitas tentativas. Aguarde um pouco.'
            : view === 'signup'
              ? 'Confira o e-mail e escolha uma senha mais forte ou recupere seu acesso.'
              : 'Confira seu e-mail, senha e a confirmação da conta.',
        )
      if (!data.session) {
        show('login')
        setFeedback('Verifique seu e-mail e confirme o cadastro neste navegador antes de entrar.')
        return
      }
      const result = await api.auth.getUser()
      if (!result.data.user) return setFeedback('Não foi possível validar o acesso.')
      const factor = await requiredFactor(result.data.user)
      if (factor) {
        setChallenge({ factor, user: result.data.user, reset: false })
        show('verify')
        return
      }
      setUser(result.data.user)
      onSession(true)
      show('panel')
    } catch {
      setFeedback('Falha de conexão. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    try {
      const { error } = await createClient().auth.signOut({ scope: 'local' })
      if (error) throw error
      setUser(null)
      onSession(false)
      dialog.current?.close()
    } catch {
      setFeedback('Não foi possível sair. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  const panel = view === 'panel' || view === 'preview'
  const signup = view === 'signup'
  const brandLogo = (
    <Image
      unoptimized
      width={276}
      height={98}
      className="logo"
      alt="Barba Grossa"
      src="/marca.png"
    />
  )
  return (
    <>
      <dialog
        id="customer-dialog"
        className={panel ? 'customer portal' : 'customer'}
        ref={dialog}
        aria-label={panel ? 'Minha área' : undefined}
        aria-labelledby={panel ? undefined : 'customer-title'}
        onClose={() => {
          if (view === 'verify') void logout()
          setChallenge(undefined)
          setEmailDraft('')
          setFeedback('')
          setView('login')
          setFormId((id) => id + 1)
        }}
      >
        <div className="bar">
          {panel ? (
            <button
              className="return-home"
              aria-label="Barba Grossa, voltar ao início"
              onClick={() => {
                dialog.current?.close()
                window.scrollTo({ top: 0, behavior: 'instant' })
              }}
            >
              {brandLogo}
            </button>
          ) : (
            <>
              {brandLogo}{' '}
              <button className="exit" aria-label="Fechar" onClick={() => dialog.current?.close()}>
                ×
              </button>
            </>
          )}
        </div>
        <div className="customer-body">
          {!panel && (
            <>
              <small>Área do cliente</small>
              <h2 tabIndex={-1} id="customer-title">
                {view === 'login' || signup ? 'Minha área' : titles[view]}
              </h2>
            </>
          )}
          {view === 'verify' && challenge ? (
            <VerifyCode
              id={challenge.factor}
              cancel={() => dialog.current?.close()}
              done={() => {
                setUser(challenge.user)
                onSession(true)
                if (challenge.reset) history.replaceState(null, '', location.pathname)
                show(challenge.reset ? 'reset' : 'panel')
                setChallenge(undefined)
              }}
            />
          ) : panel ? (
            <>
              {view === 'preview' || user ? (
                <Dashboard
                  key={user?.id ?? 'sample'}
                  user={view === 'preview' ? null : user}
                  initial={destination}
                  exit={user ? logout : () => show('login')}
                  busy={busy}
                />
              ) : (
                <p>Entre para acessar seus dados.</p>
              )}
            </>
          ) : (
            <>
              {(view === 'login' || signup) && (
                <div className="auth-tabs" role="group" aria-label="Acesso à conta">
                  {(['login', 'signup'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={view === mode}
                      disabled={busy}
                      onClick={() => {
                        if (mode !== view) show(mode)
                      }}
                    >
                      {titles[mode]}
                    </button>
                  ))}
                </div>
              )}
              {!enabled && (
                <div className="unavailable">
                  Acesso em preparação. A prévia usa dados de exemplo e não recebe senhas.
                  <button type="button" onClick={() => show('preview')}>
                    Conhecer a área do cliente
                  </button>
                </div>
              )}
              {enabled && (
                <p className="hint">
                  {view === 'forgot'
                    ? 'Informe o e-mail da sua conta. Abra o link de redefinição neste mesmo navegador.'
                    : view === 'reset'
                      ? 'Escolha uma nova senha com pelo menos 8 caracteres e confirme abaixo.'
                      : 'Conta exclusiva desta prévia independente. Use uma senha nova e não reutilize a da barbearia.'}
                </p>
              )}
              <form key={view + formId} method="post" onSubmit={submit}>
                <fieldset disabled={!enabled || busy}>
                  {signup && (
                    <>
                      <label>
                        Nome completo
                        <input
                          name="name"
                          autoComplete="name"
                          required
                          maxLength={120}
                          minLength={2}
                        />
                      </label>
                      <label>
                        Telefone (opcional)
                        <input name="phone" type="tel" autoComplete="tel" maxLength={20} />
                      </label>
                    </>
                  )}
                  {view !== 'reset' && (
                    <label>
                      E-mail
                      <input
                        name="email"
                        defaultValue={emailDraft}
                        onChange={(event) => setEmailDraft(event.target.value)}
                        type="email"
                        required
                        autoComplete="email"
                        maxLength={254}
                      />
                    </label>
                  )}
                  {view !== 'forgot' && <PasswordField login={view === 'login'} />}
                  {view === 'login' && (
                    <button
                      type="button"
                      className="back forgot-link"
                      onClick={() => show('forgot')}
                    >
                      Esqueci minha senha
                    </button>
                  )}
                  {(signup || view === 'reset') && <PasswordField repeat />}
                  <button type="submit">
                    {busy
                      ? 'Aguarde…'
                      : view === 'forgot'
                        ? 'Enviar link'
                        : view === 'reset'
                          ? 'Salvar senha'
                          : titles[view]}
                  </button>
                </fieldset>
              </form>
              <div className="switches">
                {(view === 'forgot' || view === 'reset') && (
                  <button disabled={busy} className="back" onClick={() => show('login')}>
                    Voltar para entrar
                  </button>
                )}
              </div>
            </>
          )}
          <p role="status">{feedback}</p>
        </div>
      </dialog>
    </>
  )
}

type Appointment = {
  id: string
  starts_at: string
  status: string
  total_cents: number
  subscriptions?: { plans: { name: string } | null } | null
  appointment_services: { name: string }[]
}
type Subscription = {
  status: string
  current_period_start: string | null
  current_period_end: string | null
  plans: { name: string } | null
}
const addressFields = [
  ['cep', 'CEP'],
  ['street', 'Rua ou avenida'],
  ['number', 'Número'],
  ['complement', 'Complemento'],
  ['district', 'Bairro'],
  ['city', 'Cidade'],
  ['state', 'UF'],
] as const
type Profile = {
  full_name: string
  phone: string | null
  birth_date?: string | null
  address?: Record<string, string> | null
  notify_news?: boolean
  notify_contact?: boolean
}
const status: Record<string, string> = {
  scheduled: 'Agendado',
  completed: 'Concluído',
  canceled: 'Cancelado',
  no_show: 'Não compareceu',
  active: 'Ativo',
  pending: 'Pendente',
  past_due: 'Pagamento pendente',
}
function Dashboard({
  user,
  initial,
  exit,
  busy,
}: {
  user: User | null
  initial: Destination
  exit: () => void
  busy: boolean
}) {
  const storageKey = 'bg-customer-demo-v1:' + (user?.id ?? 'sample')
  const [demo, setDemo] = useState<Preview>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? 'null') ?? { reservations: [] }
    } catch {
      return { reservations: [] }
    }
  })
  const [tab, select] = useState<Page>(initial.page)
  const [service, setService] = useState(initial.page === 'Agendar' ? (initial.index ?? 0) : 0)
  const [pending, confirmPlan] = useState<number | undefined>(
    initial.page === 'Clube' ? initial.index : undefined,
  )
  const [single, setSingle] = useState(false)
  const [bookingPlan, setBookingPlan] = useState<number>()
  const [moving, setMoving] = useState<Reservation>()
  const [cancel, setCancel] = useState('')
  const content = useRef<HTMLDivElement>(null)
  const [now, clock] = useState(() => Date.now())
  const [profile, setProfile] = useState<Profile | null>(
    user ? null : { full_name: 'Gabriel Souza', phone: null },
  )
  const [visits, setVisits] = useState<Appointment[]>([])
  useEffect(() => {
    const timer = setInterval(() => clock(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const [plan, setPlan] = useState<Subscription | null>(null)
  const [message, notify] = useState('')
  const [failure, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!user) return
    let active = true
    const db = createClient()
    async function load() {
      const [p, a, s] = await Promise.all([
        db
          .from('profiles')
          .select('full_name,phone,address,birth_date,notify_news,notify_contact')
          .eq('id', user!.id)
          .single(),
        db
          .from('appointments')
          .select(
            'id,starts_at,status,total_cents,appointment_services(name),subscriptions(plans(name))',
          )
          .eq('client_id', user!.id)
          .order('starts_at', { ascending: false }),
        db
          .from('subscriptions')
          .select('status,current_period_start,current_period_end,plans(name)')
          .eq('client_id', user!.id)
          .order('created_at', { ascending: false }),
      ])
      if (!active) return
      if (p.error || a.error || s.error) throw new Error()
      setProfile(p.data)
      setVisits(a.data as unknown as Appointment[])
      const subscriptions = s.data as unknown as Subscription[]
      setPlan(subscriptions.find((item) => item.status === 'active') ?? subscriptions[0] ?? null)
    }
    load().catch(() => {
      if (active) fail(true)
    })
    return () => {
      active = false
    }
  }, [user, attempt])
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!user) return
    const form = new FormData(e.currentTarget)
    const next = {
      full_name: String(form.get('name')).trim(),
      phone: String(form.get('phone')).trim() || null,
      birth_date: String(form.get('birth_date')) || null,
      address: {
        ...profile?.address,
        ...Object.fromEntries(addressFields.map(([key]) => [key, String(form.get(key)).trim()])),
      },
      notify_news: form.has('notify_news'),
      notify_contact: form.has('notify_contact'),
    }
    if (next.full_name.length < 2) return notify('Informe seu nome.')
    notify('Salvando…')
    try {
      const { error } = await createClient()
        .from('profiles')
        .update(next)
        .eq('id', user.id)
        .select('id')
        .single()
      if (error) throw error
      setProfile(next)
      notify('Perfil atualizado.')
    } catch {
      notify('Não foi possível salvar. Tente novamente.')
    }
  }
  if (failure)
    return (
      <button
        onClick={() => {
          fail(false)
          retry(attempt + 1)
        }}
      >
        Falha ao carregar. Tentar novamente
      </button>
    )
  if (!profile) return <p role="status">Carregando seus dados…</p>
  const activePlan =
    plan?.status === 'active' &&
    (!plan.current_period_start || Date.parse(plan.current_period_start) <= now) &&
    (!plan.current_period_end || Date.parse(plan.current_period_end) > now)
      ? plan.plans?.name
      : null
  const current =
    demo.plan === 2 && !demo.duo ? -1 : (demo.plan ?? plans.findIndex((p) => p[0] === activePlan))
  const paidPlan = plans.findIndex((p) => p[0] === activePlan)
  const agendaPlan = user ? paidPlan : current
  const planName =
    plans[current]?.[0] ?? (demo.plan === undefined ? activePlan : null) ?? 'Sem plano'
  function update(next: Preview) {
    localStorage.setItem(storageKey, JSON.stringify(next))
    setDemo(next)
  }
  function change(next: Preview) {
    try {
      update(next)
      return true
    } catch {
      notify('Não foi possível salvar neste navegador.')
      return false
    }
  }
  function navigate(page: Page, index = 0, mode?: number, move?: Reservation) {
    setMoving(move)
    setBookingPlan(mode)
    setSingle(false)
    select(page)
    setService(index)
    notify('')
    confirmPlan(undefined)
    setCancel('')
    requestAnimationFrame(() => {
      content.current?.scrollTo(0, 0)
      content.current?.querySelector('h2')?.focus({ preventScroll: true })
    })
  }
  const simulated = demo.reservations.map((v) => ({
    id: v.id,
    starts_at: zonedDateTime(v.day, v.time).toISOString(),
    status: v.canceled ? 'canceled' : 'scheduled',
    total_cents: v.total,
    appointment_services: [v.service, ...(v.extras ?? [])].map((i) => ({ name: services[i].name })),
    local: v,
  }))
  const all: Array<Appointment & { local?: Preview['reservations'][number] }> = [
    ...visits,
    ...simulated,
  ]
  const shown = all
    .filter(
      (v) => (v.status === 'scheduled' && Date.parse(v.starts_at) > now) === (tab === 'Agenda'),
    )
    .sort(
      (a, b) => (Date.parse(a.starts_at) - Date.parse(b.starts_at)) * (tab === 'Agenda' ? 1 : -1),
    )
  return (
    <div className="portal-shell">
      <div className="portal-side">
        <div className="member" data-demo={!user || undefined}>
          <small>Área do cliente</small>
          <strong>
            {user ? 'Olá, ' + profile.full_name.split(' ')[0] : 'Exemplo fictício • Gabriel Souza'}
          </strong>
        </div>
        <div className="portal-nav">
          {pages.map((page, i) => (
            <button
              key={page}
              aria-pressed={tab === page || (page === 'Agenda' && tab === 'Agendar')}
              onClick={() => navigate(page)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d={
                    [
                      'M4 5H20V21H4Z M4 10H20 M8 3V7 M16 3V7',
                      'M3 5V10H8 M3 10A9 9 0 1 1 5 18 M12 7V12L16 14',
                      'M3 7L8 11L12 4L16 11L21 7L19 18H5Z M6 21H18',
                      'M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0 M4 21a8 7 0 1 1 16 0',
                    ][i]
                  }
                />
              </svg>
              {page}
            </button>
          ))}
        </div>
        <button className="portal-out" disabled={busy} onClick={exit}>
          {user ? 'Sair da conta' : 'Voltar ao login'}
        </button>
      </div>
      <div className="portal-content" ref={content}>
        <div className="portal-inner">
          <div className="portal-meta">Bistek Bela Vista · Prévia</div>
          {tab === 'Agendar' ? (
            <>
              <button className="back" onClick={() => navigate('Agenda')}>
                ← Minha agenda
              </button>
              <BookingForm
                key={service + ':' + (bookingPlan ?? agendaPlan)}
                initial={service}
                member={{
                  plan: bookingPlan ?? agendaPlan,
                  moving,
                  visits: demo.reservations.filter((r) => r.id !== moving?.id),
                  save: (v) => {
                    if (moving && !canMove(+zonedDateTime(moving.day, moving.time), Date.now()))
                      throw new Error('Prazo encerrado')
                    update({
                      ...demo,
                      reservations: moving
                        ? demo.reservations.map((r) => (r.id === moving.id ? v : r))
                        : [...demo.reservations, v],
                    })
                  },
                }}
                finish={() => navigate('Agenda')}
              />
            </>
          ) : (
            <>
              <h2 tabIndex={-1}>
                {tab === 'Agenda'
                  ? 'Minha agenda'
                  : tab === 'Clube'
                    ? 'Clube Barba Grossa'
                    : tab === 'Perfil'
                      ? 'Meu perfil'
                      : tab}
              </h2>
              {tab === 'Perfil' ? (
                <div className="profile-layout">
                  <div className="profile-box">
                    <h3>Dados pessoais</h3>{' '}
                    <form onSubmit={save}>
                      <fieldset disabled={!user}>
                        <label>
                          Nome completo
                          <input
                            name="name"
                            defaultValue={profile.full_name}
                            required
                            maxLength={120}
                          />
                        </label>
                        <label>
                          Telefone
                          <input
                            name="phone"
                            type="tel"
                            defaultValue={profile.phone ?? ''}
                            maxLength={20}
                          />
                        </label>
                        <label>
                          E-mail de acesso
                          <input
                            type="email"
                            value={user?.email ?? 'gabriel@example.com'}
                            readOnly
                          />
                        </label>
                        <label>
                          Data de nascimento
                          <input
                            type="date"
                            name="birth_date"
                            autoComplete="bday"
                            max={formatInZone(new Date(now), 'yyyy-MM-dd')}
                            defaultValue={profile.birth_date ?? ''}
                          />
                        </label>
                        <h3>Endereço</h3>
                        <div className="address-grid">
                          {addressFields.map(([key, label]) => (
                            <label key={key}>
                              {label}
                              <input
                                name={key}
                                defaultValue={profile.address?.[key] ?? ''}
                                maxLength={key === 'state' ? 2 : key === 'cep' ? 9 : 100}
                                pattern={
                                  key === 'cep'
                                    ? '[0-9]{5}-?[0-9]{3}'
                                    : key === 'state'
                                      ? '[A-Za-z]{2}'
                                      : undefined
                                }
                                placeholder={key === 'cep' ? '00000-000' : undefined}
                              />
                            </label>
                          ))}
                        </div>
                        <h3>Notificações</h3>
                        <label className="opt">
                          <input
                            type="checkbox"
                            name="notify_news"
                            defaultChecked={profile.notify_news}
                          />
                          Receber novidades do site por e-mail
                        </label>
                        <label className="opt">
                          <input
                            type="checkbox"
                            name="notify_contact"
                            defaultChecked={profile.notify_contact}
                          />
                          Permitir contato da barbearia por telefone
                        </label>
                        <p className="hint">Nesta prévia, apenas salvamos suas preferências.</p>
                        <button>Salvar alterações</button>
                      </fieldset>
                      <p role="status">{message}</p>
                    </form>
                  </div>
                  {user && <Security user={user} />}
                </div>
              ) : tab === 'Clube' && single ? (
                <>
                  <button className="back" onClick={() => setSingle(false)}>
                    ← Voltar aos planos
                  </button>
                  <h3>Serviços avulsos</h3>
                  <p className="hint">Valor integral por visita. Seu plano continua igual.</p>
                  <div className="quick-services">
                    {services.map((item, i) => (
                      <button key={item.name} onClick={() => navigate('Agendar', i, -1)}>
                        {item.name}
                        <strong>{formatBRL(item.price)} ↗</strong>
                      </button>
                    ))}
                  </div>
                </>
              ) : tab === 'Clube' ? (
                <>
                  <div className="member-pass">
                    <small>
                      {demo.plan === undefined ? 'Assinatura' : 'Simulação neste navegador'}
                    </small>
                    <h3>{planName}</h3>
                    {plan && (
                      <p>
                        Conta · <b>{plan.plans?.name}</b> · {status[plan.status] ?? plan.status}
                        {plan.current_period_end &&
                          ' · Até ' + formatInZone(new Date(plan.current_period_end), 'dd/MM/yyyy')}
                      </p>
                    )}
                    {current >= 0 && (
                      <p>
                        {plans[current][2]} · {formatBRL(plans[current][1])}/mês
                        <br />
                        {plans[current][3]}
                      </p>
                    )}
                    <button
                      onClick={() => {
                        setSingle(true)
                        confirmPlan(undefined)
                        notify('')
                      }}
                    >
                      Serviços avulsos
                    </button>
                    {current >= 0 && (
                      <button className="see-club" onClick={() => confirmPlan(-1)}>
                        Simular saída do clube
                      </button>
                    )}
                  </div>
                  <p className="hint">
                    Compare e simule a troca. A assinatura da conta permanece igual e não há
                    cobrança.
                  </p>
                  {pending !== undefined && pending !== current && (
                    <div className="plan-review">
                      <strong>
                        {pending < 0
                          ? 'Usar valores avulsos'
                          : plans[pending][0] + ' · ' + formatBRL(plans[pending][1]) + '/mês'}
                      </strong>
                      <p>A simulação não ativa descontos na sua conta.</p>
                      <button
                        onClick={() => {
                          if (change({ ...demo, plan: pending, duo: pending === 2 })) {
                            confirmPlan(undefined)
                            notify('Preferência salva neste navegador.')
                            content.current?.scrollTo(0, 0)
                          }
                        }}
                      >
                        Confirmar simulação
                      </button>
                      <button className="back" onClick={() => confirmPlan(undefined)}>
                        Cancelar
                      </button>
                    </div>
                  )}
                  <div className="member-plans">
                    {plans.map(([name, cents, desc, terms], i) => (
                      <div key={name} className={current === i ? 'chosen' : ''}>
                        <h3>{name}</h3>
                        <strong>{formatBRL(cents)}/mês</strong>
                        <p>{desc}</p>
                        <p>{terms}</p>
                        <details>
                          <summary>Inclusos e extras</summary>
                          <ul>
                            {services.map((item, j) => (
                              <li key={item.name}>
                                {item.name} ·{' '}
                                {includesService(i, j) ? (
                                  'Incluso'
                                ) : (
                                  <>
                                    <s>{formatBRL(item.price)}</s>{' '}
                                    <b>{formatBRL(discount(item.price))}</b>
                                  </>
                                )}
                              </li>
                            ))}
                          </ul>
                        </details>
                        <button
                          disabled={current === i}
                          onClick={() => {
                            confirmPlan(i)
                            notify('')
                            requestAnimationFrame(() =>
                              content.current
                                ?.querySelector('.plan-review')
                                ?.scrollIntoView({ block: 'center' }),
                            )
                          }}
                        >
                          {current === i
                            ? 'Plano atual'
                            : current < 0
                              ? 'Simular adesão'
                              : 'Simular troca'}
                        </button>
                      </div>
                    ))}
                  </div>
                  {(pending ?? current) >= 0 && (
                    <div className="extras">
                      <h3>{plans[pending ?? current][0]} · Serviços extras</h3>
                      <p className="hint">
                        {extraPercent}% de desconto na simulação. Valores com profissional sem
                        preferência.
                      </p>
                      {services.map((item, i) =>
                        includesService(pending ?? current, i) ? null : (
                          <div key={item.name}>
                            <b>{item.name}</b>
                            <s>{formatBRL(item.price)}</s>
                            <strong>{formatBRL(discount(item.price))}</strong>
                            {(pending ?? current) === current && (
                              <button onClick={() => navigate('Agendar', i)}>Agendar</button>
                            )}
                          </div>
                        ),
                      )}
                    </div>
                  )}
                  <button className="back" onClick={() => navigate('Agendar')}>
                    Agendar horário →
                  </button>
                </>
              ) : (
                <>
                  {tab === 'Agenda' && (
                    <div className="member-pass">
                      <small>
                        {agendaPlan < 0
                          ? 'Sem plano'
                          : paidPlan >= 0
                            ? 'Plano ativo'
                            : 'Plano simulado'}
                      </small>
                      <h3>{agendaPlan < 0 ? 'Agendamento avulso' : plans[agendaPlan][0]}</h3>
                      <p>
                        {agendaPlan < 0 ? (
                          'Escolha o serviço e pague na barbearia.'
                        ) : (
                          <>
                            {plans[agendaPlan][2]}
                            <br />
                            {plans[agendaPlan][3]}
                          </>
                        )}
                      </p>
                      <button onClick={() => navigate('Agendar')}>Agendar horário ↗</button>
                      <button className="see-club" onClick={() => navigate('Clube')}>
                        {agendaPlan < 0 ? 'Conheça os planos ↗' : 'Meu clube'}
                      </button>
                    </div>
                  )}
                  <h3 className="visit-title">
                    {tab === 'Agenda' ? 'Próximas visitas' : 'Visitas anteriores'}
                  </h3>
                  {!shown.length && (
                    <div className="empty-visits">
                      {tab === 'Agenda'
                        ? 'Nenhuma visita agendada.'
                        : 'Nenhum atendimento anterior.'}
                    </div>
                  )}
                  {shown.map((v) => (
                    <div className="visit" key={v.id}>
                      <div>
                        <small>
                          {v.local ? 'Simulação · ' : ''}
                          {v.status === 'scheduled' && tab === 'Histórico'
                            ? 'Passado'
                            : (status[v.status] ?? v.status)}
                        </small>
                        <h3>
                          {v.appointment_services.map((s) => s.name).join(' + ') || 'Atendimento'}
                        </h3>
                        <p>
                          {formatInZone(new Date(v.starts_at), 'dd/MM/yyyy · HH:mm')}
                          {v.local && ' · ' + staff[v.local.person]}
                        </p>
                      </div>
                      <div>
                        <b>
                          {v.local?.planName ??
                            v.local?.coveredBy ??
                            v.subscriptions?.plans?.name ??
                            'Avulso'}
                        </b>
                        <p>
                          {v.local?.coveredBy && !v.total_cents ? (
                            'Incluso'
                          ) : (
                            <>
                              {v.local?.original && <s>{formatBRL(v.local.original)}</s>}{' '}
                              {formatBRL(v.total_cents)}
                            </>
                          )}
                        </p>
                      </div>
                      {v.local &&
                        tab === 'Agenda' &&
                        (canMove(Date.parse(v.starts_at), now) ? (
                          <button
                            onClick={() =>
                              navigate(
                                'Agendar',
                                v.local!.service,
                                v.local!.planName || v.local!.coveredBy ? undefined : -1,
                                v.local,
                              )
                            }
                          >
                            Remarcar
                          </button>
                        ) : (
                          <p className="hint">Remarcações até 7 dias antes da visita.</p>
                        ))}
                      {v.local &&
                        (tab === 'Agenda' ? (
                          cancel === v.id ? (
                            <div>
                              <button
                                onClick={() => {
                                  if (
                                    change({
                                      ...demo,
                                      reservations: demo.reservations.map((r) =>
                                        r.id === v.id ? { ...r, canceled: true } : r,
                                      ),
                                    })
                                  ) {
                                    setCancel('')
                                    notify('Simulação cancelada. Consulte o histórico.')
                                  }
                                }}
                              >
                                Confirmar cancelamento
                              </button>
                              <button className="back" onClick={() => setCancel('')}>
                                Manter
                              </button>
                            </div>
                          ) : (
                            <button className="back" onClick={() => setCancel(v.id)}>
                              Cancelar
                            </button>
                          )
                        ) : (
                          <button
                            className="back"
                            onClick={() => navigate('Agendar', v.local!.service)}
                          >
                            Agendar de novo
                          </button>
                        ))}
                    </div>
                  ))}
                  {tab === 'Agenda' && (
                    <>
                      {serviceGroups(agendaPlan).map((group) => (
                        <section key={group.title}>
                          <h3 className="visit-title">{group.title}</h3>
                          <div className="quick-services">
                            {group.items.map((i) => {
                              const s = services[i]
                              return (
                                <button key={s.name} onClick={() => navigate('Agendar', i)}>
                                  {s.name}
                                  <strong>
                                    {group.included ? (
                                      formatBRL(0)
                                    ) : agendaPlan < 0 ? (
                                      formatBRL(s.price)
                                    ) : (
                                      <>
                                        <s>{formatBRL(s.price)}</s> {formatBRL(discount(s.price))}
                                      </>
                                    )}{' '}
                                    ↗
                                  </strong>
                                </button>
                              )
                            })}
                          </div>
                        </section>
                      ))}
                    </>
                  )}
                </>
              )}
            </>
          )}
          {tab !== 'Perfil' && (
            <>
              <p role="status">{message}</p>
              <p className="hint">
                Planos e agendamentos simulados neste navegador. Sem reserva real ou cobrança.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
