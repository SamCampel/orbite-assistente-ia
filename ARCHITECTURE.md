# Arquitetura Técnica — Orbite Assistente Fiscal

## Visão geral

Aplicação web Next.js 16 (App Router) com Renderização do lado do servidor para páginas dinâmicas (CSP nonces), autenticação via Supabase, chat streaming com OpenRouter (Claude), leitura de planilhas com ExcelJS e analytics com Vercel Analytics.

**Stack principal:**
- Next.js 16.4.5, React 18, TypeScript 5
- Supabase (@supabase/ssr, @supabase/supabase-js) — Auth + banco PostgreSQL
- OpenRouter — modelo de linguagem (padrão: `anthropic/claude-sonnet-4-6`)
- ExcelJS — leitura de planilhas .xlsx/.csv/.txt
- @vercel/analytics — analytics de página

## Estrutura de pastas (orbite/)

```
orbite/
├── app/
│   ├── layout.tsx              # Raiz: html pt-BR, Analytics, metadata
│   ├── page.tsx                # Chat principal (cliente)
│   ├── page.module.css         # Estilos do chat (variáveis CSS do design system)
│   ├── globals.css             # Variáveis CSS globais e reset
│   ├── login/page.tsx          # Página de login
│   ├── register/page.tsx       # Página de cadastro
│   ├── forgot-password/page.tsx# Página de recuperação de senha
│   ├── reset-password/page.tsx # Página de redefinição de senha
│   ├── auth/callback/route.ts  # Callback do Supabase Auth
│   ├── api/
│   │   ├── chat/route.ts       # Endpoint de chat (streaming)
│   │   ├── auth/login/route.ts # Login com rate limit
│   │   ├── auth/register/route.ts # Cadastro com validação
│   │   ├── auth/forgot-password/route.ts # Recuperação de senha
│   │   └── auth/logout/route.ts # Logout
│   ├── components/
│   │   ├── AuthForm.tsx        # Formulário unificado de auth (login/register/forgot/reset)
│   │   ├── SupportContact.tsx  # Canais de suporte (WhatsApp/E-mail)
│   │   ├── auth-form.module.css
│   │   └── support-contact.module.css
│   └── api/auth/...
├── lib/
│   └── supabase/
│       ├── client.ts           # Supabase browser client
│       ├── server.ts           # Supabase server client (cookies)
│       ├── admin.ts            # Supabase admin client (service role)
│       └── auth-rate-limit.ts  # Rate limiting de auth por IP hash
├── next.config.js
├── tsconfig.json
├── package.json
├── .env.example
└── README.md
```

## Camadas

### 1. Camada de apresentação (app/)

Páginas Next.js App Router. A página principal (`page.tsx`) é um cliente React que gerencia:

- Estado do chat (mensagens, carregamento, citação de base legal, feedback)
- Contador de perguntas e plano do usuário (buscado do Supabase no mount)
- Importação e análise de planilhas (ExcelJS no cliente)
- Rate limit e modal de limite de perguntas
- Logout e redirecionamento para `/login`

O layout raiz (`layout.tsx`) define metadados, idioma `pt-BR` e injecta o `@vercel/analytics`.

### 2. Camada de API (app/api/)

Endpoints Route Handlers do Next.js:

| Endpoint | Responsabilidades principais |
|----------|------------------------------|
| `/api/chat` | Valida auth, plano e limite; chama OpenRouter com streaming; incrementa uso de perguntas via RPC; retorna headers `X-Questions-Used`, `X-Questions-Limit`, `X-Questions-Reset-At` |
| `/api/auth/login` | Rate limit por IP; login via Supabase; auditoria em `login_audit` |
| `/api/auth/register` | Validação de e-mail/senha; rate limit; cadastro Supabase; auditoria de registro |
| `/api/auth/forgot-password` | Rate limit; envio de e-mail de reset via Supabase |
| `/api/auth/logout` | Encerra sessão Supabase |
| `/auth/callback` | Troca código de auth por sessão e redireciona |

