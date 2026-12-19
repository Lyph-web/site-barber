# 0003. Pagamento atrás de uma interface, simulado agora

- Status: Aceita · Data: 2026-12-18

## Contexto

O app terá assinaturas mensais, mas o gateway ainda não foi escolhido e a primeira versão é demo de portfólio.

## Decisão

Toda cobrança passa por `PaymentProvider` (`createSubscription`, `cancelSubscription`, `updatePaymentMethod`, `handleWebhook`). Implementação inicial: `SimulatedProvider`, que aprova ou recusa sem cobrar. Os estados da assinatura (`pending`, `active`, `past_due`, `canceled`) e a tabela `payments` já seguem o modelo real.

## Alternativas

- Integrar Mercado Pago/Asaas/Stripe já: atrasa o MVP e exige conta e documentos da barbearia.
- Não modelar pagamento: geraria retrabalho grande no banco depois.

## Consequências

- Trocar de gateway = nova classe + rota de webhook; nenhuma tela muda.
- Nenhum dado de cartão passa pelo nosso servidor (o gateway real usará checkout/tokenização dele).
