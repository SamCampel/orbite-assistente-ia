---
name: Orbite — Assistente Fiscal
description: Assistente fiscal com IA para a Reforma Tributária brasileira
colors:
  primary: "#F59E0B"
  primary-hover: "#D97706"
  primary-light: "#FCD34D"
  primary-tint: "rgba(245,158,11,0.12)"
  primary-border: "rgba(245,158,11,0.25)"
  neutral-bg: "#0A0A0A"
  neutral-bg-light: "#111111"
  surface-elevated: "#1A1A1A"
  surface-glass: "rgba(255,255,255,0.04)"
  text-primary: "#F5F5F5"
  text-secondary: "#A3A3A3"
  text-muted: "#666666"
  border-light: "rgba(255,255,255,0.06)"
  border-strong: "rgba(255,255,255,0.1)"
  border-glass: "rgba(255,255,255,0.08)"
typography:
  body:
    fontFamily: "-apple-system, 'Inter', BlinkMacSystemFont, sans-serif"
    fontSize: 14px
    lineHeight: 1.65
    fontWeight: 400
  label:
    fontFamily: "-apple-system, 'Inter', BlinkMacSystemFont, sans-serif"
    fontSize: 11px
    lineHeight: 1.5
    fontWeight: 500
    letterSpacing: 0.05em
    textTransform: uppercase
  display:
    fontFamily: "-apple-system, 'Inter', BlinkMacSystemFont, sans-serif"
    fontSize: 20px
    lineHeight: 1.25
    fontWeight: 600
    letterSpacing: -0.02em
rounded:
  md: "12px"
  sm: "8px"
  xs: "6px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#0A0A0A"
    rounded: "{rounded.sm}"
    padding: "9px 11px"
    fontWeight: 600
    typography: "{typography.body}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text-primary}"
    border: "1px {colors.border-strong}"
    rounded: "{rounded.md}"
  input-field:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text-primary}"
    border: "1px {colors.border-strong}"
    rounded: "{rounded.md}"
    padding: "9px 11px"
  card:
    backgroundColor: "{colors.neutral-bg-light}"
    border: "1px {colors.border-strong}"
    rounded: "{rounded.md}"
    padding: "28px"
  chip:
    backgroundColor: "{colors.primary-tint}"
    border: "1px {colors.primary-border}"
    textColor: "{colors.primary-light}"
    rounded: "20px"
    padding: "5px 12px"

---

# Design System: Orbite — Assistente Fiscal

## Overview

**Creative North Star: "O Arquivo Tributário"**

