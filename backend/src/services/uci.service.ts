
import { Prisma, type Triaje } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const capacidadUci = /^[1-4]$/.test(process.env.UCI_CAMAS ?? '') ? Number(process.env.UCI_CAMAS) : 4;
export const camasUci = Array.from({ length: capacidadUci }, (_, i) => i + 1);
export const dispositivoDeCama = (cama: number) => 'DISP-UCI-' + String(cama).padStart(2, '0');
export const vigenciaMedicion = 15_000;

export class ErrorUci extends Error {
  constructor(public readonly status: number, mensaje: string) { super(mensaje); }
}
export type SignosUci = { pulso: number; temperatura: number; spo2: number };
const esNumero = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
export function signosValidos(entrada: unknown): entrada is SignosUci {
  if (!entrada || typeof entrada !== 'object') return false;
  const datos = entrada as Partial<SignosUci>;
  // Límites de entrada, sin clasificación clínica.
  return esNumero(datos.pulso, 1, 300) && esNumero(datos.temperatura, 20, 50) && esNumero(datos.spo2, 0, 100);
}

export const seleccionTriajeUci = {
  id: true, nombreCompleto: true, dni: true, edad: true, sexo: true, peso: true, altura: true,
  sintomas: true, fecha: true, urgencia: true, especialidad: true, recomendacion: true,
} satisfies Prisma.TriajeSelect;
const personal = { select: { id: true, nombre: true } } as const;
export const incluirIngreso = { triaje: { select: seleccionTriajeUci }, aceptadoPor: personal } as const;
export const incluirMediciones = { tomadaPor: personal } as const;
const datosLectura = { include: incluirMediciones, orderBy: [{ tomadaEn: 'desc' }, { id: 'desc' }] } as const;

export async function bloquearTriaje(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw(Prisma.sql`SELECT id FROM "Triaje" WHERE id = ${id} FOR UPDATE`);
}
export async function ingresoBloqueado(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw(Prisma.sql`SELECT id FROM "IngresoUci" WHERE id = ${id} FOR UPDATE`);
  const ingreso = await tx.ingresoUci.findUnique({ where: { id } });
  if (!ingreso) throw new ErrorUci(404, 'El ingreso no existe.');
  return ingreso;
}

export function dniDePaciente(valor: string | null) { return /^\d{8}$/.test(valor ?? '') ? valor : null; }

export function lecturaInicial(t: Triaje) {
  if (t.simulado || !t.mediciones || typeof t.mediciones !== 'object' || Array.isArray(t.mediciones)) return;
  const captura = t.mediciones.monitor;
  if (!captura || typeof captura !== 'object' || Array.isArray(captura)) return;
  const signos = { pulso: captura.frecuenciaCardiaca, temperatura: captura.temperatura, spo2: captura.spo2 };
  if (!signosValidos(signos) || typeof captura.timestamp !== 'string' || !Number.isFinite(Date.parse(captura.timestamp))) return;
  const fuentes = captura.fuentes;
  const todasSensor = !!fuentes && typeof fuentes === 'object' && !Array.isArray(fuentes) &&
    ['frecuenciaCardiaca', 'temperatura', 'spo2'].every((clave) => fuentes[clave] === 'sensor');
  return {
    ...signos, origen: todasSensor ? 'SENSOR' as const : 'MANUAL' as const,
    tomadaEn: new Date(captura.timestamp), tomadaPorId: t.medicoId, inicial: true,
    detalle: { estables: captura.estables ?? {}, fuentes: captura.fuentes ?? {} },
  };
}

export async function crearIngreso(tx: Prisma.TransactionClient, triaje: Triaje, origen: 'TRIAJE_ALTA' | 'PROPUESTO_MANUAL') {
  const inicial = lecturaInicial(triaje);
  return tx.ingresoUci.create({ data: {
    triajeId: triaje.id, pacienteDni: dniDePaciente(triaje.dni), origen,
    ...(inicial && { mediciones: { create: inicial } }),
  } });
}

