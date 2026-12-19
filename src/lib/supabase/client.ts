import { createBrowserClient } from '@supabase/ssr'

import { getSupabaseConfig } from '@/lib/env'

/** Client do Supabase para Client Components (usa só a chave pública). */
export function createClient() {
  const config = getSupabaseConfig()
  if (!config) throw new Error('Supabase não configurado: veja .env.example')
  return createBrowserClient(config.url, config.key)
}
