import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { Badge } from '../../components/Badge'
import { DataTable, Pagination } from '../../components/DataTable'
import { Icon } from '../../components/icons'
import { dateTime, money, normalizePaginator } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'
import { useMasterOptions } from '../masters/useMasterOptions'
import { statusTone } from './api'

const RECEIPT_TYPES = [
  'Factura',
  'Nota de Crédito',
  'Nota de Débito',
  'Ticket',
  'Recibo',
  'Sin Factura',
]

const CURRENCIES = ['Pesos', 'Dólares']

export function PurchaseListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('search') ?? '')

  const page = Number(searchParams.get('page') ?? 1)
  const receiptType = searchParams.get('receipt_type_name') ?? ''
  const providerId = searchParams.get('provider_id') ?? ''
  const currency = searchParams.get('currency_name') ?? ''
  const status = searchParams.get('status_name') ?? ''

  const { options: providers } = useMasterOptions('providers')

  useEffect(() => {
    const value = search.trim()
    if (value === (searchParams.get('search') ?? '')) return

    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams)

      if (value) {
        next.set('search', value)
      } else {
        next.delete('search')
      }

      next.delete('page')
      setSearchParams(next, { replace: true })
    }, 300)

    return () => window.clearTimeout(timer)
  }, [search, searchParams, setSearchParams])

  const path = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      per_page: '20',
    })

    for (const key of [
      'search',
      'receipt_type_name',
      'provider_id',
      'currency_name',
      'status_name',
    ]) {
      const value = searchParams.get(key)

      if (value) {
        params.set(key, value)
      }
    }

    return `/purchases?${params.toString()}`
  }, [page, searchParams])

  const { data, loading, error, reload } = useApiResource(path)
  const { items, meta } = useMemo(
    () => normalizePaginator(data),
    [data],
  )

  const statusOptions = ['Pendiente', 'Pagada']

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams)

    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }

    next.delete('page')
    setSearchParams(next, { replace: true })
  }

  const goToPage = (value) => {
    const next = new URLSearchParams(searchParams)
    next.set('page', String(value))
    setSearchParams(next, { replace: true })
  }

  const clearFilters = () => {
    setSearch('')
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const hasFilters = Boolean(
    searchParams.get('search') ||
    receiptType ||
    providerId ||
    currency ||
    status
  )

  const columns = [
    {
      key: 'issue_date',
      header: 'Fecha',
      render: (p) => dateTime(p.issue_date),
    },
    {
      key: 'receipt_type_name',
      header: 'Tipo de comprobante',
      render: (p) => p.receipt_type_name ?? '—',
    },
    {
      key: 'full_number',
      header: 'Nro. comprobante',
      render: (p) => <strong>{p.full_number ?? '—'}</strong>,
    },
    {
      key: 'provider',
      header: 'Proveedor',
      render: (p) => p.provider_name ?? p.provider?.name ?? '—',
    },
    {
      key: 'currency_name',
      header: 'Moneda',
      render: (p) => p.currency_name ?? 'Pesos',
    },
    {
      key: 'total_amount',
      header: 'Total',
      align: 'end',
      render: (p) => money(p.total_amount),
    },
    {
      key: 'status_name',
      header: 'Estado',
      render: (p) => (
        <Badge tone={statusTone(p.status_name)}>
          {p.status_name ?? 'Pendiente'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'end',
      render: (p) => (
        <Link
          className="erp-btn erp-btn-outline erp-btn--sm"
          to={`/compras/${p.id}`}
        >
          Ver
        </Link>
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Compras</h1>
          <p className="page-subtitle">
            Comprobantes de compra a proveedores
          </p>
        </div>

        <div className="page-actions">
          <button
            className="erp-btn erp-btn-outline erp-btn--icon"
            type="button"
            onClick={reload}
            disabled={loading}
            title="Actualizar"
            aria-label="Actualizar el listado"
          >
            <Icon name="refresh" size={18} />
          </button>

          <Link className="erp-btn erp-btn-primary" to="/compras/nueva">
            <Icon name="add" size={18} />
            Nueva compra
          </Link>
        </div>
      </div>

      <div className="erp-card">
        <div className="erp-card-head erp-card-head--wrap">
          <h2 className="erp-card-title">Listado de compras</h2>

          <div className="erp-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar compra…"
              aria-label="Buscar compra"
            />
          </div>
        </div>

        <div className="erp-filters">
          <select
            className="erp-control erp-select erp-filter"
            value={receiptType}
            onChange={(event) =>
              updateParam('receipt_type_name', event.target.value)
            }
            aria-label="Filtrar por tipo de comprobante"
          >
            <option value="">Todos los comprobantes</option>
            {RECEIPT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            className="erp-control erp-select erp-filter"
            value={providerId}
            onChange={(event) =>
              updateParam('provider_id', event.target.value)
            }
            aria-label="Filtrar por proveedor"
          >
            <option value="">Todos los proveedores</option>
            {providers.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            className="erp-control erp-select erp-filter"
            value={currency}
            onChange={(event) =>
              updateParam('currency_name', event.target.value)
            }
            aria-label="Filtrar por moneda"
          >
            <option value="">Todas las monedas</option>
            {CURRENCIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>

          <select
            className="erp-control erp-select erp-filter"
            value={status}
            onChange={(event) =>
              updateParam('status_name', event.target.value)
            }
            aria-label="Filtrar por estado"
          >
            <option value="">Todos los estados</option>
            {statusOptions.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              className="erp-btn erp-btn-ghost erp-btn--sm"
              type="button"
              onClick={clearFilters}
            >
              <Icon name="close" size={15} />
              Limpiar filtros
            </button>
          )}
        </div>

        <DataTable
          columns={columns}
          rows={items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyText="No hay compras para mostrar"
          footer={<Pagination meta={meta} onChange={goToPage} />}
        />
      </div>
    </>
  )
}
