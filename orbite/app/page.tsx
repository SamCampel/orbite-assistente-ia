'use client'
import ExcelJS from 'exceljs'
import Image from 'next/image'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import SupportContact from './components/SupportContact'
import { createClient } from '@/lib/supabase/client'
import styles from './page.module.css'

const QUESTIONS_WINDOW_MS = 24 * 60 * 60 * 1000

type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  citation?: string
  isSheet?: boolean
  feedback?: 'positive' | 'negative'
}

const SUGGESTIONS = [
  { label: 'Simples Nacional', text: 'Qual a diferença entre o Simples híbrido e puro em 2027?' },
  { label: 'IBS / CBS', text: 'Como funciona o crédito de IBS e CBS para empresas B2B?' },
  { label: 'NFS-e', text: 'O que muda na emissão de nota fiscal de serviço em 2026?' },
  { label: 'Prazos', text: 'Quais os principais prazos da transição tributária até 2033?' },
]

function extractCitation(text: string): string | undefined {
  const match = text.match(/📋 Base legal:\s*(.+)/i)
  return match ? match[1].trim() : undefined
}

function cleanText(text: string): string {
  return text.replace(/📋 Base legal:.+/gi, '').trim()
}

function formatText(text: string): string {
  const escapedText = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

  return escapedText
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/g, m => `<ul>${m}</ul>`)
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br/>')
}

