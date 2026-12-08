import { Navigate, Route, Routes } from 'react-router-dom'

import { AppLayout } from './components/AppLayout'
import { RequireAuth, RequireGuest } from './components/RouteGuards'
import { BookDetailPage } from './features/books/BookDetailPage'
import { BookFormPage } from './features/books/BookFormPage'
import { BookListPage } from './features/books/BookListPage'
import { MasterCrudPage } from './features/masters/MasterCrudPage'
import { MASTERS } from './features/masters/registry'
import { PurchaseListPage } from './features/purchases/PurchaseListPage'
import { PurchaseFormPage } from './features/purchases/PurchaseFormPage'
import { PurchaseDetailPage } from './features/purchases/PurchaseDetailPage'
import { PurchasePaymentPage } from './features/purchases/PurchasePaymentPage'
import { PurchaseReceptionListPage } from './features/purchases/PurchaseReceptionListPage'
import { PurchaseReceptionFormPage } from './features/purchases/PurchaseReceptionFormPage'
import { PurchaseReceptionDetailPage } from './features/purchases/PurchaseReceptionDetailPage'
import { BookReturnPurchaseListPage } from './features/purchases/BookReturnPurchaseListPage'
import { BookReturnPurchaseFormPage } from './features/purchases/BookReturnPurchaseFormPage'
import { BookReturnPurchaseDetailPage } from './features/purchases/BookReturnPurchaseDetailPage'
import { BookReturnSaleListPage } from './features/sales/BookReturnSaleListPage'
import { BookReturnSaleFormPage } from './features/sales/BookReturnSaleFormPage'
import { BookReturnSaleDetailPage } from './features/sales/BookReturnSaleDetailPage'
import { SaleListPage } from './features/sales/SaleListPage'
import { SaleFormPage } from './features/sales/SaleFormPage'
import { SalePaymentPage } from './features/sales/SalePaymentPage'
import { SaleDetailPage } from './features/sales/SaleDetailPage'
import { ClientsPage } from './features/sales/ClientsPage'
import { PromotionsListPage } from './features/sales/PromotionsListPage'
import { PromotionFormPage } from './features/sales/PromotionFormPage'
import { StockSearch } from './features/books/StockSearch'
import { StockAdjustmentPage } from './features/stock/StockAdjustmentPage'
import { OrderListPage } from './features/purchases/OrderListPage'
import { OrderFormPage } from './features/purchases/OrderFormPage'
import { OrderDetailPage } from './features/purchases/OrderDetailPage'
import { ExpenseListPage } from './features/purchases/ExpenseListPage'
import { ExpenseFormPage } from './features/purchases/ExpenseFormPage'
import { ExpenseDetailPage } from './features/purchases/ExpenseDetailPage'
import { ExpensePaymentPage } from './features/purchases/ExpensePaymentPage'
import { ProvidersPage } from './features/purchases/ProvidersPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/PlaceholderPages'
import { UsersPage } from './features/users/UsersPage'
import { AdminProfilePage } from './features/users/AdminProfilePage'
import { HOME_PATH } from './lib/routes'
import { StockMovementReportPage } from './features/reports/StockMovementReportPage'
import { SpecializedReportPage } from './features/reports/SpecializedReportPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { AIAssistantPage } from './features/ai/AIAssistantPage'

/**
 * Mapa de rutas de la SPA.
 *
 * Todas las vistas se sirven desde React: la navegación nunca abandona el origen
 * del frontend, ni siquiera al iniciar o cerrar sesión.
 */
export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <RequireGuest>
            <LoginPage />
          </RequireGuest>
        }
      />


      {/* Todo lo que requiere sesión vive dentro del layout de la aplicación. */}
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Navigate to={HOME_PATH} replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/usuarios" element={<UsersPage />} />
        <Route path="/perfil" element={<AdminProfilePage />} />
        <Route path="/asistente-ia" element={<AIAssistantPage />} />

        <Route path="/libros" element={<BookListPage />} />
        <Route path="/libros/nuevo" element={<BookFormPage />} />
        <Route path="/libros/:id" element={<BookDetailPage />} />
        <Route path="/libros/:id/editar" element={<BookFormPage />} />
        <Route path="/stock" element={<StockSearch />} />
        <Route path="/stock/ajuste" element={<StockAdjustmentPage />} />

        <Route path="/compras" element={<PurchaseListPage />} />
        <Route path="/compras/nueva" element={<PurchaseFormPage />} />
        <Route path="/compras/:id" element={<PurchaseDetailPage />} />
        <Route path="/compras/:id/pago" element={<PurchasePaymentPage />} />
        <Route path="/devoluciones-compras" element={<BookReturnPurchaseListPage />} />
        <Route path="/devoluciones-compras/nueva" element={<BookReturnPurchaseFormPage />} />
        <Route path="/devoluciones-proveedor/:id" element={<BookReturnPurchaseDetailPage />} />
        <Route path="/devoluciones-proveedor/:id/editar" element={<BookReturnPurchaseDetailPage />} />
        <Route path="/recepciones" element={<PurchaseReceptionListPage />} />
        <Route path="/recepciones/nueva" element={<PurchaseReceptionFormPage />} />
        <Route path="/recepciones/:id" element={<PurchaseReceptionDetailPage />} />

        <Route path="/ventas" element={<SaleListPage />} />
        <Route path="/ventas/nueva" element={<SaleFormPage />} />
        <Route path="/ventas/clientes" element={<ClientsPage />} />
        <Route path="/ventas/promociones" element={<PromotionsListPage />} />
        <Route path="/ventas/promociones/nuevo" element={<PromotionFormPage />} />
        <Route path="/ventas/promociones/:id/editar" element={<PromotionFormPage />} />
        <Route path="/ventas/:id" element={<SaleDetailPage />} />
        <Route path="/ventas/:id/pago" element={<SalePaymentPage />} />
        <Route path="/devoluciones-ventas" element={<BookReturnSaleListPage />} />
        <Route path="/devoluciones-ventas/nueva" element={<BookReturnSaleFormPage />} />
        <Route path="/devoluciones-cliente/:id" element={<BookReturnSaleDetailPage />} />
        <Route path="/devoluciones-cliente/:id/editar" element={<BookReturnSaleDetailPage />} />

        <Route path="/ordenes" element={<OrderListPage />} />
        <Route path="/ordenes/nueva" element={<OrderFormPage />} />
        <Route path="/ordenes/:id" element={<OrderDetailPage />} />

        <Route path="/gastos" element={<ExpenseListPage />} />
        <Route path="/gastos/nuevo" element={<ExpenseFormPage />} />
        <Route path="/gastos/:id" element={<ExpenseDetailPage />} />
        <Route path="/gastos/:id/pago" element={<ExpensePaymentPage />} />
        <Route path="/proveedores" element={<ProvidersPage />} />
        <Route path="/reportes/trazabilidad-stock" element={<StockMovementReportPage />} />
        <Route path="/reportes/especializados/stock" element={<Navigate to="/stock" replace />} />
        <Route path="/reportes/especializados/:type" element={<SpecializedReportPage />} />
        <Route path="/reportes/especializados" element={<Navigate to="/reportes/especializados/ventas" replace />} />

        {Object.values(MASTERS).map((config) => (
          <Route
            key={config.key}
            path={config.path}
            element={<MasterCrudPage config={config} />}
          />
        ))}
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
