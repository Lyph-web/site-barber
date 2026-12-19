# Arquitetura: Site Barber

Status: proposta aprovada em 18/12/2026 · Decisões detalhadas em [docs/adr/](adr/)

## 1. Visão geral

Um sistema completo de **barbearia por assinatura**, com três frentes no mesmo app:

| Frente              | Quem usa                | O que faz                                                                                                                        |
| ------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Site público**    | Visitante               | Landing de vendas: planos e preços sem login, serviços, equipe, galeria, depoimentos, localização, FAQ, CTA para agendar/assinar |
| **Área do cliente** | Cliente                 | Agendar, remarcar e cancelar; ver plano, histórico, perfil; assinar plano                                                        |
| **Painel admin**    | Dono, gerente, barbeiro | Agenda do dia por barbeiro, clientes, serviços, planos, unidades, horários, bloqueios, relatórios                                |

**Lançamento:** primeiro como **demo de portfólio** (dados fictícios, pagamento simulado), construído desde o início para **uso real** (ADR-0005).

## 2. Stack

| Camada         | Escolha                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------- |
| Framework      | Next.js (App Router, Server Components, Server Actions) + React + TypeScript estrito          |
| UI             | Tailwind CSS + design tokens + componentes próprios (base shadcn/ui)                          |
| Animação       | Motion (`motion/react`), sempre respeitando `prefers-reduced-motion`                          |
| Formulários    | React Hook Form + Zod (o mesmo schema valida no cliente e no servidor)                        |
| Datas          | date-fns + date-fns-tz (`America/Sao_Paulo`)                                                  |
| Back-end       | **Supabase**: Postgres, Auth (e-mail + Google), Storage (fotos), RLS, cron (`pg_cron`)        |
| Tipos do banco | `supabase gen types` → `src/lib/supabase/types.ts`                                            |
| Pagamento      | Interface `PaymentProvider`; implementação **simulada** agora, gateway real depois (ADR-0003) |
| E-mail         | Resend (fase de notificações)                                                                 |
| Testes         | Vitest + Testing Library (unidade), Playwright (E2E), testes SQL das policies RLS             |
| Qualidade      | ESLint, Prettier, TypeScript `--noEmit`, GitHub Actions                                       |
| Deploy         | Vercel (app) + Supabase Cloud (banco)                                                         |

## 3. Estrutura de pastas (planejada)

```
src/
  app/
    (site)/                 # landing pública: /, /planos, /servicos, /equipe, /contato
    (auth)/                 # /entrar, /cadastro, /recuperar-senha
    (cliente)/app/          # área do cliente: /app, /app/agendar, /app/agendamentos, /app/plano, /app/perfil
    (admin)/admin/          # painel: /admin, /admin/agenda, /admin/clientes, /admin/servicos, /admin/planos ...
    api/                    # webhooks (pagamento) e rotas de cron
  components/
    ui/                     # botões, inputs, cards, dialog (design system)
    site/ cliente/ admin/   # componentes por frente
  features/                 # regras de negócio por domínio
    booking/                # disponibilidade, criação, cancelamento
    subscriptions/          # planos, uso, status
    payments/               # PaymentProvider + implementações
  lib/
    supabase/               # clients (server, browser, admin), types
    validation/             # schemas Zod
    dates/                  # fuso, formatação
supabase/
  migrations/               # SQL versionado
  seed.sql                  # dados da demo
  tests/                    # testes de RLS (pgTAP)
```

Regra: **regra de negócio fica em `features/`** e no banco (constraints, funções), nunca espalhada em componentes.

## 4. Papéis e acesso

| Papel     | Acesso                                       |
| --------- | -------------------------------------------- |
| `client`  | Os próprios dados, agendamentos e assinatura |
| `barber`  | A própria agenda; clientes que atende        |
| `manager` | Tudo da unidade dele                         |
| `owner`   | Tudo                                         |

Aplicado com **Row Level Security** em todas as tabelas. O papel fica em `profiles.role`; o vínculo com unidades em `staff_units`. Rotas `/admin` também são protegidas no `proxy.ts` (Next 16) e em cada Server Action.

## 5. Modelo de dados