### 3. Camada de dados (lib/supabase/)

- **client.ts** — browser client (`createBrowserClient`) para uso no cliente.
- **server.ts** — server client (`createServerClient`) com gerenciamento de cookies via `next/headers`.
- **admin.ts** — admin client com `SUPABASE_SERVICE_ROLE_KEY`, sem refresh de token, sem persistência de sessão.
- **auth-rate-limit.ts** — hash SHA-256 do IP + chamada RPC `check_auth_rate_limit` no Supabase.

### 4. Banco de dados (Supabase)

Tabelas e funções criadas pelas migrations:

- `auth.users` — usuários do Supabase Auth
- `public.profiles` — `role`, `questions_used`, `questions_limit`, `questions_window_started_at`
- `public.organizations` — escritórios, plano, limite de vagas
- `public.questions_log` — histórico de perguntas por usuário (LGPD)
- `public.login_audit` — auditoria de tentativas de login
- RPC `check_auth_rate_limit(p_ip_hash)` — retorna booleano permitido/bloqueado
- RPC `increment_questions_used(p_user_id, p_question)` — função atômica que reserva e registra pergunta; retorna uso atualizado ou `LIMIT_REACHED`
- Função `get_current_plan()` — retorna plano e uso de vagas da conta autenticada

RLS (Row Level Security) está ativo; acesso a `questions_log` restrito ao próprio usuário.

## Fluxo de autenticação

1. Usuário acessa `/login` ou `/register`.
2. `AuthForm` chama os endpoints `/api/auth/login` ou `/api/auth/register`.
3. Login bem-sucedido → redireciona para `/`.
4. Cadastro bem-sucedido → exige confirmação de e-mail; redireciona via `/auth/callback`.
5. Sessão gerenciada por cookies do Supabase (server client).

## Fluxo do chat

1. Cliente carrega perfil e plano do usuário (`profiles` + `get_current_plan`).
2. Usuário digita mensagem (opcional com planilha).
3. Cliente valida limite localmente e envia POST para `/api/chat` com `messages` (últimas 10) e `isSpreadsheet`.
4. Servidor:
   - Verifica auth (`supabase.auth.getUser`)
   - Valida corpo da requisição
   - Verifica plano e limite (free: 10 perguntas/24h; admin/planos pagos: ilimitado)
   - Se planilha e plano free → 403
   - Chama OpenRouter com `stream: true`, `temperature: 0.3`, `max_tokens: 1500`
   - Antes de streamar, chama `increment_questions_used` (reserva a pergunta)
   - Se `LIMIT_REACHED` → cancela stream, retorna 429
   - Faz proxy do stream SSE para o cliente com headers de uso
5. Cliente exibe resposta streaming, extrai `📋 Base legal: ...`, exibe citação e feedback.

## Segurança

- Senhas nunca são logadas nem persistidas pela aplicação.
- Rate limiting de auth por hash de IP (não armazena IP bruto).
- `SUPABASE_SERVICE_ROLE_KEY` usada somente no servidor; nunca exposta ao cliente.
- Validação rigorosa do corpo de requisição em todos os endpoints.
- CSP via páginas dinamicamente renderizadas (nonces).
- Senha mínima imposta no cliente e no servidor.

## Acessibilidade

- Idioma PT-BR em todo o conteúdo (`lang="pt-BR"`).
- Labels em formulários de auth.
- `aria-live="polite"` no contador de perguntas.
- `aria-label` em botões de ícone (enviar, upload, logout, fechar).
- `focus-visible` visível em elementos interativos (outline âmbar).
- Referência WCAG 2.1 AA.

## Limites conhecidos

- Checkout de planos pagos não integrado; planos atribuídos por administrador via SQL no Supabase.
- Radar de Mudanças, simulador de regime 2027 e interface de histórico completo divulgados na landing ainda não implementados neste app.
- Nenhuma migration aplicada automaticamente ao banco remoto.