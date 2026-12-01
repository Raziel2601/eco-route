import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);
const SENDER = 'EcoRoute AI <flota@eco-router.shop>';
const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => htmlEntities[character])
}

// 1. Envío de código de uso único (OTP) a correo real
export async function sendOtpEmail(to: string, code: string) {
  const safeCode = escapeHtml(code);
  const { data, error } = await resend.emails.send({
    from: SENDER,
    to,
    subject: `${code} es tu código de seguridad - EcoRoute AI`,
    text: `Tu código de seguridad de EcoRoute AI es: ${code}\n\nIngresa este código para continuar. Vence en 10 minutos. Si no solicitaste este código, puedes ignorar este mensaje.`,
    html: `
      <div style="margin:0;padding:32px 12px;background:#f1f6f3;font-family:Arial,Helvetica,sans-serif;color:#173b30;">
        <div style="max-width:520px;margin:0 auto;">
          <div style="padding:0 8px 16px;font-size:15px;font-weight:700;letter-spacing:2px;color:#087c5a;">ECO ROUTE</div>
          <div style="padding:32px;background:#ffffff;border:1px solid #dce8e1;border-radius:16px;">
            <p style="margin:0 0 8px;color:#087c5a;font-size:11px;font-weight:700;letter-spacing:1.5px;">VERIFICACIÓN DE ACCESO</p>
            <h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;">Tu código de seguridad</h1>
            <p style="margin:0 0 24px;color:#5d7068;font-size:14px;line-height:1.6;">Ingresa este código de un solo uso para continuar:</p>
            <div style="padding:20px 12px;border:1px solid #dce8e1;border-radius:12px;background:#f4f8f6;text-align:center;">
              <span style="font-size:34px;font-weight:700;letter-spacing:10px;color:#087c5a;">${safeCode}</span>
            </div>
            <p style="margin:20px 0 0;color:#5d7068;font-size:13px;line-height:1.6;">Este código vence en <strong>10 minutos</strong>. Si no solicitaste este código, ignora este correo.</p>
          </div>
          <p style="margin:18px 8px 0;color:#819088;font-size:11px;text-align:center;">ECO ROUTE · Gestión inteligente de flota y recorridos</p>
        </div>
      </div>
    `,
  });

  if (error) throw new Error(error.message);
  return data;
}

// 2. Demostración de alta en flotilla o asignación de viaje
export async function sendDispatchEmail(params: {
  to: string;
  driverName: string;
  type: 'ALTA_FLOTILLA' | 'ASIGNACION_VIAJE';
  unit: string;
  route?: string;
  temporaryPassword?: string;
}) {
  const isTrip = params.type === 'ASIGNACION_VIAJE';
  const driverName = escapeHtml(params.driverName);
  const unit = escapeHtml(params.unit);
  const route = params.route ? escapeHtml(params.route) : undefined;
  const temporaryPassword = params.temporaryPassword ? escapeHtml(params.temporaryPassword) : undefined;
  const subject = isTrip
    ? `Nueva ruta asignada: ${route} - EcoRoute AI`
    : `Bienvenido a la flotilla - EcoRoute AI`;
  const text = isTrip
    ? `Hola, ${params.driverName}.\n\nSe te asignó un nuevo viaje.\nRuta: ${params.route ?? 'Ruta asignada'}\nUnidad: ${params.unit}\n\nEcoRoute AI`
    : `Hola, ${params.driverName}.\n\nTu registro ha sido confirmado y formas parte de la flotilla.\nUnidad: ${params.unit}${params.temporaryPassword ? `\n\nTu clave temporal de acceso es: ${params.temporaryPassword}\nCámbiala al iniciar sesión en https://eco-router.shop/sign-in.` : ''}\n\nEcoRoute AI`;

  const { data, error } = await resend.emails.send({
    from: SENDER,
    to: params.to,
    subject,
    text,
    html: `
      <div style="margin:0;padding:32px 12px;background:#f1f6f3;font-family:Arial,Helvetica,sans-serif;color:#173b30;">
        <div style="max-width:560px;margin:0 auto;">
          <div style="padding:0 8px 16px;font-size:15px;font-weight:700;letter-spacing:2px;color:#087c5a;">ECO ROUTE</div>
          <div style="padding:32px;background:#ffffff;border:1px solid #dce8e1;border-radius:16px;">
            <p style="margin:0 0 8px;color:#087c5a;font-size:11px;font-weight:700;letter-spacing:1.5px;">${isTrip ? 'NUEVO VIAJE' : 'BIENVENIDO A LA FLOTILLA'}</p>
            <h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;">Hola, ${driverName}</h1>
            <p style="margin:0 0 24px;color:#5d7068;font-size:14px;line-height:1.6;">${isTrip ? 'Se te ha asignado un nuevo viaje en EcoRoute:' : 'Tu registro ha sido confirmado. Ya formas parte activa de la flotilla:'}</p>
            <div style="padding:18px 20px;border:1px solid #dce8e1;border-radius:12px;background:#f7faf8;">
              <p style="margin:0 0 8px;color:#819088;font-size:11px;font-weight:700;letter-spacing:1px;">DETALLES DE OPERACIÓN</p>
              <p style="margin:8px 0;font-size:14px;"><strong>Unidad:</strong> ${unit}</p>
              ${isTrip ? `<p style="margin:8px 0;font-size:14px;"><strong>Ruta:</strong> ${route}</p>` : ''}
              <p style="margin:8px 0 0;font-size:14px;"><strong>Estado:</strong> Activo</p>
            </div>
            ${!isTrip && temporaryPassword ? `
              <div style="margin-top:20px;padding:20px;border:1px solid #b8e4d1;border-radius:12px;background:#effaf4;">
                <p style="margin:0 0 8px;color:#087c5a;font-size:11px;font-weight:700;letter-spacing:1px;">ACCESO A TU CUENTA</p>
                <p style="margin:0 0 8px;font-size:14px;font-weight:700;">Tu clave temporal</p>
                <div style="padding:14px 12px;border:1px solid #d1e8dc;border-radius:8px;background:#ffffff;text-align:center;">
                  <span style="font-family:Consolas,monospace;font-size:20px;font-weight:700;letter-spacing:1px;color:#173b30;word-break:break-all;">${temporaryPassword}</span>
                </div>
                <p style="margin:14px 0 0;color:#5d7068;font-size:13px;line-height:1.6;">Inicia sesión y cambia esta clave temporal por una propia.</p>
                <p style="margin:12px 0 0;"><a href="https://eco-router.shop/sign-in" style="display:inline-block;padding:11px 18px;border-radius:8px;background:#087c5a;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;">Ir a EcoRoute</a></p>
              </div>
            ` : ''}
          </div>
          <p style="margin:18px 8px 0;color:#819088;font-size:11px;text-align:center;">ECO ROUTE · Gestión inteligente de flota y recorridos</p>
        </div>
      </div>
    `,
  });

  if (error) throw new Error(error.message);
  return data;
}