'use client'

import { useEffect, useRef, useState } from 'react'
import { loadGoogleMaps } from '@/lib/google-maps'

export type SelectedPlace = {
  address: string
  lat: number
  lng: number
}

type Props = {
  label: string
  currentAddress: string
  onPlace: (place: SelectedPlace | null) => void
}

export function GooglePlaceSearch({ label, currentAddress, onPlace }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const onPlaceRef = useRef(onPlace)
  const [error, setError] = useState('')

  useEffect(() => {
    onPlaceRef.current = onPlace
  }, [onPlace])

  useEffect(() => {
    let active = true
    let autocomplete: google.maps.places.PlaceAutocompleteElement | undefined

    loadGoogleMaps()
      .then(async () => {
        const { PlaceAutocompleteElement } = await google.maps.importLibrary('places')
        if (!active || !hostRef.current) return
        autocomplete = new PlaceAutocompleteElement()
        autocomplete.placeholder = 'Busca una dirección o lugar'
        autocomplete.requestedLanguage = 'es'
        autocomplete.includedRegionCodes = ['mx']
        autocomplete.className = 'google-place-autocomplete'
        autocomplete.addEventListener('input', () => onPlaceRef.current(null))
        autocomplete.addEventListener('gmp-select', async (event) => {
          try {
            const selection = event as google.maps.places.PlacePredictionSelectEvent
            const place = selection.placePrediction.toPlace()
            await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] })
            if (!place.location) {
              setError('El lugar seleccionado no tiene una ubicación disponible. Prueba otra búsqueda.')
              return
            }
            setError('')
            onPlaceRef.current({
              address: place.formattedAddress ?? place.displayName ?? '',
              lat: place.location.lat(),
              lng: place.location.lng(),
            })
          } catch {
            setError('No se pudieron obtener los detalles del lugar. Inténtalo de nuevo.')
          }
        })
        hostRef.current.replaceChildren(autocomplete)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'No se pudo preparar la búsqueda de lugares.')
      })

    return () => {
      active = false
      autocomplete?.remove()
    }
  }, [])

  return <div className="google-place-field">
    <span className="field-label-text">{label}</span>
    <div className="google-place-host" ref={hostRef} />
    {currentAddress && <small className="selected-place">Ubicación seleccionada: {currentAddress}</small>}
    {error && <small className="place-search-error" role="status">{error}</small>}
  </div>
}
