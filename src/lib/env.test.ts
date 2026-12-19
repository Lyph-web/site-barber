import { describe, expect, it } from 'vitest'

import { parsePublicEnv } from './env'

describe('parsePublicEnv', () => {
  it('usa o modo demo por padrão', () => {
    expect(parsePublicEnv({}).NEXT_PUBLIC_APP_MODE).toBe('demo')
  })

  it('trata string vazia como ausente', () => {
    expect(
      parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: '' }).NEXT_PUBLIC_SUPABASE_URL,
    ).toBeUndefined()
  })

  it('rejeita URL inválida do Supabase', () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: 'não-é-url' })).toThrow()
  })

  it('rejeita modo desconhecido', () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_APP_MODE: 'staging' })).toThrow()
  })
})
