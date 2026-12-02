'use client'

import { useEffect, useRef, useState } from 'react'
import { loadGoogleMaps } from '@/lib/google-maps'

type Point = { lat: number | null; lng: number | null }
type Waypoint = { id: string; label: string; lat: number; lng: number }

export function GoogleRoutePreview({ start, end, waypoints = [] }: { start: Point; end: Point; waypoints?: Waypoint[] }) {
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
    const points = [
      ...(startPoint ? [{ point: startPoint, title: 'Punto de partida', label: 'A' }] : []),
      ...waypoints.map((waypoint, index) => ({
        point: { lat: waypoint.lat, lng: waypoint.lng },
        title: waypoint.label || `Parada ${index + 1}`,
        label: String(index + 1),
      })),
      ...(endPoint ? [{ point: endPoint, title: 'Destino', label: 'D' }] : []),
    ]
    markersRef.current = points.map(({ point, title, label }) => new google.maps.Marker({ map, position: point, title, label }))

    if (points.length > 1) {
      lineRef.current = new google.maps.Polyline({ map, path: points.map(({ point }) => point), strokeColor: '#087c5a', strokeOpacity: 0.8, strokeWeight: 4 })
      const bounds = new google.maps.LatLngBounds()
      points.forEach(({ point }) => bounds.extend(point))
      map.fitBounds(bounds, 36)
    } else if (points[0]) {
      map.setCenter(points[0].point)
      map.setZoom(14)
    }
  }, [ready, start.lat, start.lng, end.lat, end.lng, waypoints])

  return <div className="google-route-preview" aria-label="Vista previa de ubicaciones del recorrido">
    <div ref={elementRef} className="google-route-preview-map" />
    {error && <p className="place-search-error" role="status">{error}</p>}
  </div>
}
