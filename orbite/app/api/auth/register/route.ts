import { NextRequest, NextResponse } from 'next/server'
import { checkAuthRateLimit } from '@/lib/supabase/auth-rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

export async function POST(request: NextRequest) {
  let rateLimit: Awaited<ReturnType<typeof checkAuthRateLimit>>
  try {
    rateLimit = await checkAuthRateLimit(request)
  } catch (error) {
    console.error('Falha ao verificar limite de cadastro:', error)
    return NextResponse.json({ error: 'Cadastro temporariamente indisponível.' }, { status: 503 })
  }

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas. Tente novamente em 15 minutos.', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': '900' } },
    )
  }

  let body: { email?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 })
  }

  if (
    typeof body.email !== 'string' ||
    !EMAIL_PATTERN.test(body.email.trim()) ||
    typeof body.password !== 'string' ||
    !PASSWORD_PATTERN.test(body.password)
  ) {
    return NextResponse.json(
      { error: 'Informe um e-mail válido e uma senha com 8 caracteres, maiúscula, minúscula, número e símbolo.' },
      { status: 400 },
    )
  }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signUp({
      email: body.email.trim().toLowerCase(),
      password: body.password,
      options: { emailRedirectTo: new URL('/auth/callback', request.url).toString() },
    })

    if (error) {
      return NextResponse.json({ error: 'Não foi possível concluir o cadastro. Verifique os dados e tente novamente.' }, { status: 400 })
    }

    if (data.user) {
      const { error: auditError } = await createAdminClient().from('login_audit').insert({
        user_id: data.user.id,
        event: 'registration',
        ip_hash: rateLimit.ipHash,
      })
      if (auditError) console.error('Falha ao registrar cadastro:', auditError)
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Falha no endpoint de cadastro:', error)
    return NextResponse.json({ error: 'Cadastro temporariamente indisponível.' }, { status: 503 })
  }
}
