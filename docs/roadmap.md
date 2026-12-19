# Roadmap: Site Barber (app completo)

Cada fase termina com algo funcionando, testado e enviado ao GitHub. Arquitetura em [architecture.md](architecture.md).

## Fase 0: Preparação ✅

- [x] Análise do produto de referência
- [x] Repositório público + stack do ECC em `.claude/`
- [x] Arquitetura e ADRs

## Fase 1: Fundação ([registro](fases/fase-01-fundacao.md))

- [x] Scaffold Next.js + TypeScript estrito + Tailwind + ESLint/Prettier
- [x] Vitest + Testing Library + Playwright configurados
- [x] GitHub Actions: lint, typecheck, testes, build
- [x] Primeira migration (schema completo), RLS e `seed.sql` com dados da demo
- [ ] Supabase local rodando (precisa de Docker)
- [x] Clients Supabase (server/browser/proxy)
- [ ] Tipos gerados do banco (precisa de Docker)
- [x] `.env.example`
- **Pronto quando:** `npm run dev` sobe, CI passa e o banco local tem dados de exemplo

## Fase 2: Identidade visual e design system

- [ ] Direção visual (preto + dourado, tipografia, fotografia, tom de voz)
- [ ] Design tokens (cores, tipografia, espaçamento, raio, sombras, motion)
- [ ] Componentes base: Button, Input, Select, Card, Dialog, Toast, Badge, Tabs, Skeleton
- [ ] Página `/design` interna com todos os componentes

## Fase 3: Site público

- [ ] Hero com mídia e CTA · Planos e preços (do banco) · Serviços · Equipe · Galeria · Depoimentos · Localização/horários · FAQ · Rodapé
- [ ] Botão flutuante de WhatsApp
- [ ] Animações de entrada e scroll, mobile-first
- [ ] SEO: metadata, Open Graph, `LocalBusiness` JSON-LD, sitemap, robots

## Fase 4: Autenticação e perfil

- [ ] Cadastro, login (e-mail e Google), recuperar senha, verificação de e-mail
- [ ] Perfil: dados, foto, notificações, excluir conta
- [ ] Proteção de rotas por papel (`proxy.ts`) + RLS testada

## Fase 5: Agendamento

- [ ] Função `available_slots` + exclusion constraint contra horário duplicado
- [ ] Wizard: unidade → barbeiro/sem preferência → serviços → data/hora → resumo
- [ ] Meus agendamentos: próximos/anteriores, remarcar, cancelar (com tolerância), avaliar
- [ ] Testes de unidade das regras + E2E do fluxo completo

## Fase 6: Planos e assinatura (pagamento simulado)

- [ ] Lista e detalhes dos planos, vagas e lista de espera
- [ ] Assinar com `SimulatedProvider`, status da assinatura, trocar forma de pagamento, cancelar
- [ ] Uso do plano no agendamento (R$ 0,00, limites por mês e dias permitidos)
- [ ] Renovação mensal via `pg_cron`

## Fase 7: Painel admin

- [ ] Agenda do dia/semana por barbeiro (visual de calendário, arrastar para remarcar)
- [ ] Marcar atendido/falta, encaixe manual
- [ ] CRUD: serviços, planos, barbeiros, unidades, horários de trabalho, bloqueios
- [ ] Clientes: busca, histórico, assinatura
- [ ] Dashboard: agendamentos, ocupação, assinantes ativos, receita (simulada)

## Fase 8: Notificações, PWA e qualidade

- [ ] E-mails transacionais (confirmação, lembrete, cancelamento) com Resend
- [ ] PWA instalável + notificações push
- [ ] Auditoria de acessibilidade (WCAG 2.2 AA), performance (Core Web Vitals) e segurança

## Fase 9: Deploy da demo

- [ ] Projeto Supabase "demo" + Vercel
- [ ] Modo demo: entrar como cliente/admin com um clique, reset diário dos dados
- [ ] README com GIFs, link ao vivo e explicação técnica para o portfólio

## Fase 10: Produção (quando houver barbearia real)

- [ ] Escolher e integrar gateway (Mercado Pago, Asaas ou Stripe) via `PaymentProvider`
- [ ] Projeto Supabase de produção, domínio próprio, backups
- [ ] Termos de uso e política de privacidade (LGPD) revisados
- [ ] Migração dos clientes e assinaturas existentes
