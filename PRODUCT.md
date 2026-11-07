# Product

<!-- impeccable:product-schema 1 -->

## Platform
web

## Stack
code-first

## Users
Primary user: Contador / Business Owner — Brazilian accountants and business owners needing tax compliance guidance with Simples Nacional, IBS/CBS, NFS-e. Secondary audience: Leigo (citizen) needing help understanding tax obligations.

## Product Purpose
Orbite é um assistente fiscal com IA que responde EXCLUSIVAMENTE com base na legislação tributária brasileira vigente. Diferente de assistentes genéricos, ele nunca inventa alíquotas, prazos ou valores, e sempre cita a fonte de cada resposta. Especialista em Reforma Tributária, IBS, CBS e Simples 2027. Capacidade de importar e analisar dados fiscais de planilhas (CSV, Excel).

## Positioning
Respostas com base legal garantida — cada resposta inclui 📋 Base legal: [Lei/Artigo citado]. Especialista tributário que lê planilhas fiscais. Não é um chatbot genérico.

## Product Principles
1. Nunca responda sem citar a lei, artigo ou instrução normativa
2. Se não houver base legal definida, diga: "Esta questão ainda não tem definição normativa publicada. Recomendo aguardar orientação do órgão competente."
3. Nunca invente alíquotas, prazos ou valores
4. Use linguagem clara para contadores, estruture com tópicos quando necessário
5. Ao final de CADA resposta, inclua obrigatoriamente: 📋 Base legal: [Lei/Artigo citado]

## Capabilities and Constraints
- Respostas baseadas exclusivamente na legislação publicada (EC 132/2023, LC 214/2025, Resolução CGSN 189/2026)
- IBS (substitui ICMS e ISS) e CBS (substitui PIS, Cofins e IPI)
- Simples Nacional: regime híbrido vs puro para 2027 — Resolução CGSN 189/2026
- NFS-e Nacional obrigatória a partir de setembro/2026 — LC 214/2025
- Leitura e análise de planilhas fiscais
- Cálculo de créditos fiscais e impacto nas cadeias B2B
- Prazos de transição tributária 2026–2033

## Restrictions
- Cada resposta deve incluir 📋 Base legal: [Lei/Artigo citado]
- Não inventar alíquotas, prazos ou valores que não estejam na legislação
- Modelo OpenRouter configurado via OPENROUTER_API_KEY
- Supabase Auth com rate limiting por IP
- Limite de perguntas por plano do usuário
- Suporte: WhatsApp +55 11 91247-0733, campelosystems@gmail.com

## Evidence on Hand
- Legislação: EC 132/2023, LC 214/2025, Resolução CGSN 189/2026
- Estrutura de rotas: /login, /register, /forgot-password, /reset-password, /
- API Routes: /api/chat, /api/auth/login, /api/auth/register, /api/auth/forgot-password, /api/auth/logout, /api/chat
- Componentes: AuthForm.tsx, SupportContact.tsx
- Cores: dark theme (#0A0A0A, #111111) com acentos âmbar (#F59E0B)
- Fonte: -apple-system, 'Inter', BlinkMacSystemFont, sans-serif

## Brand Commitments
- Nome 'Orbite' com 'ite' em destaque visual
- Tom de voz: não é um chatbot genérico, respostas com base legal
- Paleta: fundo escuro com acentos em âmbar
- Padrão de resposta: cita lei/artigo em cada resposta

## Accessibility & Inclusion
- Idioma PT-BR obrigatório em todo o conteúdo
- Padrão WCAG 2.1 AA como referência (contraste, navegação teclado, screen readers)