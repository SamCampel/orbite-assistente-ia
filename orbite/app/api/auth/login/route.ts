import { NextRequest, NextResponse } from 'next/server'
import { checkAuthRateLimit } from '@/lib/supabase/auth-rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  let rateLimit: Awaited<ReturnType<typeof checkAuthRateLimit>>
  try {
    rateLimit = await checkAuthRateLimit(request)
  } catch (error) {
    console.error('Falha ao verificar limite de login:', error)
    return NextResponse.json({ error: 'Autenticação temporariamente indisponível.' }, { status: 503 })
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

  if (typeof body.email !== 'string' || typeof body.password !== 'string') {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 })
  }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: body.email.trim().toLowerCase(),
      password: body.password,
    })

    if (error || !data.user || !data.user.email_confirmed_at) {
      if (data.user && !data.user.email_confirmed_at) {
        const { error: signOutError } = await supabase.auth.signOut()
        if (signOutError) console.error('Falha ao encerrar sessão não confirmada:', signOutError)
      }
      const { error: auditError } = await createAdminClient().from('login_audit').insert({
        event: 'login_failure',
        ip_hash: rateLimit.ipHash,
      })
      if (auditError) console.error('Falha ao registrar tentativa de login:', auditError)
      return NextResponse.json({ error: 'Credenciais inválidas.' }, { status: 401 })
    }

    const { error: auditError } = await createAdminClient().from('login_audit').insert({
      user_id: data.user.id,
      event: 'login_success',
      ip_hash: rateLimit.ipHash,
    })
    if (auditError) console.error('Falha ao registrar login:', auditError)

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Falha no endpoint de login:', error)
    return NextResponse.json({ error: 'Autenticação temporariamente indisponível.' }, { status: 503 })
  }
}
