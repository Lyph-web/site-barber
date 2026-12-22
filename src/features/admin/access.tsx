'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseConfig, publicEnv } from '@/lib/env'
import { closeSession, openSession, readPanel } from './session'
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
type Factor = { id: string; qr?: string; secret?: string }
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
  const [preview, setPreview] = useState(false)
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
    const old = client.current
    client.current = null
    setPanel(undefined)
    setFactor(undefined)
    setStep('login')
    setBusy(false)
    setReveal(false)
    setPreview(false)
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
    const id = data.totp[0]?.id
    setFactor(id ? { id } : undefined)
    setStep(id ? 'verify' : 'enroll')
  }

  async function refresh() {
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
        const { data, error } = await api.auth.mfa.enroll({
          factorType: 'totp',
          issuer: 'Barba Grossa',
        })
        if (n !== attempt.current) return
        if (error) {
          notice('Não foi possível configurar o autenticador. Tente novamente em instantes.')
          return
        }
        setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
        setStep('verify')
        return
      }
      if (!factor) return leave()
      const { error } = await api.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: String(values.get('code')),
      })
      form.reset()
      if (n !== attempt.current) return
      if (error) {
        notice('Código inválido ou expirado. Confira o aplicativo e tente novamente.')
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
      const { example } = await import('./example')
      setPreview(true)
      setPanel(example)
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
        preview={preview}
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
                  O painel exige verificação em duas etapas. Abra um aplicativo autenticador para
                  configurar sua conta. Depois, use o código do aplicativo em cada acesso.
                </p>
              )}
              {step === 'verify' && factor && (
                <>
                  {factor.qr ? (
                    <>
                      <p>
                        Leia o QR code no aplicativo autenticador. Não compartilhe a imagem ou a
                        chave.
                      </p>
                      <Image
                        className={s.qr}
                        unoptimized
                        src={factor.qr}
                        width={166}
                        height={166}
                        alt="QR code para cadastrar o autenticador"
                      />
                      <details>
                        <summary>Estou usando o mesmo celular</summary>
                        <p>
                          Adicione uma conta no aplicativo com esta chave e selecione o modo baseado
                          em tempo.
                        </p>
                        <code>{factor.secret}</code>
                      </details>
                    </>
                  ) : (
                    <p>Digite o código de seis dígitos do seu aplicativo autenticador.</p>
                  )}
                  <label htmlFor="code">Código do autenticador</label>
                  <input
                    id="code"
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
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
              <button className={s.secondary} disabled={busy} onClick={demo}>
                Ver demonstração
              </button>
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
