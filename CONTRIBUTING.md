# Contribuição — Orbite Assistente Fiscal

Obrigado por se interessar em contribuir com o Orbite! Este documento explica como propor melhorias, reportar problemas e enviar alterações.

## Código de conduta

- Mantenha o tom respeitoso e colaborativo.
- Toda comunicação e documentação é em português do Brasil.
- Não invente alíquotas, prazos ou valores fiscais que não estejam na legislação publicada.

## Como contribuir

### 1. Reporte problemas (issues)

Abra uma issue no GitHub descrevendo:

- O que você esperava que acontecesse
- O que aconteceu de fato
- Passos para reproduzir (quando aplicável)
- Screenshots ou logs, se relevante

### 2. Proponha melhorias

Para novas funcionalidades, abra uma issue discutindo a ideia antes de enviar um pull request. Isso evita trabalho duplicado e alinha expectativas.

### 3. Envie um pull request

1. Faça um fork do repositório.
2. Crie uma branch a partir de `main`:

   ```bash
   git checkout -b minha-melhoria
   ```

3. Faça suas alterações e teste localmente:

   ```bash
   cd orbite
   npm install
   npm run dev
   ```

4. Commit com mensagem descritiva:

   ```bash
   git commit -m "Adiciona suporte a X no chat"
   ```

5. Envie para seu fork e abra um pull request contra `main`.

## Padrões de código

- TypeScript estrito (`strict: true` no `tsconfig.json`).
- Componentes React no App Router do Next.js.
- Estilos em CSS Modules com variáveis CSS do design system (`globals.css`).
- Mensagens e interface sempre em português do Brasil.
- Não adicionar fontes externas; usar stack do sistema (`-apple-system`, `'Inter'`, `BlinkMacSystemFont`, sans-serif).
- Não adicionar sombras projetadas a cards/inputs/bolhas; profundidade por camadas tonais.
- O único acento de cor é o âmbar (`#F59E0B`), usado com parcimônia (≤10% de cada tela).

## Revisão de pull requests

- Todos os PRs devem ser revisados antes do merge.
- Testes manuais: login, cadastro, chat com e sem planilha, limite de perguntas, logout.
- Verifique se variáveis de ambiente sensíveis não foram commitadas (`.env.local` está no `.gitignore`).

## Licença

Privado — uso interno da Orbite.