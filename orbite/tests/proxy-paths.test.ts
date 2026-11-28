import { describe, it, expect } from 'vitest'
import { shouldSendLoggedInUserHome } from '@/proxy'

describe('usuário logado em páginas públicas', () => {
  it('login, cadastro e "esqueci a senha" mandam para o app', () => {
    expect(shouldSendLoggedInUserHome('/login')).toBe(true)
    expect(shouldSendLoggedInUserHome('/register')).toBe(true)
    expect(shouldSendLoggedInUserHome('/forgot-password')).toBe(true)
  })

  it('/reset-password NÃO redireciona: o link do e-mail já cria a sessão antes da nova senha', () => {
    expect(shouldSendLoggedInUserHome('/reset-password')).toBe(false)
  })

  it('callback de autenticação, blog e APIs não redirecionam', () => {
    expect(shouldSendLoggedInUserHome('/auth/callback')).toBe(false)
    expect(shouldSendLoggedInUserHome('/blog')).toBe(false)
    expect(shouldSendLoggedInUserHome('/api/auth/login')).toBe(false)
  })
})
