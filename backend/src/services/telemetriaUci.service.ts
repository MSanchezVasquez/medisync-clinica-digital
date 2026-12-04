import { timingSafeEqual } from 'node:crypto';

export type SignosUci = { pulso: number; temperatura: number; spo2: number };
export type TelemetriaUci = SignosUci & { ingresoId: string; timestamp: string; origen: 'SENSOR' | 'AUTOMATICA' };
type Senal = 'EN_ESPERA' | 'ACTIVA' | 'DESACTUALIZADA' | 'SIN_CONEXION';

const muestras = new Map<string, TelemetriaUci[]>();
export const vigenciaMedicion = 15_000;
const desconexion = 45_000;

function coincide(token: string, secreto?: string) {
  if (!secreto) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(secreto);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function credencialUci(authorization?: string) {
  const token = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  if (coincide(token, process.env.IOT_UCI_TOKEN)) return 'EQUIPO';
  const local = process.env.NODE_ENV === 'test' || (process.env.NODE_ENV !== 'production' &&
    ['localhost', '127.0.0.1', '::1'].includes(process.env.MEDISYNC_API_HOST ?? ''));
  if (local && process.env.UCI_PERMITIR_EMULADOR === '1' &&
      coincide(token, process.env.UCI_EMULADOR_TOKEN)) return 'EMULADOR';
  return null;
}

export function guardarMuestra(muestra: TelemetriaUci) {
  const actuales = muestras.get(muestra.ingresoId) ?? [];
  if (actuales.some((anterior) => anterior.timestamp === muestra.timestamp)) return;
  muestras.set(muestra.ingresoId, [...actuales, muestra]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 30));
}

export function limpiarMuestras(ingresoId: string) { muestras.delete(ingresoId); }

export function estadoTelemetria(ingreso?: { id: string; ingresadoEn: Date | null }) {
  const lectura = ingreso ? muestras.get(ingreso.id)?.[0] ?? null : null;
  const referencia = lectura ? Date.parse(lectura.timestamp) : ingreso?.ingresadoEn?.getTime();
  const edad = referencia === undefined ? 0 : Date.now() - referencia;
  let senal: Senal = 'EN_ESPERA';
  if (edad >= desconexion) senal = 'SIN_CONEXION';
  else if (edad >= vigenciaMedicion) senal = 'DESACTUALIZADA';
  else if (lectura) senal = 'ACTIVA';
  return { lectura, senal };
}
