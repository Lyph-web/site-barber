const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Valores monetários são guardados em centavos (inteiros) para evitar erros de arredondamento. */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100)
}
