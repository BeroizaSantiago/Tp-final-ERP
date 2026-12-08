import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons'
import { listBooks } from '../books/api'
import { RemoteSearchSelect, useRemoteSearch } from '../sales/RemoteSearchSelect'
import { createAIRequest } from './api'
import { responseText } from './responseText'
import './sidebarChat.css'

const stockQuestion = '¿Cuánto stock tiene este libro?'
const localReplyDisplayMs = 3200

export function SidebarChat({ open, onClose, stockView }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [clientId, setClientId] = useState(null)
  const [stockBook, setStockBook] = useState(null)
  const input = useRef(null)
  const thread = useRef(null)
  const panel = useRef(null)
  const sending = useRef(false)

  const stockSearch = useRemoteSearch(async (search) => {
    const response = await listBooks({ search, per_page: 10 })
    return (response?.data ?? []).map((book) => ({
      value: book.id,
      label: book.name,
      hint: book.bar_code,
    }))
  })

  useEffect(() => {
    if (!stockView) {
      setStockBook(null)
      setDraft((current) => current === stockQuestion ? '' : current)
    }
  }, [stockView])

  useEffect(() => {
    const dialog = panel.current
    if (open && !dialog.open) {
      dialog.showModal()
      input.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    if (open && thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [messages, pending, open])

  function close() {
    onClose()
  }

  async function send(event) {
    event.preventDefault()
    const question = draft.trim()
    if (!question || sending.current) return
    sending.current = true
    const stockRequest = stockView && stockBook && question === stockQuestion
    const context = messages.filter((message) => !message.error).slice(-6)
      .map((message) => `${message.label}: ${message.text.slice(0, 620)}`).join('\n')
    setDraft('')
    setMessages((items) => [...items, { label: 'Vos', text: stockRequest ? `¿Cuánto stock tiene ${stockBook.label}?` : question }])
    setPending(true)
    const startedAt = performance.now()
    try {
      const { data } = await createAIRequest(stockRequest ? {
        accion: 'stock_libro',
        product_id: stockBook.value,
      } : {
        tipo_solicitud: 'consulta_bibliografica',
        solicitud: question,
        contexto_chat: context || null,
        cliente_id: clientId,
      })
      if (!data?.respuesta) throw new Error('La consulta no devolvió texto.')
      if (data.modelo_ia === 'catalogo-local') {
        const remaining = localReplyDisplayMs - (performance.now() - startedAt)
        if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining))
      }
      if (data.cliente_id) setClientId(data.cliente_id)
      else if (!stockRequest && data.modelo_ia === 'catalogo-local' && !data.id && !data.analisis_ventas) setClientId(null)
      setMessages((items) => [...items, {
        label: 'Asistente',
        text: responseText(data.respuesta),
      }])
    } catch (error) {
      setMessages((items) => [...items, { label: 'Error', text: error.message, error: true }])
    } finally {
      sending.current = false
      setPending(false)
    }
  }

  return (
    <dialog ref={panel} id="sidebar-chat" className="sidebar-chat" aria-labelledby="sidebar-chat-title"
      onCancel={(event) => { event.preventDefault(); close() }}
      onClick={(event) => { if (event.target === event.currentTarget) close() }}>
      <header className="erp-card-head">
        <h2 id="sidebar-chat-title" className="erp-card-title"><Icon name="sparkle" size={20} /> Asistente IA</h2>
        <button type="button" className="erp-btn erp-btn-outline erp-btn--sm" onClick={close} aria-label="Cerrar chat">×</button>
      </header>
      <div className="sidebar-chat-thread" role="log" aria-label="Conversación" ref={thread}>
        {!messages.length && <div className="sidebar-chat-welcome">
          <Icon name="sparkle" size={32} />
          <h3>¿En qué te puedo ayudar?</h3>
          <p>Consultá por libros, autores o temas del catálogo.</p>
          {['¿Qué libros tenemos de Tolkien?', '¿Cuántos libros de ciencia ficción tenemos en inventario?', '¿Cuánto vendimos de ciencia ficción el mes pasado y qué libros conviene reponer?'].map((question) => (
            <button className="erp-btn erp-btn-outline" type="button" key={question}
              onClick={() => { setDraft(question); input.current?.focus() }}>{question}</button>
          ))}
        </div>}
        {messages.map((message, index) => (
          <div key={index} className={`sidebar-chat-message${message.label === 'Vos' ? ' is-user' : ''}`}>
            <strong>{message.label}</strong>
            <p>{message.text}</p>
          </div>
        ))}
        {pending && <p className="sidebar-chat-pending" role="status">
          <span className="sidebar-chat-dots" aria-hidden="true"><i /><i /><i /></span>
          Preparando respuesta…
        </p>}
      </div>
      <form className="sidebar-chat-form" onSubmit={send}>
        {stockView && <RemoteSearchSelect label="Buscar libro para consultar stock"
          placeholder="Título o ISBN" search={stockSearch.query} onSearch={stockSearch.setQuery}
          results={stockSearch.results} loading={stockSearch.loading} selected={stockBook}
          minChars={2} onSelect={(book) => {
            setStockBook(book)
            setDraft((current) => book ? stockQuestion : current === stockQuestion ? '' : current)
          }} />}
        <textarea ref={input} className="erp-control" aria-label="Tu mensaje" placeholder="Escribí tu pregunta…" rows={2}
          maxLength={5000} value={draft} onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form.requestSubmit()
            }
          }} />
        <div className="form-actions">
          <Link to="/asistente-ia" onClick={onClose}>Opciones e historial</Link>
          <button type="submit" className="erp-btn erp-btn-primary" disabled={pending || !draft.trim()}>Enviar</button>
        </div>
      </form>
    </dialog>
  )
}
