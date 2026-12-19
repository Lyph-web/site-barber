import 'server-only'

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

import { getSupabaseConfig } from '@/lib/env'

/**
 * Client do Supabase para Server Components, Server Actions e Route Handlers.
 * Com cacheComponents, quem chama precisa estar dentro de <Suspense> (lê cookies).
 */
export async function createClient() {
  const config = getSupabaseConfig()
  if (!config) throw new Error('Supabase não configurado: veja .env.example')

  const cookieStore = await cookies()

  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Chamado de um Server Component: o proxy.ts já renova a sessão, pode ignorar.
        }
      },
    },
  })
}
