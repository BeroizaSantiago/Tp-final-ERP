import { useEffect, useMemo, useState } from 'react'

import { ActiveBadge } from '../../components/Badge'
import { DataTable, Pagination } from '../../components/DataTable'
import { Icon } from '../../components/icons'
import { useToast } from '../../context/ToastContext'
import { ApiError } from '../../lib/api'
import { normalizePaginator } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'
import { updateProvider } from './api'
import { ProviderFormModal, providerPayload } from './ProviderFormModal'

const ACTIVE_FILTERS = [
  { value: '', label: 'Todos' },
  { value: '1', label: 'Activos' },
  { value: '0', label: 'De baja' },
]

/** Normaliza los datos de una fila para actualizar el proveedor. */
function rowToPayload(row) {
  return providerPayload({
    ...row,
    code: row.code ?? '',
    name: row.name ?? '',
    is_active: Boolean(row.is_active),
  })
}

export function ProvidersPage() {
  const toast = useToast()

  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [draft, setDraft] = useState(null)
  const [toggling, setToggling] = useState(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)

    return () => window.clearTimeout(timer)
  }, [search])

  const path = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      per_page: '20',
    })

    if (query) {
      params.set('search', query)
    }

    if (status !== '') {
      params.set('is_active', status)
    }

    return `/providers?${params.toString()}`
  }, [page, query, status])

  const { data, loading, error, reload } = useApiResource(path)
  const { items, meta } = useMemo(() => normalizePaginator(data), [data])

  const openCreate = () => setDraft({ provider: null })

  const openEdit = (row) => setDraft({ provider: row })

  /** Habilita o da de baja un proveedor. */
  const toggleActive = async (row) => {
    setToggling(row.id)

    try {
      await updateProvider(row.id, {
        ...rowToPayload(row),
        is_active: !row.is_active,
      })

      toast.success(
        row.is_active ? 'Proveedor dado de baja' : 'Proveedor habilitado',
      )

      reload()
    } catch (err) {
      toast.error(
        'No se pudo actualizar el proveedor',
        err instanceof ApiError
          ? err.message
          : 'Ocurrió un error inesperado.',
      )
    } finally {
      setToggling(null)
    }
  }

  const columns = [
    {
      key: 'name',
      header: 'Nombre / Razón social',
      render: (row) => (
        <div>
          <strong>{row.name}</strong>
          {row.fantasy_name ? (
            <div className="erp-hint">{row.fantasy_name}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'document',
      header: 'Documento',
      render: (row) =>
        row.identification_number
          ? [
              row.document_type,
              row.identification_number,
            ].filter(Boolean).join(' · ')
          : '—',
    },
    {
      key: 'primary_phone',
      header: 'Teléfono',
      render: (row) => row.primary_phone ?? '—',
    },
    {
      key: 'email',
      header: 'Correo',
      render: (row) => row.email ?? '—',
    },
    {
      key: 'city_name',
      header: 'Localidad',
      render: (row) => row.city_name ?? '—',
    },
    {
      key: 'is_active',
      header: 'Estado',
      render: (row) => <ActiveBadge active={row.is_active} />,
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'end',
      render: (row) => (
        <div
          style={{
            display: 'flex',
            gap: '0.35rem',
            justifyContent: 'flex-end',
          }}
        >
          <button
            className="erp-btn erp-btn-outline erp-btn--icon erp-btn--sm"
            type="button"
            onClick={() => toggleActive(row)}
            disabled={toggling === row.id}
            title={
              row.is_active
                ? `Dar de baja ${row.name}`
                : `Habilitar ${row.name}`
            }
            aria-label={
              row.is_active
                ? `Dar de baja ${row.name}`
                : `Habilitar ${row.name}`
            }
          >
            <Icon
              name={row.is_active ? 'forbid' : 'checkCircle'}
              size={16}
            />
          </button>

          <button
            className="erp-btn erp-btn-outline erp-btn--icon erp-btn--sm"
            type="button"
            onClick={() => openEdit(row)}
            title={`Editar ${row.name}`}
            aria-label={`Editar ${row.name}`}
          >
            <Icon name="edit" size={16} />
          </button>
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Proveedores</h1>
          <p className="page-subtitle">
            Listado de proveedores registrados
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

          <button
            className="erp-btn erp-btn-primary"
            type="button"
            onClick={openCreate}
          >
            <Icon name="add" size={18} />
            Nuevo proveedor
          </button>
        </div>
      </div>

      <div className="erp-card">
        <div className="erp-card-head erp-card-head--wrap">
          <h2 className="erp-card-title">Listado</h2>

          <div className="erp-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar proveedor por nombre, documento o código…"
              aria-label="Buscar proveedor"
            />
          </div>
        </div>

        <div className="erp-filters">
          <select
            className="erp-control erp-select erp-filter"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
            aria-label="Filtrar por estado"
          >
            {ACTIVE_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <DataTable
          columns={columns}
          rows={items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyText="No hay proveedores para mostrar"
          footer={<Pagination meta={meta} onChange={setPage} />}
        />
      </div>

      {draft ? (
        <ProviderFormModal
          provider={draft.provider}
          onClose={() => setDraft(null)}
          onSaved={reload}
        />
      ) : null}
    </>
  )
}
