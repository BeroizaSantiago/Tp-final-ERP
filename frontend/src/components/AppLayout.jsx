import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { SidebarChat } from '../features/ai/SidebarChat'

import { Icon, OutlinedIcon } from './icons'
import { Logo } from './Logo'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../hooks/useTheme'
import { takeNotice } from '../lib/notice'
import { menuMasters } from '../features/masters/registry'

/**
 * Contenido del desplegable "Productos": libros, carga de libros y los
 * catálogos maestros, en el orden pedido. El menú se arma desde el registry,
 * así que agregar un maestro lo mete solo.
 */
const PRODUCT_ENTRIES = [
  { to: '/libros', label: 'Libros', icon: 'book' },
  { to: '/libros/nuevo', label: 'Cargar libro', icon: 'add' },
  { to: '/stock', label: 'Stock', icon: 'box' },
  { to: '/stock/ajuste', label: 'Ajuste de stock', icon: 'edit' },
]

const MASTER_ENTRIES = menuMasters().map((config) => ({
  to: config.path,
  label: config.label,
  icon: config.icon,
}))

/** Contenido del desplegable "Compras", en el orden pedido. */
const PURCHASE_ENTRIES = [
  { to: '/compras', label: 'Compras', icon: 'receipt' },
  { to: '/compras/nueva', label: 'Nueva compra', icon: 'add' },
  { to: '/ordenes', label: 'Órdenes de compra', icon: 'fileList' },
  { to: '/recepciones', label: 'Recepciones de productos', icon: 'stack' },
  { to: '/proveedores', label: 'Proveedores', icon: 'users' },
  { to: '/devoluciones-compras', label: 'Devoluciones Compras', icon: 'back' },
]

/** Contenido del desplegable "Ventas", en el orden pedido. */
const SALES_ENTRIES = [
  { to: '/ventas', label: 'Facturas', icon: 'receipt' },
  { to: '/ventas/nueva', label: 'Nueva factura', icon: 'add' },
  { to: '/ventas/clientes', label: 'Clientes', icon: 'users' },
  { to: '/ventas/promociones', label: 'Promociones y Descuentos', icon: 'priceTag' },
  { to: '/devoluciones-ventas', label: 'Devoluciones Ventas', icon: 'back' },
]

const REPORT_ENTRIES = [
  { to: '/reportes/especializados', label: 'Reportes especializados', icon: 'fileList' },
  { to: '/reportes/trazabilidad-stock', label: 'Trazabilidad de inventario', icon: 'barChart' },
]

/** Clave para recordar si el grupo quedó desplegado. */
const NAV_OPEN_KEY = 'erp.nav.productos'

/** Clave para recordar si el grupo de compras quedó desplegado. */
const NAV_COMPRAS_OPEN_KEY = 'erp.nav.compras'

/** Clave para recordar si el grupo de ventas quedó desplegado. */
const NAV_VENTAS_OPEN_KEY = 'erp.nav.ventas'

const NAV_REPORTES_OPEN_KEY = 'erp.nav.reportes'

function ThemeButton() {
  const { theme, toggleTheme } = useTheme()

  return (
    <button
      className="sidebar-theme"
      type="button"
      onClick={toggleTheme}
      aria-label="Cambiar tema"
      title="Cambiar tema"
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moonClear'} size={18} />
    </button>
  )
}

function UserMenu({ onLogout }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!open) {
      return undefined
    }

    const closeOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)

    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const initials = (user?.name ?? '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')

  return (
    <div className="sidebar-user" ref={menuRef}>
      <div className="sidebar-user-row">
        <button
          ref={buttonRef}
          className="sidebar-user-button"
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={open ? 'sidebar-account-panel' : undefined}
        >
          <span className="sidebar-user-avatar">{initials}</span>
          <span className="sidebar-user-meta">
            <strong>{user?.name ?? 'Usuario'}</strong>
            <small>{user?.role ?? 'Sin rol'}</small>
          </span>
          <Icon name={open ? 'chevronDown' : 'chevronUp'} size={16} className="sidebar-user-chevron" />
        </button>
        <button
          className="sidebar-user-logout"
          type="button"
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          onClick={onLogout}
        >
          <OutlinedIcon name="logout" size={16} />
        </button>
      </div>

      {open ? (
        <div className="sidebar-user-menu" id="sidebar-account-panel">
          <p className="sidebar-user-email">{user?.email}</p>
          {user?.role === 'Administrador' && (
            <NavLink className="sidebar-user-action" to="/perfil" onClick={() => setOpen(false)}>
              <Icon name="settings" size={16} />
              Mi perfil
            </NavLink>
          )}
        </div>
      ) : null}
    </div>
  )
}

