'use client'
import ExcelJS from 'exceljs'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import SupportContact from './components/SupportContact'
import { CheckCircle, Shield, FileText, ChartBar, ClipboardCheck, ChartIcon, UploadCloud, Warning, ArrowRight, Close } from './components/icons'
import { createClient } from '@/lib/supabase/client'
import styles from './page.module.css'

const QUESTIONS_WINDOW_MS = 24 * 60 * 60 * 1000
const MAX_ROWS = 100
const MAX_COLUMNS = 30
const MAX_EXCERPT_CHARS = 8000
const MAX_TEXT_LENGTH = 7500
const MAX_FILE_SIZE = 5 * 1024 * 1024

type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  citation?: string
  isSheet?: boolean
  feedback?: 'positive' | 'negative'
}

type SheetData = { name: string; rows: Array<Array<string>> } | null

type Suggestion = { label: string; text: string }

export default function Home() {
  const router = useRouter()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [alertVisible, setAlertVisible] = useState(true)
  const [sheetData, setSheetData] = useState<SheetData | null>(null)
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
        if (error || !data) return
        const { data: planData, error: planError } = await supabase.rpc('get_current_plan')
        if (!active || planError || !Array.isArray(planData) || !planData[0]) return
        const plan = planData[0]
        const windowStartedAt = data.questions_window_started_at ? Date.parse(data.questions_window_started_at) : Number.NaN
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
      } catch (err) {
        console.error('Falha ao carregar o limite de perguntas:', err)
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
    if (file.size > MAX_FILE_SIZE) {
      setSheetError('O arquivo deve ter no máximo 5 MB.')
      e.target.value = ''
      return
    }

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
      let data: SheetData

      if (ext === 'xlsx') {
        data = await parseXlsx(file)
      } else if (ext === 'csv' || ext === 'txt') {
        data = await parseCsv(file)
      } else {
        throw new Error('Formato não suportado. Envie arquivos .xlsx, .csv ou .txt.')
      }

      if (!data) throw new Error('O arquivo não contém dados para análise.')
      setSheetData(data)
    } catch (err) {
      console.error('Falha ao ler a planilha:', err)
      setSheetError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.')
      setSheetData(null)
    }

    e.target.value = ''
  }

  function getSheetQuestion(rows: Array<Array<string>>, text: string, fileName: string): string {
    const prefix = `Analise esta planilha fiscal (${fileName}):\n\n`
    const suffix = `\n\nPergunta: ${text || 'O que há de relevante nos dados fiscais desta planilha?'}`
    const totalLen = MAX_EXCERPT_CHARS - prefix.length - suffix.length
    const excerpt = rows.slice(0, MAX_ROWS).map(r => r.join('\t')).join('\n').slice(0, Math.max(0, totalLen))
    return `${prefix}${excerpt}${suffix}`
  }

  function extractCitation(text: string): string | undefined {
    const m = text.match(/Base legal:\s*(.+)/i)
    return m ? m[1].trim() : undefined
  }

  function cleanText(text: string): string {
    return text.replace(/Base legal:.+/gi, '').trim()
  }

  function formatText(text: string): string {
    const esc = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

    return esc
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/(<li>.*<\/li>\n?)+/g, m => `<ul>${m}</ul>`)
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br/>')
  }

  function setFeedback(id: string, type: 'positive' | 'negative') {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, feedback: type } : m))
  }

  async function sendMessage(overrideText?: string) {
    const text = overrideText ?? input.trim()
    if ((!text && !sheetData) || loading) return
    const isSpreadsheet = sheetData !== null
    if (isSpreadsheet && text.length > MAX_TEXT_LENGTH) {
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
      userContent = sheetData.name
      userPrompt = getSheetQuestion(sheetData.rows, text, sheetData.name)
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
          setMessages(prev => prev.filter(m => m.id !== id && m.id !== aiId))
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
        let msg = `Não foi possível obter uma resposta (erro ${res.status}).`
        try {
          const r: { error?: unknown } = await res.json()
          if (typeof r.error === 'string') msg = r.error
        } catch {
          console.error('Não foi possível ler o erro retornado pelo chat:', new Error())
        }
        throw new Error(msg)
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

    } catch (err) {
      setMessages(prev => prev.map(m =>
        m.id === aiId
          ? {
              ...m,
              content: err instanceof Error ? err.message : 'Não foi possível enviar a mensagem. Tente novamente.',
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

  const SUGGESTIONS: Suggestion[] = [
    { label: 'Simples Nacional', text: 'Qual a diferença entre o Simples híbrido e puro em 2027?' },
    { label: 'IBS / CBS', text: 'Como funciona o crédito de IBS e CBS para empresas B2B?' },
    { label: 'NFS-e', text: 'O que muda na emissão de nota fiscal de serviço em 2026?' },
    { label: 'Prazos', text: 'Quais os principais prazos da transição tributária até 2033?' },
  ]

  const DIFF_ITEMS = [
    { icon: CheckCircle, title: 'Base legal verificada', sub: 'Cita lei e artigo em cada resposta' },
    { icon: Shield, title: 'Nunca inventa', sub: 'Se não sabe, diz que não sabe' },
    { icon: FileText, title: 'Especialista tributário', sub: 'Reforma Tributária, IBS, CBS, Simples 2027' },
    { icon: ChartBar, title: 'Lê planilhas', sub: 'Importe e analise dados fiscais' },
  ]

  return (
    <div className={styles.wrap}>
      {/* HEADER */}
      <header className={styles.header}>
        <div className={styles.logo}>
          <img src="/orbite.svg" alt="Orbite" width={38} height={38} className={styles.logoIcon} />
          <span className={styles.logoName}>Orb<span>ite</span></span>
        </div>
        <div className={styles.headerTagline}>
          <strong>Não é um chatbot genérico.</strong>{' '}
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
        <Link className={styles.landingLink} href="/blog">
          Blog
          <ArrowRight size={14} />
        </Link>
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
        {DIFF_ITEMS.map((d, i) => (
          <div key={i} className={styles.diffItem}>
            <d.icon size={26} />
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
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 12h6M9 16h6M17 21H7a2 2 0 01-2-2V5a2 2 0 012-2h7l5 5v11a2 2 0 01-2 2z" />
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
                  {sheetData && <span>{sheetData.name}</span>}
                </div>
              ) : (
                <p dangerouslySetInnerHTML={{ __html: `<p>${formatText(cleanText(msg.content))}</p>` }} />
              )}
              {msg.role === 'assistant' && msg.content && !loading && (
                <div className={styles.bubbleFooter}>
                  {msg.citation && (
                    <div className={styles.citation}>
                      <ClipboardCheck size={12} />
                      {msg.citation}
                    </div>
                  )}
                  <div className={styles.feedbackBtns}>
                    <button
                      className={`${styles.feedbackBtn} ${styles.positive}`}
                      onClick={() => setFeedback(msg.id, 'positive')}
                      aria-label="Marcar como útil"
                    >
                      <ClipboardCheck size={12} />
                      Marcar útil
                    </button>
                    <button
                      className={`${styles.feedbackBtn} ${styles.negative}`}
                      onClick={() => setFeedback(msg.id, 'negative')}
                      aria-label="Solicitar correção"
                    >
                      <Shield size={12} />
                      Corrigir
                    </button>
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
          <Warning size={16} />
          <span><strong>Simples Nacional 2027 —</strong> A opção pelo regime regular de IBS/CBS para o 1º semestre encerrou em 30/10/2026; o cancelamento vai até 20/12/2026. Próxima janela: março de 2027, com efeitos no 2º semestre.</span>
          <button onClick={() => setAlertVisible(false)} aria-label="Fechar alerta">
            <Close size={16} />
          </button>
        </div>
      )}

      {/* INPUT */}
      <div className={styles.inputArea}>
        {sheetData && (
          <div className={styles.sheetPreview}>
            <ChartBar size={16} />
            <div>
              <strong>{sheetData.name}</strong>
              <span>Pronto para analisar</span>
            </div>
            <button onClick={() => setSheetData(null)} aria-label="Descartar planilha">
              <Close size={16} />
            </button>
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
            <UploadCloud size={18} />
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
              <ClipboardCheck size={16} />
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
              <Close size={16} />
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

async function parseXlsx(file: File): Promise<SheetData> {
  const buffer = await file.arrayBuffer()
  const workbook = new ExcelJS.Workbook()
  // ExcelJS aceita ArrayBuffer no navegador; o tipo declarado do pacote é usado para evitar conflito com o Buffer do Node.
  type LoadInput = Parameters<typeof workbook.xlsx.load>[0]
  await workbook.xlsx.load(buffer as unknown as LoadInput)
  const worksheet = workbook.worksheets[0]
  if (!worksheet) throw new Error('A planilha não contém nenhuma aba com dados.')

  const rows: Array<Array<string>> = []
  const rowCount = Math.min(worksheet.rowCount, MAX_ROWS)
  const colCount = Math.min(worksheet.actualColumnCount, MAX_COLUMNS)

  for (let row = 1; row <= rowCount; row++) {
    const rowObj = worksheet.getRow(row)
    const values: Array<string> = []
    for (let col = 1; col <= colCount; col++) {
      const cell = rowObj.getCell(col)
      const raw: unknown = cell.value
      if (raw == null || raw === '') {
        values.push('')
      } else if (raw instanceof Date) {
        values.push(Number.isNaN(raw.getTime()) ? '' : raw.toISOString().split('T')[0])
      } else if (typeof raw === 'number' || typeof raw === 'string') {
        values.push(String(raw).replace(/\s+/g, ' ').trim())
      } else if (typeof raw === 'boolean') {
        values.push(raw ? 'Sim' : 'Não')
      } else if (typeof raw === 'object') {
        // Fórmulas, hiperlinks e texto rico: usa o valor calculado ou o texto.
        const obj = raw as { result?: unknown; text?: unknown }
        const inner = obj.result ?? obj.text
        if (inner instanceof Date) {
          values.push(Number.isNaN(inner.getTime()) ? '' : inner.toISOString().split('T')[0])
        } else if (inner != null) {
          values.push(String(inner).replace(/\s+/g, ' ').trim())
        } else {
          values.push('')
        }
      } else {
        values.push(String(raw))
      }
    }
    rows.push(values)
  }

  return { name: file.name, rows }
}

async function parseCsv(file: File): Promise<SheetData> {
  const text = (await file.text()).replace(/^﻿/, '')
  return parseTextRows(text, file.name)
}

function parseTextRows(text: string, fileName: string): SheetData {
  const lines = text.split(/\r?\n/)
  if (lines.length === 0 || (lines.length === 1 && lines[0].trim() === '')) {
    throw new Error('O arquivo não contém dados para análise.')
  }

  // Deduplicate and clean empty trailing lines
  const cleaned = lines.filter(l => l.trim() !== '')

  // Heuristic header detection
  const firstRow = cleaned[0]?.split(/[\t,]/).map(c => c.trim()).filter(Boolean) ?? []
  const isHeader = firstRow.some(cell => /^[A-Za-z][\w]*$/.test(cell))

  const startRow = isHeader ? 1 : 0
  const allRows = cleaned.slice(startRow)

  const rows: Array<Array<string>> = []
  for (const line of allRows) {
    const cells = parseCsvLine(line)
    rows.push(cells)
    if (rows.length >= MAX_ROWS) break
  }

  return { name: fileName, rows }
}

function parseCsvLine(line: string): Array<string> {
  const result: Array<string> = []
  let i = 0
  while (i < line.length) {
    if (line[i] === '"' && line[i + 1] === '"') {
      // Quoted field
      let j = i + 2
      const buf: string[] = ['']
      while (j < line.length) {
        if (line[j] === '"') {
          if (line[j + 1] === '"') {
            buf[buf.length - 1] += '"'
            j += 2
          } else {
            j++
            break
          }
        } else {
          buf[buf.length - 1] += line[j]
          j++
        }
      }
      result.push(buf[buf.length - 1].replace(/"/g, '"'))
      i = j
    } else if (line[i] === '"') {
      result.push('')
      i++
    } else {
      let j = i
      while (j < line.length && line[j] !== ',') j++
      result.push(line.slice(i, j).replace(/\r?\n?$/, '').trim())
      i = j + 1 // skip comma
    }
  }
  return result
}
