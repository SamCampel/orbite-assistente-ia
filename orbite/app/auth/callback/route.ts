import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const requestedPath = request.nextUrl.searchParams.get('next')
  const requestedUrl = new URL(requestedPath || '/', request.url)
  const nextUrl = requestedUrl.origin === request.nextUrl.origin
    ? requestedUrl
    : new URL('/', request.url)

  if (code) {
    try {
      const supabase = await createClient()
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) return NextResponse.redirect(nextUrl)
      console.error('Falha ao validar callback de autenticação:', error)
    } catch (error) {
      console.error('Falha no callback de autenticação:', error)
    }
  }

  return NextResponse.redirect(new URL('/login?error=callback', request.url))
}
