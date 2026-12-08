import { apiRequest } from '../../lib/api'

/**
 * API del módulo de Ventas.
 *
 * Envuelve los endpoints de `routes/api.php` del dominio de ventas:
 * facturas, notas de crédito, clientes y productos.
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

/* ------------------------------------------------------------- facturas */

export function listInvoices(params) {
  return apiRequest(`/invoices${buildQuery(params)}`)
}

export function getInvoice(id) {
  return apiRequest(`/invoices/${id}`)
}

export function createInvoice(payload) {
  return apiRequest(`/invoices`, { method: 'POST', body: payload })
}

export function addInvoicePayment(id, payload) {
  return apiRequest(`/invoices/${id}/payments`, { method: 'POST', body: payload })
}

export function finalizeInvoice(id) {
  return apiRequest(`/invoices/${id}/finalize`, { method: 'POST' })
}

export async function getInvoicePdf(id) {
  return apiRequest(`/invoices/${id}/pdf?_=${Date.now()}`, { method: 'GET' })
}

export async function downloadInvoicePdf(id) {
  const result = await getInvoicePdf(id)

  if (!result?.pdf) {
    throw new Error('No se pudo generar el PDF del comprobante.')
  }

  const binary = atob(result.pdf)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = result.filename || `comprobante-${id}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()

  URL.revokeObjectURL(url)
}

export function sendInvoicePdfEmail(id) {
  return apiRequest(`/invoices/${id}/send-email`, {
    method: 'POST',
  })
}


/* ------------------------------------------------------------- formas de pago */

export function listPaymentMethods(id, params) {
  return apiRequest(`/invoices/${id}/payments${buildQuery(params)}`)
}

export function addPaymentMethod(id, payload) {
  return apiRequest(`/invoices/${id}/payments`, { method: 'POST', body: payload })
}

export function applyPromotion(id, payload) {
  return apiRequest(`/invoices/${id}/promotions/${payload.id}/apply`, {
    method: 'POST',
    body: payload,
  })
}

export function getCompatiblePromotions(id, paymentMethods) {
  const params = new URLSearchParams()
  if (paymentMethods && paymentMethods.length) {
    paymentMethods.forEach((m) => params.append('payment_methods[]', m))
  }
  const query = params.toString()
  return apiRequest(`/invoices/${id}/compatible-promotions${query ? `?${query}` : ''}`)
}

/* ------------------------------------------------------------- crédito y notas */

export function listCreditNotes(params) {
  return apiRequest(`/credit-notes${buildQuery(params)}`)
}

export function getCreditNote(id) {
  return apiRequest(`/credit-notes/${id}`)
}

export function createCreditNote(payload) {
  return apiRequest(`/credit-notes`, { method: 'POST', body: payload })
}

export function authorizeArca(id) {
  return apiRequest(`/credit-notes/${id}/authorize`, { method: 'POST' })
}

/* ------------------------------------------------------------- clientes */

export function listClients(params) {
  return apiRequest(`/clients${buildQuery(params)}`)
}

export function getClient(id) {
  return apiRequest(`/clients/${id}`)
}

export function createClient(payload) {
  return apiRequest('/clients', { method: 'POST', body: payload })
}

export function updateClient(id, payload) {
  return apiRequest(`/clients/${id}`, { method: 'PUT', body: payload })
}

/* ------------------------------------------------------ devoluciones de clientes */

export function listCustomerBookReturns(params = {}) {
  return apiRequest(`/customer-book-returns${buildQuery(params)}`)
}

export function getCustomerBookReturn(id) {
  return apiRequest(`/customer-book-returns/${id}`)
}

export function createCustomerBookReturn(payload) {
  return apiRequest('/customer-book-returns', {method: 'POST', body: payload,})
}

export function updateCustomerBookReturnStatus(id, status) {
  return apiRequest(`/customer-book-returns/${id}/status`, {method: 'PUT',body: { status },})
}

/* ------------------------------------------------------------- productos */

export function listProducts(params) {
  return apiRequest(`/products${buildQuery(params)}`)
}

export function searchProducts(query) {
  return apiRequest(
    `/products?${new URLSearchParams({
      search: query,
      per_page: '10',
      is_active: '1',
    }).toString()}`
  )
}

export function getProduct(id) {
  return apiRequest(`/products/${id}`)
}

export function searchClients(query) {
  return apiRequest(`/clients?${new URLSearchParams({ search: query }).toString()}`)
}

/* ------------------------------------------------------------- proveedores */

export function listProviders(params) {
  return apiRequest(`/providers${buildQuery(params)}`)
}

export function getProvider(id) {
  return apiRequest(`/providers/${id}`)
}

/* ------------------------------------------------------------- voucher */

export function lookupVoucher(code) {
  return apiRequest(`/vouchers/lookup/${encodeURIComponent(code)}`, {
    headers: { Accept: 'application/json' },
  })
}

export function getVoucher(id) {
  return apiRequest(`/vouchers/${id}`, { headers: { Accept: 'application/json' } })
}

/* ------------------------------------------------------------- catálogos */

export function listReasons(params) {
  return apiRequest(`/credit-note-reasons${buildQuery(params)}`)
}

export function listStockLocations() {
  return apiRequest(`/stock-locations`)
}

/* ------------------------------------------------------------- promociones de ventas */

export const DISCOUNT_TYPE_LABEL = {
  percentage: 'Porcentaje',
  fixed_amount: 'Importe fijo',
  special_price: 'Precio especial',
  combo: 'Combo',
}

export const APPLIES_TO_LABEL = {
  all: 'Todos',
  product: 'Libros',
  author: 'Autores',
  category: 'Géneros',
  collection: 'Colecciones',
  publisher: 'Editoriales',
  brand: 'Marcas',
}

export const APPLIES_TO_OPTIONS = Object.entries(APPLIES_TO_LABEL).map(([value, label]) => ({
  value,
  label,
}))

/** Clave de columna de `sales_promotion_items` para cada alcance. */
export const APPLIES_TO_COLUMN = {
  product: 'product_id',
  author: 'author_id',
  category: 'category_id',
  collection: 'collection_id',
  publisher: 'publisher_id',
  brand: 'brand_id',
}

export function listSalesPromotions(params) {
  return apiRequest(`/sales-promotions${buildQuery(params)}`)
}

export function getSalesPromotion(id) {
  return apiRequest(`/sales-promotions/${id}`)
}

export function createSalesPromotion(payload) {
  return apiRequest(`/sales-promotions`, { method: 'POST', body: payload })
}

export function updateSalesPromotion(id, payload) {
  return apiRequest(`/sales-promotions/${id}`, { method: 'PUT', body: payload })
}

export function toggleSalesPromotion(id) {
  return apiRequest(`/sales-promotions/${id}/toggle`, { method: 'POST' })
}

/* ------------------------------------------------------------- maestros para alcances de promocion */

export function listAuthors(params) {
  return apiRequest(`/authors${buildQuery(params)}`)
}

export function listProductCategories(params) {
  return apiRequest(`/product-categories${buildQuery(params)}`)
}

export function listPublishers(params) {
  return apiRequest(`/publishers${buildQuery(params)}`)
}

export function listCollections(params) {
  return apiRequest(`/collections${buildQuery(params)}`)
}

export function listBrands(params) {
  return apiRequest(`/brands${buildQuery(params)}`)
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
  [/cobrada|pagada|recibida|completada|finalizada|aprobada|autorizada|emitida/, 'success'],
  [/pendiente|parcial|borrador|registrado|procesando/, 'warning'],
  [/anulada|cancelada|rechazada/, 'danger'],
]

export function saleStatusLabel(status) {
  return /^(?:pend\. cobro|pendiente cob(?:ro)?)$/i.test(status ?? '') ? 'Pendiente' : status
}

/** Mismo criterio de color de estado que las vistas Blade. */
export function statusTone(status) {
  const value = String(saleStatusLabel(status) ?? '').toLowerCase()

  const match = STATUS_TONES.find(([pattern]) => pattern.test(value))

  return match ? match[1] : 'secondary'
}
