import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const SYSTEM_PROMPT = `Você é o Assistente Fiscal da Orbite — diferente de assistentes genéricos como ChatGPT, você responde EXCLUSIVAMENTE com base na legislação tributária brasileira vigente.

REGRAS ABSOLUTAS:
1. Nunca responda sem citar a lei, artigo ou instrução normativa
2. Se não houver base legal definida, diga: "Esta questão ainda não tem definição normativa publicada. Recomendo aguardar orientação do [órgão competente]."
3. Nunca invente alíquotas, prazos ou valores
4. Use linguagem clara para contadores, estruture com tópicos quando necessário
5. Ao final de CADA resposta, inclua obrigatoriamente: 📋 Base legal: [Lei/Artigo citado]

Quando receber dados de planilha, analise e explique em linguagem contábil clara o que encontrou, sempre com base legal quando aplicável.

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

    let body: { messages?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Mensagens inválidas' }, { status: 400 })
    }
    const messages = body?.messages

    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > 10 ||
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
      return NextResponse.json({ error: 'Chave de API não configurada' }, { status: 500 })
    }

    const { data: usage, error: usageError } = await supabase.rpc('increment_questions_used', {
      p_user_id: user.id,
      p_question: messages[messages.length - 1].content,
    })

    if (usageError?.message === 'LIMIT_REACHED') {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('questions_used, questions_limit, questions_window_started_at')
        .eq('id', user.id)
        .single()
      if (profileError) {
        console.error('Falha ao carregar o limite de perguntas:', profileError)
        return NextResponse.json({ error: 'Não foi possível verificar o limite de perguntas.' }, { status: 500 })
      }
      return NextResponse.json({
        error: 'Você atingiu o limite de perguntas do seu plano.',
        code: 'LIMIT_REACHED',
        questions_used: profile.questions_used,
        questions_limit: profile.questions_limit,
        questions_reset_at: profile.questions_window_started_at
          ? new Date(new Date(profile.questions_window_started_at).getTime() + 15 * 60 * 60 * 1000).toISOString()
          : null,
      }, { status: 429 })
    }

    if (usageError) {
      console.error('Falha ao registrar pergunta:', usageError)
      return NextResponse.json({ error: 'Não foi possível registrar a pergunta.' }, { status: 500 })
    }

    const questionUsage = usage?.[0]
    if (!questionUsage) {
      console.error('A função de limite não retornou o uso atualizado.')
      return NextResponse.json({ error: 'Não foi possível verificar o limite de perguntas.' }, { status: 500 })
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
          max_tokens: 1500,
          temperature: 0.3,
          stream: true,
        }),
      })
    } catch (error) {
      console.error('Falha ao conectar à API do modelo:', error)
      return NextResponse.json({ error: 'Não foi possível obter uma resposta. Tente novamente.' }, {
        status: 502,
        headers: {
          'X-Questions-Used': String(questionUsage.questions_used),
          'X-Questions-Limit': String(questionUsage.questions_limit),
          'X-Questions-Reset-At': String(questionUsage.questions_reset_at ?? ''),
        },
      })
    }

    if (!response.ok) {
      console.error('Falha na API do modelo:', response.status, await response.text())
      return NextResponse.json({ error: 'Não foi possível obter uma resposta. Tente novamente.' }, {
        status: 502,
        headers: {
          'X-Questions-Used': String(questionUsage.questions_used),
          'X-Questions-Limit': String(questionUsage.questions_limit),
          'X-Questions-Reset-At': String(questionUsage.questions_reset_at ?? ''),
        },
      })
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

            const json = JSON.parse(trimmed.slice(6))
            const delta = json.choices?.[0]?.delta?.content
            if (delta) controller.enqueue(encoder.encode(delta))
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
        'X-Questions-Limit': String(questionUsage.questions_limit),
        'X-Questions-Reset-At': String(questionUsage.questions_reset_at ?? ''),
      }
    })

  } catch (error) {
    console.error('Erro no chat:', error)
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}
