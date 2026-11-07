import { createHmac } from 'crypto'
import { NextRequest } from 'next/server'
import { createAdminClient } from './admin'

export async function checkAuthRateLimit(request: NextRequest) {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY não está configurada no ambiente do servidor.')
  }

  const forwardedFor = request.headers.get('x-forwarded-for')
  const ip = request.headers.get('x-real-ip') ?? forwardedFor?.split(',').pop()?.trim() ?? 'unknown'
  const ipHash = createHmac('sha256', serviceRoleKey).update(ip).digest('hex')
  const { data, error } = await createAdminClient().rpc('check_auth_rate_limit', {
    p_ip_hash: ipHash,
  })

  if (error) {
    console.error('RPC check_auth_rate_limit falhou:', { code: error.code, message: error.message })
    throw new Error('A função check_auth_rate_limit não está disponível. Aplique a migration do Supabase.')
  }
  return { allowed: data === true, ipHash }
}
