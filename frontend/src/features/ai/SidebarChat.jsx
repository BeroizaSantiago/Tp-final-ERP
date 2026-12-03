import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons'
import { createAIRequest } from './api'
import { responseText } from './responseText'
import './sidebarChat.css'

export function SidebarChat({ open, onClose }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [clientId, setClientId] = useState(null)
  const input = useRef(null)
  const thread = useRef(null)
  const panel = useRef(null)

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
    if (!question || pending) return
    const context = messages.filter((message) => !message.error).slice(-6)
      .map((message) => `${message.label}: ${message.text.slice(0, 620)}`).join('\n')
    setDraft('')
    setMessages((items) => [...items, { label: 'Vos', text: question }])
    setPending(true)
    try {
      const { data } = await createAIRequest({
        tipo_solicitud: 'consulta_bibliografica',
        solicitud: question,
        contexto_chat: context || null,
        cliente_id: clientId,
      })
      if (!data?.respuesta) throw new Error('La consulta no devolvió texto.')
      if (data.cliente_id) setClientId(data.cliente_id)
      else if (data.modelo_ia === 'catalogo-local' && !data.id) setClientId(null)
      setMessages((items) => [...items, {
        label: data.modelo_ia === 'catalogo-local' ? 'Catálogo local' : 'Asistente',
        text: responseText(data.respuesta),
      }])
    } catch (error) {
      setMessages((items) => [...items, { label: 'Error', text: error.message, error: true }])
    } finally {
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
          {['¿Qué libros tenemos de Tolkien?', '¿Cuántos libros de ciencia ficción tenemos en inventario?'].map((question) => (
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
        {pending && <p role="status">Preparando respuesta…</p>}
      </div>
      <form className="sidebar-chat-form" onSubmit={send}>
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
