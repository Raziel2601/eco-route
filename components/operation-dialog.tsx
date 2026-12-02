'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { KeyRound, Mail, Route as RouteIcon, Truck, UserRound, X } from 'lucide-react'
import { deleteRecord, saveDriver, saveRoute, saveTrip, saveVehicle } from '@/app/actions/operations'
import type { Driver, OperationsData, Route, RouteWaypoint, Trip, Vehicle } from '@/lib/operations-types'
import { GooglePlaceSearch, type SelectedPlace } from '@/components/google-place-search'
import { GoogleRoutePreview } from '@/components/google-route-preview'

type Kind = 'driver' | 'vehicle' | 'route' | 'trip'
type RouteFormPlace = { address: string; lat: number | null; lng: number | null }
type Props = {
  kind: Kind
  data: OperationsData
  onClose: () => void
  onSaved: () => Promise<void>
  onNotice: (message: string) => void
  driver?: Driver
  vehicle?: Vehicle
  route?: Route
  trip?: Trip
  initialRouteId?: string
}

function formatDatetimeLocal(value: string) {
  const date = new Date(value)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

const titles: Record<Kind, string> = {
  driver: 'conductor',
  vehicle: 'vehículo',
  route: 'recorrido',
  trip: 'viaje',
}

export function OperationDialog({ kind, data, onClose, onSaved, onNotice, driver, vehicle, route, trip, initialRouteId }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [temporaryPasswordEmailStatus, setTemporaryPasswordEmailStatus] = useState<'sent' | 'failed' | null>(null)
  const [copied, setCopied] = useState(false)
  const [createAccess, setCreateAccess] = useState(kind === 'driver' && !driver)
  const [startLocation, setStartLocation] = useState<RouteFormPlace>(() => ({
    address: route?.startAddress ?? '',
    lat: route?.startLat ?? null,
    lng: route?.startLng ?? null,
  }))
  const [endLocation, setEndLocation] = useState<RouteFormPlace>(() => ({
    address: route?.endAddress ?? '',
    lat: route?.endLat ?? null,
    lng: route?.endLng ?? null,
  }))
  const [waypoints, setWaypoints] = useState<RouteWaypoint[]>(() => route?.waypoints ?? [])
  const editing = Boolean(driver || vehicle || route || trip)

  useEffect(() => {
    if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal()
  }, [])

  useEffect(() => {
    if (kind !== 'route') return
    setStartLocation({ address: route?.startAddress ?? '', lat: route?.startLat ?? null, lng: route?.startLng ?? null })
    setEndLocation({ address: route?.endAddress ?? '', lat: route?.endLat ?? null, lng: route?.endLng ?? null })
    setWaypoints(route?.waypoints ?? [])
  }, [kind, route])

  function addWaypoint(place: SelectedPlace | null) {
    if (!place) return
    setWaypoints((current) => current.length >= 100 ? current : [
      ...current,
      { id: crypto.randomUUID(), label: place.address || `Parada ${current.length + 1}`, lat: place.lat, lng: place.lng },
    ])
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaving(true)
    const fields = new FormData(event.currentTarget)
    const value = (name: string) => String(fields.get(name) ?? '').trim()
    let generatedPassword = ''
    try {
      if (kind === 'driver') {
        const result = await saveDriver({
          id: driver?.id,
          name: value('name'),
          email: value('email') || null,
          phone: value('phone') || null,
          license: value('license') || null,
          status: value('status'),
          createAccess: !driver && createAccess,
        })
        if ('error' in result && result.error === 'email-already-registered') {
          setError('Ese correo ya pertenece a una cuenta. Edita al conductor existente o usa otro correo.')
          return
        }
        generatedPassword = result?.temporaryPassword ?? ''
        if (result?.temporaryPassword) setTemporaryPasswordEmailStatus(result.notificationStatus === 'sent' ? 'sent' : 'failed')
        if (result?.emailUpdated) onNotice('Correo de contacto y de inicio de sesión actualizado.')
        if (result?.notificationStatus === 'sent') onNotice(`Alta guardada y correo de bienvenida${result.temporaryPassword ? ' con clave temporal' : ''} enviado.`)
        if (result?.notificationStatus === 'failed') onNotice(`Alta guardada, pero no se pudo enviar el correo${result.temporaryPassword ? ' con la clave temporal' : ' de bienvenida'}. ${result.temporaryPassword ? 'Compártela por un canal seguro.' : 'Verifica la configuración de Resend.'}`)
      } else if (kind === 'vehicle') {
        const rawBattery = value('battery')
        await saveVehicle({
          id: vehicle?.id,
          code: value('code'),
          name: value('name'),
          type: value('type'),
          status: value('status'),
          battery: rawBattery === '' ? null : Number(rawBattery),
        })
      } else if (kind === 'route') {
        if (!startLocation.address || startLocation.lat == null || startLocation.lng == null
          || !endLocation.address || endLocation.lat == null || endLocation.lng == null) {
          setError('Busca y selecciona un lugar para el punto de partida y el destino.')
          return
        }
        await saveRoute({
          id: route?.id,
          name: value('name'),
          startAddress: startLocation.address,
          endAddress: endLocation.address,
          startLat: startLocation.lat,
          startLng: startLocation.lng,
          endLat: endLocation.lat,
          endLng: endLocation.lng,
          waypoints,
        })
      } else {
        const result = await saveTrip({
          id: trip?.id,
          routeId: value('routeId'),
          driverId: value('driverId') || null,
          vehicleId: value('vehicleId') || null,
          status: value('status'),
          scheduledAt: value('scheduledAt') || null,
        })
        if (result.notificationStatus === 'sent') onNotice('Viaje guardado y correo de asignación enviado.')
        if (result.notificationStatus === 'failed') onNotice('Viaje guardado, pero no se pudo enviar el correo de asignación. Verifica la configuración de Resend.')
        if (result.notificationStatus === 'unavailable') onNotice('Viaje guardado, pero el conductor seleccionado no tiene un correo registrado.')
      }
      if (generatedPassword) {
        setTemporaryPassword(generatedPassword)
        await onSaved()
        return
      }
      await onSaved()
      onClose()
    } catch {
      setError(generatedPassword
        ? 'El acceso se creó, pero no se pudo actualizar la lista. Recarga la página.'
        : 'No se pudo guardar. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    const id = driver?.id ?? vehicle?.id ?? route?.id ?? trip?.id
    if (!id || !window.confirm(`¿Eliminar este ${titles[kind]}?`)) return
    setSaving(true)
    try {
      await deleteRecord(kind, id)
      await onSaved()
      onClose()
    } catch {
      setError('No se pudo eliminar. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  const currentRoute = route ?? data.routes.find((item) => item.id === initialRouteId) ?? data.routes[0]
  const DialogIcon = kind === 'driver' ? UserRound : kind === 'vehicle' ? Truck : kind === 'route' ? RouteIcon : Mail
  const dialogDescription = kind === 'driver'
    ? 'Datos del conductor, contacto y acceso a la plataforma.'
    : kind === 'vehicle'
      ? 'Información y disponibilidad de la unidad.'
      : kind === 'route'
        ? 'Configura los puntos de origen, destino y recorrido.'
        : 'Asigna conductor, vehículo y horario del servicio.'

  return (
    <dialog ref={dialogRef} className="operation-dialog" aria-labelledby="operation-dialog-title" onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div className="dialog-heading">
        <span className="dialog-icon"><DialogIcon aria-hidden="true" /></span>
        <div>
          <p className="eyebrow">GESTIÓN OPERATIVA</p>
          <h2 id="operation-dialog-title">{editing ? 'Editar' : 'Agregar'} {titles[kind]}</h2>
          <p className="dialog-description">{dialogDescription}</p>
        </div>
        <button className="icon-button" type="button" onClick={onClose} aria-label="Cerrar formulario"><X aria-hidden="true" /></button>
      </div>
      {temporaryPassword ? <div className="temporary-credential" role="status">
        <span className="credential-icon"><KeyRound aria-hidden="true" /></span>
        <h3>Acceso creado</h3>
        <p>{temporaryPasswordEmailStatus === 'sent' ? 'La clave temporal también se envió al correo del conductor.' : 'No se pudo enviar la clave temporal por correo; compártela por un canal seguro.'} Solo se muestra ahora y deberá cambiarla al iniciar sesión.</p>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <label className="field-label" htmlFor="temporary-driver-password">Clave temporal<input id="temporary-driver-password" readOnly value={temporaryPassword} onFocus={(event) => event.currentTarget.select()} /></label>
        <button className="button button-secondary" type="button" onClick={async () => { try { await navigator.clipboard.writeText(temporaryPassword); setCopied(true) } catch { setCopied(false) } }}>{copied ? 'Copiada' : 'Copiar clave'}</button>
        <button className="button button-primary" type="button" onClick={onClose}>Listo</button>
      </div> : <form className="operation-form" onSubmit={handleSubmit}>
        {kind === 'driver' && <>
          <label className="field-label" htmlFor="driver-name">Nombre<input id="driver-name" name="name" required maxLength={120} defaultValue={driver?.name ?? ''} autoFocus /></label>
          <div className="form-pair">
            <label className="field-label" htmlFor="driver-email">Correo electrónico<input id="driver-email" name="email" type="email" maxLength={254} required={!driver && createAccess} defaultValue={driver?.email ?? ''} autoComplete="email" /></label>
            <label className="field-label" htmlFor="driver-phone">Teléfono<input id="driver-phone" name="phone" type="tel" maxLength={40} defaultValue={driver?.phone ?? ''} /></label>
          </div>
          {driver?.authUserId && <p className="form-hint">Al guardar, este correo también será el nuevo usuario de inicio de sesión del conductor.</p>}
          {!driver && <label className="driver-access-toggle"><input type="checkbox" checked={createAccess} onChange={(event) => setCreateAccess(event.target.checked)} /><span><strong>Crear acceso para el conductor</strong><small>Se generará una clave temporal para su primer ingreso.</small></span></label>}
          {createAccess && !driver && <p className="form-hint">Se requiere un correo electrónico. Se enviarán el aviso de bienvenida y la clave temporal; el conductor deberá cambiarla al iniciar sesión.</p>}
          <div className="form-pair">
            <label className="field-label" htmlFor="driver-license">Licencia<input id="driver-license" name="license" maxLength={60} defaultValue={driver?.license ?? ''} /></label>
            <label className="field-label" htmlFor="driver-status">Disponibilidad<select id="driver-status" name="status" defaultValue={driver?.status ?? 'available'}><option value="available">Disponible</option><option value="on-route">En recorrido</option><option value="off-duty">Fuera de turno</option></select></label>
          </div>
        </>}
        {kind === 'vehicle' && <>
          <div className="form-pair">
            <label className="field-label" htmlFor="vehicle-code">Código<input id="vehicle-code" name="code" required maxLength={40} defaultValue={vehicle?.code ?? ''} autoFocus /></label>
            <label className="field-label" htmlFor="vehicle-type">Tipo<input id="vehicle-type" name="type" required maxLength={50} defaultValue={vehicle?.type ?? 'Van'} /></label>
          </div>
          <label className="field-label" htmlFor="vehicle-name">Nombre o modelo<input id="vehicle-name" name="name" required maxLength={120} defaultValue={vehicle?.name ?? ''} /></label>
          <div className="form-pair">
            <label className="field-label" htmlFor="vehicle-status">Estado<select id="vehicle-status" name="status" defaultValue={vehicle?.status ?? 'available'}><option value="available">Disponible</option><option value="on-route">En recorrido</option><option value="maintenance">Mantenimiento</option></select></label>
            <label className="field-label" htmlFor="vehicle-battery">Nivel de carga de batería (%)<input id="vehicle-battery" name="battery" type="number" min="0" max="100" step="1" placeholder="Sin registro" aria-describedby="vehicle-battery-hint" defaultValue={vehicle?.battery ?? ''} /><small id="vehicle-battery-hint" className="field-hint">Opcional; registra la carga restante de unidades eléctricas.</small></label>
          </div>
        </>}
        {kind === 'route' && <>
          <label className="field-label" htmlFor="route-name">Nombre del recorrido<input id="route-name" name="name" required maxLength={120} defaultValue={route?.name ?? ''} autoFocus /></label>
          <GooglePlaceSearch label="Punto de partida" currentAddress={startLocation.address} onPlace={(place: SelectedPlace | null) => setStartLocation(place ?? { address: '', lat: null, lng: null })} />
          <input type="hidden" name="startAddress" value={startLocation.address} />
          <input type="hidden" name="startLat" value={startLocation.lat ?? ''} />
          <input type="hidden" name="startLng" value={startLocation.lng ?? ''} />
          <GooglePlaceSearch label="Destino" currentAddress={endLocation.address} onPlace={(place: SelectedPlace | null) => setEndLocation(place ?? { address: '', lat: null, lng: null })} />
          <input type="hidden" name="endAddress" value={endLocation.address} />
          <input type="hidden" name="endLat" value={endLocation.lat ?? ''} />
          <input type="hidden" name="endLng" value={endLocation.lng ?? ''} />
          <div className="route-waypoints-editor">
            <div className="route-waypoints-heading"><span className="field-label-text">Paradas intermedias</span><small>{waypoints.length}/100</small></div>
            {waypoints.length > 0
              ? <ul className="waypoint-list" aria-label="Paradas del recorrido">{waypoints.map((waypoint, index) => <li key={waypoint.id}><span><strong>{waypoint.label || `Parada ${index + 1}`}</strong><small>Ubicación guardada en este recorrido</small></span><button className="icon-button" type="button" onClick={() => setWaypoints((current) => current.filter((item) => item.id !== waypoint.id))} aria-label={`Eliminar ${waypoint.label || `parada ${index + 1}`}`}><X aria-hidden="true" /></button></li>)}</ul>
              : <p className="route-waypoints-empty">Este recorrido todavía no tiene paradas intermedias.</p>}
            {waypoints.length < 100 && <GooglePlaceSearch label="Agregar parada" currentAddress="" onPlace={addWaypoint} />}
          </div>
          <p className="form-hint">Busca y selecciona las ubicaciones para guardarlas en el recorrido.</p>
          <GoogleRoutePreview start={startLocation} end={endLocation} waypoints={waypoints} />
        </>}
        {kind === 'trip' && <>
          <label className="field-label" htmlFor="trip-route">Recorrido<select id="trip-route" name="routeId" required defaultValue={trip?.routeId ?? currentRoute?.id ?? ''} disabled={!data.routes.length}><option value="" disabled>Selecciona un recorrido</option>{data.routes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <div className="form-pair">
            <label className="field-label" htmlFor="trip-driver">Conductor<select id="trip-driver" name="driverId" defaultValue={trip?.driverId ?? ''}><option value="">Sin asignar</option>{data.drivers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="field-label" htmlFor="trip-vehicle">Vehículo<select id="trip-vehicle" name="vehicleId" defaultValue={trip?.vehicleId ?? ''}><option value="">Sin asignar</option>{data.vehicles.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
          </div>
          <div className="form-pair">
            <label className="field-label" htmlFor="trip-status">Estado<select id="trip-status" name="status" defaultValue={trip?.status ?? 'planned'}><option value="planned">Programado</option><option value="in_progress">En curso</option><option value="paused">En pausa</option><option value="completed">Completado</option></select></label>
            <label className="field-label" htmlFor="trip-scheduled">Hora de salida<input id="trip-scheduled" name="scheduledAt" type="datetime-local" defaultValue={trip?.scheduledAt ? formatDatetimeLocal(trip.scheduledAt) : ''} /></label>
          </div>
        </>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          {editing && <button className="button button-danger" type="button" onClick={handleDelete} disabled={saving}>Eliminar</button>}
          <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>Cancelar</button>
          <button className="button button-primary" type="submit" disabled={saving || (kind === 'trip' && data.routes.length === 0)}>{saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar'}</button>
        </div>
      </form>}
    </dialog>
  )
}
