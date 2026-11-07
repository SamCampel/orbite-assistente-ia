# Referência da API — Orbite Assistente Fiscal

Todos os endpoints são Route Handlers do Next.js em `orbite/app/api/`. O base URL em produção é o domínio da aplicação (ex: `https://seu-app.vercel.app`).

## Autenticação

Endpoints de chat requerem sessão Supabase válida. Endpoints de auth são públicos (com rate limiting).

---

## POST /api/chat

Envia uma mensagem ao assistente fiscal e recebe a resposta em streaming (SST — Server-Sent Events via `text/plain`).

### Corpo da requisição

```json
{
  "messages": [
    { "role": "user", "content": "Qual a diferença entre Simples híbrido e puro em 2027?" }
  ],
  "isSpreadsheet": false
}
```

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `messages` | array | Sim | Máximo 10 mensagens; a última deve ser de `user`; cada `content` ≤ 8000 caracteres |
| `isSpreadsheet` | boolean | Não | Indica se a mensagem inclui dados de planilha |

### Resposta de sucesso (200)

`text/plain; charset=utf-8` com streaming de texto. Headers adicionais:

| Header | Descrição |
|--------|-----------|
| `X-Questions-Used` | Perguntas usadas na janela atual |
| `X-Questions-Limit` | Limite de perguntas do plano |
| `X-Questions-Reset-At` | Timestamp de reset da janela (ISO 8601) |

### Erros

| Status | Código | Causa |
|--------|--------|-------|
| 401 | — | Usuário não autenticado |
| 400 | — | Mensagens inválidas |
| 403 | `PLAN_REQUIRED` | Planilha enviada em plano gratuito |
| 429 | `LIMIT_REACHED` | Limite de perguntas atingido |
| 503 | `AI_NOT_CONFIGURED` | `OPENROUTER_API_KEY` não configurada |
| 502 | — | Falha na API do modelo |
| 500 | — | Erro interno |

Exemplo de erro 429:

```json
{
  "error": "Você atingiu o limite de perguntas do seu plano.",
  "code": "LIMIT_REACHED",
  "questions_used": 10,
  "questions_limit": 10,
  "questions_reset_at": "2026-11-08T10:00:00.000Z"
}
```

---

## POST /api/auth/login

Autentica usuário com e-mail e senha. Inclui rate limiting por IP e auditoria em `login_audit`.

### Corpo

```json
{
  "email": "contador@escritorio.com.br",
  "password": "MinhaSenha123!"
}
```

### Resposta (200)

```json
{ "ok": true }
```

### Erros

| Status | Código | Causa |
|--------|--------|-------|
| 429 | `RATE_LIMITED` | Muitas tentativas (aguarde 15 min) |
| 401 | — | Credenciais inválidas ou e-mail não confirmado |
| 503 | — | Serviço temporariamente indisponível |

Header `Retry-After: 900` em respostas 429.

---

## POST /api/auth/register

Cadastra novo usuário. Valida e-mail e senha (mínimo 8 caracteres, maiúscula, minúscula, número, símbolo).

### Corpo

```json
{
  "email": "contador@escritorio.com.br",
  "password": "MinhaSenha123!"
}
```

### Resposta (200)

```json
{ "ok": true, "confirmationRequired": true }
```

`confirmationRequired` é `false` se a sessão foi criada imediatamente, `true` se exige confirmação de e-mail.

### Erros

| Status | Código | Causa |
|--------|--------|-------|
| 400 | `INVALID_INPUT` | E-mail ou senha inválidos |
| 400 | `SIGNUP_FAILED` | E-mail já existente |
| 429 | `RATE_LIMITED` | Muitas tentativas |
| 503 | `AUTH_SETUP_ERROR` | Variáveis do Supabase ausentes ou serviço de e-mail limitado |
| 500 | — | URL de redirecionamento não autorizada no Supabase |

---

## POST /api/auth/forgot-password

Envia e-mail de redefinição de senha.

### Corpo

```json
{
  "email": "contador@escritorio.com.br"
}
```

### Resposta (200)

```json
{ "ok": true }
```

### Erros

| Status | Causa |
|--------|-------|
| 400 | E-mail inválido |
| 429 | Rate limiting (15 min) |
| 503 | Serviço indisponível |

---

## POST /api/auth/logout

Encerra a sessão do usuário autenticado.

### Resposta (200)

```json
{ "ok": true }
```

---

## GET /auth/callback

Callback do Supabase Auth. Troca o código de autorização por sessão e redireciona para a página solicitada ou `/`.

### Query params

| Param | Descrição |
|-------|-----------|
| `code` | Código de autorização do Supabase |
| `next` | Caminho de destino após o login (opcional) |

---

## Validação de senha

A senha deve atender ao padrão:

```
^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$
```

Mínimo 8 caracteres, incluindo ao menos uma letra minúscula, uma maiúscula, um número e um símbolo.

---

## Variáveis de ambiente necessárias no servidor

| Variável | Obrigatório | Descrição |
|----------|-------------|-----------|
| `OPENROUTER_API_KEY` | Sim | Chave do OpenRouter |
| `OPENROUTER_MODEL` | Não | Modelo (padrão: `anthropic/claude-sonnet-4-6`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Sim | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sim | Chave pública anon do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Sim | Chave privada de serviço (apenas servidor) |

---

## Exemplos de uso (cURL)

### Login

```bash
curl -X POST https://seu-app.vercel.app/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"contador@escritorio.com.br","password":"MinhaSenha123!"}'
```

### Chat

```bash
curl -X POST https://seu-app.vercel.app/api/chat \
  -H "Content-Type: application/json" \
  -b "cookies-de-sessao" \
  -d '{"messages":[{"role":"user","content":"Como funciona o crédito de IBS para empresas B2B?"}]}'
```

### Cadastro

```bash
curl -X POST https://seu-app.vercel.app/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"contador@escritorio.com.br","password":"MinhaSenha123!"}'
```