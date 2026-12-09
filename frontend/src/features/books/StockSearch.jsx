import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Badge } from '../../components/Badge'
import { DataTable, Pagination } from '../../components/DataTable'
import { FormSection, Select, TextInput } from '../../components/fields'
import { Icon } from '../../components/icons'
import { money, normalizePaginator } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'
import { useMasterOptions } from '../masters/useMasterOptions'

const emptyFilters = { name: '', author_id: '', category_id: '', publisher_id: '' }
const minSearchLength = 3

function stockStatus(stock) {
  const quantity = Number(stock ?? 0)
  if (quantity <= 0) return <Badge tone="danger">Sin stock</Badge>

  return <Badge tone={quantity <= 3 ? 'warning' : 'success'}>{quantity}</Badge>
}

const columns = [
  {
    key: 'image_full_url',
    header: '',
    render: (row) => row.image_full_url ? (
      <img src={row.image_full_url} alt={row.name} style={{ width: '100px', height: 'auto' }} />
    ) : (
      <Icon name="book" size={16} />
    ),
  },
  {
    key: 'name',
    header: 'Libro',
    render: (row) => (
      <div style={{ fontSize: '16px', fontWeight: 'bold' }}>
        {row.name || '—'}<br />
        <small>{row.author?.name ?? (typeof row.author === 'string' ? row.author : '—')}</small>
      </div>
    ),
  },
  {
    key: 'current_stock',
    header: 'Stock',
    render: (row) => <div style={{ fontSize: '15px' }}>{stockStatus(row.current_stock)}</div>,
  },
  {
    key: 'unit_value',
    header: 'Valor unitario',
    align: 'end',
    render: (row) => <div style={{ fontSize: '15px' }}>{money(Number(row.price_a_with_tax ?? 0))}</div>,
  },
  {
    key: 'valuation',
    header: 'Valorización',
    align: 'end',
    render: (row) => (
      <div style={{ fontSize: '15px', fontWeight: 'bold' }}>
        {money(Number(row.price_a_with_tax ?? 0) * Number(row.current_stock ?? 0))}
      </div>
    ),
  },
]

export function StockSearch() {
  const [filters, setFilters] = useState(emptyFilters)
  const [request, setRequest] = useState(null)
  const { options: authors } = useMasterOptions('authors')
  const { options: categories } = useMasterOptions('product-categories')
  const { options: publishers } = useMasterOptions('publishers')

  const term = filters.name.trim()
  const searchParams = new URLSearchParams({
    search: term,
    author_id: filters.author_id,
    category_id: filters.category_id,
    publisher_id: filters.publisher_id,
    per_page: '20',
  }).toString()
  const path = request ? `/products?${request.params}&page=${request.page}` : null
  const { data, loading, error, reload } = useApiResource(path)
  const { items, meta } = normalizePaginator(data)

  useEffect(() => {
    if (term.length < minSearchLength) return undefined

    const timer = window.setTimeout(() => {
      setRequest((current) => current?.params === searchParams ? current : { params: searchParams, page: 1 })
    }, 300)

    return () => window.clearTimeout(timer)
  }, [term, searchParams])

  function change(field) {
    return (event) => {
      const { value } = event.target
      setFilters((current) => ({ ...current, [field]: value }))
      if (field === 'name' && value.trim().length < minSearchLength) setRequest(null)
    }
  }

  function search(event) {
    event.preventDefault()
    if (term && term.length < minSearchLength) return

    if (request?.params === searchParams && request.page === 1) {
      reload()
    } else {
      setRequest({ params: searchParams, page: 1 })
    }
  }

  function clear() {
    setFilters(emptyFilters)
    setRequest(null)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Stock</h1>
          <p className="page-subtitle">Existencias actuales valorizadas por sucursal, depósito y variante</p>
        </div>
        <div className="page-actions">
          <Link className="erp-btn erp-btn-primary" to="/stock/ajuste">
            <Icon name="edit" size={17} />
            Nuevo ajuste
          </Link>
        </div>
      </div>

      <form onSubmit={search}>
        <FormSection title="Buscar stock">
          <div className="form-grid">
            <TextInput name="name" label="Producto" value={filters.name} onChange={change('name')}
              placeholder="ISBN, nombre o código" hint="Ingresá al menos 3 caracteres para buscar." />
            <Select name="author_id" label="Autor" value={filters.author_id} onChange={change('author_id')}
              options={authors} placeholder="Todos" />
            <Select name="category_id" label="Categoría" value={filters.category_id} onChange={change('category_id')}
              options={categories} placeholder="Todos" />
            <Select name="publisher_id" label="Editorial" value={filters.publisher_id} onChange={change('publisher_id')}
              options={publishers} placeholder="Todos" />
          </div>
          <div className="form-actions">
            <button className="erp-btn erp-btn-outline" type="button" onClick={clear}>
              <Icon name="close" size={18} /> Limpiar
            </button>
            <button className="erp-btn erp-btn-primary" type="submit" disabled={loading || (term.length > 0 && term.length < minSearchLength)}>
              <Icon name="search" size={18} /> {loading ? 'Buscando…' : 'Buscar'}
            </button>
          </div>
        </FormSection>
      </form>

      <FormSection title="Stock valorizado">
        {request ? (
          <DataTable
            columns={columns}
            rows={items}
            loading={loading}
            error={error}
            onRetry={reload}
            emptyText="No se encontraron libros con esos filtros."
            footer={<Pagination meta={meta} onChange={(page) => setRequest((current) => ({ ...current, page }))} />}
          />
        ) : (
          <p>Los resultados aparecerán al buscar un producto o aplicar los filtros.</p>
        )}
      </FormSection>
    </>
  )
}
