# 0002. Supabase como back-end

- Status: Aceita · Data: 2026-12-18

## Contexto

O app precisa de banco relacional (agenda, planos, pagamentos), login com e-mail e Google, upload de fotos e controle de acesso por papel, entregue por uma pessoa, com custo zero na demo.

## Decisão

Supabase: Postgres + Auth + Storage + Row Level Security + `pg_cron`. Migrations SQL versionadas em `supabase/migrations`, tipos gerados para TypeScript, desenvolvimento local com Supabase CLI.

## Alternativas

- **Next.js + Prisma + Postgres + Auth.js**: mais controle e mais código de servidor; mais trabalho para auth, storage e segurança.
- **Firebase**: banco NoSQL não encaixa bem em agenda com conflitos de horário e relatórios.

## Consequências

- Regras críticas (sem horário duplicado, acesso por papel) garantidas no banco: exclusion constraint e RLS.
- RLS precisa de testes automatizados; erros de policy viram vazamento de dados.
- Dependência de um fornecedor, mitigada por ser Postgres padrão (migrável).
