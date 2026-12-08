import { apiRequest } from '../../lib/api'
import { API_URL } from '../../lib/config'
import { getToken } from '../../lib/session'

/**
 * API del módulo de Compras.
 *
 * Envuelve los endpoints de `routes/api.php` del dominio de compras:
 * comprobantes, órdenes, gastos varios, tipos de gasto y proveedores.
 */

function buildQuery(params = {}) {
  const search = new URLSearchParams()

  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') {
      return
    }

    search.set(key, String(value))
  })

  const query = search.toString()

  return query ? `?${query}` : ''
}

/* ---------------------------------------------------------------- compras */

export function listPurchases(params = {}) {
  return apiRequest(`/purchases${buildQuery(params)}`)
}

export function getPurchase(id) {
  return apiRequest(`/purchases/${id}`)
}

export function createPurchase(payload) {
  return apiRequest('/purchases', { method: 'POST', body: payload })
}

export function addPurchasePayment(id, payload) {
  return apiRequest(`/purchases/${id}/payments`, { method: 'POST', body: payload })
}

/* ------------------------------------------------------------- órdenes */

export function listPurchaseOrders(params) {
  return apiRequest(`/purchase-orders${buildQuery(params)}`)
}

export function getPurchaseOrder(id) {
  return apiRequest(`/purchase-orders/${id}`)
}

export function createPurchaseOrder(payload) {
  return apiRequest('/purchase-orders', { method: 'POST', body: payload })
}

