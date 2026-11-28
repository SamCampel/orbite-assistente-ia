import type { Metadata } from 'next'
import Link from 'next/link'
import { formatDate, getAllPosts } from '@/lib/blog/posts'
import BlogHeader from './BlogHeader'
import styles from './blog.module.css'

export const metadata: Metadata = {
  title: 'Blog do Orbite — Reforma Tributária explicada com base legal',
  description: 'Respostas para as dúvidas mais frequentes de contadores sobre IBS, CBS, Simples Nacional e NFS-e, sempre citando a lei.',
}

export default function BlogPage() {
  const posts = getAllPosts()
  return (
    <div className={styles.page}>
      <BlogHeader />
      <main className={styles.main}>
        <section className={styles.intro}>
          <h1>Reforma Tributária, sem achismo</h1>
          <p>Respostas para as dúvidas mais frequentes de contadores sobre IBS, CBS, Simples Nacional e NFS-e. Toda afirmação cita a norma.</p>
        </section>
        <ul className={styles.list}>
          {posts.map(post => (
            <li key={post.slug}>
              <Link className={styles.card} href={`/blog/${post.slug}`}>
                <div className={styles.meta}>
                  <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                  {post.tags.map(tag => <span key={tag} className={styles.tag}>{tag}</span>)}
                </div>
                <h2>{post.title}</h2>
                <p>{post.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
