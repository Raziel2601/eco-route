'use client'

let googleMapsPromise: Promise<void> | null = null

export function loadGoogleMaps() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  if (!apiKey) return Promise.reject(new Error('Google Maps no está configurado.'))
  if (typeof window === 'undefined') return Promise.reject(new Error('Google Maps solo está disponible en el navegador.'))
  if (typeof window.google?.maps?.importLibrary === 'function') return Promise.resolve()
  if (googleMapsPromise) return googleMapsPromise

  googleMapsPromise = new Promise<void>((resolve, reject) => {
    let settled = false
    let timeoutId = 0
    const cleanup = () => {
      delete window.__ecoRouteGoogleMapsReady
      window.clearTimeout(timeoutId)
    }
    const fail = (error: Error) => {
      if (settled) return
      settled = true
      cleanup()
      googleMapsPromise = null
      reject(error)
    }

    window.__ecoRouteGoogleMapsReady = () => {
      if (typeof window.google?.maps?.importLibrary !== 'function') {
        fail(new Error('Google Maps cargó sin habilitar la carga de bibliotecas. Revisa la configuración del API.'))
        return
      }
      if (settled) return
      settled = true
      cleanup()
      resolve()
    }

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async&callback=__ecoRouteGoogleMapsReady`
    script.async = true
    script.defer = true
    script.onerror = () => fail(new Error('No se pudo cargar Google Maps. Verifica la clave y las APIs habilitadas.'))
    timeoutId = window.setTimeout(() => fail(new Error('Google Maps tardó demasiado en iniciar. Inténtalo de nuevo.')), 15000)
    document.head.appendChild(script)
  })

  return googleMapsPromise
}
