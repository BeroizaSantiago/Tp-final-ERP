import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { Badge } from '../../components/Badge'
import { DataTable, Pagination } from '../../components/DataTable'
import { Icon } from '../../components/icons'
import { dateTime, money, normalizePaginator } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'
import { useMasterOptions } from '../masters/useMasterOptions'
import { saleStatusLabel, statusTone } from './api'

const CURRENCIES = ['Pesos', 'Dólares']

const STATUS_OPTIONS = [
  'Pendiente',
  'Cobrada',
]

export function SaleListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('search') ?? '')

  const page = Number(searchParams.get('page') ?? 1)
  const clientId = searchParams.get('client_id') ?? ''
  const currency = searchParams.get('currency_name') ?? ''
  const status = saleStatusLabel(searchParams.get('status_name')) ?? ''

  const { options: clients, loading: clientsLoading, error: clientsError } = useMasterOptions('clients')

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
      'letter',
      'client_id',
      'currency_name',
      'status_name',
    ]) {
      const value = searchParams.get(key)

      if (value) {
        params.set(key, value)
      }
    }

    return `/invoices?${params.toString()}`
  }, [page, searchParams])

  const { data, loading, error, reload } = useApiResource(path)

  const { items, meta } = useMemo(
    () => normalizePaginator(data),
    [data],
  )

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
    clientId ||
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
      key: 'full_number',
      header: 'Comprobante',
      render: (p) => (
        <div>
          <strong>{p.full_number ?? '—'}</strong>
          <div className="text-muted">
            <small>
              {p.receipt_type_name ?? '—'}
              {p.letter && p.letter !== '-' ? ` ${p.letter}` : ''}
            </small>
          </div>
        </div>
      ),
    },
    {
      key: 'customer_name',
      header: 'Cliente',
      render: (p) => p.customer_name ?? p.client?.name ?? '—',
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
          {saleStatusLabel(p.status_name) ?? 'Pendiente'}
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
          to={`/ventas/${p.id}`}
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
          <h1 className="page-title">Ventas</h1>
          <p className="page-subtitle">
            Comprobantes emitidos a clientes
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

          <Link className="erp-btn erp-btn-primary" to="/ventas/nueva">
            <Icon name="add" size={18} />
            Nueva Venta
          </Link>
        </div>
      </div>

      <div className="erp-card">
        <div className="erp-card-head erp-card-head--wrap">
          <h2 className="erp-card-title">Listado de ventas</h2>

          <div className="erp-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar venta…"
              aria-label="Buscar venta"
            />
          </div>
        </div>

        <div className="erp-filters">
          <select
            className="erp-control erp-select erp-filter"
            value={clientId}
            onChange={(event) =>
              updateParam('client_id', event.target.value)
            }
            aria-label="Filtrar por cliente"
          >
            <option value="">Todos los clientes</option>
            {clients.map((option) => (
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
            {STATUS_OPTIONS.map((value) => (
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
          emptyText="No hay ventas para mostrar"
          footer={<Pagination meta={meta} onChange={goToPage} />}
        />
      </div>
    </>
  )
}
