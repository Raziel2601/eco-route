'use client'

import { useEffect, useRef, useState } from 'react'
import { loadGoogleMaps } from '@/lib/google-maps'

type Point = { lat: number | null; lng: number | null }

export function GoogleRoutePreview({ start, end }: { start: Point; end: Point }) {
  const elementRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const markersRef = useRef<google.maps.Marker[]>([])
  const lineRef = useRef<google.maps.Polyline | null>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let active = true
    loadGoogleMaps()
      .then(async () => {
        const { Map } = await google.maps.importLibrary('maps')
        if (!active || !elementRef.current) return
        mapRef.current = new Map(elementRef.current, {
          center: { lat: start.lat ?? end.lat ?? 19.4326, lng: start.lng ?? end.lng ?? -99.1332 },
          zoom: 12,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        })
        setReady(true)
        setError('')
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'No se pudo cargar el mapa.')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markersRef.current.forEach((marker) => marker.setMap(null))
    markersRef.current = []
    lineRef.current?.setMap(null)
    lineRef.current = null

    const startPoint = start.lat != null && start.lng != null ? { lat: start.lat, lng: start.lng } : null
    const endPoint = end.lat != null && end.lng != null ? { lat: end.lat, lng: end.lng } : null
    if (startPoint) markersRef.current.push(new google.maps.Marker({ map, position: startPoint, title: 'Punto de partida', label: 'A' }))
    if (endPoint) markersRef.current.push(new google.maps.Marker({ map, position: endPoint, title: 'Destino', label: 'D' }))

    if (startPoint && endPoint) {
      lineRef.current = new google.maps.Polyline({ map, path: [startPoint, endPoint], strokeColor: '#087c5a', strokeOpacity: 0.8, strokeWeight: 4 })
      const bounds = new google.maps.LatLngBounds()
      bounds.extend(startPoint)
      bounds.extend(endPoint)
      map.fitBounds(bounds, 36)
    } else if (startPoint ?? endPoint) {
      map.setCenter(startPoint ?? endPoint!)
      map.setZoom(14)
    }
  }, [ready, start.lat, start.lng, end.lat, end.lng])

  return <div className="google-route-preview" aria-label="Vista previa de ubicaciones del recorrido">
    <div ref={elementRef} className="google-route-preview-map" />
    {error && <p className="place-search-error" role="status">{error}</p>}
  </div>
}
