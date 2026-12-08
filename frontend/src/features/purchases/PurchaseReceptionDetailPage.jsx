import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { Badge } from '../../components/Badge'
import { DataTable } from '../../components/DataTable'
import { BackLink } from '../../components/fields'
import { Icon } from '../../components/icons'
import { dateTime, number } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'
import { downloadReceptionAttachment, statusTone } from './api'
import './reception.css'

function Detail({ label, value }) {
  return (
    <div className="detail-item">
      <dt className="detail-label">{label}</dt>
      <dd className="detail-value">{value ?? '—'}</dd>
    </div>
  )
}

const attachmentTypes = {
  delivery_note: 'Remito',
  incidence_photo: 'Foto de incidencia',
  other: 'Otro documento',
}

function orderItem(item) {
  return item.purchase_order_item ?? item.purchaseOrderItem
}

const columns = [
  {
    key: 'product',
    header: 'Producto',
    render: (item) => (
      <strong>{item.product?.name ?? orderItem(item)?.description ?? 'Producto sin nombre'}</strong>
    ),
  },
  { key: 'ordered', header: 'Solicitado', align: 'end', render: (item) => number(orderItem(item)?.quantity) },
  { key: 'received', header: 'Recibido', align: 'end', render: (item) => number(item.quantity_received) },
  { key: 'accepted', header: 'Aceptado', align: 'end', render: (item) => number(item.quantity_accepted) },
  { key: 'rejected', header: 'Rechazado', align: 'end', render: (item) => number(item.quantity_rejected) },
  { key: 'notes', header: 'Observaciones', render: (item) => item.notes || '—' },
]

function ReceptionAttachmentPreview({ receptionId, attachment }) {
  const [fileUrl, setFileUrl] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let objectUrl = null
    setFileUrl(null)
    setError('')

    async function loadFile() {
      try {
        const blob = await downloadReceptionAttachment(receptionId, attachment.id)
        if (cancelled) return

        objectUrl = URL.createObjectURL(blob)
        setFileUrl(objectUrl)
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudo cargar el archivo.')
      }
    }

    loadFile()

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [receptionId, attachment.id])

  const filename = attachment.original_name || 'archivo-adjunto'
  const mimeType = (attachment.mime_type || '').toLowerCase()
  const isImage = mimeType.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(filename)
  const isPdf = mimeType === 'application/pdf' || /\.pdf$/i.test(filename)

  return (
    <article className="reception-attachment">
      <div className="reception-file-name reception-attachment-head">
        <span className="reception-file-icon"><Icon name={isImage ? 'image' : 'fileList'} size={20} /></span>
        <div className="reception-file-info">
          <strong>{filename}</strong>
          <small>{attachmentTypes[attachment.type] ?? attachment.type ?? 'Archivo'}</small>
        </div>
      </div>

      {fileUrl && isImage && (
        <a className="reception-attachment-preview" href={fileUrl} target="_blank" rel="noreferrer">
          <img src={fileUrl} alt={filename} loading="lazy" />
        </a>
      )}

      {fileUrl && isPdf && (
        <div className="reception-attachment-preview">
          <iframe src={`${fileUrl}#toolbar=0&navpanes=0`} title={`Vista previa de ${filename}`} loading="lazy" />
        </div>
      )}

      {attachment.description && <p className="reception-attachment-description">{attachment.description}</p>}

      {error ? (
        <p className="reception-attachment-description" role="alert">{error}</p>
      ) : !fileUrl ? (
        <p className="reception-attachment-description" role="status">Cargando archivo…</p>
      ) : (
        <div className="reception-attachment-actions">
          {(isPdf || isImage) && (
            <a className="erp-btn erp-btn-outline erp-btn--sm" href={fileUrl} target="_blank" rel="noreferrer">
              <Icon name="eyeFilled" size={16} />
              {isPdf ? 'Abrir PDF' : 'Abrir imagen'}
            </a>
          )}
          <a className="erp-btn erp-btn-outline erp-btn--sm" href={fileUrl} download={filename}>Descargar</a>
        </div>
      )}
    </article>
  )
}

