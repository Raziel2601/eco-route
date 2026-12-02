'use client'

import { useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPin } from 'lucide-react'
import { loadGoogleMaps } from '@/lib/google-maps'
import type { DriverTrip } from '@/lib/driver-data'

type Point = google.maps.LatLngLiteral
type NavigationApi = { map: google.maps.Map; Route: typeof google.maps.routes.Route }

function distanceMeters(a: Point, b: Point) {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const latitudeDelta = radians(b.lat - a.lat)
  const longitudeDelta = radians(b.lng - a.lng)
  const value = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(longitudeDelta / 2) ** 2
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
}

function readableInstruction(value: string) {
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

export function DriverNavigationMap({ trip, navigating }: { trip: DriverTrip; navigating: boolean }) {
  const elementRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<NavigationApi | null>(null)
  const positionMarkerRef = useRef<google.maps.Marker | null>(null)
  const routeMarkersRef = useRef<google.maps.Marker[]>([])
  const polylinesRef = useRef<google.maps.Polyline[]>([])
  const lastRouteOriginRef = useRef<Point | null>(null)
  const lastRouteRefreshAtRef = useRef(0)
  const locationRef = useRef<Point | null>(null)
  const gpsZoomSetRef = useRef(false)
  const nextWaypointIndexRef = useRef(0)
  const routeSignatureRef = useRef('')
  const navigationPhaseRef = useRef<string | null>(null)
  const requestIdRef = useRef(0)
  const watchIdRef = useRef<number | null>(null)
  const [api, setApi] = useState<NavigationApi | null>(null)
  const [location, setLocation] = useState<Point | null>(null)
  const [locationMessage, setLocationMessage] = useState('')
  const [locationRetryable, setLocationRetryable] = useState(false)
  const [mapError, setMapError] = useState('')
  const [instruction, setInstruction] = useState('')
  const [routeSummary, setRouteSummary] = useState('')
  const [routeLoading, setRouteLoading] = useState(false)

  function stopLocationWatch() {
    if (watchIdRef.current === null || !navigator.geolocation) return
    navigator.geolocation.clearWatch(watchIdRef.current)
    watchIdRef.current = null
  }

  function startLocationWatch() {
    if (!navigator.geolocation) {
      setLocationMessage('Este navegador no permite obtener la ubicación GPS.')
      setLocationRetryable(false)
      return
    }
    stopLocationWatch()
    setLocationRetryable(false)
    setLocationMessage('Esperando permiso y señal GPS…')
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const next = { lat: position.coords.latitude, lng: position.coords.longitude }
        locationRef.current = next
        while (nextWaypointIndexRef.current < trip.waypoints.length) {
          const nextWaypoint = trip.waypoints[nextWaypointIndexRef.current]
          if (distanceMeters(next, nextWaypoint) > 90) break
          nextWaypointIndexRef.current += 1
        }
        setLocation(next)
        setLocationRetryable(false)
        setLocationMessage('Ubicación GPS activa. Mantén esta pantalla abierta durante el recorrido.')
        if (apiRef.current) {
          if (positionMarkerRef.current) {
            positionMarkerRef.current.setPosition(next)
            positionMarkerRef.current.setMap(apiRef.current.map)
          }
          apiRef.current.map.panTo(next)
          if (!gpsZoomSetRef.current) {
            apiRef.current.map.setZoom(16)
            gpsZoomSetRef.current = true
          }
        }
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? 'El navegador o el teléfono bloqueó el GPS. Permite la ubicación para este sitio y toca Reintentar GPS.'
          : error.code === error.POSITION_UNAVAILABLE
            ? 'El teléfono no pudo calcular tu ubicación. Activa la ubicación precisa y vuelve a intentarlo.'
            : 'La señal GPS tardó demasiado. Comprueba la ubicación del dispositivo y vuelve a intentarlo.'
        setLocationRetryable(true)
        setLocationMessage(message)
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    )
  }

  useEffect(() => {
    let active = true
    loadGoogleMaps()
      .then(async () => {
        const [{ Map, Marker }, { Route }] = await Promise.all([
          google.maps.importLibrary('maps'),
          google.maps.importLibrary('routes'),
        ])
        if (!active || !elementRef.current) return
        const map = new Map(elementRef.current, {
          center: { lat: trip.startLat, lng: trip.startLng },
          zoom: 14,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        })
        apiRef.current = { map, Route }
        setApi({ map, Route })
        setMapError('')
        const initialPosition = locationRef.current ?? { lat: trip.startLat, lng: trip.startLng }
        positionMarkerRef.current = new Marker({ map: locationRef.current ? map : null, position: initialPosition, title: 'Tu ubicación', label: 'Tú' })
      })
      .catch((cause: unknown) => {
        if (active) setMapError(cause instanceof Error ? cause.message : 'No se pudo cargar Google Maps.')
      })

    return () => {
      active = false
      requestIdRef.current += 1
      apiRef.current = null
      positionMarkerRef.current?.setMap(null)
      routeMarkersRef.current.forEach((marker) => marker.setMap(null))
      polylinesRef.current.forEach((polyline) => polyline.setMap(null))
    }
  }, [trip.id, trip.startLat, trip.startLng])

  useEffect(() => {
    if (!api) return
    routeMarkersRef.current.forEach((marker) => marker.setMap(null))
    routeMarkersRef.current = [
      new google.maps.Marker({ map: api.map, position: { lat: trip.startLat, lng: trip.startLng }, title: `Partida: ${trip.startAddress}`, label: 'A' }),
      ...trip.waypoints.map((point, index) => new google.maps.Marker({ map: api.map, position: { lat: point.lat, lng: point.lng }, title: point.label || `Parada ${index + 1}`, label: `${index + 1}` })),
      new google.maps.Marker({ map: api.map, position: { lat: trip.endLat, lng: trip.endLng }, title: `Destino: ${trip.endAddress}`, label: 'D' }),
    ]
    const bounds = new google.maps.LatLngBounds()
    bounds.extend({ lat: trip.startLat, lng: trip.startLng })
    trip.waypoints.forEach((point) => bounds.extend({ lat: point.lat, lng: point.lng }))
    bounds.extend({ lat: trip.endLat, lng: trip.endLng })
    api.map.fitBounds(bounds, 40)
  }, [api, trip.id, trip.endAddress, trip.endLat, trip.endLng, trip.startAddress, trip.startLat, trip.startLng, trip.waypoints])

  useEffect(() => {
    if (!navigating) {
      stopLocationWatch()
      setLocationRetryable(false)
      setLocationMessage(trip.status === 'completed'
        ? 'Viaje completado. El seguimiento GPS está desactivado.'
        : trip.status === 'paused'
          ? 'Viaje en pausa. Reanuda el viaje para continuar el seguimiento GPS.'
          : 'Empezar el viaje habilitará el seguimiento GPS en este dispositivo.')
      return
    }
    startLocationWatch()
    return stopLocationWatch
  }, [navigating, trip.status])

  useEffect(() => {
    if (!api) return
    const routeSignature = `${trip.id}:${trip.startLat},${trip.startLng}:${trip.endLat},${trip.endLng}:${trip.waypoints.map((point) => `${point.lat},${point.lng}`).join(';')}`
    if (routeSignatureRef.current !== routeSignature) {
      routeSignatureRef.current = routeSignature
      lastRouteOriginRef.current = null
      lastRouteRefreshAtRef.current = 0
      nextWaypointIndexRef.current = 0
      navigationPhaseRef.current = null
    }
    const origin = location ?? { lat: trip.startLat, lng: trip.startLng }
    const startPoint = { lat: trip.startLat, lng: trip.startLng }
    const mustReachStart = Boolean(navigating && location && distanceMeters(location, startPoint) > 120)
    const navigationPhase = `${navigating ? 'active' : 'preview'}:${mustReachStart ? 'to-start' : 'to-destination'}`
    const phaseChanged = navigationPhaseRef.current !== navigationPhase
    navigationPhaseRef.current = navigationPhase
    const previousOrigin = lastRouteOriginRef.current
    if (previousOrigin && !phaseChanged) {
      if (!navigating || !location) return
      const movedMeters = distanceMeters(previousOrigin, origin)
      const elapsedMs = Date.now() - lastRouteRefreshAtRef.current
      if (movedMeters < 300 || elapsedMs < 45000) return
    }

    lastRouteOriginRef.current = origin
    if (navigating && location) lastRouteRefreshAtRef.current = Date.now()
    const requestId = ++requestIdRef.current
    setRouteLoading(true)
    const remainingWaypoints: Point[] = []
    if (mustReachStart) remainingWaypoints.push(startPoint)
    remainingWaypoints.push(...trip.waypoints.slice(navigating && location ? nextWaypointIndexRef.current : 0))
    setInstruction(mustReachStart ? `Dirígete al punto de partida: ${trip.startAddress}` : 'Calculando indicaciones al destino…')
    api.Route.computeRoutes({
      origin,
      destination: { lat: trip.endLat, lng: trip.endLng },
      intermediates: remainingWaypoints.map((point) => ({
        location: { lat: point.lat, lng: point.lng },
      })),
      travelMode: 'DRIVING',
      fields: ['path', 'legs', 'durationMillis', 'distanceMeters'],
    }).then(({ routes }) => {
      if (requestId !== requestIdRef.current) return
      polylinesRef.current.forEach((polyline) => polyline.setMap(null))
      const route = routes?.[0]
      if (!route) {
        setMapError('Google Maps no encontró una ruta para este viaje.')
        setInstruction('')
        setRouteSummary('')
        return
      }
      setMapError('')
      polylinesRef.current = route.createPolylines()
      polylinesRef.current.forEach((polyline) => polyline.setMap(api.map))
      if (navigating) {
        api.map.panTo(origin)
        api.map.setZoom(16)
      } else if (route.path?.length) {
        const bounds = new google.maps.LatLngBounds()
        route.path.forEach((point) => bounds.extend(point))
        api.map.fitBounds(bounds, 40)
      }
      const nextInstruction = route.legs?.flatMap((leg) => leg.steps ?? [])
        .map((step) => step.navigationInstruction?.instructions)
        .find((value): value is string => Boolean(value))
      setInstruction(nextInstruction ? readableInstruction(nextInstruction) : 'Sigue la ruta marcada en el mapa.')
      const kilometers = route.distanceMeters == null ? '' : `${(route.distanceMeters / 1000).toFixed(1)} km`
      const minutes = route.durationMillis == null ? '' : `${Math.max(1, Math.round(route.durationMillis / 60000))} min`
      setRouteSummary([kilometers, minutes].filter(Boolean).join(' · '))
    }).catch(() => {
      if (requestId === requestIdRef.current) {
        setMapError('No se pudo calcular la ruta. Verifica que Routes API esté habilitada para Google Maps.')
      }
    }).finally(() => {
      if (requestId === requestIdRef.current) setRouteLoading(false)
    })
  }, [api, location, navigating, trip.id, trip.endLat, trip.endLng, trip.startLat, trip.startLng, trip.waypoints])

  return <div className="driver-navigation-map">
    <div ref={elementRef} className="driver-navigation-map-canvas" />
    {(locationMessage || mapError) && <div className={`driver-navigation-map-status ${mapError ? 'error' : ''}`} role={mapError || locationRetryable ? 'alert' : 'status'}>
      <span>{mapError || locationMessage}</span>
      {navigating && locationRetryable && <button className="driver-location-retry" type="button" onClick={startLocationWatch}><LocateFixed aria-hidden="true" />Reintentar GPS</button>}
    </div>}
    {location && api && <button className="driver-map-locate" type="button" onClick={() => api.map.panTo(location)} aria-label="Centrar mapa en mi ubicación"><LocateFixed aria-hidden="true" /></button>}
    <div className="driver-navigation-instruction">
      <MapPin aria-hidden="true" />
      <span><strong>{routeLoading ? 'Calculando ruta…' : instruction || 'Preparando indicaciones…'}</strong><small>{routeSummary || 'Ruta al destino del viaje'}</small></span>
    </div>
    <p className="driver-navigation-privacy">Tu ubicación se comparte con Google Maps para calcular la ruta; EcoRoute no la guarda.</p>
  </div>
}
