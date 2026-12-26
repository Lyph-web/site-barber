'use client'

import { useCallback, useEffect, useRef, useState, useMemo, type FormEvent } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseConfig, publicEnv } from '@/lib/env'
import { closeSession, openSession, readPanel } from './session'
import type { AgendaChange, AgendaData, AgendaResult } from './agenda-model'
import type { DemoData } from './demo-data'
import type { ClientsApi } from './clients-model'
import type { PlansApi } from './plans-model'
import type { DashboardData } from './model'
import s from './access.module.css'

const Dashboard = dynamic(() => import('./dashboard'), {
  loading: () => (
    <p className={s.loading} role="status">
      Abrindo painel…
    </p>
  ),
})
type Step = 'login' | 'reset' | 'enroll' | 'verify'
type Factor = { id: string; qr?: string; secret?: string; pending?: boolean }

function Setup({ secret, qr }: { secret: string; qr?: string }) {
  const [manual, setManual] = useState(
    () => !qr || window.matchMedia('(max-width: 700px), (pointer: coarse)').matches,
  )
  const [visible, show] = useState(false)
  const [feedback, report] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(secret)
      report('Chave copiada. Cole no autenticador e depois limpe a área de transferência.')
    } catch {
      show(true)
      report('Selecione a chave abaixo e copie manualmente.')
    }
  }
  return (
    <>
      <div className={s.methods} role="group" aria-label="Onde está o aplicativo autenticador?">
        <button type="button" aria-pressed={manual} onClick={() => setManual(true)}>
          Neste celular
        </button>
        {qr && (
          <button
            type="button"
            aria-pressed={!manual}
            onClick={() => {
              show(false)
              setManual(false)
            }}
          >
            QR em outra tela
          </button>
        )}
      </div>
      {manual ? (
        <>
          <p>
            1. Copie a chave e abra o <strong>Google Authenticator</strong> ou outro app
            autenticador sem fechar esta aba.
          </p>
          <div className={s.methods}>
            <button type="button" onClick={copy}>
              Copiar chave
            </button>
            <button type="button" aria-expanded={visible} onClick={() => show(!visible)}>
              {visible ? 'Ocultar' : 'Mostrar'} chave
            </button>
          </div>
          <p role="status">{feedback}</p>
          {visible && <code translate="no">{secret}</code>}
          <p>
            2. No app, toque em <strong>+</strong> e escolha inserir uma chave. Use o nome{' '}
            <strong>Barba Grossa</strong>, cole a chave, escolha <strong>Baseado em tempo</strong> e
            salve.
          </p>
        </>
      ) : (
        qr && (
          <>
            <p>
              1. Abra o aplicativo autenticador no celular e toque em <strong>+</strong>. Escolha
              ler um QR code.
            </p>
            <Image
              className={s.qr}
              unoptimized
              src={qr}
              width={208}
              height={208}
              alt="QR code para cadastrar o autenticador"
              onError={() => setManual(true)}
            />
            <p>2. Aponte o leitor do aplicativo para esta tela e salve a conta Barba Grossa.</p>
          </>
        )
      )}
      <p className={s.hint}>
        3. Volte a esta aba e digite os seis números exibidos no app. Não compartilhe a chave, o QR
        ou o código.
      </p>
    </>
  )
}
const titles = {
  login: 'Acesso da equipe',
  reset: 'Redefinir senha',
  enroll: 'Proteja sua conta',
  verify: 'Verificar acesso',
}
const timeout = 15 * 60 * 1000

