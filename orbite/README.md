# Orbite — Assistente Fiscal

Assistente fiscal com IA para a Reforma Tributária brasileira.

## Como rodar localmente

1. Instale as dependências:
```bash
npm install
```

2. Copie o arquivo de variáveis de ambiente:
```bash
cp .env.example .env.local
```

3. Abra o `.env.local` e adicione sua chave do OpenRouter:
```
OPENROUTER_API_KEY=sk-or-sua-chave-aqui
```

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