Interface fiscal escura e séria, construída para contadores e empreendedores que precisam de respostas com base legal garantida. A paleta é restrita: fundo neutro escuro (#0A0A0A), superfícies camadas em cinzas profundos, e um único acento âmbar (#F59E0B) que carrega toda a carga expressiva da marca. O âmbar aparece como botão de envio, destaque da palavra "ite" no logotipo, chip de status e alertas de base legal — nunca disperso.

A filosofia visual é a do documento oficial: informações hierárquicas, sem decoração gratuita, confiança transmitida através de clareza tipográfica e tom de voz institucional em português do Brasil.

**Key Characteristics:**
- Fundo escuro com sobreposições sutis de vidro (glass) e camadas elevadas
- Um único acento âmbar em ≤10% de cada tela
- Tipografia sistema (-apple-system / Inter), sem fontes externas
- Bordas finas, sem sombras; profundidade por tonalidade de superfície
- Bordas arredondadas moderadas (12px máx)

## Colors

A paleta é deliberadamente restrita. O âmbar (#F59E0B) é a única cor saturada e funciona como ponto de ação, destaque de marca e sinal de base legal. Tudo o mais é neutro escuro, camada por camada.

### Primary
- **Âmbar fiscal** (#F59E0B): botão principal (send), hover do botão secundário, logotipo "ite", acentos de estado, alerta de limite. Usado com parcimônia; raro é o ponto.
- **Âmbar suave** (#FCD34D): texto de feedback positivo, citations de base legal, borda do botão de envio em focus.

### Secondary (omitido)
O projeto não possui cor secundária saturada. O âmbar é o único acento.

### Tertiary (omitido)
Não aplicável.

### Neutral
- **Negro profundo** (#0A0A0A): fundo da página (neutral-bg).
- **Cinza carvão** (#111111): cards, modal, superfície principal (neutral-bg-light).
- **Cinza elevado** (#1A1A1A): inputs, áreas de interação secundária (surface-elevated).
- **Texto primário** (#F5F5F5): corpo da mensagem, títulos (text-primary).
- **Texto secundário** (#A3A3A3): rótulos, legendas, contador de perguntas (text-secondary).
- **Texto muted** (#666666): placeholders, hints, estado desabilitado (text-muted).
- **Borda clara** (rgba(255,255,255,0.06)): divisórias sutis (border-light).
- **Borda forte** (rgba(255,255,255,0.1)): cards, inputs (border-strong).
- **Borda glass** (rgba(255,255,255,0.08)): bolhas de IA, sugestões (border-glass).

**The One Accent Rule.** O âmbar ocupa no máximo 10% da superfície de qualquer tela. Sua raridade é o ponto: quando aparece, significa ação ou informação fiscal com base legal.

## Typography

**Display Font:** -apple-system, 'Inter', BlinkMacSystemFont, sans-serif (sistema)
**Body Font:** -apple-system, 'Inter', BlinkMacSystemFont, sans-serif (sistema)

**Character:** Sem serifas, neutro, legível em tamanhos pequenos. Sem fontes externas — a identidade vem da restrição cromática, não da tipografia.

### Hierarchy
- **Display** (600, 20px, 1.25 line-height, letter-spacing -0.02em): títulos principais (ex: "Assistente Fiscal Orbite", h1 de autenticação).
- **Body** (400, 14px, 1.65 line-height): texto das bolhas de chat, parágrafos introdutórios.
- **Label** (500, 11px, 1.5 line-height, letter-spacing 0.05em, uppercase): rótulos de campo, tag de sugestão, footer de bolha.
- **Mono:** não utilizado no sistema atual.

**The System Stack Rule.** Nunca carregar fontes externas (Google Fonts, icon fonts). Toda tipografia vem do stack do sistema; a diferença entre hierarquias é feita por peso, tamanho e espaçamento, nunca por família.

## Layout

Modelo espacial simples e restrito: coluna única centralizada no chat, cabeçalho fixo com blur, área de input fixa na base. Não há grid de múltiplas colunas.

- Container do chat: largura máxima 780px, centralizado com margin-left auto para mensagens do usuário.
- Padding geral: 24px (lg) em desktop, 14px (sm) em mobile abaixo de 600px.
- Input area: largura máxima 860px, margem automática.
- Espaçamento entre blocos de mensagem: 20px (lg).
- Header: altura flexível (flex-shrink: 0), padding 14px 24px, borda inferior sutil.
- Diff banner: lista horizontal scrollável em telas pequenas, sem quebra de linha.

### Named Rules
**The Single Column Rule.** O chat nunca se divide em colunas. Uma única coluna central, leitura de cima para baixo, sem rails ou barras laterais.

## Elevation & Depth

O sistema é plano por padrão. Não existem sombras projetadas (box-shadow) exceto no modal de limite (0 16px 48px rgba(0,0,0,0.45)). Profundidade é construída por camadas tonais:

- Fundo principal: #0A0A0A
- Cards e superfícies elevadas: #111111
- Inputs e áreas secundárias: #1A1A1A
- Overlays de vidro: rgba(255,255,255,0.04) com borda rgba(255,255,255,0.08) e blur 12px no header

**The Flat-By-Default Rule.** Superfícies são planas em repouso. Profundidade vem de sobreposição tonal (camada sobre camada), nunca de sombra projetada. A única exceção é o modal de limite, onde a sombra comunica sobreposição sobre o resto da interface.

## Shapes

Cantos arredondados moderados, nunca extremos. Estratégia de corner:

- 12px (md): bolhas de mensagem, cards, modal, área de input
- 8px (sm): ícones de logotipo, botões de envio/upload, badges
- 6px (xs): citações de base legal, feedback buttons
- 20px (pill): badge "Assistente Fiscal" no header

Bordas são finas (1px), quase imperceptíveis, em tons de branco com baixa opacidade (0.06 a 0.25). Nenhum componente usa bordas grossas ou sombras de contorno.

**The Soft Corner Rule.** Raio máximo 12px. Nada é totalmente circular exceto o ponto de animação (dot, 6px). O arredondamento comunica suavidade sem brincar com a seriedade do contexto fiscal.

## Components

### Buttons
- **Shape:** cantos 8px (sm), preenchimento sólido.
- **Primary (send):** fundo âmbar (#F59E0B), texto #0A0A0A, peso 600, hover para #D97706, active escala 0.95. Focus visível com outline âmbar 2px, offset 3px.
- **Secondary / Ghost:** fundo surface-elevated (#1A1A1A), borda 1px border-strong, texto text-sec, hover muda cor do texto para text-primary e borda para primary-border. Logout, fechar alerta, × de fechar.
- **Toggle states:** disabled fica em elevated com cursor not-allowed e cor muted.

### Cards / Containers
- **Corner Style:** 12px (md).
- **Background:** #111111 (card), com borda 1px border-strong.
- **Shadow Strategy:** plano, sem sombra (exceto modal).
- **Border:** 1px rgba(255,255,255,0.1).
- **Internal Padding:** 28px (card de autenticação), 24px (área do chat).

### Inputs / Fields
- **Style:** fundo surface-elevated (#1A1A1A), borda 1px border-strong, raio 8px, texto text-primary, padding 9px 11px, altura mínima 40px.
- **Focus:** borda muda para primary-border (âmbar 25%), outline âmbar 2px com offset 2px (focus-visible).
- **Error / Disabled:** erro em vermelho (#f87171); disabled em background elevated com cursor not-allowed.

### Navigation
Não há navegação global além do header com: logotipo, tagline (oculto em mobile), contador de perguntas, badge "Assistente Fiscal", botão Sair, e links de suporte (WhatsApp, E-mail). Links de autenticação (Esqueci minha senha, Criar conta, Já tenho uma conta) aparecem no rodapé do card de auth.

### Suggestion Chips (componente distintivo)
- **Style:** fundo glass (rgba(255,255,255,0.04)), borda 1px glass-border, raio 10px, padding 11px 13px, texto à esquerda.
- **Hover:** fundo muda para primary-tint, borda para primary-border.
- **Estrutura:** label em âmbar (10px, uppercase, letter-spacing 0.05em), texto em text-primary (12px).

### Message Bubbles
- **AI:** fundo glass (#rgba(255,255,255,0.04)), borda glass-border, raio 12px com canto inferior esquerdo 4px.
- **User:** fundo primary-tint, borda primary-border, texto text-primary, alinhado à direita, raio com canto inferior direito 4px.
- **Citation:** badge pequeno, fundo primary-tint opaco, borda primary-border, raio 6px, fonte 11px, texto primary-light.
- **Feedback:** botões 👍 / 👎, fundo glass, raio 6px, hover muda borda e cor.

## Do's and Don'ts

### Do:
- **Do** use o âmbar (#F59E0B) apenas para ação principal, logotipo "ite", citation de base legal e alertas — máximo 10% da tela.
- **Do** mantenha todo o texto em português do Brasil (PT-BR).
- **Do** use apenas stack de fontes do sistema; nunca carregue fontes externas.
- **Do** exiba "📋 Base legal: [Lei/Artigo]" no final de cada resposta do assistente.

### Don't:
- **Don't** adicione sombras projetadas a cards, inputs ou bolhas; profundidade vem de camadas tonais.
- **Don't** use mais de uma cor saturada; o âmbar é o único acento.
- **Don't** divida o chat em colunas ou rails laterais.
- **Don't** invente alíquotas, prazos ou valores que não estejam na legislação publicada.