import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseConfig } from '@/lib/env'
import type { Access } from './model'

// Isola a equipe da sessão de cliente. Nada persiste após recarregar a aba.
export async function openSession() {
  const config = getSupabaseConfig()
  if (!config) throw new Error('Serviço indisponível')
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(config.url, config.key, {
    auth: {
      storageKey: 'bg-admin',
      persistSession: false,
      detectSessionInUrl: false,
      autoRefreshToken: false,
    },
  })
}

export async function readPanel(client: SupabaseClient): Promise<Access> {
  const { data, error } = await client
    .rpc('admin_dashboard')
    .abortSignal(AbortSignal.timeout(15000))
  if (error || !data) throw new Error('Painel indisponível')
  if (data.status === 'mfa') return { status: 'mfa' }
  if (data.status === 'ready' && ['owner', 'manager'].includes(data.data?.role)) return data
  return { status: 'denied' }
}

export async function closeSession(client: SupabaseClient) {
  // Mesmo que a revogação remota falhe, a referência local já foi descartada.
  try {
    await client.auth.signOut({ scope: 'local' })
  } catch {
    /* sem gravar dados de sessão */
  }
}
