# Prévia da Barba Grossa

A página em Next.js combina o visual da prévia com as funções de preço, data e disponibilidade da fundação. Use `npm run dev` para revisar. O nome interno do projeto Supabase é Fio de Bronze. O site exibe a identidade Barba Grossa para avaliação.

- Cadastro, login, recuperação, alteração de senha e saída usam Supabase Auth. O cadastro dispara a criação do perfil no banco. A área do cliente consulta perfil, agenda, histórico e assinatura sob RLS. Contas da prévia são independentes da barbearia. Sem URL e chave pública, só há uma demonstração sem credenciais.
- Configurar `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` no ambiente de build. Nunca incluir a chave de serviço. No painel de autenticação, permitir a origem da prévia e os caminhos de retorno `/?confirmado=1` e `/?recuperar=1`. Abrir o e-mail no mesmo navegador. Para o desenvolvimento, permitir também o endereço local usado.
- Na primeira configuração em nuvem, a estrutura, as políticas e o acesso do cliente foram instalados em uma migração conjunta. Os auxiliares de política foram movidos para um schema privado. Antes de sincronizar pelo CLI, comparar o histórico remoto com os arquivos locais e reconciliar as versões. Não reaplicar a estrutura inicial nem executar a carga fictícia em produção.
- A unidade e a marca vêm da campanha. Catálogo, equipe, expedientes e benefícios são exemplos baseados em `supabase/seed.sql`. A demo agrupa a equipe em uma unidade. O preço do degradê com Rafael é específico. Pigmentação está disponível apenas com Marina.
- A grade começa em horas cheias e meias horas. A duração interna impede sobreposição e respeita almoço e fechamento. Os testes usam dias fixos para cobrir esses casos.
- Simulações de agendamento ficam no navegador, sob a chave `barba-grossa-demo-v2`. Não há reserva real ou cobrança. A agenda pessoal lista somente registros do banco. O comparador usa o preço-base avulso e a frequência exibida.

Antes da operação real, substituir os dados ilustrativos pelos dados aprovados, integrar a gravação transacional no banco e validar regras e permissões com a barbearia.
