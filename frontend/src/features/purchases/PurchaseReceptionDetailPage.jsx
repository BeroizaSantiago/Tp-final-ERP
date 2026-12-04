import { Link, useNavigate, useParams } from 'react-router-dom'

import { Badge } from '../../components/Badge'
import { BackLink } from '../../components/fields'
import { Icon } from '../../components/icons'
import { dateTime, number } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'
import { statusTone } from './api'
import { useEffect, useState } from 'react'
import { downloadReceptionAttachment } from './api'
import { useToast } from '../../context/ToastContext'

function Detail({ label, value, wide }) {
  return (
    <div className={`detail-item${wide ? ' detail-item--wide' : ''}`}>
      <dt className="detail-label">{label}</dt>
      <dd className="detail-value">{value ?? '—'}</dd>
    </div>
  )
}

function attachmentTypeLabel(type) {
  const labels = {
    delivery_note: 'Remito',
    incidence_photo: 'Foto de incidencia',
    other: 'Otro documento',
  }

  return labels[type] ?? type ?? 'Archivo'
}

function productName(item) {
  return (
    item.product?.name ??
    item.purchase_order_item?.description ??
    item.purchaseOrderItem?.description ??
    'Producto sin nombre'
  )
}

function ReceptionAttachmentPreview({ receptionId, attachment }) {
  const [fileUrl, setFileUrl] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let objectUrl = null

    async function loadFile() {
      try {
        const blob = await downloadReceptionAttachment(
          receptionId,
          attachment.id,
        )

        if (cancelled) return

        objectUrl = URL.createObjectURL(blob)
        setFileUrl(objectUrl)
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'No se pudo cargar la vista previa.')
        }
      }
    }

    loadFile()

    return () => {
      cancelled = true

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [receptionId, attachment.id])

  const filename = attachment.original_name || 'archivo-adjunto'
  const mimeType = (attachment.mime_type || '').toLowerCase()

  const isImage =
    mimeType.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif)$/i.test(filename)

  const isPdf =
    mimeType === 'application/pdf' ||
    /\.pdf$/i.test(filename)

  return (
    <div
      className="erp-card"
      style={{ padding: '1rem', minWidth: 0 }}
    >
      {isImage && fileUrl ? (
        <a
          href={fileUrl}
          target="_blank"
          rel="noreferrer"
          title="Abrir imagen en otra pestaña"
        >
          <img
            src={fileUrl}
            alt={filename}
            loading="lazy"
            style={{
              display: 'block',
              width: '100%',
              height: '220px',
              objectFit: 'contain',
              borderRadius: '0.5rem',
              background: 'var(--surface-muted, #f3f4f6)',
            }}
          />
        </a>
      ) : null}

      {isPdf && fileUrl ? (
        <div
          style={{
            height: '220px',
            overflow: 'hidden',
            borderRadius: '0.5rem',
            background: 'var(--surface-muted, #f3f4f6)',
          }}
        >
          <iframe
            src={fileUrl}
            title={`Vista previa: ${filename}`}
            style={{
              width: '100%',
              height: '100%',
              border: 0,
            }}
          />
        </div>
      ) : null}

      {!isImage && !isPdf ? (
        <div
          style={{
            height: '100px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="file-text" size={40} />
        </div>
      ) : null}

      <div style={{ marginTop: '0.85rem' }}>
        <strong style={{ overflowWrap: 'anywhere' }}>{filename}</strong>

        <p className="detail-text">
          {attachmentTypeLabel(attachment.type)}
        </p>

        {attachment.description ? (
          <p className="detail-text">{attachment.description}</p>
        ) : null}

        {error ? (
          <p className="detail-text" role="alert">{error}</p>
        ) : !fileUrl ? (
          <p className="detail-text">Cargando archivo…</p>
        ) : null}

        {fileUrl ? (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.5rem',
              marginTop: '0.75rem',
            }}
          >
            {isPdf ? (
              <a
                className="erp-btn erp-btn-primary"
                href={fileUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="file-text" size={16} />
                Abrir PDF
              </a>
            ) : null}

            <a
              className="erp-btn erp-btn-outline"
              href={fileUrl}
              download={filename}
            >
              <Icon name="download" size={16} />
              Descargar
            </a>
          </div>
        ) : null}
      </div>
    </div>
  )
}