export default function AdminAccess() {
  const [step, setStep] = useState<Step>('login')
  const [panel, setPanel] = useState<DashboardData>()
  const [preview, setPreview] = useState<DemoData>()
  const [message, notice] = useState('')
  const [busy, setBusy] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [factor, setFactor] = useState<Factor>()
  const client = useRef<SupabaseClient | null>(null)
  const attempt = useRef(0)
  const configured = !!getSupabaseConfig()
  const allowDemo = publicEnv.NEXT_PUBLIC_APP_MODE === 'demo'
  const heading = useRef<HTMLHeadingElement>(null)
  const leave = useCallback((reason = '') => {
    ++attempt.current
    if (['#resumo', '#assinaturas', '#agenda', '#clientes'].includes(window.location.hash))
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      )
    const old = client.current
    client.current = null
    setPanel(undefined)
    setFactor(undefined)
    setStep('login')
    setBusy(false)
    setReveal(false)
    setPreview(undefined)
    notice(reason)
    if (old) void closeSession(old)
  }, [])

  useEffect(() => {
    if (!panel) heading.current?.focus({ preventScroll: true })
  }, [step, panel])

  useEffect(() => {
    if (preview || (!panel && step !== 'verify' && step !== 'enroll')) return
    const expire = () => leave('Sessão encerrada. Entre novamente.')
    let last = Date.now()
    let timer = setTimeout(expire, timeout)
    function activity() {
      if (Date.now() - last >= timeout) return expire()
      last = Date.now()
      clearTimeout(timer)
      timer = setTimeout(expire, timeout)
    }
    function onVisible() {
      if (!document.hidden && Date.now() - last >= timeout) expire()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pagehide', expire)
    window.addEventListener('pointerdown', activity)
    window.addEventListener('keydown', activity)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pagehide', expire)
      window.removeEventListener('pointerdown', activity)
      window.removeEventListener('keydown', activity)
    }
  }, [panel, step, preview, leave])

  const adminRequest = useCallback(
    async (name: string, args: Record<string, unknown>) => {
      const api = client.current
      if (!api) throw Error()
      const { data, error, status } = await api
        .rpc(name, args)
        .abortSignal(AbortSignal.timeout(15000))
      if (client.current !== api) throw Error()
      if (data?.status === 'denied' || status === 401 || status === 403) {
        leave(
          name.startsWith('admin_client')
            ? 'Acesso aos clientes encerrado. Entre novamente.'
            : name.startsWith('admin_plan')
              ? 'Acesso aos planos encerrado. Entre novamente.'
              : 'Acesso à agenda encerrado. Entre novamente.',
        )
        throw Error()
      }
      if (error || !data) throw Error()
      return data
    },
    [leave],
  )
  const loadWeek = useCallback(
    async (monday: string): Promise<AgendaData> => {
      const result = await adminRequest('admin_agenda', { p_start: monday })
      if (result.status !== 'ready') throw Error()
      return result.data
    },
    [adminRequest],
  )
  const change = useCallback(
    async (input: AgendaChange): Promise<AgendaResult> => {
      const result = await adminRequest('admin_agenda_change', { p_change: input })
      return result.status
    },
    [adminRequest],
  )
  const clients = useMemo<ClientsApi>(
    () => ({
      async list(filters) {
        const result = await adminRequest('admin_clients', { p_filter: filters })
        if (result.status !== 'ready') throw Error()
        return result.data
      },
      async detail(id, page) {
        const result = await adminRequest('admin_client', { p_id: id, p_page: page })
        if (result.status !== 'ready') throw Error()
        return result.data
      },
      save(input) {
        return adminRequest('admin_client_save', { p_input: input })
      },
    }),
    [adminRequest],
  )
  const plans = useMemo<PlansApi>(
    () => ({
      async load(status, page) {
        const result = await adminRequest('admin_plans', { p_status: status, p_page: page })
        if (result.status !== 'ready') throw Error()
        return result.data
      },
      save(input) {
        return adminRequest('admin_plan_save', { p_input: input })
      },
    }),
    [adminRequest],
  )
  async function authorize(api: SupabaseClient) {
    const response = await readPanel(api)
    if (client.current !== api) return
    if (response.status === 'ready') {
      setFactor(undefined)
      setPanel(response.data)
      return
    }
    if (response.status === 'denied')
      return leave('Acesso restrito a proprietários e gerentes autorizados.')
    if (panel || step === 'verify') return leave('Sessão inválida. Entre novamente.')
    const { data, error } = await api.auth.mfa.listFactors()
    if (error) throw error
    if (client.current !== api) return
    const confirmed = data.totp[0]
    const pending = data.all.find((f) => f.factor_type === 'totp' && f.status === 'unverified')
    setFactor(
      confirmed ? { id: confirmed.id } : pending ? { id: pending.id, pending: true } : undefined,
    )
    setStep(confirmed || pending ? 'verify' : 'enroll')
  }

  async function refresh() {
    if (preview) return setPanel(preview.example)
    if (!client.current || busy) return
    setBusy(true)
    try {
      await authorize(client.current)
    } catch {
      leave('Não foi possível atualizar o painel. Entre novamente.')
    } finally {
      setBusy(false)
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget
    const values = new FormData(form)
    const n = ++attempt.current
    notice('')
    setBusy(true)
    try {
      if (step === 'login' || step === 'reset') {
        const email = String(values.get('email')).trim()
        if (step === 'reset') {
          // A página de recuperação já existente precisa ler o mesmo verificador PKCE.
          const { createClient } = await import('@/lib/supabase/client')
          const { error } = await createClient().auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + '/?recuperar=1',
          })
          if (error) throw error
          leave('Se houver uma conta para este e-mail, confira a caixa de entrada.')
          return
        }
        const api = await openSession()
        if (n !== attempt.current) return
        const { error } = await api.auth.signInWithPassword({
          email,
          password: String(values.get('password')),
        })
        form.reset()
        setReveal(false)
        if (n !== attempt.current) {
          void closeSession(api)
          return
        }
        if (error) {
          notice('Confira o e-mail e a senha e tente novamente.')
          return
        }
        client.current = api
        await authorize(api)
        return
      }
      const api = client.current
      if (!api) return leave()
      if (step === 'enroll') {
        if (factor?.pending) {
          const { error } = await api.auth.mfa.unenroll({ factorId: factor.id })
          if (n !== attempt.current) return
          if (error && error.code !== 'mfa_factor_not_found')
            return leave('Entre novamente para conferir o estado do autenticador.')
          setFactor(undefined)
        }
        const { data, error } = await api.auth.mfa.enroll({
          factorType: 'totp',
          issuer: 'Barba Grossa',
        })
        if (n !== attempt.current) return
        if (error) {
          notice('Não foi possível configurar o autenticador. Tente novamente em instantes.')
          return
        }
        const qr = data.totp.qr_code?.replace(
          /^(data:image\/svg\+xml;[^,]*,)(<svg[\s\S]*|<\?xml[\s\S]*)$/,
          (_, prefix, svg) => prefix + encodeURIComponent(svg),
        )
        setFactor({ id: data.id, qr, secret: data.totp.secret })
        setStep('verify')
        return
      }
      if (!factor) return leave()
      const { error } = await api.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: String(values.get('code')).replace(/\s/g, ''),
      })
      form.reset()
      if (n !== attempt.current) return
      if (error) {
        if (error.code === 'mfa_factor_not_found')
          return leave('A configuração expirou. Entre novamente para configurar o autenticador.')
        notice(
          error.status === 429
            ? 'Aguarde um pouco antes de tentar novamente.'
            : 'Código inválido ou expirado. Use o próximo código da conta Barba Grossa no app e confira a hora automática do celular.',
        )
        return
      }
      setFactor(undefined)
      await authorize(api)
    } catch {
      if (n === attempt.current)
        leave('Não foi possível confirmar o acesso. Confira sua conexão e tente novamente.')
    } finally {
      if (n === attempt.current) setBusy(false)
    }
  }
  async function demo() {
    setBusy(true)
    try {
      const { createDemo } = await import('./demo-data')
      const demoData = createDemo()
      setPreview(demoData)
      setPanel(demoData.example)
    } catch {
      notice('Não foi possível abrir a demonstração. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  if (panel)
    return (
      <Dashboard
        data={panel}
        clients={preview?.clients ?? clients}
        planApi={preview?.plans ?? plans}
        loadWeek={preview?.agenda.loadWeek ?? loadWeek}
        change={preview?.agenda.change ?? change}
        preview={!!preview}
        onRefresh={refresh}
        onExit={() => leave()}
        busy={busy}
      />
    )
  return (
    <main className={s.background}>
      <div className={s.shell}>
        <div className={s.brand}>
          <Link
            href="/"
            prefetch={false}
            onNavigate={() => leave()}
            aria-label="Barba Grossa, voltar ao site"
          >
            <Image unoptimized src="/marca.png" alt="Barba Grossa" width={234} height={83} />
          </Link>
        </div>
        <div className={s.content}>
          <small>Administração</small>
          <h1 tabIndex={-1} ref={heading}>
            {titles[step]}
          </h1>
          <form key={step} onSubmit={submit} aria-busy={busy}>
            <fieldset disabled={busy || !configured}>
              {(step === 'login' || step === 'reset') && (
                <>
                  {step === 'reset' && (
                    <p>Enviaremos um link para o e-mail cadastrado na sua conta.</p>
                  )}
                  <label htmlFor="email">E-mail</label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="Seu e-mail"
                    required
                    maxLength={254}
                  />
                  {step === 'login' && (
                    <>
                      <label htmlFor="password">Senha</label>
                      <div className={s.pass}>
                        <input
                          id="password"
                          name="password"
                          type={reveal ? 'text' : 'password'}
                          autoComplete="current-password"
                          placeholder="Sua senha"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setReveal(!reveal)}
                          aria-label={reveal ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
                            <circle cx="12" cy="12" r="3" />
                            {reveal && <path d="M3 3l18 18" />}
                          </svg>
                        </button>
                      </div>
                      <button
                        type="button"
                        className={s.forgot}
                        onClick={() => {
                          notice('')
                          setStep('reset')
                          setReveal(false)
                        }}
                      >
                        Esqueci minha senha
                      </button>
                    </>
                  )}
                </>
              )}
              {step === 'enroll' && (
                <p>
                  {factor?.pending && 'Ao continuar, a configuração pendente será substituída. '}
                  Use o Google Authenticator ou outro aplicativo autenticador. No mesmo celular,
                  você pode copiar a chave sem usar a câmera. O aplicativo gera o código de seis
                  dígitos.
                </p>
              )}
              {step === 'verify' && factor && (
                <>
                  {factor.secret ? (
                    <Setup secret={factor.secret} qr={factor.qr} />
                  ) : factor.pending ? (
                    <>
                      <p>
                        Falta confirmar o autenticador. Se já salvou Barba Grossa no aplicativo,
                        digite o código de seis dígitos que ele mostra.
                      </p>
                      <button
                        type="button"
                        className={s.secondary}
                        onClick={() => {
                          notice('')
                          setStep('enroll')
                        }}
                      >
                        Não tenho o código · Configurar de novo
                      </button>
                    </>
                  ) : (
                    <p>
                      Abra a conta Barba Grossa no aplicativo autenticador e digite os seis dígitos
                      exibidos.
                    </p>
                  )}
                  <label htmlFor="code">Código do autenticador</label>
                  <input
                    id="code"
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{3}\s?[0-9]{3}"
                    maxLength={7}
                    placeholder="000 000"
                    required
                  />
                </>
              )}
              <button type="submit" className={s.submit}>
                {busy
                  ? 'Aguarde…'
                  : {
                      login: 'Entrar no painel',
                      reset: 'Enviar link',
                      enroll: 'Configurar autenticador',
                      verify: 'Confirmar código',
                    }[step]}
              </button>
            </fieldset>
          </form>
          <p className={s.notice} role="status">
            {configured ? message : 'O acesso administrativo está indisponível neste ambiente.'}
          </p>
          {step !== 'login' ? (
            <button className={s.secondary} disabled={busy} onClick={() => leave()}>
              Voltar ao login
            </button>
          ) : (
            allowDemo && (
              <>
                <button className={s.secondary} disabled={busy} onClick={demo}>
                  Ver demonstração
                </button>
                <p className={s.demoNote}>
                  A demonstração usa dados fictícios e não valida o acesso da equipe.
                </p>
              </>
            )
          )}
        </div>
      </div>
      <Link className={s.back} href="/" prefetch={false} onNavigate={() => leave()}>
        ← Voltar ao site
      </Link>
    </main>
  )
}
