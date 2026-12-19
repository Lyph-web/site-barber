# Site Barber 💈

Redesign conceitual de um site de **barbearia por assinatura**: landing page interativa, agendamento online e área do assinante, com foco em experiência, animações e SEO local.

> Projeto de portfólio, em desenvolvimento. Não é afiliado a nenhuma plataforma de agendamento existente.

## Objetivo

Transformar um fluxo de agendamento genérico (template white-label) em uma experiência própria da marca:

- **Landing page de vendas**: hero com mídia, planos e preços visíveis sem login, serviços, equipe, galeria, depoimentos, localização, WhatsApp e FAQ
- **Agendamento em etapas**: unidade → profissional (ou "sem preferência") → serviços → data e horário → resumo
- **Área do assinante**: plano ativo, próximos horários, histórico, perfil e benefícios
- **Interatividade**: animações com propósito, micro-interações, transições de página, mobile-first
- **SEO local e PWA**: metadados, dados estruturados (`LocalBusiness`), instalável no celular

## Stack planejada

| Camada | Tecnologia |
|---|---|
| Framework | Next.js (App Router) + React + TypeScript |
| Estilo | Tailwind CSS + design tokens próprios |
| Animação | Motion (Framer Motion) |
| Formulários | React Hook Form + Zod |
| Testes | Vitest + React Testing Library + Playwright |
| Back-end (fase 2) | PostgreSQL + Prisma, API REST |
| Deploy | Vercel |

## Roadmap

- [x] Análise do produto de referência (fluxos, telas, regras de negócio)
- [x] Setup do ambiente de desenvolvimento com IA (Claude Code + ECC)
- [ ] Identidade visual e design system
- [ ] Landing page
- [ ] Fluxo de agendamento (front com dados mockados)
- [ ] Área do assinante
- [ ] Back-end, autenticação e banco de dados
- [ ] SEO, PWA, acessibilidade e performance
- [ ] Deploy

## Desenvolvimento com IA

Este repositório usa **Claude Code** com uma seleção de skills, agentes, comandos e regras do
[ECC (everything-claude-code)](https://github.com/Lyph-web/ECC), em `.claude/`.
Detalhes em [docs/ecc-stack.md](docs/ecc-stack.md).

## Licença

Código do projeto: MIT. Conteúdo em `.claude/` vem do ECC (MIT, © Affaan Mustafa), veja `.claude/ECC-LICENSE`.