/** Estructura de las pantallas internas: menú lateral, barra superior y contenido. */
export function AppLayout() {
  const [chatOpen, setChatOpen] = useState(false)
  const { user } = useAuth()
  const { logout } = useAuth()
  const location = useLocation()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [notice, setNotice] = useState(null)

  // El grupo arranca desplegado, salvo que el usuario lo haya cerrado antes.
  const [navOpen, setNavOpen] = useState(() => {
    try {
      return localStorage.getItem(NAV_OPEN_KEY) !== '0'
    } catch {
      return true
    }
  })

  // Lo mismo para el grupo de Compras.
  const [comprasOpen, setComprasOpen] = useState(() => {
    try {
      return localStorage.getItem(NAV_COMPRAS_OPEN_KEY) !== '0'
    } catch {
      return true
    }
  })

  // Lo mismo para el grupo de Ventas.
  const [ventasOpen, setVentasOpen] = useState(() => {
    try {
      return localStorage.getItem(NAV_VENTAS_OPEN_KEY) !== '0'
    } catch {
      return true
    }
  })

  const [reportesOpen, setReportesOpen] = useState(() => {
    try {
      return localStorage.getItem(NAV_REPORTES_OPEN_KEY) !== '0'
    } catch {
      return true
    }
  })

  // Aviso de una sola vez (por ejemplo la contraseña inicial tras el alta).
  useEffect(() => {
    setNotice(takeNotice())
  }, [])

  // Cada navegación cierra el menú en mobile para no tapar el contenido.
  useEffect(() => {
    setMobileNavOpen(false)
  }, [location.pathname])

  // Si el usuario cierra el grupo estando en una de sus páginas, se reabre: si
  // no, la ruta actual quedaría oculta sin forma de volver a ella.
  useEffect(() => {
    const inside = [...PRODUCT_ENTRIES, ...MASTER_ENTRIES].some((item) =>
      location.pathname.startsWith(item.to),
    )

    if (inside) {
      setNavOpen(true)
    }
  }, [location.pathname])

  useEffect(() => {
    const inside = PURCHASE_ENTRIES.some((item) => location.pathname.startsWith(item.to))

    if (inside) {
      setComprasOpen(true)
    }
  }, [location.pathname])

  // Lo mismo para el grupo de Ventas.
  useEffect(() => {
    const inside = SALES_ENTRIES.some((item) => location.pathname.startsWith(item.to))

    if (inside) {
      setVentasOpen(true)
    }
  }, [location.pathname])

  useEffect(() => {
    if (REPORT_ENTRIES.some((item) => location.pathname.startsWith(item.to))) {
      setReportesOpen(true)
    }
  }, [location.pathname])

  const toggleNav = () => {
    setNavOpen((current) => {
      const next = !current

      try {
        localStorage.setItem(NAV_OPEN_KEY, next ? '1' : '0')
      } catch {
        /* Sin storage la preferencia sólo vive en memoria. */
      }

      return next
    })
  }

  const toggleComprasNav = () => {
    setComprasOpen((current) => {
      const next = !current

      try {
        localStorage.setItem(NAV_COMPRAS_OPEN_KEY, next ? '1' : '0')
      } catch {
        /* Sin storage la preferencia sólo vive en memoria. */
      }

      return next
    })
  }

  const toggleVentasNav = () => {
    setVentasOpen((current) => {
      const next = !current

      try {
        localStorage.setItem(NAV_VENTAS_OPEN_KEY, next ? '1' : '0')
      } catch {
        /* Sin storage la preferencia sólo vive en memoria. */
      }

      return next
    })
  }

  const toggleReportesNav = () => {
    setReportesOpen((current) => {
      const next = !current
      try {
        localStorage.setItem(NAV_REPORTES_OPEN_KEY, next ? '1' : '0')
      } catch {
        /* Sin storage la preferencia sólo vive en memoria. */
      }
      return next
    })
  }

  const handleLogout = async () => {
    await logout()
  }

  return (
    <div className={`app-frame${mobileNavOpen ? ' app-frame--nav-open' : ''}`}>
      <aside className="app-sidebar">
        <div className="app-sidebar-head">
          <NavLink className="app-sidebar-brand" to="/dashboard">
            {user?.logo_url ? (
              <img className="app-sidebar-brand-image" src={user.logo_url} alt="" />
            ) : <Logo width={26} height={26} />}
            <span>ORBY</span>
          </NavLink>
          <button className="app-sidebar-close" type="button" onClick={() => setMobileNavOpen(false)} aria-label="Cerrar menú">
            ×
          </button>
        </div>

        <nav className="app-sidebar-nav">
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `app-nav-link${isActive ? ' is-active' : ''}`}
          >
            <Icon name="dashboard" size={18} />
            <span>Dashboard</span>
          </NavLink>

          <div className="app-nav-section">
            <button
              className={`app-nav-toggle${navOpen ? ' is-open' : ''}`}
              type="button"
              onClick={toggleNav}
              aria-expanded={navOpen}
              aria-controls="nav-productos"
            >
              <Icon name="stack" size={18} />
              <span>Productos</span>
              <Icon name="chevronDown" size={16} className="app-nav-caret" />
            </button>

            <div className="app-nav-sublist" id="nav-productos" inert={!navOpen ? true : undefined}>
              <div className="app-nav-sublist-content">
              {PRODUCT_ENTRIES.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/libros'}
                  className={({ isActive }) => `app-nav-link app-nav-link--child${isActive ? ' is-active' : ''}`}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}

              <hr className="app-nav-divider" />

              {MASTER_ENTRIES.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `app-nav-link app-nav-link--child${isActive ? ' is-active' : ''}`}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
              </div>
            </div>
          </div>

          <div className="app-nav-section">
            <button
              className={`app-nav-toggle${comprasOpen ? ' is-open' : ''}`}
              type="button"
              onClick={toggleComprasNav}
              aria-expanded={comprasOpen}
              aria-controls="nav-compras"
            >
              <Icon name="cart" size={18} />
              <span>Compras</span>
              <Icon name="chevronDown" size={16} className="app-nav-caret" />
            </button>

            <div className="app-nav-sublist" id="nav-compras" inert={!comprasOpen ? true : undefined}>
              <div className="app-nav-sublist-content">
              {PURCHASE_ENTRIES.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/compras' || item.to === '/ordenes' || item.to === '/gastos'}
                  className={({ isActive }) => `app-nav-link app-nav-link--child${isActive ? ' is-active' : ''}`}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
              </div>
            </div>
          </div>

          <div className="app-nav-section">
            <button
              className={`app-nav-toggle${ventasOpen ? ' is-open' : ''}`}
              type="button"
              onClick={toggleVentasNav}
              aria-expanded={ventasOpen}
              aria-controls="nav-ventas"
            >
              <Icon name="sales" size={18} />
              <span>Ventas</span>
              <Icon name="chevronDown" size={16} className="app-nav-caret" />
            </button>

            <div className="app-nav-sublist" id="nav-ventas" inert={!ventasOpen ? true : undefined}>
              <div className="app-nav-sublist-content">
              {SALES_ENTRIES.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/ventas' || item.to === '/ventas/nueva'}
                  className={({ isActive }) => `app-nav-link app-nav-link--child${isActive ? ' is-active' : ''}`}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
              </div>
            </div>
          </div>

          <div className="app-nav-section">
            <button
              className={`app-nav-toggle${reportesOpen ? ' is-open' : ''}`}
              type="button"
              onClick={toggleReportesNav}
              aria-expanded={reportesOpen}
              aria-controls="nav-reportes"
            >
              <Icon name="barChart" size={18} />
              <span>Reportes</span>
              <Icon name="chevronDown" size={16} className="app-nav-caret" />
            </button>

            <div className="app-nav-sublist" id="nav-reportes" inert={!reportesOpen ? true : undefined}>
              <div className="app-nav-sublist-content">
              {REPORT_ENTRIES.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `app-nav-link app-nav-link--child${isActive ? ' is-active' : ''}`}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
              </div>
            </div>
          </div>
          {user?.role === 'Administrador' && (
            <NavLink to="/usuarios" className={({ isActive }) => `app-nav-link${isActive ? ' is-active' : ''}`}>
              <Icon name="users" size={18} />
              <span>Usuarios</span>
            </NavLink>
          )}
        </nav>

        <div className="app-sidebar-foot">
          <ThemeButton />
          <UserMenu onLogout={handleLogout} />
        </div>
      </aside>

      <div className="app-main">
        <header className="app-bar">
          <button className="app-bar-menu" type="button" onClick={() => setMobileNavOpen(true)} aria-label="Abrir menú">
            <Icon name="menu" size={20} />
          </button>
        </header>

        <div className="app-content">
          {notice ? (
            <div className="app-notice" role="status">
              <span className="app-notice-icon">
                <Icon name="shieldCheck" size={18} />
              </span>
              <div>
                <strong>{notice.title}</strong>
                <p>{notice.message}</p>
              </div>
              <button
                className="app-notice-close"
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Cerrar aviso"
              >
                ×
              </button>
            </div>
          ) : null}

          <Outlet />
        </div>
      </div>

      <button id="sidebar-chat-trigger" type="button" className="sidebar-chat-trigger"
        aria-label="Abrir asistente IA" title="Asistente IA" aria-haspopup="dialog"
        aria-expanded={chatOpen} aria-controls="sidebar-chat"
        onClick={() => { setChatOpen(true); setMobileNavOpen(false) }}>
        <Icon name="sparkle" size={24} />
      </button>
      <SidebarChat open={chatOpen} stockView={location.pathname === '/stock'}
        onClose={() => setChatOpen(false)} />
      {mobileNavOpen ? (
        <button className="app-nav-scrim" type="button" onClick={() => setMobileNavOpen(false)} aria-label="Cerrar menú" />
      ) : null}
    </div>
  )
}
