import type { SignosUci } from './uciApi';

export const constantes = [
  { clave: 'pulso', nombre: 'Pulso', unidad: 'lpm' },
  { clave: 'temperatura', nombre: 'Temperatura', unidad: '°C' },
  { clave: 'spo2', nombre: 'SpO₂', unidad: '%' },
] as const;

export const estadosSenal = {
  EN_ESPERA: 'En espera de señal',
  ACTIVA: 'Señal activa',
  DESACTUALIZADA: 'Señal desactualizada',
  SIN_CONEXION: 'Sin conexión con el dispositivo',
} as const;

export const origenMedicion = {
  SENSOR: 'Sensor',
  MANUAL: 'Registro previo',
  AUTOMATICA: 'Automático',
} as const;

// Umbrales ilustrativos, sin validación clínica. No se usan para decidir ingresos ni egresos.
export const umbralesUci: Record<
  keyof SignosUci,
  { normal: [number, number]; atencion: [number, number] }
> = {
  pulso: { normal: [60, 100], atencion: [45, 125] },
  temperatura: { normal: [36, 37.5], atencion: [35, 39] },
  spo2: { normal: [95, 100], atencion: [91, 100] },
};
export function bandaVisual(clave: keyof SignosUci, valor?: number) {
  if (valor === undefined || import.meta.env.VITE_UCI_UMBRALES_VISUALES === '0') return '';
  const { normal, atencion } = umbralesUci[clave];
  if (valor >= normal[0] && valor <= normal[1]) return 'Normal';
  if (valor >= atencion[0] && valor <= atencion[1]) return 'Atención';
  return 'Crítico';
}
const decimal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
const hora = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', timeStyle: 'medium' });
const fecha = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});
export const formatoHora = (ts?: string | null) =>
  ts && Number.isFinite(Date.parse(ts)) ? hora.format(new Date(ts)) : '—';
export const formatoFecha = (ts?: string | null) =>
  ts && Number.isFinite(Date.parse(ts)) ? fecha.format(new Date(ts)) : '—';
export const cifra = (n?: number | null) => (n == null ? '—' : decimal.format(n));
export const dniParcial = (dni?: string | null) => (dni ? '••••••' + dni.slice(-2) : '—');
