import styles from './support-contact.module.css'

type SupportContactProps = {
  variant?: 'header' | 'footer' | 'auth' | 'modal'
}

export default function SupportContact({ variant = 'footer' }: SupportContactProps) {
  return (
    <div className={`${styles.contacts} ${styles[variant]}`} aria-label="Canais de suporte">
      <a
        href="https://wa.me/5511912470733"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Falar com o Suporte pelo WhatsApp"
      >
        Falar com o Suporte
      </a>
      <a href="mailto:campelosystems@gmail.com" aria-label="Enviar e-mail para o suporte">
        Enviar E-mail
      </a>
    </div>
  )
}
