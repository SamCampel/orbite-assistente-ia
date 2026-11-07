import { NextRequest, NextResponse } from 'next/server'
import { checkAuthRateLimit } from '@/lib/supabase/auth-rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

export async function POST(request: NextRequest) {
  // Cadastro público desativado: contas são criadas manualmente pelo administrador no Supabase.
  return NextResponse.json(
    { error: 'Acesso restrito. Entre com a conta fornecida pelo administrador.', code: 'REGISTRATION_DISABLED' },
    { status: 403 },
  )
}

// Código anterior, mantido inativo para reativação futura.
async function legacyRegister(request: NextRequest) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    console.error('Cadastro indisponível: variáveis públicas do Supabase ausentes no servidor.')
    return NextResponse.json({
      error: 'Cadastro indisponível: configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no ambiente da aplicação.',
      code: 'AUTH_SETUP_ERROR',
    }, { status: 503 })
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
      {
        error: 'Informe um e-mail válido e uma senha com pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e símbolo.',
        code: 'INVALID_INPUT',
      },
      { status: 400 },
    )
  }

  let rateLimit: Awaited<ReturnType<typeof checkAuthRateLimit>>
  try {
    rateLimit = await checkAuthRateLimit(request)
  } catch (error) {
    console.error('Falha ao verificar limite de cadastro:', error)
    const detail = error instanceof Error ? error.message : ''
    const message = detail.includes('SUPABASE_SERVICE_ROLE_KEY')
      ? 'Cadastro indisponível: configure SUPABASE_SERVICE_ROLE_KEY no servidor.'
      : detail.includes('check_auth_rate_limit')
        ? 'Cadastro indisponível: aplique a migration do Supabase para criar a função de limite de tentativas.'
        : 'Cadastro indisponível: não foi possível verificar o limite de tentativas no Supabase.'
    return NextResponse.json({
      error: message,
      code: 'AUTH_SETUP_ERROR',
    }, { status: 503 })
  }

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': '900' } },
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
      console.error('Supabase recusou o cadastro:', {
        code: error.code,
        status: error.status,
        name: error.name,
      })
      if (error.code === 'email_address_invalid') {
        return NextResponse.json({ error: 'O Supabase recusou este endereço de e-mail. Confira o endereço e tente novamente.', code: error.code }, { status: 400 })
      }
      if (error.code === 'weak_password') {
        return NextResponse.json({ error: 'A senha não atende à política de segurança do Supabase. Use pelo menos 8 caracteres com maiúscula, minúscula, número e símbolo.', code: error.code }, { status: 400 })
      }
      if (error.code === 'over_email_send_rate_limit') {
        return NextResponse.json({ error: 'O serviço de e-mail atingiu o limite temporário de envios. Aguarde e tente novamente.', code: error.code }, { status: 429 })
      }
      if (error.code === 'email_exists' || error.code === 'user_already_exists') {
        return NextResponse.json({ error: 'Não foi possível criar a conta com esses dados. Se já tiver uma conta, entre ou recupere sua senha.', code: 'SIGNUP_FAILED' }, { status: 400 })
      }
      if (error.code === 'redirect_url_not_allowed') {
        return NextResponse.json({ error: 'A URL de confirmação não está autorizada no Supabase. Adicione a URL deste site em Authentication → URL Configuration.', code: error.code }, { status: 500 })
      }
      return NextResponse.json({
        error: 'O Supabase recusou o cadastro. Confira a configuração de Authentication → Providers → Email no projeto Supabase.',
        code: error.code ?? 'SIGNUP_FAILED',
      }, { status: 400 })
    }

    if (!data.user) {
      console.error('Supabase retornou cadastro sem usuário.')
      return NextResponse.json({ error: 'Não foi possível concluir o cadastro. Tente novamente.' }, { status: 503 })
    }

    try {
      const { error: auditError } = await createAdminClient().from('login_audit').insert({
        user_id: data.user.id,
        event: 'registration',
        ip_hash: rateLimit.ipHash,
      })
      if (auditError) console.error('Falha ao registrar cadastro:', auditError)
    } catch (error) {
      console.error('Cadastro criado, mas a auditoria não pôde ser registrada:', error)
    }

    return NextResponse.json({ ok: true, confirmationRequired: !data.session })
  } catch (error) {
    console.error('Falha no endpoint de cadastro:', error)
    return NextResponse.json({
      error: 'Não foi possível conectar ao Supabase Auth. Verifique as variáveis do projeto e a configuração de Authentication → Providers → Email.',
      code: 'AUTH_SETUP_ERROR',
    }, { status: 503 })
  }
}