export function PurchaseReceptionDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const toast = useToast()
  const [downloadingId, setDownloadingId] = useState(null)

  async function handleDownload(attachment) {
  setDownloadingId(attachment.id)

  try {
    const blob = await downloadReceptionAttachment(id, attachment.id)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = attachment.original_name || 'archivo-adjunto'
    document.body.appendChild(link)
    link.click()
    link.remove()

    URL.revokeObjectURL(url)
  } catch (error) {
    toast.error('No se pudo descargar el archivo', error.message)
  } finally {
    setDownloadingId(null)
  }
}

  const {
    data: reception,
    loading,
    error,
  } = useApiResource(`/purchase-receptions/${id}`, { deps: [id] })

  if (loading) {
    return (
      <div className="table-state">
        <span
          className="app-loader-spinner app-loader-spinner--sm"
          aria-hidden="true"
        />
        <span>Cargando recepción…</span>
      </div>
    )
  }

  if (error || !reception) {
    return (
      <>
        <BackLink to="/recepciones">Volver a recepciones</BackLink>
        <div className="erp-alert" role="alert">
          {error?.message ?? 'No se encontró la recepción solicitada.'}
        </div>
      </>
    )
  }

  const record = reception.data ?? reception

  const items = record.items ?? []
  const attachments = record.attachments ?? []

  const totals = items.reduce(
    (result, item) => ({
      received: result.received + Number(item.quantity_received ?? 0),
      accepted: result.accepted + Number(item.quantity_accepted ?? 0),
      rejected: result.rejected + Number(item.quantity_rejected ?? 0),
    }),
    { received: 0, accepted: 0, rejected: 0 },
  )

  const order = record.purchase_order ?? record.purchaseOrder
  const provider =
    record.provider?.name ??
    record.provider_name ??
    order?.provider?.name

  return (
    <>
      <div className="page-head">
        <div>
          <BackLink to="/recepciones">Volver a recepciones</BackLink>

          <h1 className="page-title">
            Recepción <Badge tone="primary">N.º {record.id}</Badge>
          </h1>

          <p className="page-subtitle">
            Detalle de la recepción de productos de una orden de compra
          </p>
        </div>

        <div className="page-actions">
          <Badge tone={statusTone(record.status_name)}>
            {record.status_name ?? 'Sin estado'}
          </Badge>
        </div>
      </div>

      <div className="erp-card">
        <div className="erp-card-head">
          <h2 className="erp-card-title">Datos de la recepción</h2>
        </div>

        <dl className="detail-list detail-list--grid">
          <Detail label="Proveedor" value={provider} />

          <Detail
            label="Orden de compra"
            value={
              order?.order_number
                ? `Orden ${order.order_number}`
                : record.purchase_order_id
                  ? `Orden N.º ${record.purchase_order_id}`
                  : null
            }
          />

          <Detail label="Fecha de recepción" value={dateTime(record.received_at)} />

          <Detail
            label="Número de remito"
            value={record.delivery_note_number}
          />

          <Detail label="Responsable" value={record.received_by} />

          <Detail label="Estado" value={record.status_name} />
        </dl>

        {record.purchase_order_id ? (
          <div className="form-actions">
            <Link
              className="erp-btn erp-btn-outline"
              to={`/ordenes/${record.purchase_order_id}`}
            >
              <Icon name="file-text" size={18} />
              Ver orden de compra
            </Link>
          </div>
        ) : null}
      </div>

      <div className="erp-card">
        <div className="erp-card-head">
          <h2 className="erp-card-title">Resumen de cantidades</h2>
        </div>

        <dl className="detail-list detail-list--grid">
          <Detail label="Productos recibidos" value={number(items.length)} />
          <Detail label="Unidades recibidas" value={number(totals.received)} />
          <Detail label="Unidades aceptadas" value={number(totals.accepted)} />
          <Detail label="Unidades rechazadas" value={number(totals.rejected)} />
        </dl>
      </div>

      <div className="erp-card">
        <div className="erp-card-head">
          <h2 className="erp-card-title">Productos de la recepción</h2>
        </div>

        <div className="table-scroll">
          <table className="erp-table">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="is-end">Solicitado</th>
                <th className="is-end">Recibido</th>
                <th className="is-end">Aceptado</th>
                <th className="is-end">Rechazado</th>
                <th>Observaciones</th>
              </tr>
            </thead>

            <tbody>
              {items.length ? (
                items.map((item) => {
                  const orderItem =
                    item.purchase_order_item ?? item.purchaseOrderItem

                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{productName(item)}</strong>
                      </td>

                      <td className="is-end">
                        {number(orderItem?.quantity)}
                      </td>

                      <td className="is-end">
                        {number(item.quantity_received)}
                      </td>

                      <td className="is-end">
                        {number(item.quantity_accepted)}
                      </td>

                      <td className="is-end">
                        {number(item.quantity_rejected)}
                      </td>

                      <td>{item.notes || '—'}</td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="table-state">
                      <strong>La recepción no tiene productos registrados.</strong>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>


<div className="erp-card">
  <div className="erp-card-head">
    <h2 className="erp-card-title">
      Remitos y archivos adjuntos
    </h2>
  </div>

  {attachments.length ? (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
        gap: '1rem',
      }}
    >
      {attachments.map((attachment) => (
        <ReceptionAttachmentPreview
          key={attachment.id}
          receptionId={id}
          attachment={attachment}
        />
      ))}
    </div>
  ) : (
    <div className="table-state">
      <strong>No hay archivos adjuntos en esta recepción.</strong>
      <span>
        Los remitos y las fotos de incidencias aparecerán aquí cuando estén cargados.
      </span>
    </div>
  )}
</div>


      {reception.notes ? (
        <div className="erp-card">
          <div className="erp-card-head">
            <h2 className="erp-card-title">Observaciones generales</h2>
          </div>

          <p className="detail-text">{reception.notes}</p>
        </div>
      ) : null}

      <div className="detail-footer">
        <button
          className="erp-btn erp-btn-outline"
          type="button"
          onClick={() => navigate('/recepciones')}
        >
          Volver al listado
        </button>
      </div>
    </>
  )
}
