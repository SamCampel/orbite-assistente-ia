import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST() {
  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Falha ao encerrar sessão:', error)
    return NextResponse.json({ error: 'Não foi possível encerrar a sessão.' }, { status: 503 })
  }
}
