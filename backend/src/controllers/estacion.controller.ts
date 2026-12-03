
import { timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';

export const dispositivoTriaje = 'DISP-TRIAJE-01';
type Lectura = { frecuenciaCardiaca: number; temperatura: number; spo2: number; timestamp: string };
type Sesion = { id: string; usuario: string; inicio: number; vence: number; lectura?: Lectura };
let estacion: Sesion | undefined;
const vigencia = 9_000;

function actual() {
  if (estacion && estacion.vence <= Date.now()) estacion = undefined;
  return estacion;
}

function credencialValida(req: Request) {
  const clave = process.env.IOT_TRIAJE_TOKEN?.trim();
  const recibida = req.headers.authorization?.slice(7);
  if (!clave || !req.headers.authorization?.startsWith('Bearer ') || !recibida) return false;
  const a = Buffer.from(clave);
  const b = Buffer.from(recibida);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function mantenerEstacion(req: Request, res: Response) {
  const id = req.params.id;
  const usuario = req.usuario?.id;
  if (!usuario || typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,90}$/.test(id)) {
    res.status(400).json({ error: 'Identificador de consulta no válido.' });
    return;
  }
  const previa = actual();
  if (previa && (previa.id !== id || previa.usuario !== usuario)) {
    res.status(409).json({ error: 'La estación está ocupada por otra consulta.' });
    return;
  }
  const ahora = Date.now();
  estacion = { ...(previa ?? { id, usuario, inicio: ahora }), vence: ahora + vigencia };
  res.json({ sesion: id, inicio: estacion.inicio, lectura: estacion.lectura ?? null });
}

export function liberarEstacion(req: Request, res: Response) {
  if (estacion?.id === req.params.id && estacion?.usuario === req.usuario?.id) estacion = undefined;
  res.status(204).end();
}

export function consultarEstacion(req: Request, res: Response) {
  if (!credencialValida(req)) {
    res.sendStatus(401);
    return;
  }
  const sesion = actual();
  res.json(sesion ? { sesion: sesion.id, inicio: sesion.inicio } : null);
}

function enRango(valor: unknown, min: number, max: number): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= min && valor <= max;
}

export function registrarLecturaEstacion(req: Request, res: Response) {
  if (!credencialValida(req)) {
    res.sendStatus(401);
    return;
  }
  const activa = actual();
  const datos = req.body;
  if (!activa || datos?.sesion !== activa.id) {
    res.status(409).json({ error: 'La sesión de triaje ya no está activa.' });
    return;
  }
  const { frecuenciaCardiaca, temperatura, spo2, timestamp } = datos;
  const hora = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
  if (!enRango(frecuenciaCardiaca, 1, 300) || !enRango(temperatura, 20, 50) ||
      !enRango(spo2, 0, 100) || !enRango(hora, activa.inicio, Date.now() + 2000)) {
    res.status(422).json({ error: 'Lectura de la estación inválida o fuera de la sesión.' });
    return;
  }
  if (!activa.lectura || hora > Date.parse(activa.lectura.timestamp)) {
    activa.lectura = { frecuenciaCardiaca, temperatura, spo2, timestamp: new Date(hora).toISOString() };
  }
  res.sendStatus(204);
}
