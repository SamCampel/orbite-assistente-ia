'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import SupportContact from './SupportContact'
import styles from './auth-form.module.css'

type AuthMode = 'login' | 'register' | 'forgot-password' | 'reset-password'

const TITLES: Record<AuthMode, string> = {
  login: 'Entrar no Orbite',
  register: 'Criar sua conta',
  'forgot-password': 'Recuperar senha',
  'reset-password': 'Definir nova senha',
}

// O botão do Google só aparece depois que o provedor for ativado no Supabase
// (veja README > Login com Google). Assim nada quebra antes da configuração.
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true'

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (mode !== 'login') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('acesso') === 'restrito') {
      setMessage('Acesso restrito. Entre com a conta fornecida pelo administrador.')
    }
    if (params.has('error')) {
      setError('Não foi possível validar o link. Solicite um novo e-mail e tente novamente.')
    }
  }, [mode])

  async function signInWithGoogle() {
    setError('')
    setMessage('')
    setLoading(true)
    const requested = new URLSearchParams(window.location.search).get('next')
    const next = requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : '/'
    const supabase = createClient()
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    })
    if (oauthError) {
      console.error('Falha ao iniciar o login com Google:', oauthError)
      setError('Não foi possível entrar com o Google. Tente novamente ou use e-mail e senha.')
      setLoading(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (
      mode === 'register' &&
      new FormData(event.currentTarget).get('acceptedLgpd') !== 'on'
    ) {
      setError('Marque a caixa de consentimento LGPD para criar sua conta.')
      return
    }

    setLoading(true)

    try {
      if (mode === 'reset-password') {
        if (password !== confirmation) {
          setError('As senhas não conferem.')
          return
        }
        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)) {
          setError('Use uma senha com 8 caracteres, maiúscula, minúscula, número e símbolo.')
          return
        }
        const { error: updateError } = await createClient().auth.updateUser({ password })
        if (updateError) {
          setError('Não foi possível atualizar a senha. Solicite um novo link de recuperação.')
          return
        }
        setMessage('Senha atualizada. Você já pode entrar.')
        return
      }

      if (mode === 'register' && password !== confirmation) {
        setError('As senhas não conferem.')
        return
      }
      if (mode === 'register' && !PASSWORD_PATTERN.test(password)) {
        setError('Use uma senha com pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e símbolo.')
        return
      }

      const endpoint = mode === 'login'
        ? '/api/auth/login'
        : mode === 'register'
          ? '/api/auth/register'
          : '/api/auth/forgot-password'
      const body = mode === 'forgot-password' ? { email } : { email, password }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await response.json().catch(() => null)

      if (!response.ok) {
        setError(result?.error || `Não foi possível concluir a solicitação (erro ${response.status}).`)
        return
      }

      if (mode === 'login') {
        const requestedPath = new URLSearchParams(window.location.search).get('next')
        const requestedUrl = requestedPath
          ? new URL(requestedPath, window.location.origin)
          : new URL('/', window.location.origin)
        const destination = requestedUrl.origin === window.location.origin
          ? `${requestedUrl.pathname}${requestedUrl.search}${requestedUrl.hash}`
          : '/'
        window.location.assign(destination)
      } else if (mode === 'register') {
        setMessage(result?.confirmationRequired === false
          ? 'Cadastro concluído. Você já pode entrar.'
          : 'Cadastro iniciado. Confirme seu e-mail para ativar a conta e entrar.')
      } else {
        setMessage('Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.')
      }
    } catch (requestError) {
      console.error('Falha ao enviar formulário de autenticação:', requestError)
      setError('Não foi possível conectar ao serviço de autenticação.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="auth-title">
        <Link className={styles.brand} href="/" aria-label="Orbite — página inicial">
          Orb<span>ite</span>
        </Link>
        <h1 id="auth-title">{TITLES[mode]}</h1>
        <form onSubmit={submit}>
          {mode !== 'reset-password' && (
            <label>
              E-mail
              <input
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
            </label>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'reset-password') && (
            <label>
              Senha
              <input
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={8}
                value={password}
                onChange={event => setPassword(event.target.value)}
                aria-describedby={mode === 'register' || mode === 'reset-password' ? 'password-rules' : undefined}
              />
            </label>
          )}

          {(mode === 'register' || mode === 'reset-password') && (
            <label>
              Confirmar senha
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmation}
                onChange={event => setConfirmation(event.target.value)}
              />
            </label>
          )}

          {(mode === 'register' || mode === 'reset-password') && (
            <p id="password-rules" className={styles.hint}>
              Mínimo de 8 caracteres, com maiúscula, minúscula, número e símbolo.
            </p>
          )}

          {mode === 'register' && (
            <label className={styles.consent}>
              <input
                type="checkbox"
                name="acceptedLgpd"
                required
              />
              <span>Li e concordo com o tratamento dos meus dados para criação da conta, conforme a LGPD.</span>
            </label>
          )}

          {error && <p className={styles.error} role="alert">{error}</p>}
          {message && <p className={styles.message} role="status">{message}</p>}

          <button className={styles.submit} type="submit" disabled={loading}>
            {loading ? 'Aguarde...' : mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta' : mode === 'forgot-password' ? 'Enviar link' : 'Atualizar senha'}
          </button>
        </form>

        {GOOGLE_ENABLED && mode === 'login' && (
          <>
            <div className={styles.divider} role="separator"><span>ou</span></div>
            <button className={styles.google} type="button" onClick={signInWithGoogle} disabled={loading}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 48 48">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"/>
                <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"/>
              </svg>
              Entrar com Google
            </button>
          </>
        )}

        <nav className={styles.links} aria-label="Opções de autenticação">
          {mode === 'login' && (
            <>
              <Link href="/forgot-password">Esqueci minha senha</Link>
            </>
          )}
          {mode === 'register' && <Link href="/login">Já tenho uma conta</Link>}
          {mode === 'forgot-password' && <Link href="/login">Voltar ao login</Link>}
          {mode === 'reset-password' && <Link href="/login">Ir para o login</Link>}
        </nav>
        <SupportContact variant="auth" />
      </section>
    </main>
  )
}
