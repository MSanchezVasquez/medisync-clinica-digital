import { API } from './api';

export type SignosUci = { pulso: number; temperatura: number; spo2: number };
export type MedicionUci = SignosUci & {
  id: string;
  tomadaEn: string;
  origen: 'SENSOR' | 'MANUAL' | 'AUTOMATICA';
  inicial: boolean;
  solicitudId?: string | null;
  tomadaPor?: { id: string; nombre: string } | null;
  detalle?: { tipo?: 'ALTA_SIMULADA'; sintomasActuales?: string[]; cama?: number | null } | null;
};
export type PacienteUci = {
  id: string;
  nombreCompleto: string | null;
  dni: string | null;
  edad: number | null;
  sexo: string | null;
  peso: number | null;
  altura: number | null;
  sintomas: string;
  fecha: string;
  urgencia: string;
  especialidad: string;
  recomendacion: string;
};
export type IngresoUci = {
  id: string;
  triajeId: string;
  estado: 'PENDIENTE' | 'EN_CAMA' | 'EGRESADO';
  origen: 'TRIAJE_ALTA' | 'PROPUESTO_MANUAL';
  cama: number | null;
  creadoEn: string;
  ingresadoEn: string | null;
  egresadoEn?: string | null;
  solicitudId: string | null;
  solicitadaEn: string | null;
  solicitadaPorId: string | null;
  triaje: PacienteUci;
  aceptadoPor?: { nombre: string } | null;
  mediciones: MedicionUci[];
};
export type CamaUci = {
  numero: number;
  dispositivoId: string;
  ingreso: IngresoUci | null;
  lectura: (SignosUci & { timestamp: string; origen: 'AUTOMATICA' | 'SENSOR' }) | null;
  senal: 'EN_ESPERA' | 'ACTIVA' | 'DESACTUALIZADA' | 'SIN_CONEXION';
};
export type SalaUci = { capacidad: number; cola: IngresoUci[]; camas: CamaUci[] };

export class ErrorUci extends Error {
  readonly status: number;
  constructor(status: number, mensaje: string) {
    super(mensaje);
    this.status = status;
  }
}
export async function uci<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('medisync_token');
  const res = await fetch(API + '/uci' + ruta, {
    ...opciones,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...opciones.headers,
    },
  });
  const datos = await res.json().catch(() => null);
  if (!res.ok) throw new ErrorUci(res.status, datos?.error || 'No se pudo consultar la UCI.');
  return datos as T;
}

export async function obtenerSalaUci(signal: AbortSignal): Promise<SalaUci> {
  const solicitud = AbortSignal.any([signal, AbortSignal.timeout(12_000)]);
  const datos = await uci<SalaUci | null>('/sala', { signal: solicitud });
  solicitud.throwIfAborted();
  if (
    !datos ||
    !Number.isInteger(datos.capacidad) ||
    datos.capacidad < 1 ||
    datos.capacidad > 4 ||
    !Array.isArray(datos.camas) ||
    datos.camas.length !== datos.capacidad ||
    !datos.camas.every((cama, i) => cama?.numero === i + 1) ||
    !Array.isArray(datos.cola)
  ) {
    throw new Error('El servidor no devolvió un estado válido de la sala.');
  }
  return datos;
}
export function perfilUci(): { id?: string; rol?: string } {
  try {
    return JSON.parse(localStorage.getItem('medisync_user') || '{}') ?? {};
  } catch {
    return {};
  }
}
export function permiteGestionarUci(rol?: string) {
  return rol === 'MEDICO' || rol === 'ENFERMERO';
}
export function permiteGestionarCamasUci(rol?: string) {
  return rol === 'ADMIN' || permiteGestionarUci(rol);
}
export function mensajeUci(error: unknown) {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return 'La sala tardó demasiado en responder.';
  }
  if (error instanceof TypeError) return 'No se pudo conectar con el servidor de UCI.';
  return error instanceof Error ? error.message : 'No se pudo completar la operación.';
}
