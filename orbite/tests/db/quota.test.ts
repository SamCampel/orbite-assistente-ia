/**
 * Testes das funções SQL de cota (supabase/migrations), num Postgres real.
 *
 * Cria um banco novo, aplica supabase-stub.sql + todas as migrations em ordem
 * e chama increment_questions_used / get_current_plan como o Supabase chamaria:
 * com o papel "authenticated" e o id do usuário em auth.uid().
 *
 * Precisa de TEST_DATABASE_URL (ex.: postgres://postgres@127.0.0.1:5432/postgres).
 * Sem ela, os testes são pulados.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { Client } from 'pg'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const ADMIN_URL = process.env.TEST_DATABASE_URL
const DB_NAME = 'orbite_quota_test'
const root = path.resolve(__dirname, '..', '..')

let db: Client

async function createUser(): Promise<string> {
  const { rows } = await db.query('insert into auth.users default values returning id')
  return rows[0].id
}

/** Executa SQL como um usuário logado do Supabase. Desfaz tudo ao terminar? Não: grava, como o app real. */
async function asUser<T>(userId: string | null, role: string, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.query('begin')
  try {
    await db.query(`set local role ${role}`)
    if (userId) await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId])
    const { rows } = await db.query(sql, params)
    await db.query('commit')
    return rows as T[]
  } catch (error) {
    await db.query('rollback')
    throw error
  }
}

const ask = (userId: string, asUserId = userId) =>
  asUser<{ questions_used: number; questions_limit: number | null; questions_reset_at: Date | null }>(
    asUserId, 'authenticated',
    'select * from public.increment_questions_used($1, $2)', [userId, 'pergunta de teste'],
  ).then(r => r[0])

describe.skipIf(!ADMIN_URL)('funções de cota no banco', () => {
  beforeAll(async () => {
    const admin = new Client({ connectionString: ADMIN_URL })
    await admin.connect()
    await admin.query(`drop database if exists ${DB_NAME}`)
    await admin.query(`create database ${DB_NAME}`)
    await admin.end()

    const url = new URL(ADMIN_URL!)
    url.pathname = `/${DB_NAME}`
    db = new Client({ connectionString: url.toString() })
    await db.connect()
    await db.query('set client_min_messages = warning')

    await db.query(readFileSync(path.join(root, 'tests/db/supabase-stub.sql'), 'utf8'))
    const dir = path.join(root, 'supabase/migrations')
    for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
      await db.query(readFileSync(path.join(dir, file), 'utf8'))
    }
  }, 60_000)

  afterAll(async () => {
    await db?.end()
  })

  it('novo usuário ganha perfil e escritório no plano grátis', async () => {
    const id = await createUser()
    const [plan] = await asUser<{ plan: string }>(id, 'authenticated', 'select * from public.get_current_plan()')
    expect(plan.plan).toBe('free')
    const { rows } = await db.query('select questions_used, questions_limit from public.profiles where id = $1', [id])
    expect(rows[0]).toEqual({ questions_used: 0, questions_limit: 10 })
  })

  it('plano grátis: 10 perguntas passam e a 11ª é recusada com LIMIT_REACHED', async () => {
    const id = await createUser()
    for (let i = 1; i <= 10; i++) {
      const usage = await ask(id)
      expect(usage.questions_used).toBe(i)
      expect(usage.questions_limit).toBe(10)
    }
    await expect(ask(id)).rejects.toThrow('LIMIT_REACHED')

    const { rows } = await db.query('select count(*)::int as n from public.questions_log where user_id = $1', [id])
    expect(rows[0].n).toBe(10)
  })

  it('janela de 24h: depois que vence, a contagem recomeça do 1', async () => {
    const id = await createUser()
    await db.query(
      `update public.profiles set questions_used = 10, questions_window_started_at = now() - interval '25 hours' where id = $1`, [id])
    const usage = await ask(id)
    expect(usage.questions_used).toBe(1)
    expect(usage.questions_reset_at).not.toBeNull()
  })

  it('plano pago não tem limite', async () => {
    const id = await createUser()
    await db.query(
      `update public.organizations set plan = 'professional' where owner_id = $1`, [id])
    await db.query(`update public.profiles set questions_used = 50 where id = $1`, [id])
    const usage = await ask(id)
    expect(usage.questions_used).toBe(51)
    expect(usage.questions_limit).toBeNull()
  })

  it('admin não tem limite', async () => {
    const id = await createUser()
    await db.query(`update public.profiles set role = 'admin', questions_used = 50 where id = $1`, [id])
    const usage = await ask(id)
    expect(usage.questions_limit).toBeNull()
  })

  it('um usuário não consegue gastar a cota de outro (FORBIDDEN)', async () => {
    const vitima = await createUser()
    const atacante = await createUser()
    await expect(ask(vitima, atacante)).rejects.toThrow('FORBIDDEN')
    const { rows } = await db.query('select questions_used from public.profiles where id = $1', [vitima])
    expect(rows[0].questions_used).toBe(0)
  })

  it('visitante sem login (anon) não pode chamar a função', async () => {
    const id = await createUser()
    await expect(
      asUser(null, 'anon', 'select * from public.increment_questions_used($1, $2)', [id, 'x']),
    ).rejects.toThrow(/permission denied/)
  })

  it('usuário logado não consegue alterar o próprio limite direto na tabela', async () => {
    const id = await createUser()
    await expect(
      asUser(id, 'authenticated', 'update public.profiles set questions_limit = 9999 where id = $1', [id]),
    ).rejects.toThrow(/permission denied/)
  })
})
