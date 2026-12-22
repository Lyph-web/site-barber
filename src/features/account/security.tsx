'use client'
import Image from 'next/image'
import { useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'

export async function requiredFactor(user: User) {
  const factor = user.factors?.find((f) => f.status === 'verified' && f.factor_type === 'totp')
  if (!factor) return null
  const { data, error } = await createClient().auth.mfa.getAuthenticatorAssuranceLevel()
  if (error || data.currentLevel !== 'aal2') return factor.id
  return null
}

export function VerifyCode({
  id,
  done,
  cancel,
  remove = false,
}: {
  id: string
  done: () => void
  cancel: () => void
  remove?: boolean
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const code = String(new FormData(e.currentTarget).get('code'))
    setBusy(true)
    setError('')
    try {
      const auth = createClient().auth
      const result = await auth.mfa.challengeAndVerify({ factorId: id, code })
      if (result.error) throw result.error
      if (remove) {
        const res = await auth.mfa.unenroll({ factorId: id })
        if (res.error) throw res.error
        await auth.refreshSession()
      }
      done()
    } catch {
      setError('Não foi possível validar. Confira o código atual e tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>
          Código do aplicativo autenticador
          <input
            name="code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            required
            maxLength={6}
          />
        </label>
        <button>{remove ? 'Confirmar desativação' : 'Verificar código'}</button>
        <button type="button" className="back" onClick={cancel}>
          Cancelar
        </button>
      </fieldset>
      <p role="status">{error}</p>
    </form>
  )
}

export function Security({ user }: { user: User }) {
  const [factor, setFactor] = useState(
    () => user.factors?.find((f) => f.factor_type === 'totp' && f.status === 'verified')?.id,
  )
  const [setup, setSetup] = useState<{ id: string; qr: string }>()
  const [remove, setRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, notify] = useState('')
  async function password(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget,
      data = new FormData(form)
    if (data.get('new') !== data.get('repeat')) return notify('As senhas precisam ser iguais.')
    setBusy(true)
    try {
      const { error } = await createClient().auth.updateUser({
        current_password: String(data.get('current')),
        password: String(data.get('new')),
      })
      if (error) throw error
      form.reset()
      notify('Senha atualizada.')
    } catch {
      notify(
        'Confira a senha atual e escolha uma senha nova. Se necessário, use Esqueci minha senha ao entrar.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function email(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const address = String(new FormData(form).get('email')).trim()
    if (address === user.email) return notify('Informe um endereço diferente.')
    setBusy(true)
    try {
      const { error } = await createClient().auth.updateUser(
        { email: address },
        { emailRedirectTo: location.origin + '/?confirmado=1' },
      )
      if (error) throw error
      form.reset()
      notify('Confira o e-mail atual e o novo para confirmar a alteração.')
    } catch {
      notify('Não foi possível solicitar a troca. Tente novamente mais tarde.')
    } finally {
      setBusy(false)
    }
  }
  async function enroll() {
    setBusy(true)
    notify('')
    try {
      const auth = createClient().auth
      const list = await auth.mfa.listFactors()
      if (list.error) throw list.error
      for (const f of list.data.all) {
        if (f.friendly_name === 'Barba Grossa • Prévia' && f.status === 'unverified')
          await auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error } = await auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Barba Grossa • Prévia',
        issuer: 'Barba Grossa',
      })
      if (error) throw error
      setSetup({ id: data.id, qr: data.totp.qr_code })
    } catch {
      notify('Não foi possível iniciar a configuração. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="security">
      <h3>Segurança da conta</h3>
      <details>
        <summary>Alterar senha</summary>
        <form onSubmit={password}>
          <fieldset disabled={busy}>
            <label>
              Senha atual
              <input type="password" name="current" autoComplete="current-password" required />
            </label>
            <label>
              Nova senha
              <input
                type="password"
                name="new"
                minLength={8}
                required
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirmar nova senha
              <input
                type="password"
                name="repeat"
                minLength={8}
                required
                autoComplete="new-password"
              />
            </label>
            <button>Atualizar senha</button>
          </fieldset>
        </form>
      </details>
      <details>
        <summary>Alterar e-mail</summary>
        <form onSubmit={email}>
          <fieldset disabled={busy}>
            <label>
              Novo e-mail
              <input type="email" required name="email" autoComplete="email" maxLength={254} />
            </label>
            <button>Solicitar confirmação</button>
          </fieldset>
        </form>
      </details>
      <p role="status">{msg}</p>
      <h4>Autenticação de dois fatores · {factor ? 'Ativa' : 'Inativa'}</h4>
      <p className="hint">
        Use um aplicativo autenticador para gerar códigos de 6 dígitos. Guarde o acesso ao
        aplicativo para não perder o acesso à conta.
      </p>
      {setup ? (
        <>
          <p>Leia o QR no aplicativo e confirme o código. Não compartilhe esta imagem.</p>
          <Image
            unoptimized
            src={setup.qr}
            alt="QR para configurar seu autenticador"
            width="192"
            height="192"
          />
          <VerifyCode
            id={setup.id}
            done={() => {
              setFactor(setup.id)
              setSetup(undefined)
              notify('Segundo fator ativado.')
            }}
            cancel={() => {
              void createClient().auth.mfa.unenroll({ factorId: setup.id })
              setSetup(undefined)
            }}
          />
        </>
      ) : factor ? (
        remove ? (
          <VerifyCode
            id={factor}
            remove
            done={() => {
              setFactor(undefined)
              setRemove(false)
              notify('Segundo fator desativado.')
            }}
            cancel={() => setRemove(false)}
          />
        ) : (
          <button onClick={() => setRemove(true)}>Desativar segundo fator</button>
        )
      ) : (
        <button disabled={busy} onClick={enroll}>
          Configurar autenticador
        </button>
      )}
    </div>
  )
}
