import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ClientDetail, ClientInput, ClientsApi } from './clients-model'
import s from './clients.module.css'

type Props = {
  client: ClientDetail | null
  preview: boolean
  save: ClientsApi['save']
  onClose: () => void
  onSaved: (id: string) => void
}

const messages = {
  invalid: 'Confira o nome, o telefone com DDD e o e-mail.',
  duplicate: 'Este e-mail já está cadastrado. Busque o cliente na lista.',
  stale: 'A ficha foi atualizada. Feche a janela e atualize a lista antes de editar.',
  error: 'Não foi possível confirmar a alteração. Atualize a lista e tente novamente.',
}

export default function ClientEditor({ client, preview, save, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lead = !client || client.status === 'lead'
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const value = (key: string) => String(data.get(key) ?? '').trim()
    const phone = value('phone').replace(/\D/g, '')
    const input: ClientInput = { name: value('name'), phone }
    if (input.name.length < 2) return setError('Informe o nome completo.')
    if (value('phone') && !/^\d{10,11}$/.test(phone))
      return setError('Informe o telefone com DDD e 10 ou 11 dígitos.')
    if (lead) input.email = value('email')
    if (client) {
      input.id = client.id
      input.updatedAt = client.updatedAt
    }
    setBusy(true)
    setError('')
    try {
      const result = await save(input)
      if (result.status === 'ok') onSaved(result.id)
      else setError(messages[result.status])
    } catch {
      setError(messages.error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      className={s.editor}
      ref={dialog}
      aria-labelledby="client-editor-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
    >
      <form autoComplete="off" onSubmit={submit}>
        <small>{lead ? 'Pré-cadastro' : 'Dados de contato'}</small>
        <h2 id="client-editor-title">{client ? 'Editar cliente' : 'Novo cliente'}</h2>
        {preview && <p className={s.demoNote}>Demonstração. Use apenas dados fictícios.</p>}
        {lead && (
          <p>
            Para ativar a conta, o cliente precisa criar o próprio acesso no site com o mesmo
            e-mail.
          </p>
        )}
        <label>
          Nome completo
          <input name="name" required minLength={2} maxLength={120} defaultValue={client?.name} />
        </label>
        <label>
          Telefone
          <input
            type="tel"
            name="phone"
            maxLength={20}
            placeholder="DDD e número"
            defaultValue={client?.phone ?? ''}
          />
        </label>
        {lead ? (
          <label>
            E-mail
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              defaultValue={client?.email ?? ''}
            />
          </label>
        ) : (
          <p>O e-mail de acesso só pode ser alterado pelo titular.</p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className={s.controls}>
          <button className={s.square} type="button" disabled={busy} onClick={onClose}>
            Cancelar
          </button>
          <button disabled={busy}>
            {busy ? 'Salvando…' : client ? 'Salvar alterações' : 'Salvar cliente'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
