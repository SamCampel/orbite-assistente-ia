# Orbite — Assistente Fiscal

Assistente fiscal com IA para a Reforma Tributária brasileira.

## Como rodar localmente

Requer Node.js 20.9.0 ou superior.

1. Instale as dependências:
```bash
npm install
```

2. Copie o arquivo de variáveis de ambiente:
```bash
cp .env.example .env.local
```

3. Configure no `.env.local` as chaves do OpenRouter e do Supabase. A chave `SUPABASE_SERVICE_ROLE_KEY` é usada somente pelos endpoints de servidor e nunca deve receber o prefixo `NEXT_PUBLIC_`.

4. Rode o projeto:
```bash
npm run dev
```

5. Acesse http://localhost:3000

## Deploy na Vercel (gratuito)

1. Crie uma conta em vercel.com
2. Instale a CLI: `npm i -g vercel`
3. Na pasta do projeto, rode: `vercel`
4. Siga as instruções na tela
5. Configure `OPENROUTER_API_KEY` no `.env.local` para desenvolvimento local e nas variáveis de ambiente da Vercel para produção; depois, faça um novo deploy.
6. Acesse o link público gerado

## Variáveis de ambiente necessárias

| Variável | Descrição |
|---|---|
| `OPENROUTER_API_KEY` | Sua chave do OpenRouter (openrouter.ai) |
| `OPENROUTER_MODEL` | Modelo a usar (padrão: `anthropic/claude-sonnet-4-6`) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública anon do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave privada para auditoria e rate limit no servidor |

## Configuração do Supabase

1. Crie um projeto Supabase e preencha as três variáveis Supabase do `.env.local`.
2. Aplique as migrations em `supabase/migrations/` em ordem cronológica pelo Supabase CLI ou SQL Editor.
3. Ative a confirmação de e-mail em **Authentication → Providers → Email** e configure a URL do app e `/auth/callback` nas URLs permitidas.
4. Configure o SMTP de produção para que os e-mails de confirmação e recuperação sejam entregues.
5. Inicie o app. O cadastro exige senha com pelo menos 8 caracteres, maiúscula, minúscula, número e símbolo.

As migrations criam profiles com limite padrão de 10 perguntas, histórico, auditoria, rate limit de autenticação, RLS e a função SQL atômica que reserva e registra cada pergunta. O acesso básico não requer assinatura: inclui 10 perguntas por janela móvel de 24 horas e uma vaga. O Essencial (R$ 79/mês) inclui assistente fiscal ilimitado e uma vaga; o Profissional (R$ 129/mês) permite 3 usuários; o Corporativo (R$ 199/mês) permite usuários ilimitados. Todos os planos pagos têm perguntas ilimitadas. Administradores (`role = 'admin'`) também não têm limite de uso.

## Planos e equipes

| Plano | Preço mensal divulgado | Recursos divulgados | Vagas |
|---|---:|---|---:|
| Básico (sem assinatura) | — | 10 perguntas por janela móvel de 24 horas | 1 |
| Essencial | R$ 79 | Assistente ilimitado, Radar de Mudanças, leitura de planilhas e suporte por e-mail | 1 |
| Profissional | R$ 129 | Essencial, simulador de regime 2027 (em breve), histórico completo e suporte prioritário | 3 |
| Corporativo | R$ 199 | Profissional, usuários ilimitados, atendimento dedicado e onboarding personalizado | Ilimitadas |

Cada escritório possui um plano, e cada usuário pertence a um escritório. Novas contas recebem automaticamente o acesso básico Gratuito, sem checkout nem assinatura. Ainda não há checkout integrado para os planos pagos: um administrador atribui planos e associa usuários existentes pelo Supabase. A migration `20261107190000_plan_entitlements_and_teams.sql` cria os escritórios, aplica limites de vagas no banco e libera perguntas ilimitadas nos planos pagos. Para atribuir um plano ao escritório de uma conta proprietária, rode no SQL Editor:

```sql
update public.organizations
set plan = 'essential'
where owner_id = (
  select id from auth.users
  where lower(email) = lower('email-do-proprietario')
);
```

Use `essential`, `professional` ou `corporate` como plano. Para associar uma conta existente a uma equipe:

```sql
update public.profiles
set organization_id = (
  select id from public.organizations
  where owner_id = (
    select id from auth.users
    where lower(email) = lower('email-do-proprietario')
  )
)
where id = (
  select id from auth.users
  where lower(email) = lower('email-do-membro')
);
```

A função `get_current_plan()` retorna o plano e o uso de vagas da conta autenticada.

O app atual oferece o assistente fiscal nos planos e a leitura de planilhas nos planos pagos. O endpoint também verifica o plano antes de aceitar uma importação. Radar de Mudanças, simulador de regime e interface de histórico completo divulgados na landing page ainda não estão implementados neste app; os planos não os habilitam automaticamente.

O fluxo do chat e as rotas de autenticação exigem as variáveis Supabase. A senha é enviada somente ao endpoint de autenticação por HTTPS em produção e validada pelo Supabase Auth; a aplicação não a registra em logs nem a persiste. Para respeitar a LGPD, o histórico de perguntas é armazenado em `questions_log` com acesso restrito ao próprio usuário.

## Fluxos manuais

- Cadastro: `/register` → confirmar o e-mail recebido → login em `/login`.
- Recuperação: `/forgot-password` → abrir o link enviado → definir senha em `/reset-password`.
- Limite gratuito: enviar perguntas até o contador atingir 10; novas perguntas são negadas no servidor e mostram quando a janela móvel de 24 horas será renovada. Planos pagos não têm limite de perguntas.
- Logout: botão **Sair** no cabeçalho, seguido de redirecionamento para `/login`.

Configure as variáveis de ambiente e aplique a migration antes dos testes. Nenhuma migration é aplicada automaticamente ao banco remoto.
