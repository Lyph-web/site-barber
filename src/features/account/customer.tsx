'use client'

import { useState, useEffect, useRef, type FormEvent } from 'react'
import Image from 'next/image'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { getSupabaseConfig } from '@/lib/env'
import { formatInZone } from '@/lib/dates'
import { formatBRL } from '@/lib/utils/money'
import './customer.css'

const titles = {
  login: 'Entrar',
  signup: 'Criar conta',
  forgot: 'Recuperar senha',
  reset: 'Nova senha',
  panel: 'Minha área',
  preview: 'Prévia da área',
}
type View = keyof typeof titles
type Props = {
  open: boolean
  onClose: () => void
  onBook: () => void
  onSession: (signed: boolean) => void
}
const enabled = !!getSupabaseConfig()

export function Customer({ open, onClose, onBook, onSession }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [view, setView] = useState<View>('login')
  const [user, setUser] = useState<User | null>(null)
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  function show(next: View) {
    setFeedback('')
    setView(next)
    onClose()
    if (!dialog.current?.open) dialog.current?.showModal()
    requestAnimationFrame(() => {
      dialog.current?.scrollTo(0, 0)
      dialog.current?.querySelector('h2')?.focus()
    })
  }
  useEffect(() => {
    if (!enabled) return
    const api = createClient()
    let current = 0
    const {
      data: { subscription },
    } = api.auth.onAuthStateChange((event, session) => {
      const version = ++current
      if (!session) {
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
        setUser(data.user)
        onSession(!!data.user)
        if (!data.user) {
          dialog.current?.close()
          return
        }
        if (
          event === 'PASSWORD_RECOVERY' ||
          (event === 'SIGNED_IN' && location.search.includes('recuperar=1'))
        ) {
          history.replaceState(null, '', location.pathname)
          setView('reset')
          dialog.current?.showModal()
        } else if (
          event === 'SIGNED_IN' &&
          !dialog.current?.open &&
          location.search.includes('confirmado')
        ) {
          history.replaceState(null, '', location.pathname)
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
  return (
    <>
      <div id="account-options" hidden={!open}>
        <strong>Área do cliente</strong>
        {user ? (
          <button className="btn" onClick={() => show('panel')}>
            Minha área
          </button>
        ) : (
          <>
            <button className="btn" onClick={() => show('login')}>
              Entrar
            </button>
            <button className="btn secondary" onClick={() => show('signup')}>
              Criar conta
            </button>
          </>
        )}
      </div>
      <dialog
        className="customer"
        ref={dialog}
        aria-labelledby="customer-title"
        onClose={() => {
          setFeedback('')
          setView('login')
          dialog.current?.querySelector('form')?.reset()
        }}
      >
        <div className="bar">
          <Image
            unoptimized
            width={276}
            height={98}
            className="logo"
            alt="Barba Grossa"
            src="/marca.png"
          />
          <button className="exit" aria-label="Fechar" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </div>
        <div className="customer-body">
          <small>Área do cliente</small>
          <h2 tabIndex={-1} id="customer-title">
            {titles[view]}
          </h2>
          {panel ? (
            <>
              {view === 'preview' || user ? (
                <Dashboard
                  key={user?.id ?? 'sample'}
                  user={view === 'preview' ? null : user}
                  book={() => {
                    dialog.current?.close()
                    onBook()
                  }}
                  close={() => dialog.current?.close()}
                />
              ) : (
                <p>Entre para acessar seus dados.</p>
              )}
              {user ? (
                <button className="back" disabled={busy} onClick={logout}>
                  Sair da conta
                </button>
              ) : (
                <button className="back" onClick={() => show('login')}>
                  Voltar ao login
                </button>
              )}
            </>
          ) : (
            <>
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
                  Conta exclusiva desta prévia independente. Use uma senha nova e não reutilize a da
                  barbearia.
                </p>
              )}
              <form key={view} method="post" onSubmit={submit}>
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
                        type="email"
                        required
                        autoComplete="email"
                        maxLength={254}
                      />
                    </label>
                  )}
                  {view !== 'forgot' && (
                    <label>
                      Senha
                      <input
                        name="password"
                        required
                        type="password"
                        minLength={view === 'login' ? 1 : 8}
                        autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                        placeholder={view === 'login' ? '' : 'Pelo menos 8 caracteres'}
                      />
                    </label>
                  )}
                  {(signup || view === 'reset') && (
                    <label>
                      Confirmar senha
                      <input name="repeat" required type="password" autoComplete="new-password" />
                    </label>
                  )}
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
                {view === 'login' && (
                  <button disabled={busy} className="back" onClick={() => show('forgot')}>
                    Esqueci minha senha
                  </button>
                )}
                <button
                  disabled={busy}
                  className="back"
                  onClick={() => show(view === 'login' ? 'signup' : 'login')}
                >
                  {view === 'login' ? 'Criar conta' : 'Voltar para entrar'}
                </button>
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
  appointment_services: { name: string }[]
}
type Subscription = {
  status: string
  current_period_end: string | null
  plans: { name: string } | null
}
type Profile = { full_name: string; phone: string | null }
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
  book,
  close,
}: {
  user: User | null
  book: () => void
  close: () => void
}) {
  const [tab, select] = useState('Agenda')
  const [now] = useState(() => Date.now())
  const [profile, setProfile] = useState<Profile | null>(
    user ? null : { full_name: 'Gabriel Souza', phone: null },
  )
  const [visits, setVisits] = useState<Appointment[]>([])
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
        db.from('profiles').select('full_name,phone').eq('id', user!.id).single(),
        db
          .from('appointments')
          .select('id,starts_at,status,total_cents,appointment_services(name)')
          .eq('client_id', user!.id)
          .order('starts_at', { ascending: false }),
        db
          .from('subscriptions')
          .select('status,current_period_end,plans(name)')
          .eq('client_id', user!.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      if (!active) return
      if (p.error || a.error || s.error) throw new Error()
      setProfile(p.data)
      setVisits(a.data)
      setPlan(s.data as unknown as Subscription | null)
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
  const list = visits
    .filter((v) => v.status === 'scheduled' && Date.parse(v.starts_at) > now)
    .reverse()
  const shown = tab === 'Agenda' ? list : visits.filter((v) => !list.includes(v))
  return (
    <>
      <p>
        {user
          ? 'Olá, ' + (profile.full_name.split(' ')[0] || 'cliente')
          : 'Exemplo fictício • Gabriel Souza'}
      </p>
      <div className="sections">
        {['Agenda', 'Histórico', 'Clube', 'Perfil'].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => {
              select(name)
              notify('')
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === 'Perfil' ? (
        <form onSubmit={save}>
          <fieldset disabled={!user}>
            <label>
              Nome completo
              <input name="name" defaultValue={profile.full_name} required maxLength={120} />
            </label>
            <label>
              Telefone
              <input name="phone" type="tel" defaultValue={profile.phone ?? ''} maxLength={20} />
            </label>
            <p>{user?.email ?? 'gabriel@example.com'}</p>
            <button>Salvar alterações</button>
          </fieldset>
          <p role="status">{message}</p>
        </form>
      ) : tab === 'Clube' ? (
        <>
          <div className="ticket">
            <small>Assinatura</small>
            <h3>{user ? (plan?.plans?.name ?? 'Sem plano') : 'Clube Light'}</h3>
            {plan && (
              <p>
                {status[plan.status]}{' '}
                {plan.current_period_end &&
                  ' · Fim do período em ' +
                    formatInZone(new Date(plan.current_period_end), 'dd/MM/yyyy')}
              </p>
            )}
          </div>
          <a href="#clube" className="btn" onClick={close}>
            Ver planos
          </a>
        </>
      ) : (
        <>
          {!user ? (
            <div className="ticket">
              <small>{tab === 'Agenda' ? 'Próxima visita' : 'Concluído'}</small>
              <h3>{tab === 'Agenda' ? 'Corte degradê' : 'Barba completa'}</h3>
              {tab === 'Agenda' ? 'Sábado · 10:30' : 'Sexta-feira · 14:00'}
            </div>
          ) : shown.length ? (
            shown.map((v) => (
              <div className="ticket" key={v.id}>
                <small>{status[v.status]}</small>
                <h3>{v.appointment_services.map((s) => s.name).join(' + ') || 'Atendimento'}</h3>
                {formatInZone(new Date(v.starts_at), 'dd/MM/yyyy · HH:mm')} ·{' '}
                {formatBRL(v.total_cents)}
              </div>
            ))
          ) : (
            <p>{tab === 'Agenda' ? 'Nenhuma visita agendada.' : 'Nenhum atendimento anterior.'}</p>
          )}
          <p className="hint">Simulações do site não geram reservas na sua conta.</p>
          <button onClick={book}>Simular agendamento</button>
        </>
      )}
    </>
  )
}
