import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Badge } from '../../components/Badge'
import { DataTable, Pagination } from '../../components/DataTable'
import { FormSection, PageHeader, Select, TextInput } from '../../components/fields'
import { Icon } from '../../components/icons'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { apiRequest } from '../../lib/api'
import { normalizePaginator } from '../../lib/format'
import { useApiResource } from '../../lib/useApiResource'

const fields = [
  ['first_name', 'Nombre', 'text', 100],
  ['last_name', 'Apellido', 'text', 100],
  ['username', 'Nombre de usuario', 'text', 100],
  ['email', 'Correo electrónico', 'email', 255],
]

export function UsersPage() {
  const { user } = useAuth()
  return user?.role === 'Administrador' ? <UserManagement user={user} /> : <Navigate to="/dashboard" replace />
}

function EditUserDialog({ saving, onClose, children }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="modal-card modal-card--form"
      aria-labelledby="edit-user-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!saving) onClose()
      }}
    >
      <div className="modal-card-head">
        <h2 className="modal-card-title" id="edit-user-title">Editar usuario</h2>
        <button className="modal-card-close" type="button" disabled={saving} onClick={onClose} aria-label="Cerrar edición">
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="modal-card-body">{children}</div>
    </dialog>
  )
}

function UserManagement({ user }) {
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const users = useApiResource(`/security/users?${new URLSearchParams({ page, search })}`)
  const roles = useApiResource('/security/roles')
  const { items, meta } = normalizePaginator(users.data)

  function open(account = {}) {
    setError(null)
    setForm({
      ...Object.fromEntries(fields.map(([key]) => [key, account[key] ?? ''])),
      id: account.id,
      role_id: account.role_id ?? '',
      password: '',
      password_confirmation: '',
    })
  }

  function change(key) {
    return (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  }

  async function save(event) {
    event.preventDefault()
    if (saving) return
    setError(null)
    if (form.password !== form.password_confirmation) {
      setError({ message: 'Las contraseñas deben coincidir.' })
      return
    }
    setSaving(true)
    const { id, ...body } = form
    try {
      await apiRequest(id ? `/security/users/${id}` : '/security/users', {
        method: id ? 'PUT' : 'POST',
        body,
      })
      setForm(null)
      users.reload()
      toast.success(id ? 'Usuario actualizado' : 'Usuario creado')
    } catch (requestError) {
      setError(requestError)
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    { key: 'name', header: 'Nombre' },
    { key: 'username', header: 'Usuario' },
    { key: 'email', header: 'Correo electrónico' },
    { key: 'role', header: 'Rol', render: (row) => row.role?.name ?? 'Sin rol' },
    { key: 'is_active', header: 'Estado', render: (row) => <Badge tone={row.is_active ? 'success' : 'secondary'}>{row.is_active ? 'Activo' : 'Inactivo'}</Badge> },
    { key: 'actions', header: 'Acciones', align: 'end', render: (row) => (
      <button type="button" className="erp-btn erp-btn-outline erp-btn--sm" disabled={saving} onClick={() => open(row)}>Editar</button>
    ) },
  ]

  const closeForm = () => setForm(null)
  const accountForm = form && (
    <form onSubmit={save}>
      <div className="form-grid">
        {fields.map(([key, label, type, maxLength]) => (
          <TextInput key={key} label={label} type={type} maxLength={maxLength} required value={form[key]} onChange={change(key)} disabled={saving} error={error?.errors?.[key]?.[0]} />
        ))}
        <Select label="Rol" required value={form.role_id} onChange={change('role_id')} disabled={saving || roles.loading || Boolean(roles.error) || form.id === user.id}
          options={(roles.data ?? []).filter((role) => role.is_active || role.id === form.role_id).map((role) => ({ value: role.id, label: role.name }))}
          error={error?.errors?.role_id?.[0]} />
        <TextInput label="Contraseña" type="password" autoComplete="new-password" minLength={6} required={!form.id} disabled={saving}
          hint={form.id ? 'Dejala vacía para conservar la actual.' : 'Usá al menos 6 caracteres.'} value={form.password} onChange={change('password')} error={error?.errors?.password?.[0]} />
        <TextInput label="Confirmar contraseña" type="password" autoComplete="new-password" required={!form.id || Boolean(form.password)}
          disabled={saving} value={form.password_confirmation} onChange={change('password_confirmation')} />
      </div>
      {roles.error && <p role="alert">No se pudieron cargar los roles. <button type="button" className="erp-btn erp-btn-outline" onClick={roles.reload}>Reintentar</button></p>}
      {error && <p role="alert" className="erp-invalid-feedback">{error.message}</p>}
      <div className="form-actions">
        <button type="button" className="erp-btn erp-btn-outline" disabled={saving} onClick={closeForm}>Cancelar</button>
        <button type="submit" className="erp-btn erp-btn-primary" disabled={saving || roles.loading || Boolean(roles.error)}>{saving ? 'Guardando…' : 'Guardar usuario'}</button>
      </div>
    </form>
  )

  return <>
    <PageHeader title="Usuarios" subtitle="Creá cuentas del ERP y asigná sus roles." actions={
      <button type="button" className="erp-btn erp-btn-primary" disabled={saving} onClick={() => open()}>Nuevo usuario</button>
    } />
    {form && (form.id ? (
      <EditUserDialog saving={saving} onClose={closeForm}>{accountForm}</EditUserDialog>
    ) : (
      <FormSection title="Nuevo usuario">{accountForm}</FormSection>
    ))}
    <div className="erp-card">
      <div className="erp-card-head">
        <h2 className="erp-card-title">Listado de usuarios</h2>
        <TextInput label="Buscar usuario" value={search} onChange={(event) => { setPage(1); setSearch(event.target.value) }} placeholder="Nombre, usuario o correo" />
      </div>
      <DataTable columns={columns} rows={items} loading={users.loading} error={users.error} onRetry={users.reload}
        footer={<Pagination meta={meta} onChange={setPage} />} />
    </div>
  </>
}
