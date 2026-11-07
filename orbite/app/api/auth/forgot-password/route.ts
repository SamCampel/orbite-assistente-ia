import { NextRequest, NextResponse } from 'next/server'
import { checkAuthRateLimit } from '@/lib/supabase/auth-rate-limit'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  let rateLimit: Awaited<ReturnType<typeof checkAuthRateLimit>>
  try {
    rateLimit = await checkAuthRateLimit(request)
  } catch (error) {
    console.error('Falha ao verificar limite de recuperação:', error)
    return NextResponse.json({ error: 'Recuperação temporariamente indisponível.' }, { status: 503 })
  }

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas. Tente novamente em 15 minutos.', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': '900' } },
    )
  }

  let body: { email?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 })
  }

  if (typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
  }

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(body.email.trim().toLowerCase(), {
      redirectTo: new URL('/auth/callback?next=/reset-password', request.url).toString(),
    })

    if (error) {
      console.error('Falha ao enviar e-mail de recuperação:', error)
      return NextResponse.json({ error: 'Não foi possível enviar o e-mail de recuperação.' }, { status: 503 })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Falha no endpoint de recuperação:', error)
    return NextResponse.json({ error: 'Recuperação temporariamente indisponível.' }, { status: 503 })
  }
}
