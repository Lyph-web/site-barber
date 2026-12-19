# Fase 1: Fundação

- Branch: `fase-1/fundacao`
- Milestone: [Fase 1: Fundação](https://github.com/Lyph-web/site-barber/milestone/1)
- Data: 18/12/2026

## Entregue

| Issue | Entrega                                                                                                                |
| ----- | ---------------------------------------------------------------------------------------------------------------------- |
| #1    | Next.js 16.5 (App Router, cacheComponents, Turbopack), React 19, TypeScript estrito, Tailwind 4                        |
| #2    | ESLint, Prettier (com ordenação de classes Tailwind), `.editorconfig`, scripts `lint`, `typecheck`, `format`, `verify` |
| #3    | Vitest + Testing Library (21 testes) e Playwright (desktop + celular)                                                  |
| #4    | GitHub Actions: formatação, lint, tipos, testes, checagem do banco, build e E2E                                        |
| #5    | `supabase/config.jsonc` (Supabase CLI) e tarefas no VS Code; **subir o banco local depende do Docker**                 |
| #6    | Migration com o schema completo: 19 tabelas, enums, triggers, exclusion constraint contra horário duplicado            |
| #7    | RLS em todas as tabelas, funções de papel, restrição de colunas no perfil                                              |
| #8    | `seed.sql`: 2 unidades, 4 barbeiros, 6 serviços, jornadas e 3 planos (marca fictícia)                                  |
| #9    | Clients Supabase (server, browser, proxy), `src/proxy.ts`, `.env.example`; **tipos gerados dependem do Docker**        |

### Código de domínio já pronto (com testes)

- `src/features/booking/slots.ts`: cálculo de horários livres (turnos, conflitos, antecedência)
- `src/features/payments/`: interface `PaymentProvider` + `SimulatedProvider` (ADR-0003)
- `src/lib/dates`: fuso `America/Sao_Paulo`; `src/lib/utils/money.ts`: reais em centavos; `src/lib/env.ts`: variáveis validadas com Zod

### Ambiente

- VS Code: `.vscode/` com extensões recomendadas, format on save, tarefas (dev, testes, Supabase) e debug do Next.js
- `npm run db:check`: valida migrations, seed e 18 regras de agenda e segurança num Postgres embutido (PGlite), sem Docker, também no CI

## Decisões

- [ADR-0006](../adr/0006-animation-libraries.md): Motion para a interface, GSAP só na narrativa da landing
- Nome **Navalha & Co.** é provisório (dados da demo); a marca final sai da Fase 2

## Pendências

- Instalar o Docker Desktop, rodar `npm run db:start` e `npm run db:types` (fecha #5 e #9)
