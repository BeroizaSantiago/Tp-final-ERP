import { useLayoutEffect, useRef, useState } from 'react'
import { Icon, OutlinedIcon } from './icons'
import './date-picker.css'

const weekdays = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']
const monthName = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('es-AR', { dateStyle: 'full', timeZone: 'UTC' })
const pad = (value) => String(value).padStart(2, '0')
const isoDay = (date) => date.toISOString().split('T', 1)[0]
const asDate = (day) => new Date(`${day}T00:00:00Z`)
const options = (size) => Array.from({ length: size }, (_, index) => pad(index))
const hours = options(24)
const minutes = options(60)

function todayAndTime() {
  const now = new Date()
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return [day, `${pad(now.getHours())}:${pad(now.getMinutes())}`]
}

function shiftDays(day, amount) {
  const date = asDate(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return isoDay(date)
}

function shiftMonths(day, amount) {
  const date = asDate(day)
  const originalDay = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + amount)
  const lastDay = new Date(date)
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0)
  date.setUTCDate(Math.min(originalDay, lastDay.getUTCDate()))
  return isoDay(date)
}

export function DatePickerInput({ id, value, defaultValue = '', onChange, error, placeholder, ...props }) {
  const [uncontrolled, setUncontrolled] = useState(defaultValue)
  const current = String(value ?? uncontrolled)
  const dateTime = props.type === 'datetime-local'
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState('')
  const [selectedDay, setSelectedDay] = useState('')
  const [time, setTime] = useState('')
  const [invalid, setInvalid] = useState('')
  const input = useRef(null)
  const trigger = useRef(null)
  const popup = useRef(null)
  const focusDay = useRef(false)

  const [today] = todayAndTime()
  const dayValue = current.slice(0, 10)
  const visibleDate = asDate(cursor || today)
  const year = visibleDate.getUTCFullYear()
  const month = visibleDate.getUTCMonth()
  const first = `${String(year).padStart(4, '0')}-${pad(month + 1)}-01`
  const start = shiftDays(first, -((asDate(first).getUTCDay() + 6) % 7))
  const withinRange = (day) => /^\d{4}-/.test(day) && day >= '0001-01-01'
    && (!props.min || day >= props.min.slice(0, 10))
    && (!props.max || day <= props.max.slice(0, 10))
  const selectedValue = `${selectedDay}T${time}`
  const canApply = selectedDay && time && (!props.min || selectedValue >= props.min)
    && (!props.max || selectedValue <= props.max)

  useLayoutEffect(() => {
    if (!open) return
    const panel = popup.current
    panel.showPopover?.({ source: trigger.current })

    const position = () => {
      const anchor = trigger.current.getBoundingClientRect()
      const width = panel.offsetWidth
      const below = window.innerHeight - anchor.bottom - 14
      const above = anchor.top - 14
      const naturalHeight = panel.scrollHeight + 2
      const placeAbove = below < naturalHeight && above > below
      const height = Math.min(naturalHeight, Math.max(0, placeAbove ? above : below))
      panel.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))}px`
      panel.style.top = `${placeAbove ? anchor.top - height - 6 : anchor.bottom + 6}px`
      panel.style.maxHeight = `${height}px`
    }

    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  useLayoutEffect(() => {
    if (open && focusDay.current) {
      focusDay.current = false
      popup.current.querySelector(`[data-day="${cursor}"]:not(:disabled)`)?.focus({ preventScroll: true })
    }
  }, [open, cursor])

  function close() {
    popup.current.hidePopover?.()
    setOpen(false)
    trigger.current.focus({ preventScroll: true })
  }

  function toggle() {
    if (props.readOnly) return
    if (open) {
      close()
      return
    }

    const [currentDay, currentTime] = todayAndTime()
    const initialDay = dayValue || currentDay
    const startDay = props.min && initialDay < props.min.slice(0, 10) ? props.min.slice(0, 10)
      : props.max && initialDay > props.max.slice(0, 10) ? props.max.slice(0, 10) : initialDay
    setCursor(startDay)
    setSelectedDay(dayValue)
    setTime(current.slice(11, 16) || currentTime)
    focusDay.current = true
    setOpen(true)
  }

  function commit(nextValue) {
    const target = input.current
    target.value = nextValue
    setUncontrolled(nextValue)
    setInvalid('')
    onChange?.({ target, currentTarget: target })
    close()
  }

  function choose(day) {
    if (!dateTime) {
      commit(day)
      return
    }
    setSelectedDay(day)
    focusDay.current = true
    if (day === cursor) focusDay.current = false
    setCursor(day)
  }

  function onDayKey(event, day) {
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    const weekday = (asDate(day).getUTCDay() + 6) % 7
    const next = event.key in offsets ? shiftDays(day, offsets[event.key])
      : event.key === 'Home' ? shiftDays(day, -weekday)
      : event.key === 'End' ? shiftDays(day, 6 - weekday)
      : event.key === 'PageUp' ? shiftMonths(day, event.shiftKey ? -12 : -1)
      : event.key === 'PageDown' ? shiftMonths(day, event.shiftKey ? 12 : 1)
      : null
    if (!next) return
    event.preventDefault()
    if (withinRange(next) && next !== cursor) {
      focusDay.current = true
      setCursor(next)
    }
  }

  const dateLabel = dayValue && dayValue.split('-').reverse().join('/')
  const display = dateTime && dateLabel ? `${dateLabel} · ${current.slice(11, 16)}` : dateLabel
  const controlClass = `erp-control erp-date-trigger${error || invalid ? ' is-invalid' : ''} ${props.className ?? ''}`.trim()

  return (
    <>
      <input {...props} id={id} ref={input} value={current} onChange={(event) => {
        setUncontrolled(event.target.value)
        setInvalid('')
        onChange?.(event)
      }} tabIndex={-1} aria-hidden="true"
        className="erp-date-native" onInvalid={(event) => {
          event.preventDefault()
          setInvalid(event.currentTarget.validity.valueMissing ? 'Seleccioná una fecha.' : 'Seleccioná una fecha válida.')
          trigger.current.focus()
        }} />
      <button type="button" ref={trigger} id={`${id}-trigger`} className={controlClass} onClick={toggle}
        disabled={props.disabled} aria-disabled={props.readOnly || undefined} aria-haspopup="dialog" aria-expanded={open}
        aria-invalid={Boolean(error || invalid)} aria-controls={`${id}-picker`} onKeyDown={(event) => {
          if (event.key === 'Escape' && open) close()
          if (event.key === 'ArrowDown' && !open) { event.preventDefault(); toggle() }
        }}>
        <span className={display ? undefined : 'erp-date-placeholder'}>
          {display || placeholder || (dateTime ? 'dd/mm/aaaa · hh:mm' : 'dd/mm/aaaa')}
        </span>
        <OutlinedIcon name="calendar" size={18} />
      </button>
      <div ref={popup} id={`${id}-picker`} className="erp-date-popover" popover="auto" hidden={!open}
        role="dialog" aria-label={dateTime ? 'Elegir fecha y hora' : 'Elegir fecha'}
        onToggle={(event) => { if (event.nativeEvent.newState === 'closed') setOpen(false) }}
        onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); close() } }}>
        {open && <>
          <div className="erp-date-header">
            <button type="button" className="erp-date-nav" aria-label="Mes anterior" disabled={year === 1 && month === 0} onClick={() => setCursor(shiftMonths(cursor, -1))}>
              <Icon name="chevronLeft" size={18} />
            </button>
            <select className="erp-control erp-select" aria-label="Mes" value={month}
              onChange={(event) => setCursor(shiftMonths(cursor, Number(event.target.value) - month))}>
              {Array.from({ length: 12 }, (_, index) => <option key={index} value={index}>{monthName.format(asDate(`2024-${pad(index + 1)}-01`))}</option>)}
            </select>
            <input key={year} className="erp-control" type="number" aria-label="Año" min="1" max="9999" defaultValue={year}
              onBlur={(event) => {
                const nextYear = Number(event.target.value)
                if (nextYear >= 1 && nextYear <= 9999 && nextYear !== year) setCursor(shiftMonths(cursor, (nextYear - year) * 12))
                else event.target.value = year
              }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } }} />
            <button type="button" className="erp-date-nav" aria-label="Mes siguiente" disabled={year === 9999 && month === 11} onClick={() => setCursor(shiftMonths(cursor, 1))}>
              <Icon name="chevronRight" size={18} />
            </button>
          </div>
          <div className="erp-date-grid">
            {weekdays.map((day) => <span className="erp-date-weekday" key={day} aria-hidden="true">{day}</span>)}
            {Array.from({ length: 42 }, (_, index) => {
              const day = shiftDays(start, index)
              return <button type="button" key={day} data-day={day} data-outside={day.slice(0, 7) !== first.slice(0, 7)}
                className="erp-date-day" aria-label={fullDate.format(asDate(day))} aria-pressed={day === selectedDay}
                aria-current={day === today ? 'date' : undefined} disabled={!withinRange(day)} tabIndex={day === cursor ? 0 : -1}
                onKeyDown={(event) => onDayKey(event, day)} onClick={() => choose(day)}>{Number(day.slice(-2))}</button>
            })}
          </div>
          {dateTime && <div className="erp-date-time">
            <label>Hora<select className="erp-control erp-select" value={time.slice(0, 2)} onChange={(event) => setTime(`${event.target.value}:${time.slice(3)}`)}>
              {hours.map((hour) => <option key={hour}>{hour}</option>)}
            </select></label>
            <label>Minutos<select className="erp-control erp-select" value={time.slice(3)} onChange={(event) => setTime(`${time.slice(0, 2)}:${event.target.value}`)}>
              {minutes.map((minute) => <option key={minute}>{minute}</option>)}
            </select></label>
          </div>}
          <div className="erp-date-actions">
            {current && !props.required && <button type="button" className="erp-btn erp-btn-outline erp-btn--sm" onClick={() => commit('')}>Borrar</button>}
            <button type="button" className="erp-btn erp-btn-outline erp-btn--sm" disabled={!withinRange(today)} onClick={() => choose(today)}>Hoy</button>
            {dateTime && <button type="button" className="erp-btn erp-btn-primary erp-btn--sm" disabled={!canApply} onClick={() => commit(selectedValue)}>Aplicar</button>}
          </div>
        </>}
      </div>
      {invalid && !error && <div className="erp-invalid-feedback" role="alert">{invalid}</div>}
    </>
  )
}