```
profiles ─────────────┐ (1:1 com auth.users) nome, telefone, nascimento, cpf?, endereço?, role, origem ("como conheceu")
units                 │ unidades/filiais: nome, endereço, fuso, horário de funcionamento
staff ────────────────┤ barbeiros: profile_id, bio, foto, ativo
staff_units           │ barbeiro ↔ unidade
services              │ nome, descrição, duração_min, preço, destaque ("em alta"), ativo
staff_services        │ barbeiro ↔ serviço (+ duração/preço próprios opcionais)
working_hours         │ barbeiro × unidade × dia da semana × início/fim (vários turnos)
time_off              │ bloqueios: férias, folga, almoço avulso
appointments ─────────┤ cliente, barbeiro, unidade, starts_at, ends_at, status, total, origem (plano|avulso), cancelado_em, motivo
appointment_services  │ serviços do agendamento (preço/duração congelados)
plans                 │ nome, descrição, preço_mensal, vagas, ativo, destaque ("mais vendido")
plan_rules            │ dias da semana permitidos, qtde de usos/mês, serviços cobertos
subscriptions ────────┤ cliente, plano, status (pending|active|past_due|canceled), período atual, vendedor (staff)
subscription_usages   │ uso do plano por agendamento (controle de "4 cortes/mês")
payments              │ assinatura, valor, status, provider, provider_ref, pago_em
reviews               │ nota + comentário por agendamento
settings              │ regras: tolerância de cancelamento, penalidade por falta, antecedência mínima/máxima
```

**Integridade de agenda no banco:** `appointments` usa uma _exclusion constraint_ (`btree_gist`) impedindo dois agendamentos ativos do mesmo barbeiro com horários sobrepostos. Assim, nenhuma condição de corrida gera horário duplicado.

## 6. Regras de negócio principais

### Agendamento

1. Cliente escolhe **unidade → barbeiro (ou "sem preferência") → serviços → dia → horário**.
2. Duração = soma das durações dos serviços; os horários livres são calculados por função SQL `available_slots(unit, staff?, duration, date)` com base em `working_hours − time_off − appointments`.
3. "Sem preferência": o sistema escolhe o barbeiro livre com menos agendamentos no dia.
4. Antecedência mínima e janela máxima vêm de `settings`.
5. Cancelamento/remarcação só até **X minutos antes** (`settings.cancel_tolerance_min`).
6. Falta (no-show) marcada pelo admin → **penalidade**: bloqueio de novos agendamentos por N horas.

### Assinatura

1. Plano define **dias permitidos**, **quantidade de usos por mês** e **serviços cobertos**.
2. Ao agendar, se o cliente tem assinatura `active` e o agendamento cabe nas regras, o total é **R$ 0,00** e gera `subscription_usage`; senão, cobra o preço avulso.
3. Assinatura `past_due` bloqueia novos agendamentos pelo plano ("regularize seu plano").
4. Plano com **vagas** limitadas: ao lotar, o cliente entra numa lista de espera.
5. Renovação mensal: job (`pg_cron`) abre o novo período e cria a cobrança.

### Pagamento (fase atual: simulado)

`PaymentProvider` com `createSubscription`, `cancelSubscription`, `handleWebhook`. A implementação `SimulatedProvider` aprova na hora (ou falha, para testar o fluxo de erro). Trocar para Mercado Pago/Asaas/Stripe = nova implementação + webhook, sem mexer no resto.

## 7. Ambientes

| Ambiente | Banco                     | Uso                                                                               |
| -------- | ------------------------- | --------------------------------------------------------------------------------- |
| Local    | Supabase CLI (Docker)     | desenvolvimento, `seed.sql`                                                       |
| Demo     | Projeto Supabase "demo"   | portfólio público; botão "entrar como cliente/admin demo"; reset diário dos dados |
| Produção | Projeto Supabase separado | barbearia real; pagamento real; sem acessos demo                                  |

Segredos só em `.env.local` / Vercel; `.env.example` documenta as variáveis.

## 8. Segurança e LGPD

- RLS em 100% das tabelas, com testes automatizados das policies
- CPF e endereço **opcionais** (só se o gateway real exigir)
- Consentimento explícito de termos/privacidade no cadastro; exclusão de conta pelo próprio cliente
- Rate limit em login/cadastro; Zod em toda entrada; nenhuma chave `service_role` no navegador
- Cabeçalhos de segurança (CSP, HSTS) via `next.config`

## 9. Fora de escopo por enquanto

Clube de cupons de parceiros, app nativo, WhatsApp automático, comissões de barbeiros, multi-barbearia (SaaS).