export default function Home() {
  const router = useRouter()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [alertVisible, setAlertVisible] = useState(true)
  const [sheetData, setSheetData] = useState<{ name: string; content: string } | null>(null)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [questionsUsed, setQuestionsUsed] = useState<number | null>(null)
  const [questionsLimit, setQuestionsLimit] = useState<number | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [currentPlan, setCurrentPlan] = useState<string | null>(null)
  const [teamMemberCount, setTeamMemberCount] = useState<number | null>(null)
  const [teamMemberLimit, setTeamMemberLimit] = useState<number | null>(null)
  const [questionsResetAt, setQuestionsResetAt] = useState<number | null>(null)
  const [limitModalVisible, setLimitModalVisible] = useState(false)
  const chatRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight
    }
  }, [messages])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const supabase = await createClient()
        const { data, error } = await supabase
          .from('profiles')
          .select('role, questions_used, questions_limit, questions_window_started_at')
          .single()
        if (error) {
          console.error('Falha ao carregar o limite de perguntas:', error)
          return
        }
        const { data: planData, error: planError } = await supabase.rpc('get_current_plan')
        if (planError) {
          console.error('Falha ao carregar o plano do escritório:', planError)
          return
        }
        const plan = Array.isArray(planData) ? planData[0] : null
        if (active && data) {
          if (!plan) {
            console.error('O Supabase não retornou o plano do escritório.')
            return
          }
          const windowStartedAt = data.questions_window_started_at
            ? Date.parse(data.questions_window_started_at)
            : Number.NaN
          const resetAt = Number.isFinite(windowStartedAt) ? windowStartedAt + QUESTIONS_WINDOW_MS : null
          const windowExpired = resetAt !== null && resetAt <= Date.now()
          const admin = data.role === 'admin'
          setIsAdmin(admin)
          setCurrentPlan(plan.plan)
          setTeamMemberCount(plan.member_count)
          setTeamMemberLimit(plan.member_limit)
          setQuestionsUsed(windowExpired ? 0 : data.questions_used)
          setQuestionsLimit(data.questions_limit)
          setQuestionsResetAt(admin || plan.plan !== 'free' || windowExpired ? null : resetAt)
          if (!admin && plan.plan === 'free' && !windowExpired && data.questions_used >= data.questions_limit) {
            setLimitModalVisible(true)
          }
        }
      } catch (error) {
        console.error('Falha ao carregar o limite de perguntas:', error)
      }
    })()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (questionsResetAt === null) return
    const timeout = window.setTimeout(() => {
      setQuestionsUsed(0)
      setQuestionsResetAt(null)
      setLimitModalVisible(false)
    }, Math.max(0, questionsResetAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [questionsResetAt])

  function autoResize() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 120) + 'px'
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setSheetError(null)
    if (currentPlan === 'free' && !isAdmin) {
      setSheetError('A leitura de planilhas está disponível nos planos Essencial, Profissional e Corporativo.')
      e.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setSheetError('O arquivo deve ter no máximo 5 MB.')
      e.target.value = ''
      return
    }

    try {
      const extension = file.name.split('.').pop()?.toLowerCase()
      let content: string
      if (extension === 'xlsx') {
        const workbook = new ExcelJS.Workbook()
        await workbook.xlsx.load(await file.arrayBuffer())
        const worksheet = workbook.worksheets[0]
        if (!worksheet) throw new Error('A planilha não contém nenhuma aba com dados.')

        const rows: string[] = []
        const rowLimit = Math.min(worksheet.rowCount, 100)
        const columnLimit = Math.min(worksheet.actualColumnCount, 30)
        for (let rowNumber = 1; rowNumber <= rowLimit; rowNumber++) {
          const row = worksheet.getRow(rowNumber)
          rows.push(
            Array.from({ length: columnLimit }, (_, index) =>
              row.getCell(index + 1).text.replace(/\s+/g, ' ').trim(),
            ).join('\t'),
          )
        }
        content = rows.join('\n')
        if (worksheet.rowCount > rowLimit || worksheet.actualColumnCount > columnLimit) {
          content += '\n[Análise limitada às primeiras 100 linhas e 30 colunas.]'
        }
      } else if (extension === 'csv' || extension === 'txt') {
        content = (await file.text()).replace(/^\uFEFF/, '')
      } else {
        throw new Error('Formato não suportado. Envie arquivos .xlsx, .csv ou .txt.')
      }

      if (!content.trim()) throw new Error('O arquivo não contém dados para análise.')
      setSheetData({ name: file.name, content })
    } catch (error) {
      console.error('Falha ao ler a planilha:', error)
      setSheetData(null)
      setSheetError(error instanceof Error ? error.message : 'Não foi possível ler o arquivo.')
    }

    e.target.value = ''
  }

  function getSheetQuestion(content: string, text: string, fileName: string) {
    const prefix = `Analise esta planilha fiscal (${fileName}):\n\n`
    const suffix = `\n\nPergunta: ${text || 'O que há de relevante nos dados fiscais desta planilha?'}`
    const excerpt = content.slice(0, Math.max(0, 8000 - prefix.length - suffix.length))
    return `${prefix}${excerpt}${suffix}`
  }

  function setFeedback(id: string, type: 'positive' | 'negative') {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, feedback: type } : m))
  }

  async function sendMessage(overrideText?: string) {
    const text = overrideText ?? input.trim()
    if ((!text && !sheetData) || loading) return
    const isSpreadsheet = sheetData !== null
    if (isSpreadsheet && text.length > 7500) {
      setSheetError('Para analisar uma planilha, a pergunta deve ter até 7.500 caracteres.')
      return
    }
    if (currentPlan === 'free' && !isAdmin &&
      questionsUsed !== null && questionsLimit !== null && questionsUsed >= questionsLimit) {
      setLimitModalVisible(true)
      return
    }

    const id = Date.now().toString()
    let userContent = text
    let userPrompt = text

    if (sheetData) {
      userContent = `📊 Planilha: ${sheetData.name}`
      userPrompt = getSheetQuestion(sheetData.content, text, sheetData.name)
      setSheetData(null)
      setSheetError(null)
    }

    const userMsg: Message = { id, role: 'user', content: userContent }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setLoading(true)

    const history = [...messages, { role: 'user' as const, content: userPrompt }]
      .slice(-10)
      .map(m => ({ role: m.role, content: m.content }))

    const aiId = (Date.now() + 1).toString()
    setMessages(prev => [...prev, { id: aiId, role: 'assistant', content: '' }])

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, isSpreadsheet }),
      })

      if (res.status === 429) {
        const result = await res.json()
        if (result.code === 'LIMIT_REACHED') {
          setQuestionsUsed(result.questions_used)
          setQuestionsLimit(result.questions_limit)
          setQuestionsResetAt(result.questions_reset_at ? Date.parse(result.questions_reset_at) : null)
          setLimitModalVisible(true)
          setMessages(prev => prev.filter(message => message.id !== id && message.id !== aiId))
          setLoading(false)
          return
        }
        if (typeof result.error === 'string') throw new Error(result.error)
      }

      const usedHeader = res.headers.get('X-Questions-Used')
      const limitHeader = res.headers.get('X-Questions-Limit')
      const resetAtHeader = res.headers.get('X-Questions-Reset-At')
      const used = usedHeader === null ? Number.NaN : Number(usedHeader)
      const limit = limitHeader === null ? Number.NaN : Number(limitHeader)
      if (Number.isFinite(used) && Number.isFinite(limit)) {
        setQuestionsUsed(used)
        setQuestionsLimit(limit)
        const resetAt = resetAtHeader === null ? Number.NaN : Date.parse(resetAtHeader)
        setQuestionsResetAt(Number.isFinite(resetAt) ? resetAt : null)
        if (used >= limit) setLimitModalVisible(true)
      }

      if (!res.ok) {
        let errorMessage = `Não foi possível obter uma resposta (erro ${res.status}).`
        try {
          const result: { error?: unknown } = await res.json()
          if (typeof result.error === 'string') errorMessage = result.error
        } catch (error) {
          console.error('Não foi possível ler o erro retornado pelo chat:', error)
        }
        throw new Error(errorMessage)
      }

      if (!res.body) throw new Error('Resposta vazia do servidor.')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let full = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        full += decoder.decode(value, { stream: true })
        setMessages(prev => prev.map(m =>
          m.id === aiId ? { ...m, content: full } : m
        ))
      }

      const citation = extractCitation(full)
      setMessages(prev => prev.map(m =>
        m.id === aiId ? { ...m, content: full, citation } : m
      ))

    } catch (error) {
      setMessages(prev => prev.map(m =>
        m.id === aiId
          ? {
              ...m,
              content: error instanceof Error
                ? error.message
                : 'Não foi possível enviar a mensagem. Tente novamente.',
            }
          : m
      ))
    }

    setLoading(false)
    textareaRef.current?.focus()
  }

  async function logout() {
    const response = await fetch('/api/auth/logout', { method: 'POST' })
    if (!response.ok) {
      console.error('Falha ao encerrar sessão.')
      return
    }
    router.replace('/login')
    router.refresh()
  }

  const showWelcome = messages.length === 0
  const questionLimitReached = currentPlan === 'free' &&
    questionsUsed !== null &&
    questionsLimit !== null &&
    !isAdmin &&
    questionsUsed >= questionsLimit
  const planNames: Record<string, string> = {
    free: 'Básico',
    essential: 'Essencial',
    professional: 'Profissional',
    corporate: 'Corporativo',
  }

  return (
    <div className={styles.wrap}>
      {/* HEADER */}
      <header className={styles.header}>
        <div className={styles.logo}>
          <Image src="/orbite.svg" alt="" width={38} height={38} className={styles.logoIcon} priority />
          <span className={styles.logoName}>Orb<span>ite</span></span>
        </div>
        <div className={styles.headerTagline}>
          <strong>Não é um chatbot genérico.</strong>
          Respostas com base na legislação vigente, sempre com fonte.
        </div>
        {currentPlan !== null && (
          <div className={styles.questionCounter} aria-live="polite">
            {isAdmin
              ? 'Administrador · sem limite de uso'
              : currentPlan === 'free'
                ? `Acesso ${planNames[currentPlan]} · ${questionsUsed ?? 0}/${questionsLimit ?? 10} perguntas · equipe ${teamMemberCount ?? 1}/1`
                : `Plano ${planNames[currentPlan] ?? currentPlan} · perguntas ilimitadas · equipe ${teamMemberCount ?? 1}/${teamMemberLimit ?? '∞'}`}
          </div>
        )}
        <SupportContact variant="header" />
        <a
          className={styles.landingLink}
          href="https://orbite-lp.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Conheça a Orbite
          <span aria-hidden="true">↗</span>
        </a>
        <div className={styles.headerBadge}>
          <div className={styles.dot} />
          Assistente Fiscal
        </div>
        <button className={styles.logoutBtn} onClick={logout} aria-label="Sair da conta">
          Sair
        </button>
      </header>

      {/* DIFERENCIAIS */}
      <div className={styles.diffBanner}>
        {[
          { icon: '✓', title: 'Base legal verificada', sub: 'Cita lei e artigo em cada resposta' },
          { icon: '🛡', title: 'Nunca inventa', sub: 'Se não sabe, diz que não sabe' },
          { icon: '📄', title: 'Especialista tributário', sub: 'Reforma Tributária, IBS, CBS, Simples 2027' },
          { icon: '📊', title: 'Lê planilhas', sub: 'Importe e analise dados fiscais' },
        ].map((d, i) => (
          <div key={i} className={styles.diffItem}>
            <div className={styles.diffIcon}>{d.icon}</div>
            <div className={styles.diffText}>
              <strong>{d.title}</strong>
              <span>{d.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {/* CHAT */}
      <div className={styles.chat} ref={chatRef}>
        {showWelcome && (
          <div className={styles.welcome}>
            <div className={styles.welcomeIcon}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 12h6M9 16h6M17 21H7a2 2 0 01-2-2V5a2 2 0 012-2h7l5 5v11a2 2 0 01-2 2z"/>
              </svg>
            </div>
            <h2>Assistente Fiscal Orbite</h2>
            <p>Diferente do ChatGPT, o Orbite responde <strong>só com base na legislação vigente</strong> e sempre cita a fonte. Especialista em Reforma Tributária, IBS, CBS e Simples 2027.</p>
            <div className={styles.suggestions}>
              {SUGGESTIONS.map((s, i) => (
                <button key={i} className={styles.suggestion} onClick={() => sendMessage(s.text)}>
                  <div className={styles.suggestionLabel}>{s.label}</div>
                  <p>{s.text}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg => (
          <div key={msg.id} className={`${styles.message} ${msg.role === 'user' ? styles.user : styles.assistant}`}>
            <div className={`${styles.avatar} ${msg.role === 'user' ? styles.userAv : styles.aiAv}`}>
              {msg.role === 'user' ? 'VC' : 'O'}
            </div>
            <div className={`${styles.bubble} ${msg.role === 'user' ? styles.userBubble : styles.aiBubble}`}>
              {msg.isSheet ? (
                <div className={styles.sheetMsg}>
                  <span>📊 {msg.content}</span>
                </div>
              ) : (
                <p dangerouslySetInnerHTML={{ __html: `<p>${formatText(cleanText(msg.content))}</p>` }} />
              )}
              {msg.role === 'assistant' && msg.content && !loading && (
                <div className={styles.bubbleFooter}>
                  {msg.citation && (
                    <div className={styles.citation}>
                      📋 {msg.citation}
                    </div>
                  )}
                  <div className={styles.feedbackBtns}>
                    <button
                      className={`${styles.feedbackBtn} ${styles.positive} ${msg.feedback ? styles.voted : ''}`}
                      onClick={() => setFeedback(msg.id, 'positive')}
                      style={msg.feedback === 'positive' ? { color: '#4ade80', borderColor: 'rgba(74,222,128,0.4)' } : {}}
                    >👍 Útil</button>
                    <button
                      className={`${styles.feedbackBtn} ${styles.negative} ${msg.feedback ? styles.voted : ''}`}
                      onClick={() => setFeedback(msg.id, 'negative')}
                      style={msg.feedback === 'negative' ? { color: '#f87171', borderColor: 'rgba(248,113,113,0.4)' } : {}}
                    >👎 Corrigir</button>
                  </div>
                </div>
              )}
              {msg.role === 'assistant' && loading && msg.content === '' && (
                <div className={styles.thinking}>
                  <span /><span /><span />
                  Consultando legislação...
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* ALERTA */}
      {alertVisible && (
        <div className={styles.alert}>
          ⚠️ <span><strong>Mudança na legislação —</strong> Testes IBS/CBS iniciados em ago/2026. Prazo opção Simples 2027: set/2026.</span>
          <button onClick={() => setAlertVisible(false)}>×</button>
        </div>
      )}

      {/* INPUT */}
      <div className={styles.inputArea}>
        {sheetData && (
          <div className={styles.sheetPreview}>
            📊
            <div>
              <strong>{sheetData.name}</strong>
              <span>Pronto para analisar</span>
            </div>
            <button onClick={() => setSheetData(null)}>×</button>
          </div>
        )}
        {sheetError && <p className={styles.sheetError} role="alert">{sheetError}</p>}
        <div className={styles.inputRow}>
          <button
            className={styles.uploadBtn}
            onClick={() => fileRef.current?.click()}
            disabled={currentPlan === 'free' && !isAdmin}
            title={currentPlan === 'free' && !isAdmin
              ? 'Leitura de planilhas disponível nos planos pagos'
              : 'Importar .xlsx, .csv ou .txt (máx. 5 MB)'}
          >
            📊
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.txt"
            disabled={currentPlan === 'free' && !isAdmin}
            style={{ display: 'none' }}
            onChange={handleFile}
          />
          <div className={styles.inputWrap}>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={e => { setInput(e.target.value); autoResize() }}
              onKeyDown={handleKey}
              placeholder="Pergunte sobre IBS, CBS, Simples Nacional, NFS-e..."
              rows={1}
              disabled={questionLimitReached}
            />
            <button
              className={styles.sendBtn}
              onClick={() => sendMessage()}
              disabled={loading || questionLimitReached}
              aria-label="Enviar pergunta"
            >
              ➤
            </button>
          </div>
        </div>
        <div className={styles.inputHint}>
          Orbite cita sempre a base legal — <strong>não é ChatGPT</strong>. Para decisões fiscais, valide com seu contador.
          <SupportContact variant="footer" />
        </div>
      </div>
      {limitModalVisible && !isAdmin && (
        <div className={styles.modalBackdrop}>
          <section className={styles.limitModal} role="dialog" aria-modal="true" aria-labelledby="limit-title">
            <button
              className={styles.modalClose}
              onClick={() => setLimitModalVisible(false)}
              aria-label="Fechar aviso de limite"
            >
              ×
            </button>
            <h2 id="limit-title">Limite de perguntas atingido</h2>
            <p>Você atingiu o limite de perguntas do seu plano.</p>
            <p>
              Seu limite gratuito será renovado automaticamente
              {questionsResetAt !== null
                ? ` em ${new Date(questionsResetAt).toLocaleString('pt-BR')}.`
                : ' após 24 horas.'}
            </p>
            <p>Entre em contato com o suporte:</p>
            <p>WhatsApp +55 11 91247-0733<br />E-mail campelosystems@gmail.com</p>
            <SupportContact variant="modal" />
          </section>
        </div>
      )}
    </div>
  )
}
