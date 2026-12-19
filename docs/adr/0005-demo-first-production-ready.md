# 0005. Lançar como demo, construir pronto para produção

- Status: Aceita · Data: 2026-12-18

## Contexto

O projeto é peça de portfólio e também pode ser usado por uma barbearia real.

## Decisão

Código único com dois ambientes: **demo** (projeto Supabase próprio, dados fictícios, acesso rápido "entrar como cliente/admin demo", reset diário, pagamento simulado) e **produção** (projeto separado, sem contas demo, gateway real). O comportamento muda só por variáveis de ambiente (`NEXT_PUBLIC_APP_MODE=demo|production`).

## Consequências

- Requisitos de produção (RLS, LGPD, validação, testes) valem desde o início.
- Dados reais nunca ficam no ambiente demo; nenhuma marca ou foto real de terceiros na demo sem autorização.
