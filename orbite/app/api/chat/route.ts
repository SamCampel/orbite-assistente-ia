import { NextRequest, NextResponse } from 'next/server'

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
    const { messages } = await req.json()

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: 'Mensagens inválidas' }, { status: 400 })
    }

    const apiKey = process.env.OPENROUTER_API_KEY
    const model = process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-4-6'

    if (!apiKey) {
      return NextResponse.json({ error: 'Chave de API não configurada' }, { status: 500 })
    }

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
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

    if (!response.ok) {
      const err = await response.text()
      return NextResponse.json({ error: `Erro na API: ${err}` }, { status: response.status })
    }

    // Streaming
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body!.getReader()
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

            try {
              const json = JSON.parse(trimmed.slice(6))
              const delta = json.choices?.[0]?.delta?.content
              if (delta) {
                controller.enqueue(encoder.encode(delta))
              }
            } catch {}
          }
        }
        controller.close()
      }
    })

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
      }
    })

  } catch (error) {
    console.error('Erro no chat:', error)
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}
