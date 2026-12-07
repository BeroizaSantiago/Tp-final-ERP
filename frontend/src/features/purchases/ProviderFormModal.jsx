import { useState } from 'react'

import { FieldRow, Switch, TextInput } from '../../components/fields'
import { Icon } from '../../components/icons'
import { useToast } from '../../context/ToastContext'
import { ApiError } from '../../lib/api'
import { createProvider, updateProvider } from './api'

const EMPTY_PROVIDER = {
  external_id: '',
  code: '',
  name: '',
  fantasy_name: '',
  document_type: '',
  identification_number: '',
  vat_classification: '',
  address: '',
  city_name: '',
  province_name: '',
  gross_income_number: '',
  primary_phone: '',
  email: '',
  is_active: true,
}

const DOCUMENT_TYPES = ['CUIT', 'DNI', 'CUIL', 'Pasaporte']

function toFormValues(provider) {
  return {
    ...EMPTY_PROVIDER,
    ...provider,
    external_id: provider?.external_id ?? '',
    code: provider?.code ?? '',
    name: provider?.name ?? '',
    fantasy_name: provider?.fantasy_name ?? '',
    document_type: provider?.document_type ?? '',
    identification_number: provider?.identification_number ?? '',
    vat_classification: provider?.vat_classification ?? '',
    address: provider?.address ?? '',
    city_name: provider?.city_name ?? '',
    province_name: provider?.province_name ?? '',
    gross_income_number: provider?.gross_income_number ?? '',
    primary_phone: provider?.primary_phone ?? '',
    email: provider?.email ?? '',
    is_active: provider?.is_active ?? true,
  }
}

export function providerPayload(values) {
  return {
    external_id: values.external_id || null,
    code: values.code.trim(),
    name: values.name.trim(),
    fantasy_name: values.fantasy_name || null,
    document_type: values.document_type || null,
    identification_number: values.identification_number || null,
    vat_classification: values.vat_classification || null,
    address: values.address || null,
    city_name: values.city_name || null,
    province_name: values.province_name || null,
    gross_income_number: values.gross_income_number || null,
    primary_phone: values.primary_phone || null,
    email: values.email || null,
    is_active: Boolean(values.is_active),
  }
}

