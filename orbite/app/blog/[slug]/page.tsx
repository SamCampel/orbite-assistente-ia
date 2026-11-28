import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { marked } from 'marked'
import { formatDate, getAllPosts, getPost } from '@/lib/blog/posts'
import BlogHeader from '../BlogHeader'
import styles from '../blog.module.css'

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return getAllPosts().map(post => ({ slug: post.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = getPost((await params).slug)
  if (!post) return {}
  return {
    title: `${post.title} — Blog do Orbite`,
    description: post.description,
    openGraph: { title: post.title, description: post.description, type: 'article' },
  }
}

export default async function PostPage({ params }: Props) {
  const post = getPost((await params).slug)
  if (!post) notFound()

  // O conteúdo vem só do repositório (lib/blog/posts.ts), nunca de visitantes.
  const html = await marked.parse(post.content.trim())

  return (
    <div className={styles.page}>
      <BlogHeader />
      <main className={styles.main}>
        <Link className={styles.back} href="/blog">← Todos os artigos</Link>
        <article className={styles.article}>
          <div className={styles.meta}>
            <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
            {post.updatedAt && <span>· atualizado em {formatDate(post.updatedAt)}</span>}
            {post.tags.map(tag => <span key={tag} className={styles.tag}>{tag}</span>)}
          </div>
          <h1>{post.title}</h1>
          <p className={styles.lead}>{post.description}</p>
          <div className={styles.content} dangerouslySetInnerHTML={{ __html: html }} />
        </article>
        <p className={styles.notice}>
          Conteúdo informativo, baseado na legislação vigente na data de publicação. Confira sempre o texto da norma e
          as regras do município ou estado do seu cliente antes de aplicar.
        </p>
        <aside className={styles.footerCta}>
          <strong>Tem uma dúvida específica?</strong>
          <p>O assistente do Orbite responde com base na lei e cita o artigo em toda resposta.</p>
          <Link className={styles.cta} href="/">Perguntar ao Orbite</Link>
        </aside>
      </main>
    </div>
  )
}
