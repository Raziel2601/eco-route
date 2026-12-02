declare namespace google.maps {
  type LatLngLiteral = { lat: number; lng: number }

  class LatLng {
    lat(): number
    lng(): number
  }

  class Map {
    constructor(element: HTMLElement, options: { center: LatLngLiteral; zoom: number; mapTypeControl?: boolean; streetViewControl?: boolean; fullscreenControl?: boolean })
    fitBounds(bounds: LatLngBounds, padding?: number): void
    panTo(position: LatLngLiteral): void
    setCenter(position: LatLngLiteral): void
    setZoom(zoom: number): void
  }

  class LatLngBounds {
    extend(point: LatLngLiteral): LatLngBounds
  }

  class Marker {
    constructor(options: { map: Map | null; position: LatLngLiteral; title?: string; label?: string })
    setMap(map: Map | null): void
    setPosition(position: LatLngLiteral): void
  }

  class Polyline {
    constructor(options: { map: Map | null; path: LatLngLiteral[]; strokeColor?: string; strokeOpacity?: number; strokeWeight?: number })
    setMap(map: Map | null): void
  }

  namespace places {
    type PlacePredictionSelectEvent = Event & { placePrediction: PlacePrediction }

    class PlaceAutocompleteElement extends HTMLElement {
      includedRegionCodes: string[]
      placeholder: string
      requestedLanguage: string
    }

    type PlacePrediction = { toPlace(): Place }
    type Place = {
      displayName?: string
      formattedAddress?: string
      location?: LatLng
      fetchFields(options: { fields: string[] }): Promise<void>
    }
  }

  namespace routes {
    type Intermediate = { location: { latLng: { latitude: number; longitude: number } } }
    type ComputeRoutesRequest = {
      origin: LatLngLiteral
      destination: LatLngLiteral
      intermediates?: Intermediate[]
      travelMode: 'DRIVING'
      fields: string[]
    }
    type RouteStep = { navigationInstruction?: { instructions?: string } }
    type RouteLeg = { steps?: RouteStep[] }
    type ComputedRoute = {
      path?: LatLngLiteral[]
      legs?: RouteLeg[]
      durationMillis?: number
      distanceMeters?: number
      createPolylines(): Polyline[]
    }
    class Route {
      static computeRoutes(request: ComputeRoutesRequest): Promise<{ routes?: ComputedRoute[] }>
    }
  }

  type MapsLibrary = { Map: typeof Map; LatLngBounds: typeof LatLngBounds; Marker: typeof Marker; Polyline: typeof Polyline }
  type PlacesLibrary = { PlaceAutocompleteElement: typeof places.PlaceAutocompleteElement }
  type RoutesLibrary = { Route: typeof routes.Route }

  function importLibrary(name: 'maps'): Promise<MapsLibrary>
  function importLibrary(name: 'places'): Promise<PlacesLibrary>
  function importLibrary(name: 'routes'): Promise<RoutesLibrary>
}

interface Window {
  google?: { maps: { importLibrary?: typeof google.maps.importLibrary } }
  __ecoRouteGoogleMapsReady?: () => void
}
