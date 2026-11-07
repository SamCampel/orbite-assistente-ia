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
5. Adicione a variável de ambiente `OPENROUTER_API_KEY` no painel da Vercel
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

As migrations criam profiles com limite padrão de 10 perguntas, histórico, auditoria, rate limit de autenticação, RLS e a função SQL atômica que reserva e registra cada pergunta. O limite de perguntas é renovado a cada 15 horas, a partir da primeira pergunta da janela. Administradores (`role = 'admin'`) não têm limite de uso. Os limites podem ser ajustados por um administrador diretamente no Supabase; o usuário não tem permissão para alterar o próprio limite.

O fluxo do chat e as rotas de autenticação exigem as variáveis Supabase. A senha é enviada somente ao endpoint de autenticação por HTTPS em produção e validada pelo Supabase Auth; a aplicação não a registra em logs nem a persiste. Para respeitar a LGPD, o histórico de perguntas é armazenado em `questions_log` com acesso restrito ao próprio usuário.

## Fluxos manuais

- Cadastro: `/register` → confirmar o e-mail recebido → login em `/login`.
- Recuperação: `/forgot-password` → abrir o link enviado → definir senha em `/reset-password`.
- Limite: enviar perguntas até o contador atingir o limite; novas perguntas são negadas no servidor e mostram quando o limite será renovado, após 15 horas.
- Logout: botão **Sair** no cabeçalho, seguido de redirecionamento para `/login`.

Configure as variáveis de ambiente e aplique a migration antes dos testes. Nenhuma migration é aplicada automaticamente ao banco remoto.
