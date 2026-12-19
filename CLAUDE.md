# Site Barber: instruções para o Claude

Site de barbearia por assinatura (landing + agendamento + área do assinante). Projeto de portfólio público.

## Idioma
- Conversa, textos da interface e documentação: português do Brasil
- Código, nomes de variáveis e commits: inglês (Conventional Commits)

## Stack
Next.js (App Router) + React + TypeScript estrito, Tailwind CSS, Motion (Framer Motion),
React Hook Form + Zod, Vitest + Testing Library, Playwright. Back-end na fase 2: PostgreSQL + Prisma.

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
