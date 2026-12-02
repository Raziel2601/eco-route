'use client'

let googleMapsPromise: Promise<void> | null = null

export function loadGoogleMaps() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  if (!apiKey) return Promise.reject(new Error('Google Maps no está configurado.'))
  if (typeof window === 'undefined') return Promise.reject(new Error('Google Maps solo está disponible en el navegador.'))
  if (typeof window.google?.maps?.importLibrary === 'function') return Promise.resolve()
  if (googleMapsPromise) return googleMapsPromise

  googleMapsPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async`
    script.async = true
    script.defer = true
    script.onload = () => {
      if (typeof window.google?.maps?.importLibrary === 'function') resolve()
      else {
        googleMapsPromise = null
        reject(new Error('Google Maps cargó sin habilitar la carga de bibliotecas. Revisa la configuración del API.'))
      }
    }
    script.onerror = () => {
      googleMapsPromise = null
      reject(new Error('No se pudo cargar Google Maps. Verifica la clave y las APIs habilitadas.'))
    }
    document.head.appendChild(script)
  })

  return googleMapsPromise
}