export async function downloadPurchaseOrderPdf(id, orderNumber) {
  const token = getToken()
  const response = await fetch(`${API_URL}/purchase-orders/${encodeURIComponent(id)}/pdf`, {
    headers: {
      Accept: 'application/pdf',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/pdf')) {
    throw new Error('No se pudo descargar el PDF de la orden.')
  }

  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  const number = String(orderNumber || id).replace(/[^a-zA-Z0-9_-]/g, '-')
  link.href = url
  link.download = `orden-de-compra-${number}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* ------------------------------------------------------- gastos varios */

export function listMiscExpenses(params) {
  return apiRequest(`/misc-expenses${buildQuery(params)}`)
}

export function getMiscExpense(id) {
  return apiRequest(`/misc-expenses/${id}`)
}

export function createMiscExpense(payload) {
  return apiRequest('/misc-expenses', { method: 'POST', body: payload })
}

export function addMiscExpensePayment(id, payload) {
  return apiRequest(`/misc-expenses/${id}/payments`, { method: 'POST', body: payload })
}

/* ----------------------------------------------------- tipos de gasto */

export function listExpenseTypes() {
  return apiRequest('/expense-types')
}

export function createExpenseType(payload) {
  return apiRequest('/expense-types', { method: 'POST', body: payload })
}

export function updateExpenseType(id, payload) {
  return apiRequest(`/expense-types/${id}`, { method: 'PUT', body: payload })
}

export function deleteExpenseType(id) {
  return apiRequest(`/expense-types/${id}`, { method: 'DELETE' })
}

/* ---------------------------------------------------------- proveedores */

export function listProviders(params) {
  return apiRequest(`/providers${buildQuery(params)}`)
}

export function getProvider(id) {
  return apiRequest(`/providers/${id}`)
}

export function createProvider(payload) {
  return apiRequest('/providers', { method: 'POST', body: payload })
}

export function updateProvider(id, payload) {
  return apiRequest(`/providers/${id}`, { method: 'PUT', body: payload })
}


/* ------------------------------------------------------Devoluciones de libros a proveedores*/

export function listSupplierBookReturns(params) {
  return apiRequest(`/supplier-book-returns${buildQuery(params)}`)
}

export function createSupplierBookReturn(payload) {
  return apiRequest('/supplier-book-returns', {method: 'POST', body: payload})
}

export function getSupplierBookReturn(id) {
  return apiRequest(`/supplier-book-returns/${id}`)
}

export function updateSupplierBookReturnStatus(id, status) {
  return apiRequest(`/supplier-book-returns/${id}/status`, {method: 'PUT', body: { status }})
}

/* ------------------------------------------------------ catálogos usados */

export function listStockLocations() {
  return apiRequest('/stock-locations')
}

export function searchProducts(query) {
  return apiRequest(`/products?${new URLSearchParams({ search: query, per_page: '10', is_active: '1' }).toString()}`)
}

export function getProduct(id) {
  return apiRequest(`/products/${id}`)
}

export function searchProviders(query) {
  return apiRequest(`/providers?${new URLSearchParams({ search: query }).toString()}`)
}

/* ------------------------------------------------------------- utilidades */

/** Etiqueta legible de una variante de producto. */
export function variantLabel(variant) {
  if (!variant) {
    return '—'
  }

  const parts = [
    variant.category?.name,
    variant.brand?.name,
    variant.publisher?.name,
    variant.model?.name,
    variant.collection?.name,
    variant.size?.name,
    variant.color?.name,
  ].filter(Boolean)

  return parts.length ? parts.join(' · ') : variant.sku || `Variante #${variant.id}`
}

/** Color de la variante para mostrar en la fila del comprobante. */
export function variantColor(variant) {
  return variant?.color?.name ?? null
}

const STATUS_TONES = [
  [/anulada|cancelada|rechazada/, 'danger'],
  [/pendiente|parcial|borrador|con incidencias|registrado/, 'warning'],
  [/pagada|recibida|completada|aprobada|registrada/, 'success'],
]

const ORDER_STATUS_LABELS = {
  'Parcialmente recibida': 'Recepción parcial',
  'Recibida completa': 'Recepción completa',
}

export function orderStatusLabel(status) {
  return ORDER_STATUS_LABELS[status] ?? status
}

/** Mismo criterio de color de estado que las vistas Blade. */
export function statusTone(status) {
  const value = String(status ?? '').toLowerCase()

  const match = STATUS_TONES.find(([pattern]) => pattern.test(value))

  return match ? match[1] : 'secondary'
}

export function listPurchaseReceptions(params = {}) {
  const query = new URLSearchParams(params).toString()
  return apiRequest(`/purchase-receptions${query ? `?${query}` : ''}`)
}

export function listPendingPurchaseOrders(params = {}) {
  const query = new URLSearchParams(params).toString()
  return apiRequest(`/purchase-receptions/pending-orders${query ? `?${query}` : ''}`)
}

export function getPurchaseReception(id) {
  return apiRequest(`/purchase-receptions/${id}`)
}

export function createPurchaseReception(payload) {
  return apiRequest('/purchase-receptions', { method: 'POST', body: payload,})
}

export function uploadReceptionAttachments(receptionId, files) {
  const formData = new FormData()

  files.forEach((item, index) => {
    formData.append(`attachments[${index}][file]`, item.file)
    formData.append(`attachments[${index}][type]`, item.type)

    if (item.description) {
      formData.append(`attachments[${index}][description]`, item.description,)
    }

    if (item.purchase_reception_item_id) {
      formData.append(`attachments[${index}][purchase_reception_item_id]`, String(item.purchase_reception_item_id),)
    }
  })

  return apiRequest(`/purchase-receptions/${receptionId}/attachments`, {method: 'POST', body: formData,})
}

export function deleteReceptionAttachment(receptionId, attachmentId) {
  return apiRequest(`/purchase-receptions/${receptionId}/attachments/${attachmentId}`, { method: 'DELETE' },)
}

export async function downloadReceptionAttachment(receptionId, attachmentId) {
  const response = await fetch(
    `${API_URL}/purchase-receptions/${receptionId}/attachments/${attachmentId}`,
    {
      headers: {
        Accept: '*/*',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
    },
  )

  if (!response.ok) {
    throw new Error('No se pudo descargar el archivo adjunto.')
  }

  return response.blob()
}
