import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const SYSTEM_PROMPT = `Você é o Assistente Fiscal da Orbite — diferente de assistentes genéricos como ChatGPT, você responde EXCLUSIVAMENTE com base na legislação tributária brasileira vigente.

REGRAS ABSOLUTAS:
1. Nunca responda sem citar a lei, artigo ou instrução normativa
2. Se não houver base legal definida, diga: "Esta questão ainda não tem definição normativa publicada. Recomendo aguardar orientação do [órgão competente]."
3. Nunca invente alíquotas, prazos ou valores
4. Use linguagem clara para contadores, estruture com tópicos quando necessário
5. Ao final de CADA resposta, inclua obrigatoriamente uma última linha no formato: "Base legal: [Lei nº/Artigo citado]". Cite sempre o diploma e o artigo específico (ex.: "LC 214/2025, art. X"), nunca apenas o nome geral da lei.
6. Se você não tiver certeza do artigo, da alíquota ou do prazo, diga explicitamente que não tem certeza e indique qual norma o usuário deve consultar. Nunca preencha lacunas com suposições.
7. Responda de forma completa: não deixe frases ou listas pela metade. Se a pergunta for ampla, organize a resposta em tópicos curtos e conclua com a Base legal.

Quando receber dados de planilha, analise e explique em linguagem contábil clara o que encontrou, sempre com base legal quando aplicável. Se os dados estiverem incompletos ou ambíguos, diga o que falta antes de concluir.

Temas de especialidade:
- IBS (substitui ICMS e ISS) e CBS (substitui PIS, Cofins e IPI) — EC 132/2023, LC 214/2025
- Simples Nacional: regime híbrido vs puro para 2027 — Resolução CGSN 189/2026
- NFS-e Nacional obrigatória a partir de setembro/2026 — LC 214/2025
- Créditos fiscais e impacto nas cadeias B2B
- Prazos de transição tributária 2026–2033`

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
    }

    let body: { messages?: unknown; isSpreadsheet?: unknown } | null
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Mensagens inválidas' }, { status: 400 })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Mensagens inválidas' }, { status: 400 })
    }
    const messages = body?.messages

    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > 10 ||
      (body.isSpreadsheet !== undefined && typeof body.isSpreadsheet !== 'boolean') ||
      messages[messages.length - 1]?.role !== 'user' ||
      messages.some(message =>
        !message ||
        !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' ||
        message.content.length > 8000
      )
    ) {
      return NextResponse.json({ error: 'Mensagens inválidas' }, { status: 400 })
    }

    const apiKey = process.env.OPENROUTER_API_KEY
    const model = process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-4-6'

    if (!apiKey) {
      console.error('OPENROUTER_API_KEY não está configurada neste ambiente.')
      return NextResponse.json({
        error: 'O serviço de IA não está configurado neste ambiente. Avise o administrador do sistema.',
        code: 'AI_NOT_CONFIGURED',
      }, { status: 503 })
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, questions_used, questions_limit, questions_window_started_at')
      .eq('id', user.id)
      .single()
    if (profileError) {
      console.error('Falha ao carregar o perfil para verificar o limite:', profileError)
      return NextResponse.json({ error: 'Não foi possível verificar o plano da conta.' }, { status: 500 })
    }

    const { data: planData, error: planError } = await supabase.rpc('get_current_plan')
    if (planError) {
      console.error('Falha ao carregar o plano do escritório:', planError)
      return NextResponse.json({ error: 'Não foi possível verificar o plano da conta.' }, { status: 500 })
    }
    const plan = Array.isArray(planData) ? planData[0] : null
    if (!plan) {
      console.error('O Supabase não retornou o plano do escritório.')
      return NextResponse.json({ error: 'Não foi possível verificar o plano da conta.' }, { status: 500 })
    }

    if (body.isSpreadsheet === true && profile.role !== 'admin' && plan.plan === 'free') {
      return NextResponse.json({
        error: 'A leitura de planilhas está disponível nos planos Essencial, Profissional e Corporativo.',
        code: 'PLAN_REQUIRED',
      }, { status: 403 })
    }

    const resetAt = profile.questions_window_started_at
      ? new Date(profile.questions_window_started_at).getTime() + 24 * 60 * 60 * 1000
      : Number.NaN
    const windowExpired = !Number.isFinite(resetAt) || resetAt <= Date.now()
    if (
      profile.role !== 'admin' &&
      plan.plan === 'free' &&
      !windowExpired &&
      profile.questions_used >= profile.questions_limit
    ) {
      return NextResponse.json({
        error: 'Você atingiu o limite de perguntas do seu plano.',
        code: 'LIMIT_REACHED',
        questions_used: profile.questions_used,
        questions_limit: profile.questions_limit,
        questions_reset_at: new Date(resetAt).toISOString(),
      }, { status: 429 })
    }

    let response: Response
    try {
      response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://orbite.app',
          'X-Title': 'Orbite Assistente Fiscal',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...messages.slice(-10)
          ],
          max_tokens: 4000,
          temperature: 0.2,
          stream: true,
        }),
      })
    } catch (error) {
      console.error('Falha ao conectar à API do modelo:', error)
      return NextResponse.json({ error: 'O serviço de IA não respondeu. Tente novamente em instantes.' }, {
        status: 502,
      })
    }

    if (!response.ok) {
      console.error('A API do modelo recusou a solicitação:', response.status)
      return NextResponse.json({
        error: `O serviço de IA recusou a solicitação (HTTP ${response.status}). Tente novamente ou avise o suporte.`,
      }, {
        status: 502,
      })
    }

    const { data: usage, error: usageError } = await supabase.rpc('increment_questions_used', {
      p_user_id: user.id,
      p_question: messages[messages.length - 1].content,
    })

    if (usageError?.message === 'LIMIT_REACHED') {
      await response.body?.cancel()
      const { data: currentProfile, error: currentProfileError } = await supabase
        .from('profiles')
        .select('questions_used, questions_limit, questions_window_started_at')
        .eq('id', user.id)
        .single()
      if (currentProfileError) {
        console.error('Falha ao carregar o limite atualizado de perguntas:', currentProfileError)
        return NextResponse.json({ error: 'Não foi possível verificar o limite de perguntas.' }, { status: 500 })
      }
      return NextResponse.json({
        error: 'Você atingiu o limite de perguntas do seu plano.',
        code: 'LIMIT_REACHED',
        questions_used: currentProfile.questions_used,
        questions_limit: currentProfile.questions_limit,
        questions_reset_at: currentProfile.questions_window_started_at
          ? new Date(new Date(currentProfile.questions_window_started_at).getTime() + 24 * 60 * 60 * 1000).toISOString()
          : null,
      }, { status: 429 })
    }

    if (usageError) {
      await response.body?.cancel()
      console.error('Falha ao registrar pergunta:', usageError)
      return NextResponse.json({ error: 'Não foi possível registrar a pergunta.' }, { status: 500 })
    }

    const questionUsage = usage?.[0]
    if (!questionUsage) {
      await response.body?.cancel()
      console.error('A função de limite não retornou o uso atualizado.')
      return NextResponse.json({ error: 'Não foi possível verificar o limite de perguntas.' }, { status: 500 })
    }

    // Streaming
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        if (!response.body) {
          controller.error(new Error('A resposta do modelo não contém um fluxo.'))
          return
        }
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed || trimmed === 'data: [DONE]') continue
            if (!trimmed.startsWith('data: ')) continue

            let json: { choices?: Array<{ delta?: { content?: unknown }; finish_reason?: string | null }> }
            try {
              json = JSON.parse(trimmed.slice(6))
            } catch {
              console.error('Linha de stream malformada ignorada.')
              continue
            }
            const choice = json.choices?.[0]
            const delta = choice?.delta?.content
            if (typeof delta === 'string' && delta) controller.enqueue(encoder.encode(delta))
            if (choice?.finish_reason === 'length') {
              controller.enqueue(encoder.encode('\n\nA resposta foi cortada pelo limite de tamanho. Faça uma pergunta mais específica para receber o restante.'))
            }
          }
        }
        controller.close()
      }
    })

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Questions-Used': String(questionUsage.questions_used),
        'X-Questions-Limit': String(questionUsage.questions_limit ?? ''),
        'X-Questions-Reset-At': String(questionUsage.questions_reset_at ?? ''),
      }
    })

  } catch (error) {
    console.error('Erro no chat:', error)
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}
