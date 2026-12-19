import Link from 'next/link'

const steps = [
  'Escolha a unidade',
  'Escolha o barbeiro',
  'Escolha os serviços',
  'Escolha o horário',
]

/** Página provisória da Fase 1. A landing completa é construída na Fase 3. */
export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-10 px-6 py-20">
      <p className="text-gold text-sm font-semibold tracking-[0.3em] uppercase">
        Barbearia por assinatura
      </p>
      <h1 className="font-display max-w-3xl text-5xl leading-tight font-bold text-balance md:text-7xl">
        Seu corte sempre em dia, sem fila e sem complicação.
      </h1>
      <p className="text-muted max-w-xl text-lg text-pretty">
        Agende online em poucos toques e assine um plano mensal com cortes inclusos.
      </p>
      <div className="flex flex-wrap gap-4">
        <Link
          href="#planos"
          className="bg-gold text-ink hover:bg-gold-soft focus-visible:outline-gold rounded-full px-7 py-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Ver planos
        </Link>
        <Link
          href="#agendar"
          className="hover:border-gold focus-visible:outline-gold rounded-full border border-white/20 px-7 py-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Agendar horário
        </Link>
      </div>
      <ol className="text-muted grid gap-3 border-t border-white/10 pt-8 text-sm sm:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step} className="flex items-center gap-3">
            <span className="border-gold/40 text-gold flex size-7 items-center justify-center rounded-full border text-xs">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </main>
  )
}
