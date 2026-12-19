import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

import { getSupabaseConfig } from '@/lib/env'

/** Renova o token de sessão a cada requisição e devolve a resposta com os cookies atualizados. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  const config = getSupabaseConfig()
  if (!config) return response // sem Supabase configurado (ex.: CI), segue sem sessão

  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        )
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })

  // Valida o JWT; não remova: é o que mantém a sessão viva entre páginas.
  await supabase.auth.getClaims()

  return response
}
