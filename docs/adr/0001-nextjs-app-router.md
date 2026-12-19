# 0001. Next.js App Router + TypeScript

- Status: Aceita · Data: 2026-12-18

## Contexto

O produto de referência usa Next.js antigo (Pages Router), renderiza tudo no cliente e tem SEO fraco. O novo site precisa de SEO local forte, páginas rápidas e interatividade.

## Decisão

Next.js (versão estável atual, App Router) com TypeScript estrito, Server Components por padrão e Server Actions para mutações. Turbopack no desenvolvimento.

## Alternativas

- **Vite + React SPA**: simples, mas sem SSR/SSG nativo; pior para SEO.
- **Astro**: ótimo para a landing, fraco para as áreas logadas interativas.
- **Remix/React Router**: viável, ecossistema e hospedagem menos alinhados com Vercel/Supabase.

## Consequências

- Landing estática/ISR com ótimo SEO; áreas logadas renderizadas no servidor com dados do Supabase.
- Exige disciplina na fronteira server/client (`"use client"` só onde há interação).
