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
- [ ] Na escolha do profissional, tocar ou clicar no nome abre a foto ampliada e o nome do barbeiro antes da confirmação. O cliente pode voltar à lista e ver outras fotos sem perder as escolhas do agendamento. Carregar a foto sob demanda e mostrar as iniciais quando faltar imagem.
- [ ] Meus agendamentos: próximos/anteriores, remarcar, cancelar (com tolerância), avaliar
- [ ] Testes de unidade das regras + E2E do fluxo completo

## Fase 6: Planos e assinatura (pagamento simulado)

- [ ] Lista e detalhes dos planos, vagas e lista de espera
- [ ] Assinar com `SimulatedProvider`, status da assinatura, trocar forma de pagamento, cancelar
- [ ] Uso do plano no agendamento (R$ 0,00, limites por mês e dias permitidos)
- [ ] Renovação mensal via `pg_cron`

## Fase 7: Painel admin

- [x] Login em `/admin` com segundo fator e permissões por função e unidade
- [x] Agenda diária e semanal com filtro por profissional e unidade, detalhes, remarcação e cancelamento com confirmação
- [x] Início, conclusão, falta e encaixe avulso de cliente cadastrado em horários de meia hora
- [ ] Adicionar a opção de arrastar para remarcar mantendo a confirmação
- [x] Gestão de planos pelo proprietário, com criação, edição, pausa e reativação, serviços incluídos, dias permitidos e limite de visitas
- [x] Consulta de assinaturas por situação, uso mensal e período, com acesso à ficha do cliente
- [ ] Gerenciar serviços, barbeiros, unidades, horários de trabalho e bloqueios
- [ ] Em Equipe, clicar no nome abre a ficha individual do barbeiro. Só o proprietário com segundo fator validado pode adicionar, trocar ou remover a foto exibida no agendamento. Verificar essa permissão no banco e no armazenamento. Os demais perfis só podem visualizar a foto publicada.
- [x] Clientes com busca e filtros, histórico, assinatura, pré-cadastro, edição de contato e atalho para agendamento avulso
- [x] Painel responsivo com próximos agendamentos, ocupação, assinantes ativos e mensalidades recebidas conforme as permissões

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
