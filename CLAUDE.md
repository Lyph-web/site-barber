# Site Barber: instruções para o Claude

Sistema de barbearia por assinatura: site público + área do cliente + painel admin. Projeto de portfólio
público, lançado como demo e construído pronto para produção. Leia `docs/architecture.md` e `docs/roadmap.md`
antes de implementar; decisões em `docs/adr/` (registre novas decisões lá).

## Idioma
- Conversa, textos da interface e documentação: português do Brasil
- Código, nomes de variáveis e commits: inglês (Conventional Commits)

## Stack
Next.js (App Router) + React + TypeScript estrito, Tailwind CSS, Motion (Framer Motion),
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
