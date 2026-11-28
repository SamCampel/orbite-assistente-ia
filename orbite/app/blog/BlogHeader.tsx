import Link from 'next/link'
import styles from './blog.module.css'

export default function BlogHeader() {
  return (
    <header className={styles.header}>
      <Link className={styles.brand} href="/blog">
        Orb<span>ite</span><small>Blog</small>
      </Link>
      <Link className={styles.cta} href="/">Abrir o assistente</Link>
    </header>
  )
}
