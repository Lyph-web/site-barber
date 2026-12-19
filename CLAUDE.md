# Site Barber: instruções para o Claude

Sistema de barbearia por assinatura: site público + área do cliente + painel admin. Projeto de portfólio
público, lançado como demo e construído pronto para produção. Leia `docs/architecture.md` e `docs/roadmap.md`
antes de implementar; decisões em `docs/adr/` (registre novas decisões lá).

## Idioma

- Conversa, textos da interface e documentação: português do Brasil
- Código, nomes de variáveis e commits: inglês (Conventional Commits)

## Stack

Next.js 16 (App Router, cacheComponents) + React 19 + TypeScript estrito, Tailwind CSS 4,
Motion para a interface e GSAP só na narrativa da landing (ADR-0006),
React Hook Form + Zod, date-fns-tz, Vitest + Testing Library, Playwright.
Back-end: Supabase (Postgres, Auth, Storage, RLS, pg_cron), migrations em `supabase/migrations`.
Pagamento: sempre via `PaymentProvider`; hoje só `SimulatedProvider`.

## Regras de implementação

- Regra de negócio em `src/features/` e no banco (constraints, funções SQL), nunca em componentes
- Toda tabela nova com RLS e teste de policy; nunca usar a chave `service_role` no navegador
- Fuso `America/Sao_Paulo`; datas salvas em `timestamptz`

## Princípios

- Mobile-first, acessível (WCAG 2.2 AA), animações com `prefers-reduced-motion`
- Identidade visual própria: preto + dourado, nada de cara de template
- Planos e preços visíveis sem login; agendamento com o mínimo de atrito
- Componentes pequenos, Server Components por padrão, `"use client"` só onde há interação

## Ferramentas

Skills, agentes, comandos e regras do ECC estão em `.claude/` (lista em `docs/ecc-stack.md`).

## Repositório público

Nunca commitar segredos (`.env*`), dados pessoais de clientes ou material de análise de terceiros
(`analise-*.md` fica fora do Git).

## Comandos

- `npm run dev`: servidor local em http://localhost:3000
- `npm run verify`: lint + tipos + testes + checagem do banco + build (rode antes de abrir PR)
- `npm run test` / `npm run test:e2e`: Vitest / Playwright
- `npm run db:check`: valida migrations, seed e RLS sem Docker (PGlite)
- `npm run db:start` / `npm run db:reset` / `npm run db:types`: Supabase local (precisa de Docker)

## Next.js 16

Leia `AGENTS.md` e `node_modules/next/dist/docs/` antes de usar uma API do Next. Com
`cacheComponents`, quem lê `cookies()`/Supabase no servidor precisa ficar dentro de `<Suspense>`.
O antigo `middleware.ts` agora é `src/proxy.ts`.

## Fluxo de trabalho (por fase)

- Uma branch por fase: `fase-N/nome` → PR para `main` → merge com squash
- Cada fase tem um milestone e issues no GitHub; o PR fecha as issues (`Closes #N`)
- Ao terminar uma fase, registre o que foi feito em `docs/fases/fase-NN-nome.md` e marque o roadmap