export function ProviderFormModal({
  provider = null,
  mode = 'full',
  onClose,
  onSaved,
}) {
  const toast = useToast()
  const isEditing = Boolean(provider?.id)

  const [values, setValues] = useState(() => toFormValues(provider))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const change = (name) => (event) => {
    const { value, checked, type } = event.target

    setValues((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }))

    setErrors((current) => ({
      ...current,
      [name]: undefined,
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setErrors({})

    try {
      const body = providerPayload(values)

      const saved = isEditing
        ? await updateProvider(provider.id, body)
        : await createProvider(body)

      toast.success(
        isEditing ? 'Proveedor actualizado' : 'Proveedor creado',
        saved?.name ?? body.name,
      )

      onSaved?.(saved)
      onClose?.()
    } catch (error) {
      if (error instanceof ApiError) {
        const fieldErrors = error.errors ?? {}

        if (Object.keys(fieldErrors).length) {
          setErrors(fieldErrors)
        } else {
          toast.error('No se pudo guardar', error.message)
        }
      } else {
        toast.error('No se pudo guardar', 'Ocurrió un error inesperado.')
      }
    } finally {
      setSaving(false)
    }
  }

  const title = isEditing ? 'Editar proveedor' : 'Nuevo proveedor'

  return (
    <div
      className="modal-backdrop-custom"
      role="presentation"
      onClick={() => !saving && onClose?.()}
    >
      <div
        className="modal-card modal-card--form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="providerFormTitle"
        onClick={(event) => event.stopPropagation()}
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-card-head">
            <h3 className="modal-card-title" id="providerFormTitle">
              {title}
            </h3>

            <button
              className="modal-card-close"
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Cerrar"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          <div
            className="modal-card-body"
            style={{ maxHeight: '68vh', overflowY: 'auto' }}
          >
            <FieldRow>
              <TextInput
                name="name"
                label="Nombre / Razón social"
                required
                value={values.name}
                onChange={change('name')}
                error={errors.name?.[0]}
              />

              <TextInput
                name="fantasy_name"
                label="Nombre de fantasía"
                value={values.fantasy_name}
                onChange={change('fantasy_name')}
                error={errors.fantasy_name?.[0]}
              />
            </FieldRow>

            <FieldRow>
              <TextInput
                name="code"
                label="Código"
                required
                value={values.code}
                onChange={change('code')}
                error={errors.code?.[0]}
              />

              <TextInput
                name="external_id"
                label="ID externo"
                value={values.external_id}
                onChange={change('external_id')}
                error={errors.external_id?.[0]}
              />
            </FieldRow>

            <FieldRow>
              <div className="erp-field-block">
                <label className="erp-label" htmlFor="provider-document-type">
                  Tipo de documento
                </label>

                <select
                  id="provider-document-type"
                  className={`erp-control erp-select${errors.document_type ? ' is-invalid' : ''}`}
                  value={values.document_type}
                  onChange={change('document_type')}
                >
                  <option value="">Seleccione…</option>
                  {DOCUMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>

                {errors.document_type && (
                  <div className="erp-invalid-feedback">
                    {errors.document_type[0]}
                  </div>
                )}
              </div>

              <TextInput
                name="identification_number"
                label="Nro. de documento / CUIT"
                value={values.identification_number}
                onChange={change('identification_number')}
                error={errors.identification_number?.[0]}
              />
            </FieldRow>

            <FieldRow>
              <TextInput
                name="primary_phone"
                label="Teléfono"
                value={values.primary_phone}
                onChange={change('primary_phone')}
                error={errors.primary_phone?.[0]}
              />

              <TextInput
                name="email"
                label="Correo electrónico"
                type="email"
                value={values.email}
                onChange={change('email')}
                error={errors.email?.[0]}
              />
            </FieldRow>

            {mode !== 'quick' && (
              <>
                <hr className="app-nav-divider" />

                <FieldRow>
                  <TextInput
                    name="vat_classification"
                    label="Condición frente al IVA"
                    value={values.vat_classification}
                    onChange={change('vat_classification')}
                    error={errors.vat_classification?.[0]}
                  />

                  <TextInput
                    name="gross_income_number"
                    label="Nro. de ingresos brutos"
                    value={values.gross_income_number}
                    onChange={change('gross_income_number')}
                    error={errors.gross_income_number?.[0]}
                  />
                </FieldRow>

                <FieldRow>
                  <TextInput
                    name="address"
                    label="Domicilio"
                    value={values.address}
                    onChange={change('address')}
                    error={errors.address?.[0]}
                  />

                  <TextInput
                    name="city_name"
                    label="Localidad"
                    value={values.city_name}
                    onChange={change('city_name')}
                    error={errors.city_name?.[0]}
                  />
                </FieldRow>

                <FieldRow>
                  <TextInput
                    name="province_name"
                    label="Provincia"
                    value={values.province_name}
                    onChange={change('province_name')}
                    error={errors.province_name?.[0]}
                  />

                  <div className="erp-field-block">
                    <Switch
                      id="provider-is-active"
                      label="Proveedor activo"
                      checked={Boolean(values.is_active)}
                      onChange={change('is_active')}
                    />
                  </div>
                </FieldRow>
              </>
            )}

            {mode === 'quick' && (
              <div className="erp-field-block">
                <Switch
                  id="provider-is-active-quick"
                  label="Proveedor activo"
                  checked={Boolean(values.is_active)}
                  onChange={change('is_active')}
                />
              </div>
            )}
          </div>

          <div className="modal-card-actions">
            <button
              className="erp-btn erp-btn-outline"
              type="button"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </button>

            <button
              className="erp-btn erp-btn-primary"
              type="submit"
              disabled={saving}
            >
              {saving
                ? 'Guardando…'
                : isEditing
                  ? 'Guardar cambios'
                  : 'Guardar proveedor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}