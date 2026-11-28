# Orbite — Assistente Fiscal

[![CI](https://github.com/SamCampel/orbite-assistente-ia/actions/workflows/ci.yml/badge.svg)](https://github.com/SamCampel/orbite-assistente-ia/actions/workflows/ci.yml)

Assistente fiscal com inteligência artificial para a Reforma Tributária brasileira. Responde exclusivamente com base na legislação tributária vigente, cita sempre a fonte de cada resposta e permite importar e analisar planilhas fiscais (CSV, Excel, TXT).

**Stack:** Next.js 16, React 18, TypeScript, Supabase Auth + PostgreSQL, OpenRouter (Claude via API), ExcelJS.

https://orbite-assistente-ia.vercel.app/

https://orbite-lp.vercel.app/
---

## Índice

- [Sobre o projeto](#sobre-o-projeto)
- [Princípios do produto](#princípios-do-produto)
- [Planos e limites](#planos-e-limites)
- [Começando localmente](#começando-localmente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Banco de dados (Supabase)](#banco-de-dados-supabase)
- [Blog](#blog)
- [Login com Google](#login-com-google)
- [Testes](#testes)
- [Deploy na Vercel](#deploy-na-vercel)
- [Rotas e API](#rotas-e-api)
- [Design system](#design-system)
- [Segurança e LGPD](#segurança-e-lgpd)
- [Suporte](#suporte)
- [Contribuição](#contribuição)

---

## Sobre o projeto

O Orbite é um assistente fiscal especializado que difere de chatbots genéricos:

- **Nunca inventa** alíquotas, prazos ou valores que não estejam na legislação publicada.
- **Sempre cita a base legal** ao final de cada resposta: `📋 Base legal: [Lei/Artigo citado]`.
- **Especialista em Reforma Tributária**: IBS, CBS, Simples Nacional (regime híbrido vs puro para 2027), NFS-e Nacional, créditos fiscais e prazos de transição tributária 2026–2033.
- **Lê planilhas fiscais** (.xlsx, .csv, .txt) e analisa os dados com base contábil.

Legislações de referência: **EC 132/2023**, **LC 214/2025**, **Resolução CGSN 189/2026**.

---

## Princípios do produto

1. Nunca responda sem citar a lei, artigo ou instrução normativa.
2. Se não houver base legal definida, diga: *"Esta questão ainda não tem definição normativa publicada. Recomendo aguardar orientação do órgão competente."*
3. Nunca invente alíquotas, prazos ou valores.
4. Use linguagem clara para contadores, estruture com tópicos quando necessário.
5. Ao final de **cada** resposta, inclua obrigatoriamente: `📋 Base legal: [Lei/Artigo citado]`.

---

## Planos e limites

| Plano | Preço mensal | Recursos | Vagas |
|-------|-------------|----------|-------|
| Básico (gratuito) | — | 10 perguntas por janela móvel de 24 h | 1 |
| Essencial | R$ 79 | Assistente ilimitado, Radar de Mudanças, leitura de planilhas, suporte por e-mail | 1 |
| Profissional | R$ 129 | Essencial, simulador de regime 2027 (em breve), histórico completo, suporte prioritário | 3 |
| Corporativo | R$ 199 | Profissional, usuários ilimitados, atendimento dedicado, onboarding personalizado | Ilimitadas |

Cada escritório possui um plano; cada usuário pertence a um escritório. Novas contas recebem acesso básico gratuito automaticamente. A atribuição de planos pagos é feita por um administrador diretamente no Supabase.

---

## Começando localmente

**Requisitos:** Node.js 20.9.0 ou superior.

### 1. Clone o repositório

```bash
git clone https://github.com/SamCampel/orbite-assistente-ia.git
cd orbite-assistente-ia/orbite
```

### 2. Instale as dependências

```bash
npm install
```

### 3. Configure as variáveis de ambiente

Copie o exemplo:

```bash
cp .env.example .env.local
```

Preencha `.env.local` com suas chaves:

| Variável | Descrição |
|----------|-----------|
| `OPENROUTER_API_KEY` | Chave do OpenRouter (openrouter.ai) |
| `OPENROUTER_MODEL` | Modelo a usar (padrão: `anthropic/claude-sonnet-4-6`) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública anon do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave privada de serviço (apenas servidor, nunca com prefixo `NEXT_PUBLIC_`) |

> A `SUPABASE_SERVICE_ROLE_KEY` é usada somente pelos endpoints de servidor e nunca deve receber o prefixo `NEXT_PUBLIC_`.

### 4. Configure o banco de dados

Crie um projeto no Supabase e aplique as migrations em `supabase/migrations/` em ordem cronológica (via Supabase CLI ou SQL Editor).

Ative a confirmação de e-mail em **Authentication → Providers → Email** e configure a URL do app e `/auth/callback` nas URLs permitidas. Configure o SMTP de produção para entregas de e-mails de confirmação e recuperação.

### 5. Rode o projeto

```bash
npm run dev
```

Acesse http://localhost:3000

---

## Variáveis de ambiente

Todas as variáveis obrigatórias estão listadas em `.env.example`. Não commite `.env.local` — ele já está no `.gitignore`.

---

## Banco de dados (Supabase)

As migrations criam:

- `profiles` com limite padrão de 10 perguntas, histórico e auditoria
- `organizations` (escritórios) com planos e limites de vagas
- `questions_log` com acesso restrito ao próprio usuário (LGPD)
- `login_audit` para auditoria de tentativas de login
- Função SQL atômica `increment_questions_used` que reserva e registra cada pergunta
- Função `get_current_plan()` que retorna o plano e uso de vagas da conta autenticada
- Rate limiting de autenticação por IP

A migration `20261107190000_plan_entitlements_and_teams.sql` cria os escritórios, aplica limites de vagas no banco e libera perguntas ilimitadas nos planos pagos.

Nenhuma migration é aplicada automaticamente ao banco remoto — aplique manualmente antes de testar.

Exemplo para atribuir um plano ao escritório do proprietário:

```sql
update public.organizations
set plan = 'essential'
where owner_id = (
  select id from auth.users
  where lower(email) = lower('email-do-proprietario')
);
```

---

## Blog

Blog público em `/blog`, aberto sem login e linkado no cabeçalho do app e na landing page.

- **Somente leitura:** não há comentários nem formulários. Os posts ficam em `orbite/lib/blog/posts.ts` e só entram no ar por Pull Request, passando pelo CI e pela proteção da `main` — ninguém de fora consegue publicar nada.
- **Novo post:** adicione um item ao array `POSTS` (slug, título, descrição, data, tags e o texto em Markdown). Toda afirmação sobre a lei deve citar a norma, como nas respostas do assistente.

## Login com Google

O botão "Entrar com Google" só aparece quando `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`. Para ativar:

1. **Google Cloud Console** → APIs e serviços → Credenciais → Criar ID do cliente OAuth (aplicativo da Web). Em "URIs de redirecionamento autorizados", use a *Callback URL* que o Supabase mostra no passo 2 (`https://<projeto>.supabase.co/auth/v1/callback`).
2. **Supabase** → Authentication → Providers → Google: ative e cole o Client ID e o Client Secret.
3. **Supabase** → Authentication → URL Configuration: confirme que `https://orbite-assistente-ia.vercel.app/auth/callback` está em *Redirect URLs*.
4. **Importante — cadastro restrito:** em Authentication → Sign In / Providers, mantenha **"Allow new users to sign up" desligado**. Assim o Google só entra em contas que você já criou (mesmo e-mail); um e-mail desconhecido é recusado.
5. **Vercel** → Settings → Environment Variables: `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` e faça um novo deploy.

## Testes

```bash
cd orbite
npm test                      # testes da rota /api/chat (Supabase e OpenRouter simulados)
TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres npm test   # inclui as funções SQL de cota
```

- `tests/chat-route.test.ts`: login, validação das mensagens, plano, cota e streaming da rota `/api/chat`.
- `tests/db/quota.test.ts`: aplica todas as migrations num Postgres limpo e testa `increment_questions_used` e `get_current_plan` (limite do plano grátis, janela de 24h, planos pagos, admin, isolamento entre usuários). Sem `TEST_DATABASE_URL` esses testes são pulados.
- O CI roda tudo, com um Postgres temporário, em cada push e Pull Request.

## Deploy na Vercel

1. Crie uma conta em [vercel.com](https://vercel.com).
2. Instale a CLI: `npm i -g vercel`.
3. Na pasta `orbite/`, rode: `vercel`.
4. Siga as instruções na tela.
5. Configure `OPENROUTER_API_KEY` no `.env.local` para desenvolvimento local e nas variáveis de ambiente da Vercel para produção; depois faça um novo deploy.
6. Acesse o link público gerado.

---

## Rotas e API

### Páginas

| Rota | Descrição |
|------|-----------|
| `/` | Chat do assistente fiscal (requer autenticação) |
| `/login` | Login |
| `/register` | Cadastro (com consentimento LGPD) |
| `/forgot-password` | Recuperação de senha |
| `/reset-password` | Redefinição de senha |
| `/auth/callback` | Callback do Supabase Auth |

### API Routes

| Endpoint | Método | Descrição |
|----------|--------|-----------|
| `/api/chat` | POST | Envia mensagem ao assistente (streaming) |
| `/api/auth/login` | POST | Autentica usuário com rate limit |
| `/api/auth/register` | POST | Cadastra novo usuário com validação de senha |
| `/api/auth/forgot-password` | POST | Envia e-mail de recuperação de senha |
| `/api/auth/logout` | POST | Encerra sessão |
| `/auth/callback` | GET | Troca código por sessão Supabase |

### Fluxo do chat

1. O usuário autenticado envia uma mensagem (opcionalmente com planilha anexada).
2. O endpoint valida auth, plano e limite de perguntas.
3. A resposta é streamada do modelo via OpenRouter.
4. Cada pergunta é contabilizada via `increment_questions_used`.
5. O cliente exibe a resposta com a `Base legal` extraída e botões de feedback (👍/👎).

---

## Design system

O projeto segue um design system restrito, documentado em [`DESIGN.md`](DESIGN.md) e no esquema do Impeccable (`.impeccable/design.json`).

**North Star:** *"O Arquivo Tributário"* — interface fiscal escura e séria para contadores e empreendedores.

- **Paleta:** fundo `#0A0A0A`, camadas `#111111` / `#1A1A1A`, único acento âmbar `#F59E0B` (≤10% de cada tela).
- **Tipografia:** stack do sistema (`-apple-system`, `'Inter'`, `BlinkMacSystemFont`, sans-serif), sem fontes externas.
- **Componentes:** botão primário âmbar, botão secundário fantasma, input elevado, card de autenticação, chips de sugestão, bolhas de chat (usuário/IA), citação de base legal, feedback 👍/👎.
- **Regras:** sem sombras projetadas (exceto modal de limite), profundidade por camadas tonais, canto máximo 12px, tudo em português do Brasil.

---

## Segurança e LGPD

- Senha enviada somente ao endpoint de autenticação por HTTPS em produção; validada pelo Supabase Auth; a aplicação não a registra em logs nem a persiste.
- Histórico de perguntas armazenado em `questions_log` com acesso restrito ao próprio usuário.
- Rate limiting de autenticação por IP (hash do IP, nunca o IP bruto).
- Auditoria de login (`login_audit`) com user_id e ip_hash.
- Senha mínima: 8 caracteres, maiúscula, minúscula, número e símbolo.
- Cadastro exige consentimento LGPD explícito.

---

## Suporte

- WhatsApp: +55 11 91247-0733
- E-mail: campelosystems@gmail.com

Links de suporte também disponíveis no cabeçalho, rodapé do input e modal de limite do app.

---

## Contribuição

Veja [CONTRIBUTING.md](CONTRIBUTING.md) para detalhes sobre como contribuir com o projeto.

---

## Licença

Privado — uso interno da Orbite.
