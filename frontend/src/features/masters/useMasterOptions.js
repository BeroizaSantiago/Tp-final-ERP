import { useMemo } from 'react'
import { useApiResource } from '../../lib/useApiResource'

/**
 * Opciones de un catálogo maestro para los selects.
 */
export function useMasterOptions(resource, { enabled = true } = {}) {
  const { data, loading, error } = useApiResource(
    resource ? `/${resource}?lookup=1` : null,
    {
      enabled: enabled && Boolean(resource),
      deps: [resource],
    },
  )

  const options = useMemo(() => {
    const records = Array.isArray(data)
      ? data
      : Array.isArray(data?.data)
        ? data.data
        : []

    return records
      .filter((item) => item.id !== null && item.id !== undefined)
      .map((item) => ({
        value: String(item.id),
        label: item.name || item.fantasy_name || item.provider_name || item.business_name || '',
      }))
      .filter((item) => item.label !== '')
  }, [data])

  return { options, loading, error }
}

/**
 * Resuelve el nombre de un maestro a partir de su id.
 */
export function useMasterLabel(resource) {
  const { options } = useMasterOptions(resource)

  return useMemo(() => {
    const map = new Map(
      options.map((option) => [option.value, option.label]),
    )

    return (id) =>
      id === null || id === undefined || id === ''
        ? null
        : map.get(String(id)) ?? null
  }, [options])
}
