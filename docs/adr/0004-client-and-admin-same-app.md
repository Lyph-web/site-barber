# 0004. Site, área do cliente e painel admin no mesmo app

- Status: Aceita · Data: 2026-12-18

## Contexto

Três frentes compartilham banco, tipos, regras de agenda e design system.

## Decisão

Um único app Next.js com route groups: `(site)`, `(auth)`, `(cliente)/app`, `(admin)/admin`. Proteção por papel no `proxy.ts`, nas Server Actions e no banco (RLS).

## Alternativas

- Monorepo com apps separados (Turborepo): isolamento maior, complexidade desnecessária para o tamanho atual.

## Consequências

- Um deploy, um conjunto de tipos, reaproveitamento total de componentes.
- Se o admin crescer muito, pode ser extraído para outro app no futuro.
