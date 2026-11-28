/**
 * Posts do blog público do Orbite (/blog).
 *
 * Para publicar um post novo: adicione um item no array POSTS.
 * - slug: parte da URL (/blog/<slug>), só letras minúsculas, números e hífens
 * - content: texto em Markdown (## subtítulos, listas, **negrito**, [links](url))
 *
 * Regra da casa (a mesma do assistente): toda afirmação sobre a lei cita a norma.
 * Quando a regra mudar, atualize o post e a data em updatedAt.
 */
export type Post = {
  slug: string
  title: string
  description: string
  publishedAt: string // AAAA-MM-DD
  updatedAt?: string
  tags: string[]
  content: string
}

export const POSTS: Post[] = [
  {
    slug: 'cronograma-reforma-tributaria-2026-2033',
    title: 'Cronograma da Reforma Tributária: o que muda de 2026 a 2033',
    description:
      'Ano a ano, quando entram a CBS, o IBS e o Imposto Seletivo e quando saem PIS, Cofins, ICMS e ISS — com a base legal de cada etapa.',
    publishedAt: '2026-11-28',
    tags: ['IBS', 'CBS', 'Transição'],
    content: `
A Reforma Tributária do consumo troca cinco tributos (PIS, Cofins, IPI, ICMS e ISS) por um **IVA dual** — a **CBS**, federal, e o **IBS**, de estados e municípios — e cria o **Imposto Seletivo**. A troca não acontece de uma vez: o calendário vai de 2026 a 2033 e está na própria Constituição (EC 132/2023), por isso só muda com nova emenda constitucional.

## As normas que você precisa conhecer

- **EC 132/2023** — cria o IBS, a CBS e o Imposto Seletivo e fixa o calendário da transição.
- **LC 214/2025** — institui os novos tributos e detalha a transição.
- **LC 227/2026** — disciplina o Comitê Gestor do IBS e o contencioso administrativo.

## 2026: ano de teste

- A CBS é calculada a **0,9%** (LC 214/2025, art. 346) e o IBS a **0,1%** (LC 214/2025, art. 343).
- Os valores podem ser compensados com o PIS/Cofins devido, para não aumentar a carga (LC 214/2025, art. 348).
- Quem cumpre as obrigações acessórias fica dispensado do recolhimento (LC 214/2025, art. 348, § 1º).
- Empresas do **Simples Nacional** ficam fora do período de teste (LC 214/2025, art. 348).
- Na prática, o ano serve para ajustar sistemas e notas fiscais: a NF-e já tem campos novos para IBS, CBS e Imposto Seletivo.

## 2027 e 2028: a CBS assume

- **PIS e Cofins deixam de existir** e a CBS passa a ser cobrada de verdade.
- O **Imposto Seletivo** começa a valer.
- O IBS continua em alíquota de teste.

## 2029 a 2032: ICMS e ISS saem aos poucos

- As alíquotas de ICMS e ISS caem gradualmente a cada ano.
- O IBS sobe na mesma proporção, para que a soma fique equivalente.
- É o período mais trabalhoso para o contador: **os dois sistemas convivem** e precisam ser apurados ao mesmo tempo.

## 2033: fim da transição

ICMS e ISS são extintos. Ficam IBS, CBS e Imposto Seletivo, em plena vigência.

## O que fazer agora

1. Confira se os cadastros de produtos e serviços dos clientes estão com a classificação correta para os novos campos da nota fiscal.
2. Para clientes do Simples Nacional, comece a avaliar a opção pelo regime híbrido em 2027 — ela depende do perfil de vendas (B2B ou B2C).
3. Acompanhe os regulamentos: a CBS e o IBS ganharam regulamentos próprios em 2026, e novas notas técnicas continuam saindo.

> **Base legal:** EC 132/2023; LC 214/2025, arts. 343, 346 e 348; LC 227/2026.
`,
  },
  {
    slug: 'nfs-e-padrao-nacional-2026',
    title: 'NFS-e de padrão nacional: o que mudou em 2026 e quem é afetado',
    description:
      'Desde janeiro de 2026 os municípios precisam aceitar a NFS-e no padrão nacional. Veja o que diz a LC 214/2025 e o que muda para o prestador de serviços.',
    publishedAt: '2026-11-28',
    tags: ['NFS-e', 'Municípios', 'Obrigações acessórias'],
    content: `
Antes, cada prefeitura definia o próprio modelo de nota fiscal de serviços — mais de 5.500 municípios, cada um com layout, sistema e regras diferentes. A Reforma Tributária usou a **NFS-e de padrão nacional** como base para a apuração do IBS e da CBS sobre serviços.

## O que a lei exige

A LC 214/2025 (art. 62) obriga os municípios e o Distrito Federal, **a partir de 1º de janeiro de 2026**, a autorizar seus contribuintes a emitir a NFS-e no padrão nacional. O município pode fazer isso de duas formas:

- usando o **emissor nacional gratuito** (portal, aplicativo ou API); ou
- mantendo um **sistema próprio**, desde que compartilhe os dados com o ambiente nacional.

O município que não aderir fica sujeito à suspensão das transferências voluntárias da União (LC 214/2025, art. 62, § 7º).

## Quem já emitia no padrão nacional

O **MEI prestador de serviços** já é obrigado a usar o emissor nacional desde setembro de 2023.

## O que muda para o prestador

- O layout da nota é único: quem atende clientes em várias cidades deixa de lidar com um sistema por prefeitura.
- Alguns municípios definiram calendários próprios para levar grupos de contribuintes ao emissor nacional. **Confira a regra do município do seu cliente.**
- Os sistemas emissores (ERP) precisam acompanhar as notas técnicas do Comitê Gestor da NFS-e, que seguem sendo publicadas.

## O que fazer agora

1. Verifique, no portal gov.br/nfse, se o município do cliente usa o emissor nacional ou um sistema próprio integrado.
2. Confirme com o fornecedor do ERP se o emissor já está no layout nacional atualizado.
3. Revise os códigos de serviço usados pelo cliente: eles alimentam a apuração do IBS e da CBS.

> **Base legal:** LC 214/2025, art. 62, *caput* e §§ 1º e 7º.
`,
  },
]

export function getAllPosts(): Post[] {
  return [...POSTS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
}

export function getPost(slug: string): Post | undefined {
  return POSTS.find(post => post.slug === slug)
}

export function formatDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('pt-BR', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  })
}