export function PurchaseReceptionDetailPage() {
  const { id } = useParams()
  const { state } = useLocation()
  const { data: reception, loading, error } = useApiResource(`/purchase-receptions/${id}`, { deps: [id] })

  if (loading) {
    return (
      <div className="table-state">
        <span className="app-loader-spinner app-loader-spinner--sm" aria-hidden="true" />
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
  const counts = [
    ['Productos', items.length],
    ['Unidades recibidas', items.reduce((sum, item) => sum + Number(item.quantity_received ?? 0), 0)],
    ['Unidades aceptadas', items.reduce((sum, item) => sum + Number(item.quantity_accepted ?? 0), 0)],
    ['Unidades rechazadas', items.reduce((sum, item) => sum + Number(item.quantity_rejected ?? 0), 0)],
  ]
  const order = record.purchase_order ?? record.purchaseOrder
  const orderNumber = order?.order_number ?? (record.purchase_order_id ? `N.º ${record.purchase_order_id}` : null)
  const provider = record.provider?.name ?? record.provider_name ?? order?.provider?.name

  return (
    <>
      <div className="page-head">
        <div>
          <BackLink to="/recepciones">Volver a recepciones</BackLink>
          <h1 className="page-title">Recepción N.º {record.id}</h1>
          {provider && <p className="page-subtitle">{provider}</p>}
        </div>
        <div className="page-actions">
          <Badge tone={statusTone(record.status_name)}>{record.status_name ?? 'Sin estado'}</Badge>
          {record.purchase_order_id && (
            <Link className="erp-btn erp-btn-outline" to={`/ordenes/${record.purchase_order_id}`}>
              <Icon name="fileList" size={17} />
              Ver orden de compra
            </Link>
          )}
          {record.purchase ? (
            <Link className="erp-btn erp-btn-outline" to={`/compras/${record.purchase.id}`}>Ver comprobante</Link>
          ) : Boolean(record.purchase_items?.length) && (
            <Link className="erp-btn erp-btn-primary" to={`/compras/nueva?recepcion=${record.id}`}>
              <Icon name="add" size={17} />
              Registrar compra de la orden
            </Link>
          )}
        </div>
      </div>

      <div className="reception-detail">
        {state?.warning && (
          <div className="reception-validation" role="alert">
            <Icon name="warning" size={17} />
            <span>{state.warning} {state.attachmentError}</span>
          </div>
        )}

        <dl className="reception-summary" aria-label="Resumen de cantidades">
          {counts.map(([label, value]) => (
            <div className="erp-card reception-summary-card" key={label}>
              <dt>{label}</dt>
              <dd>{number(value)}</dd>
            </div>
          ))}
        </dl>

        <section className="erp-card">
          <div className="erp-card-head"><h2 className="erp-card-title">Datos de la recepción</h2></div>
          <dl className="detail-list detail-list--grid">
            <Detail label="Proveedor" value={provider} />
            <Detail label="Orden de compra" value={orderNumber} />
            <Detail label="Fecha de recepción" value={dateTime(record.received_at)} />
            <Detail label="Número de remito" value={record.delivery_note_number} />
            <Detail label="Responsable" value={record.received_by} />
          </dl>
          {record.notes && <p className="detail-text reception-notes"><strong>Observaciones generales</strong>{record.notes}</p>}
        </section>

        <section className="erp-card">
          <div className="erp-card-head"><h2 className="erp-card-title">Productos de la recepción</h2></div>
          <DataTable columns={columns} rows={items} emptyText="La recepción no tiene productos registrados." />
        </section>

        <section className="erp-card">
          <div className="erp-card-head"><h2 className="erp-card-title">Remitos y archivos</h2></div>
          {attachments.length ? (
            <div className="reception-attachments">
              {attachments.map((attachment) => (
                <ReceptionAttachmentPreview key={attachment.id} receptionId={id} attachment={attachment} />
              ))}
            </div>
          ) : (
            <div className="reception-empty reception-empty--padded">
              <Icon name="fileList" size={20} />
              <span>No hay archivos adjuntos en esta recepción.</span>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
