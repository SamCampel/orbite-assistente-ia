# Configuração do Supabase — Orbite Assistente Fiscal

## Visão geral

O projeto usa Supabase para autenticação, banco de dados PostgreSQL, Row Level Security (RLS) e funções RPC para rate limiting e controle de cota de perguntas.

## Passos para configurar

### 1. Crie um projeto no Supabase

Acesse [supabase.com](https://supabase.com), crie um novo projeto e anote:

- URL do projeto (`NEXT_PUBLIC_SUPABASE_URL`)
- Chave pública anon (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- Chave de serviço (`SUPABASE_SERVICE_ROLE_KEY`)

### 2. Aplique as migrations

As migrations estão em `supabase/migrations/`. Aplique-as em ordem cronológica pelo Supabase CLI ou pelo SQL Editor do painel Supabase.

Nenhuma migration é aplicada automaticamente ao banco remoto.

A migration principal `20261107190000_plan_entitlements_and_teams.sql` cria:

- Tabela `organizations` (escritórios) com plano e limite de vagas
- Tabela `profiles` vinculada a `auth.users` com `role`, `questions_used`, `questions_limit`, `questions_window_started_at`
- Tabela `questions_log` com histórico de perguntas (acesso restrito ao próprio usuário — LGPD)
- Tabela `login_audit` para auditoria de tentativas de login
- Função RPC `check_auth_rate_limit(p_ip_hash)` — rate limiting de auth por IP
- Função RPC `increment_questions_used(p_user_id, p_question)` — reserva e registra pergunta de forma atômica
- Função `get_current_plan()` — retorna plano e uso de vagas da conta autenticada

### 3. Configure Authentication

No painel do Supabase, vá em **Authentication → Providers → Email**:

- Ative a confirmação de e-mail (**Enable email confirmations**).
- Configure a URL do site (ex: `https://seu-app.vercel.app`).
- Adicione `https://seu-app.vercel.app/auth/callback` em **URL Configuration → Redirect URLs**.

Configure o **SMTP de produção** para que e-mails de confirmação e recuperação sejam entregues.

### 4. Preencha as variáveis de ambiente

Crie `.env.local` na pasta `orbite/` a partir de `.env.example`:

```env
OPENROUTER_API_KEY=sua-chave-openrouter
OPENROUTER_MODEL=anthropic/claude-sonnet-4-6

NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon
SUPABASE_SERVICE_ROLE_KEY=sua-chave-de-servico
```

> `SUPABASE_SERVICE_ROLE_KEY` é usada somente pelos endpoints de servidor. Nunca use o prefixo `NEXT_PUBLIC_`.

### 5. Atribua planos (administrador)

Novas contas recebem acesso **Básico (gratuito)** automaticamente (10 perguntas por janela móvel de 24 h, 1 vaga). Para atribuir um plano pago ao escritório do proprietário, rode no SQL Editor:

```sql
update public.organizations
set plan = 'essential'
where owner_id = (
  select id from auth.users
  where lower(email) = lower('email-do-proprietario')
);
```

Valores válidos para `plan`: `essential`, `professional`, `corporate`.

Para associar uma conta existente a uma equipe:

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

## Tabelas principais

| Tabela | Descrição |
|--------|-----------|
| `auth.users` | Usuários do Supabase Auth |
| `public.profiles` | Perfil do usuário: role, cota de perguntas, janela de 24 h |
| `public.organizations` | Escritórios: plano, limite de vagas, proprietário |
| `public.questions_log` | Histórico de perguntas por usuário (acesso restrito ao próprio usuário) |
| `public.login_audit` | Auditoria de tentativas de login (user_id, evento, ip_hash) |

## Funções RPC

| Função | Parâmetros | Retorno |
|--------|------------|---------|
| `check_auth_rate_limit` | `p_ip_hash` (text) | `boolean` — permitido ou não |
| `increment_questions_used` | `p_user_id` (uuid), `p_question` (text) | Uso atualizado ou erro `LIMIT_REACHED` |
| `get_current_plan` | — | Plano, member_count, member_limit da conta autenticada |

## Segurança

- RLS ativo em todas as tabelas públicas.
- `questions_log` acessível apenas ao próprio usuário.
- `login_audit` armazena `ip_hash` (SHA-256 do IP com a service role key como chave), nunca o IP bruto.
- `SUPABASE_SERVICE_ROLE_KEY` nunca exposta ao cliente.