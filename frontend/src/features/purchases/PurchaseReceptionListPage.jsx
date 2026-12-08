import { Link, useSearchParams } from 'react-router-dom'

import { Badge } from '../../components/Badge'
import { DataTable, Pagination } from '../../components/DataTable'
import { Icon } from '../../components/icons'
import { dateTime, normalizePaginator } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'
import { statusTone } from './api'

export function PurchaseReceptionListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const page = searchParams.get('page') ?? '1'
  const { data, loading, error, reload } =
    useApiResource(`/purchase-receptions?${new URLSearchParams({ page })}`)

  const { items, meta } = normalizePaginator(data)

  const columns = [
    {
      key: 'received_at',
      header: 'Fecha de recepción',
      render: (r) => dateTime(r.received_at),
    },
    {
      key: 'purchase_order_id',
      header: 'Orden de compra',
      render: (r) => (
        <strong>
          {r.purchase_order?.order_number ??
            r.purchase_order?.id ??
            `#${r.purchase_order_id}`}
        </strong>
      ),
    },
    {
      key: 'provider',
      header: 'Proveedor',
      render: (r) =>
        r.provider?.name ??
        r.purchase_order?.provider_name ??
        '—',
    },
    {
      key: 'delivery_note_number',
      header: 'N.º de remito',
      render: (r) => r.delivery_note_number || '—',
    },
    {
      key: 'status_name',
      header: 'Estado',
      render: (r) => (
        <Badge tone={statusTone(r.status_name)}>
          {r.status_name ?? 'Sin estado'}
        </Badge>
      ),
    },
    {
      key: 'attachments_count',
      header: 'Adjuntos',
      render: (r) =>
        r.attachments_count ?? r.attachments?.length ?? 0,
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'end',
      render: (r) => (
        <Link
          className="erp-btn erp-btn-outline erp-btn--sm"
          to={`/recepciones/${r.id}`}
        >
          Ver detalle
        </Link>
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Recepciones de productos</h1>
          <p className="page-subtitle">
            Controlá las cantidades recibidas, incidencias y remitos
            de las órdenes de compra.
          </p>
        </div>

        <div className="page-actions">
          <button
            className="erp-btn erp-btn-outline erp-btn--icon"
            type="button"
            onClick={reload}
            disabled={loading}
            title="Actualizar"
            aria-label="Actualizar listado"
          >
            <Icon name="refresh" size={18} />
          </button>

          <Link
            className="erp-btn erp-btn-primary"
            to="/recepciones/nueva"
          >
            <Icon name="add" size={18} />
            Nueva recepción
          </Link>
        </div>
      </div>

      <div className="erp-card">
        <div className="erp-card-head">
          <h2 className="erp-card-title">Listado de recepciones</h2>
        </div>

        <DataTable
          columns={columns}
          rows={items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyText="Todavía no hay recepciones registradas"
          footer={<Pagination meta={meta} onChange={(nextPage) => setSearchParams({ page: String(nextPage) }, { replace: true })} />}
        />
      </div>
    </>
  )
}
