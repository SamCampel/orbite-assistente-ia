import { createHmac } from 'crypto'
import { NextRequest } from 'next/server'
import { createAdminClient } from './admin'

export async function checkAuthRateLimit(request: NextRequest) {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) throw new Error('Limite de tentativas indisponível.')

  const forwardedFor = request.headers.get('x-forwarded-for')
  const ip = request.headers.get('x-real-ip') ?? forwardedFor?.split(',').pop()?.trim() ?? 'unknown'
  const ipHash = createHmac('sha256', serviceRoleKey).update(ip).digest('hex')
  const { data, error } = await createAdminClient().rpc('check_auth_rate_limit', {
    p_ip_hash: ipHash,
  })

  if (error) throw new Error('Limite de tentativas indisponível.')
  return { allowed: data === true, ipHash }
}
