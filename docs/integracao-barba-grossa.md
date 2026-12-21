# Prévia da Barba Grossa

A página em Next.js combina o visual da prévia com as funções de preço, data e disponibilidade da fundação. Use `npm run dev` para revisar. A demonstração é independente do Supabase e não representa a disponibilidade da unidade.

- Login e cadastro abrem a conta externa da Barba Grossa no CashBarber. Nenhuma credencial é recebida pelo projeto.
- A unidade e a marca vêm da campanha. Catálogo, equipe, expedientes e benefícios são exemplos baseados em `supabase/seed.sql`. A demo agrupa a equipe em uma unidade. O preço do degradê com Rafael é específico. Pigmentação está disponível apenas com Marina.
- A grade começa em horas cheias e meias horas. A duração interna impede sobreposição e respeita almoço e fechamento. Os testes usam dias fixos para cobrir esses casos.
- Simulações ficam no navegador, sob a chave `barba-grossa-demo-v2`. Não há confirmação real, envio de dados ou cobrança.

Antes da operação real, substituir os dados ilustrativos pelos dados aprovados, integrar a gravação transacional no banco e validar regras e permissões com a barbearia.