export async function proponerIngreso(triajeId: string) {
  return prisma.$transaction(async (tx) => {
    await bloquearTriaje(tx, triajeId);
    const triaje = await tx.triaje.findUnique({ where: { id: triajeId } });
    if (!triaje) throw new ErrorUci(404, 'El triaje no existe.');
    const existente = await tx.ingresoUci.findFirst({ where: { triajeId, estado: { not: 'EGRESADO' } } });
    if (existente) return existente;
    if (triaje.simulado || triaje.urgencia !== 'MEDIA')
      throw new ErrorUci(422, 'La propuesta manual está disponible para triajes de urgencia media.');
    return crearIngreso(tx, triaje, 'PROPUESTO_MANUAL');
  });
}

export async function aceptarIngreso(id: string, cama: unknown, usuario: string) {
  if (typeof cama !== 'number' || !camasUci.includes(cama)) throw new ErrorUci(400, 'Selecciona una cama habilitada.');
  try {
    return await prisma.$transaction(async (tx) => {
      const referencia = await tx.ingresoUci.findUnique({ where: { id }, select: { triajeId: true } });
      if (!referencia) throw new ErrorUci(404, 'El ingreso no existe.');
      await bloquearTriaje(tx, referencia.triajeId);
      const ingreso = await ingresoBloqueado(tx, id);
      if (ingreso.estado === 'EN_CAMA' && ingreso.cama === cama) return ingreso;
      if (ingreso.estado !== 'PENDIENTE') throw new ErrorUci(409, 'El ingreso ya fue atendido.');
      if (await tx.ingresoUci.findFirst({ where: { estado: 'EN_CAMA', cama }, select: { id: true } }))
        throw new ErrorUci(409, 'La cama está ocupada. Selecciona otra.');
      if (ingreso.pacienteDni && await tx.ingresoUci.findFirst({
        where: { pacienteDni: ingreso.pacienteDni, estado: 'EN_CAMA' }, select: { id: true },
      })) throw new ErrorUci(409, 'El paciente ya tiene una cama asignada.');
      return tx.ingresoUci.update({ where: { id },
        data: { estado: 'EN_CAMA', cama, ingresadoEn: new Date(), aceptadoPorId: usuario } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      throw new ErrorUci(409, 'La cama o el paciente se asignaron en otra operación. Actualiza la sala.');
    throw error;
  }
}

export async function egresarIngreso(id: string) {
  return prisma.$transaction(async (tx) => {
    const ingreso = await ingresoBloqueado(tx, id);
    if (ingreso.estado === 'EGRESADO') return ingreso;
    if (ingreso.estado !== 'EN_CAMA') throw new ErrorUci(409, 'Solo se puede egresar un paciente con cama asignada.');
    return tx.ingresoUci.update({ where: { id }, data: { estado: 'EGRESADO', cama: null, egresadoEn: new Date(),
      solicitudId: null, solicitadaEn: null, solicitadaPorId: null } });
  });
}

export async function obtenerSala() {
  const ingresos = await prisma.ingresoUci.findMany({
    where: { estado: { not: 'EGRESADO' } },
    include: { ...incluirIngreso, mediciones: { ...datosLectura, orderBy: [...datosLectura.orderBy], take: 1 } },
    orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
  });
  const cola = ingresos.filter((i) => i.estado === 'PENDIENTE')
    .sort((a, b) => Number(b.triaje.urgencia === 'ALTA') - Number(a.triaje.urgencia === 'ALTA'));
  return {
    capacidad: capacidadUci, cola,
    camas: camasUci.map((cama) => ({ numero: cama, dispositivoId: dispositivoDeCama(cama),
      ingreso: ingresos.find((i) => i.estado === 'EN_CAMA' && i.cama === cama) ?? null,
      lectura: null, senal: 'EN_ESPERA' as 'EN_ESPERA' | 'ACTIVA' | 'DESACTUALIZADA' | 'SIN_CONEXION',
    })),
  };
}

export async function detalleIngreso(id: string) {
  const ingreso = await prisma.ingresoUci.findUnique({
    where: { id }, include: { ...incluirIngreso, mediciones: { ...datosLectura, orderBy: [...datosLectura.orderBy] } },
  });
  if (!ingreso) throw new ErrorUci(404, 'El ingreso no existe.');
  return ingreso;
}
