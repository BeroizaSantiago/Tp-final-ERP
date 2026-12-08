import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'

import { BackLink, FormSection, TextInput } from '../../components/fields'
import { Icon } from '../../components/icons'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { apiRequest } from '../../lib/api'
import { useApiResource } from '../../lib/useApiResource'
import './adminProfile.css'

const accountFields = [
  { name: 'first_name', label: 'Nombre', autoComplete: 'given-name', maxLength: 100, required: true },
  { name: 'last_name', label: 'Apellido', autoComplete: 'family-name', maxLength: 100 },
  { name: 'username', label: 'Nombre de usuario', autoComplete: 'username', maxLength: 100 },
  { name: 'email', label: 'Correo electrónico', autoComplete: 'email', type: 'email', maxLength: 255, required: true },
]

function ProfileDetails() {
  const { updateProfile } = useAuth()
  const toast = useToast()
  const { data, loading, error, reload, setData } = useApiResource('/profile')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  async function save(event) {
    event.preventDefault()
    if (saving) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setSaving(true)
    setFormError(null)
    try {
      const profile = await updateProfile(values)
      setData({ profile })
      toast.success('Datos actualizados')
    } catch (err) {
      setFormError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save}>
      <FormSection title="Datos de la cuenta">
        {loading ? <p role="status">Cargando datos…</p> : error ? (
          <div role="alert">
            <p>{error.message}</p>
            <button className="erp-btn erp-btn-outline" type="button" onClick={reload}>Reintentar</button>
          </div>
        ) : data?.profile && (
          <>
            <div className="form-grid">
              {accountFields.map((field) => (
                <TextInput key={field.name} {...field} defaultValue={data.profile[field.name] ?? ''}
                  disabled={saving} error={formError?.fieldError?.(field.name)} />
              ))}
            </div>
            {formError && !Object.keys(formError.errors ?? {}).length && (
              <p className="erp-invalid-feedback" role="alert">{formError.message}</p>
            )}
            <div className="form-actions">
              <button className="erp-btn erp-btn-primary" type="submit" disabled={saving}>
                <Icon name="save" size={16} /> {saving ? 'Guardando…' : 'Guardar datos'}
              </button>
            </div>
          </>
        )}
      </FormSection>
    </form>
  )
}

function ProfilePassword() {
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function save(event) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    setSaving(true)
    setError(null)
    try {
      await apiRequest('/profile/password', { method: 'PUT', body: values })
      form.reset()
      toast.success('Contraseña actualizada')
    } catch (err) {
      setError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save}>
      <FormSection title="Cambiar contraseña">
        <div className="form-grid">
          <TextInput name="current_password" label="Contraseña actual" type="password" autoComplete="current-password"
            required disabled={saving} error={error?.fieldError?.('current_password')} />
          <TextInput name="password" label="Nueva contraseña" type="password" autoComplete="new-password"
            required minLength={6} disabled={saving} error={error?.fieldError?.('password')} />
          <TextInput name="password_confirmation" label="Confirmar nueva contraseña" type="password" autoComplete="new-password"
            required disabled={saving} />
        </div>
        {error && !Object.keys(error.errors ?? {}).length && <p className="erp-invalid-feedback" role="alert">{error.message}</p>}
        <div className="form-actions">
          <button className="erp-btn erp-btn-primary" type="submit" disabled={saving}>
            {saving ? 'Actualizando…' : 'Actualizar contraseña'}
          </button>
        </div>
      </FormSection>
    </form>
  )
}

export function AdminProfilePage() {
  const { user, updateLogo } = useAuth()
  const toast = useToast()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return undefined
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  if (user?.role !== 'Administrador') return <Navigate to="/dashboard" replace />

  async function saveLogo(event) {
    event.preventDefault()
    if (!file || saving) return
    const form = event.currentTarget

    setSaving(true)
    setError('')
    try {
      await updateLogo(file)
      setFile(null)
      form.reset()
      toast.success('Logo actualizado')
    } catch (err) {
      setError(err.fieldError?.('logo') || err.message)
    } finally {
      setSaving(false)
    }
  }

  function chooseLogo(event) {
    const selected = event.target.files?.[0]
    if (!selected) return

    if (selected.size > 2 * 1024 * 1024) {
      setError('El logo debe pesar hasta 2 MB.')
      setFile(null)
      event.target.value = ''
      return
    }

    setError('')
    setFile(selected)
  }

  const logo = file ? preview : user.logo_url

  return (
    <>
      <div className="page-head">
        <div>
          <BackLink to="/dashboard">Volver al inicio</BackLink>
          <h1 className="page-title">Mi perfil</h1>
          <p className="page-subtitle">{user.name} · {user.email}</p>
        </div>
      </div>

      <ProfileDetails />
      <ProfilePassword />
      <form onSubmit={saveLogo}>
        <FormSection title="Logo del ERP" description="Se muestra en el menú lateral y en las órdenes de compra.">
          <div className="admin-logo-editor">
            <div className="admin-logo-preview">
              {logo ? <img src={logo} alt={file ? 'Vista previa del logo' : 'Logo actual del ERP'} /> : (
                <Icon name="image" size={30} />
              )}
            </div>

            <div className="admin-logo-controls">
              <label className="field">
                <span className="field-label">{user.logo_url ? 'Reemplazar logo' : 'Agregar logo'}</span>
                <input
                  className="erp-control"
                  type="file"
                  name="logo"
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={chooseLogo}
                  disabled={saving}
                  aria-describedby="admin-logo-hint"
                  aria-invalid={Boolean(error)}
                />
                <small id="admin-logo-hint" className="form-help">PNG, JPG o WebP · Hasta 2 MB</small>
              </label>
              {error && <p className="form-help" role="alert">{error}</p>}
              <button className="erp-btn erp-btn-primary" type="submit" disabled={!file || saving}>
                <Icon name="save" size={16} />
                {saving ? 'Guardando…' : 'Guardar logo'}
              </button>
            </div>
          </div>
        </FormSection>
      </form>
    </>
  )
}
