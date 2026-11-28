import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'

// Páginas de quem ainda não entrou: um usuário já logado que abre uma delas
// vai para o app. Ficam de fora /reset-password (o link de recuperação cria
// a sessão ANTES de a pessoa digitar a nova senha) e /auth/callback.
const LOGGED_OUT_ONLY_PATHS = ['/login', '/register', '/forgot-password']

export function shouldSendLoggedInUserHome(pathname: string) {
  return LOGGED_OUT_ONLY_PATHS.some(path => pathname === path || pathname.startsWith(`${path}/`))
}

function isProtectedPath(pathname: string) {
  return pathname === '/' ||
    ['/dashboard', '/orbite', '/perguntas'].some(path => pathname === path || pathname.startsWith(`${path}/`)) ||
    pathname === '/api/chat'
}

function applySecurityHeaders(response: NextResponse, request: NextRequest, nonce: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  let supabaseOrigin = ''
  if (supabaseUrl) {
    try {
      supabaseOrigin = new URL(supabaseUrl).origin
    } catch {
      console.error('NEXT_PUBLIC_SUPABASE_URL inválida.')
    }
  }

  const csp = buildContentSecurityPolicy(nonce, supabaseOrigin)
  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  if (process.env.NODE_ENV === 'production') {
    response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload')
  }
  response.headers.set('x-nonce', nonce)
  return response
}

function buildContentSecurityPolicy(nonce: string, supabaseOrigin: string) {
  const scriptSources = [`'self'`, `'nonce-${nonce}'`, `'strict-dynamic'`]
  if (process.env.NODE_ENV !== 'production') scriptSources.push(`'unsafe-eval'`)
  return `default-src 'self'; script-src ${scriptSources.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ${supabaseOrigin}; frame-ancestors 'self'; base-uri 'self'; form-action 'self'`
}

export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
  const protocol = forwardedProtocol || request.nextUrl.protocol.replace(':', '')
  if (process.env.NODE_ENV === 'production' && protocol === 'http') {
    const secureUrl = request.nextUrl.clone()
    secureUrl.protocol = 'https:'
    return applySecurityHeaders(NextResponse.redirect(secureUrl), request, nonce)
  }

  let supabaseOrigin = ''
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      supabaseOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
    } catch {
      console.error('NEXT_PUBLIC_SUPABASE_URL inválida.')
    }
  }
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', buildContentSecurityPolicy(nonce, supabaseOrigin))
  const protectedPath = isProtectedPath(request.nextUrl.pathname)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !anonKey) {
    if (protectedPath && request.nextUrl.pathname.startsWith('/api/')) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Autenticação não está configurada.' }, { status: 503 }),
        request,
        nonce,
      )
    }
    if (protectedPath) {
      const loginUrl = request.nextUrl.clone()
      loginUrl.pathname = '/login'
      loginUrl.searchParams.set('next', request.nextUrl.pathname)
      return applySecurityHeaders(NextResponse.redirect(loginUrl), request, nonce)
    }
    return applySecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }), request, nonce)
  }

  let response = NextResponse.next({
    request: { headers: requestHeaders },
  })
  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        requestHeaders.set('cookie', request.cookies.toString())
        response = NextResponse.next({
          request: { headers: requestHeaders },
        })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  const { data: { user }, error } = await supabase.auth.getUser()
  if (error && error.name !== 'AuthSessionMissingError') {
    console.error('Falha ao validar sessão Supabase:', error)
  }

  if (protectedPath && !user) {
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Não autenticado.' }, { status: 401 }),
        request,
        nonce,
      )
    }
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/login'
    loginUrl.searchParams.set('next', request.nextUrl.pathname)
    return applySecurityHeaders(NextResponse.redirect(loginUrl), request, nonce)
  }

  if (user && shouldSendLoggedInUserHome(request.nextUrl.pathname)) {
    const homeUrl = request.nextUrl.clone()
    homeUrl.pathname = '/'
    homeUrl.search = ''
    return applySecurityHeaders(NextResponse.redirect(homeUrl), request, nonce)
  }

  return applySecurityHeaders(response, request, nonce)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
