import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { BackLink, FormSection, TextInput, Textarea } from '../../components/fields'
import { Icon } from '../../components/icons'
import { useToast } from '../../context/ToastContext'
import { ApiError } from '../../lib/api'
import { createPurchaseReception, listPendingPurchaseOrders, uploadReceptionAttachments } from './api'

function localDateTime() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function getErrorMessage(error) {
  if (error instanceof ApiError && error.errors) {
    const details = Object.entries(error.errors)
      .map(([field, messages]) => `${field}: ${messages[0]}`)
      .join(' · ')

    if (details) return `${error.message} — ${details}`
  }

  return error?.message || 'Ocurrió un error inesperado.'
}

const emptyQuantities = () => ({
  received: '',
  accepted: '',
  rejected: '0',
  notes: '',
})

export function PurchaseReceptionFormPage() {
  const navigate = useNavigate()
  const toast = useToast()

  const [orders, setOrders] = useState([])
  const [orderId, setOrderId] = useState('')
  const [receivedAt, setReceivedAt] = useState(localDateTime())
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [quantities, setQuantities] = useState({})
  const [files, setFiles] = useState([])
  const [loadingOrders, setLoadingOrders] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true

    async function loadOrders() {
      setLoadingOrders(true)

      try {
        const response = await listPendingPurchaseOrders({ per_page: 100 })
        if (!active) return

        const result = response?.data ?? response
        const list = Array.isArray(result)
          ? result
          : Array.isArray(result?.data)
            ? result.data
            : []

        setOrders(list)
      } catch (error) {
        if (active) {
          toast.error('No se pudieron cargar las órdenes', getErrorMessage(error))
        }
      } finally {
        if (active) setLoadingOrders(false)
      }
    }

    loadOrders()

    return () => {
      active = false
    }
  }, [])

  const selectedOrder = useMemo(
    () => orders.find((order) => String(order.id) === String(orderId)),
    [orders, orderId],
  )

  const pendingItems = useMemo(
    () => (selectedOrder?.items ?? []).filter(
      (item) => Number(item.quantity_pending ?? 0) > 0,
    ),
    [selectedOrder],
  )

  const payloadItems = useMemo(
    () => pendingItems
      .map((item) => {
        const values = quantities[item.id] ?? emptyQuantities()

        return {
          purchase_order_item_id: item.id,
          quantity_received: Number(values.received || 0),
          quantity_accepted: Number(values.accepted || 0),
          quantity_rejected: Number(values.rejected || 0),
          notes: values.notes.trim() || null,
        }
      })
      .filter((item) => item.quantity_received > 0),
    [pendingItems, quantities],
  )

  function changeOrder(value) {
    setOrderId(value)
    setQuantities({})
    setFiles([])
  }

  function updateQuantity(itemId, field, value) {
    setQuantities((current) => ({
      ...current,
      [itemId]: {
        ...emptyQuantities(),
        ...current[itemId],
        [field]: value,
      },
    }))
  }

  function changeReceived(item, value) {
    setQuantities((current) => {
      const previous = {
        ...emptyQuantities(),
        ...current[item.id],
      }

      const next = {
        ...previous,
        received: value,
      }

      // Si todavía no se modificaron las cantidades, aceptar todo lo recibido.
      if (previous.accepted === '' || previous.accepted === previous.received) {
        next.accepted = value
      }

      // Ajustar el rechazo predeterminado si se redujo lo recibido.
      if (
        previous.rejected === '0' &&
        Number(previous.accepted || 0) === Number(previous.received || 0)
      ) {
        next.rejected = '0'
      }

      return { ...current, [item.id]: next }
    })
  }

  function addFiles(event) {
    const selected = Array.from(event.target.files ?? [])
    const remaining = 10 - files.length
    const acceptedFiles = selected.slice(0, remaining)

    if (selected.length > remaining) {
      toast.error('Límite de archivos', 'Podés adjuntar un máximo de 10 archivos.')
    }

    setFiles((current) => [
      ...current,
      ...acceptedFiles.map((file) => ({
        file,
        type: 'other',
        description: '',
      })),
    ])

    event.target.value = ''
  }

  function updateFile(index, field, value) {
    setFiles((current) =>
      current.map((item, i) => (
        i === index ? { ...item, [field]: value } : item
      )),
    )
  }

  function removeFile(index) {
    setFiles((current) => current.filter((_, i) => i !== index))
  }

  function validate() {
    if (!orderId) return 'Seleccioná una orden de compra.'
    if (!receivedAt) return 'Ingresá la fecha y hora de recepción.'

    if (!payloadItems.length) {
      return 'Ingresá una cantidad recibida mayor que cero para al menos un producto.'
    }

    for (const item of payloadItems) {
      const original = pendingItems.find(
        (candidate) => candidate.id === item.purchase_order_item_id,
      )

      const name = original?.description
        ?? original?.product?.name
        ?? 'un producto'

      if (
        item.quantity_received >
        Number(original?.quantity_pending ?? 0) + 0.0001
      ) {
        return `La cantidad recibida de "${name}" supera las unidades pendientes.`
      }

      if (
        item.quantity_accepted < 0 ||
        item.quantity_rejected < 0 ||
        item.quantity_accepted > item.quantity_received ||
        item.quantity_rejected > item.quantity_received ||
        Math.abs(
          item.quantity_received -
          item.quantity_accepted -
          item.quantity_rejected,
        ) > 0.0001
      ) {
        return `Revisá "${name}": recibidas debe ser igual a aceptadas más rechazadas.`
      }
    }

    for (const item of files) {
      if (item.file.size > 10 * 1024 * 1024) {
        return `El archivo "${item.file.name}" supera el límite de 10 MB.`
      }

      if (!/\.(pdf|jpe?g|png|webp)$/i.test(item.file.name)) {
        return `El archivo "${item.file.name}" debe ser PDF, JPG, PNG o WEBP.`
      }
    }

    return ''
  }

  const validationError = validate()

  async function handleSubmit(event) {
    event.preventDefault()

    const validation = validate()

    if (validation) {
      toast.error('Revisá los datos', validation)
      return
    }

    setSaving(true)

    try {
        console.log('Datos enviados a Laravel:', {
  purchase_order_id: Number(orderId),
  received_at: receivedAt,
  items: payloadItems,
})
      const response = await createPurchaseReception({
        purchase_order_id: Number(orderId),
        received_at: receivedAt,
        delivery_note_number: deliveryNoteNumber.trim() || null,
        notes: notes.trim() || null,
        items: payloadItems,
      })

      const reception = response?.data?.data ?? response?.data ?? response
      const receptionId = reception?.id

      if (!receptionId) {
        throw new Error(
          'No se pudo obtener el identificador de la recepción creada.',
        )
      }

      if (files.length) {
        try {
          await uploadReceptionAttachments(receptionId, files)
        } catch (error) {
          navigate(`/recepciones/${receptionId}`, {
            replace: true,
            state: {
              warning: 'La recepción se registró, pero no se pudieron adjuntar los archivos.',
              attachmentError: getErrorMessage(error),
            },
          })
          return
        }
      }

      toast.success('Recepción registrada', 'Las cantidades aceptadas se incorporaron al stock.')
      navigate(`/recepciones/${receptionId}`, { replace: true })
    } catch (error) {
      toast.error('No se pudo registrar la recepción', getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="page-head">
        <div>
          <BackLink to="/recepciones">Volver a recepciones</BackLink>
          <h1 className="page-title">Nueva recepción</h1>
          <p className="page-subtitle">
            Registrá la mercadería entregada por el proveedor y las diferencias
            con la orden de compra.
          </p>
        </div>

        <div className="page-actions">
          <button
            className="erp-btn erp-btn-outline"
            type="button"
            onClick={() => navigate('/recepciones')}
            disabled={saving}
          >
            Cancelar
          </button>
          <button
            className="erp-btn erp-btn-primary"
            type="submit"
            disabled={saving || loadingOrders || Boolean(validationError)}
          >
            <Icon name="save" size={18} />
            {saving ? 'Guardando…' : 'Registrar recepción'}
          </button>
        </div>
      </div>

      <FormSection
        title="Datos de la recepción"
        description="Seleccioná la orden de compra y registrá los datos de entrega."
      >
        <div className="form-grid">
          <label className="field">
            <span className="field-label">Orden de compra *</span>
            <select
              className="erp-control erp-select"
              value={orderId}
              onChange={(event) => changeOrder(event.target.value)}
              disabled={loadingOrders || saving}
              required
            >
              <option value="">
                {loadingOrders ? 'Cargando órdenes…' : 'Seleccioná una orden'}
              </option>
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.order_number ?? `Orden #${order.id}`} —{' '}
                  {order.provider?.name ?? order.provider_name ?? 'Proveedor'}
                </option>
              ))}
            </select>
          </label>

          <TextInput
            name="received_at"
            label="Fecha y hora de recepción"
            type="datetime-local"
            value={receivedAt}
            onChange={(event) => setReceivedAt(event.target.value)}
          />

          <TextInput
            name="delivery_note_number"
            label="Número de remito"
            value={deliveryNoteNumber}
            onChange={(event) => setDeliveryNoteNumber(event.target.value)}
            placeholder="Ej.: R-0001-00001234"
          />

          <Textarea
            className="form-span-2"
            name="notes"
            label="Observaciones generales"
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Comentarios sobre la entrega, el embalaje o el proveedor."
          />
        </div>

        {selectedOrder && (
          <div className="erp-card">
            <strong>
              {selectedOrder.provider?.name
                ?? selectedOrder.provider_name
                ?? 'Proveedor'}
            </strong>
            <p>
              Orden: {selectedOrder.order_number ?? `#${selectedOrder.id}`}
            </p>
            <p>
              Fecha de emisión: {selectedOrder.issue_date ?? '—'}
            </p>
            <p>
              Estado: {selectedOrder.status_name ?? '—'}
            </p>
          </div>
        )}
      </FormSection>

      <FormSection
        title="Productos recibidos"
        description="Indicá las cantidades entregadas, aceptadas y rechazadas para cada producto pendiente."
      >
        {!selectedOrder && (
          <p>Seleccioná una orden para consultar sus productos pendientes.</p>
        )}

        {selectedOrder && pendingItems.length === 0 && (
          <p>Esta orden no tiene productos pendientes de recepción.</p>
        )}

        {pendingItems.length > 0 && (
          <div className="table-scroll">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Pedido</th>
                  <th>Recibido antes</th>
                  <th>Pendiente</th>
                  <th>Recibido ahora</th>
                  <th>Aceptado</th>
                  <th>Rechazado</th>
                  <th>Observaciones</th>
                </tr>
              </thead>
              <tbody>
                {pendingItems.map((item) => {
                  const values = {
                    ...emptyQuantities(),
                    ...quantities[item.id],
                  }

                  return (
                    <tr key={item.id}>
                      <td style={{ minWidth: '14rem' }}>
                        <strong>
                          {item.description
                            ?? item.product?.name
                            ?? `Producto #${item.product_id}`}
                        </strong>
                        {item.product?.code && (
                          <small style={{ display: 'block' }}>
                            Código: {item.product.code}
                          </small>
                        )}
                      </td>

                      <td>{Number(item.quantity).toLocaleString('es-AR')}</td>
                      <td>
                        {Number(item.quantity_received_total ?? 0).toLocaleString('es-AR')}
                      </td>
                      <td>
                        <strong>
                          {Number(item.quantity_pending ?? 0).toLocaleString('es-AR')}
                        </strong>
                      </td>

                      <td>
                        <input
                          className="erp-control"
                          type="number"
                          min="0"
                          max={item.quantity_pending}
                          step="0.0001"
                          value={values.received}
                          onChange={(event) => changeReceived(item, event.target.value)}
                          disabled={saving}
                          aria-label={`Cantidad recibida de ${item.description ?? item.product?.name ?? item.id}`}
                        />
                      </td>

                      <td>
                        <input
                          className="erp-control"
                          type="number"
                          min="0"
                          max={values.received || undefined}
                          step="0.0001"
                          value={values.accepted}
                          onChange={(event) => updateQuantity(item.id, 'accepted', event.target.value)}
                          disabled={saving}
                          aria-label={`Cantidad aceptada de ${item.description ?? item.product?.name ?? item.id}`}
                        />
                      </td>

                      <td>
                        <input
                          className="erp-control"
                          type="number"
                          min="0"
                          max={values.received || undefined}
                          step="0.0001"
                          value={values.rejected}
                          onChange={(event) => updateQuantity(item.id, 'rejected', event.target.value)}
                          disabled={saving}
                          aria-label={`Cantidad rechazada de ${item.description ?? item.product?.name ?? item.id}`}
                        />
                      </td>

                      <td>
                        <input
                          className="erp-control"
                          value={values.notes}
                          onChange={(event) => updateQuantity(item.id, 'notes', event.target.value)}
                          maxLength={5000}
                          disabled={saving}
                          placeholder="Incidencias…"
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </FormSection>

    <FormSection
        title="Remitos y archivos"
        description="Adjuntá el remito del proveedor, fotos de productos dañados u otros documentos."
      >
        <div className="reception-upload">
          <label
            htmlFor="reception-files"
            className={`reception-upload__area ${
              saving || files.length >= 10
                ? 'reception-upload__area--disabled'
                : ''
            }`}
          >
      

            <strong className="reception-upload__title">
              {files.length >= 10
                ? 'Límite de archivos alcanzado'
                : 'Adjuntá tus documentos'}
            </strong>

            <span className="reception-upload__description">
              Seleccioná remitos, comprobantes o fotos de incidencias.
            </span>

            <span className="erp-btn erp-btn-primary reception-upload__button">
              <Icon name="folder-open" size={17} />
              {files.length ? 'Agregar más archivos' : 'Seleccionar archivos'}
            </span>

            <span className="reception-upload__hint">
              PDF, JPG, PNG o WebP · Máximo 10 MB por archivo
            </span>

            <span className="reception-upload__counter">
              {files.length} de 10 archivos seleccionados
            </span>
          </label>
        </div>

        {files.length > 0 && (
          <div className="reception-upload__list">
            <div className="reception-upload__list-header">
              <strong>Archivos adjuntos</strong>
              <span>{files.length}/10</span>
            </div>

            {files.map((item, index) => (
              <div
                key={`${item.file.name}-${index}`}
                className="reception-upload__file"
              >
                <span className="reception-upload__file-icon">
                  <Icon
                    name={
                      item.file.type === 'application/pdf'
                        ? 'file-text'
                        : 'image'
                    }
                    size={22}
                  />
                </span>

                <div className="reception-upload__file-info">
                  <strong title={item.file.name}>
                    {item.file.name}
                  </strong>
                  <small>
                    {(item.file.size / 1024 / 1024).toFixed(2)} MB
                  </small>
                </div>

                <label className="field reception-upload__field">
                  <span className="field-label">Tipo</span>
                  <select
                    className="erp-control erp-select"
                    value={item.type}
                    onChange={(event) =>
                      updateFile(index, 'type', event.target.value)
                    }
                    disabled={saving}
                  >
                    <option value="delivery_note">Remito</option>
                    <option value="incidence_photo">Foto de incidencia</option>
                    <option value="other">Otro</option>
                  </select>
                </label>

                <label className="field reception-upload__field">
                  <span className="field-label">Descripción</span>
                  <input
                    className="erp-control"
                    value={item.description}
                    onChange={(event) =>
                      updateFile(index, 'description', event.target.value)
                    }
                    maxLength={1000}
                    disabled={saving}
                    placeholder="Ej.: caja dañada"
                  />
                </label>

                <button
                  type="button"
                  className="erp-btn erp-btn-outline-danger erp-btn--icon"
                  onClick={() => removeFile(index)}
                  disabled={saving}
                  aria-label={`Quitar ${item.file.name}`}
                  title="Quitar archivo"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </FormSection>

      {validationError && (
        <p className="form-help" role="status" style={{ marginTop: '1rem' }}>
          {validationError}
        </p>
      )}

      <div className="form-actions">
        <button
          className="erp-btn erp-btn-outline"
          type="button"
          onClick={() => navigate('/recepciones')}
          disabled={saving}
        >
          Cancelar
        </button>

        <button
          className="erp-btn erp-btn-primary"
          type="submit"
          disabled={saving || loadingOrders || Boolean(validationError)}
        >
          <Icon name="save" size={18} />
          {saving ? 'Guardando…' : 'Registrar recepción'}
        </button>
      </div>
    </form>
  )
}