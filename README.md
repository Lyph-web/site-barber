# Site Barber 💈

Sistema completo de **barbearia por assinatura**: site de vendas interativo, agendamento online, área do assinante e painel administrativo para a barbearia.

> Projeto de portfólio em desenvolvimento, construído para uso real. Não é afiliado a nenhuma plataforma de agendamento existente.

## O que o sistema faz

**Site público**: planos e preços visíveis sem login, serviços, equipe, galeria, depoimentos, localização, WhatsApp e FAQ, com animações e SEO local.

**Área do cliente**

- Agendamento em etapas: unidade → barbeiro (ou "sem preferência") → serviços → data e horário → resumo
- Remarcar, cancelar e avaliar atendimentos
- Assinar plano mensal, acompanhar o uso do plano ("4 cortes/mês") e o status do pagamento

**Painel admin**

- Agenda do dia por barbeiro, encaixes, faltas
- Cadastro de serviços, planos, barbeiros, unidades, horários e bloqueios
- Clientes, assinantes e indicadores

## Stack

| Camada      | Tecnologia                                                                       |
| ----------- | -------------------------------------------------------------------------------- |
| Framework   | Next.js (App Router) + React + TypeScript                                        |
| UI          | Tailwind CSS + design tokens + Motion                                            |
| Formulários | React Hook Form + Zod                                                            |
| Back-end    | Supabase: Postgres, Auth (e-mail + Google), Storage, Row Level Security, pg_cron |
| Pagamento   | Interface `PaymentProvider`, simulada na demo, com gateway real depois           |
| Testes      | Vitest, Testing Library, Playwright, testes de RLS                               |
| Deploy      | Vercel + Supabase Cloud                                                          |

## Documentação

- [Arquitetura](docs/architecture.md): modelo de dados, regras de negócio, papéis e ambientes
- [Decisões (ADRs)](docs/adr/README.md)
- [Roadmap](docs/roadmap.md) e [registro por fase](docs/fases/README.md)

## Status

- [x] Fase 0: análise, repositório, arquitetura
- [x] Fase 1: fundação (Next.js, Supabase, CI), em revisão no PR
- [ ] Fases 2 a 9: design system → site → auth → agendamento → planos → admin → qualidade → deploy da demo

## Desenvolvimento com IA

Este repositório usa **Claude Code** com uma seleção de skills, agentes, comandos e regras do
[ECC (everything-claude-code)](https://github.com/Lyph-web/ECC), em `.claude/`.
Detalhes em [docs/ecc-stack.md](docs/ecc-stack.md).

## Licença

Código do projeto: MIT. Conteúdo em `.claude/` vem do ECC (MIT, © Affaan Mustafa), veja `.claude/ECC-LICENSE`.

## Rodando localmente

Requisitos: Node.js 24+ (e Docker Desktop para o banco local).

```bash
npm install
cp .env.example .env.local
npm run dev          # http://localhost:3000
npm run verify       # lint, tipos, testes, banco e build
npm run db:start     # Supabase local (Docker)
npm run db:reset     # aplica migrations + seed
```

O projeto abre pronto no VS Code (`site-barber.code-workspace`), com extensões recomendadas, tarefas e debug.
