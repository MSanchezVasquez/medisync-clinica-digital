import { randomUUID } from 'node:crypto';

import { Prisma, type IngresoUci, type Triaje } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { estadoTelemetria, guardarMuestra, limpiarMuestras, type SignosUci } from './telemetriaUci.service.js';
import { generarMediciones, generarSignosDeAlta, variarMedicion } from './mediciones.service.js';

export const capacidadUci = /^[1-4]$/.test(process.env.UCI_CAMAS ?? '') ? Number(process.env.UCI_CAMAS) : 4;
export const camasUci = Array.from({ length: capacidadUci }, (_, i) => i + 1);
export const dispositivoDeCama = (cama: number) => 'DISP-UCI-' + String(cama).padStart(2, '0');

export class ErrorUci extends Error {
  constructor(public readonly status: number, mensaje: string) { super(mensaje); }
}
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
const incluirDetalle = { ...incluirIngreso, mediciones: { ...datosLectura, orderBy: [...datosLectura.orderBy] } };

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
    ...signos, origen: t.mediciones.origen === 'AUTOMATICA' ? 'AUTOMATICA' as const : todasSensor ? 'SENSOR' as const : 'MANUAL' as const,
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
  const automatica = cama === undefined;
  const camaIndicada = typeof cama === 'number' && camasUci.includes(cama) ? cama : undefined;
  if (!automatica && camaIndicada === undefined) throw new ErrorUci(400, 'Selecciona una cama habilitada.');
  for (let intento = 0; intento < capacidadUci; intento++) {
    try {
      return await prisma.$transaction(async (tx) => {
      const referencia = await tx.ingresoUci.findUnique({ where: { id }, select: { triajeId: true } });
      if (!referencia) throw new ErrorUci(404, 'El ingreso no existe.');
      await bloquearTriaje(tx, referencia.triajeId);
      const ingreso = await ingresoBloqueado(tx, id);
      if (ingreso.estado === 'EN_CAMA' && (automatica || ingreso.cama === camaIndicada)) return ingreso;
      if (ingreso.estado !== 'PENDIENTE') throw new ErrorUci(409, 'El ingreso ya fue atendido.');
      if (ingreso.pacienteDni && await tx.ingresoUci.findFirst({
        where: { pacienteDni: ingreso.pacienteDni, estado: 'EN_CAMA' }, select: { id: true },
      })) throw new ErrorUci(409, 'El paciente ya tiene una cama asignada.');
      const ocupadas = await tx.ingresoUci.findMany({ where: { estado: 'EN_CAMA' }, select: { cama: true } });
      const bloqueadas = new Set(ocupadas.map((ocupada) => ocupada.cama));
      const destino = automatica ? camasUci.find((n) => !bloqueadas.has(n)) : camaIndicada;
      if (destino === undefined) throw new ErrorUci(409, 'Esperando cama. La sala está llena.');
      if (bloqueadas.has(destino)) throw new ErrorUci(409, 'La cama está ocupada. Selecciona otra.');
      return tx.ingresoUci.update({ where: { id },
        data: { estado: 'EN_CAMA', cama: destino, ingresadoEn: new Date(), aceptadoPorId: usuario } });
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      if (!automatica) throw new ErrorUci(409, 'La cama o el paciente se asignaron en otra operación. Actualiza la sala.');
    }
  }
  throw new ErrorUci(409, 'Las camas cambiaron durante la asignación. La solicitud sigue en la cola.');
}

export async function aceptarDesdeTriaje(triajeId: string, usuario: string) {
  const ingreso = await prisma.ingresoUci.findFirst({
    where: { triajeId, estado: { in: ['PENDIENTE', 'EN_CAMA'] } }, select: { id: true },
  });
  if (!ingreso) throw new ErrorUci(404, 'El triaje no tiene un ingreso activo.');
  await aceptarIngreso(ingreso.id, undefined, usuario);
  return detalleIngreso(ingreso.id);
}

export async function egresarIngreso(id: string, altaSimuladaPor?: string) {
  const egresado = await prisma.$transaction(async (tx) => {
    const ingreso = await ingresoBloqueado(tx, id);
    if (ingreso.estado === 'EGRESADO') {
      const registrado = await tx.ingresoUci.findUniqueOrThrow({ where: { id }, include: incluirDetalle });
      if (altaSimuladaPor && !registrado.mediciones.some(({ detalle }) =>
        detalle && typeof detalle === 'object' && 'tipo' in detalle && detalle.tipo === 'ALTA_SIMULADA'
      )) {
        throw new ErrorUci(409, 'El ingreso ya fue cerrado.');
      }
      return registrado;
    }
    if (ingreso.estado !== 'EN_CAMA') throw new ErrorUci(409, 'Solo se puede egresar un paciente con cama asignada.');
    const fecha = new Date();
    return tx.ingresoUci.update({
      where: { id },
      include: incluirDetalle,
      data: {
        estado: 'EGRESADO', cama: null, egresadoEn: fecha, ...cancelarSolicitud,
        ...(altaSimuladaPor && {
          mediciones: { create: {
            ...generarSignosDeAlta(), tomadaEn: fecha, origen: 'AUTOMATICA',
            tomadaPorId: altaSimuladaPor,
            detalle: { tipo: 'ALTA_SIMULADA', sintomasActuales: [], cama: ingreso.cama },
          } },
        }),
      },
    });
  });
  limpiarMuestras(id);
  return egresado;
}

export async function obtenerSala() {
  await completarMediciones();
  const ingresos = await prisma.ingresoUci.findMany({
    where: { estado: { not: 'EGRESADO' } },
    include: { ...incluirIngreso, mediciones: { ...datosLectura, orderBy: [...datosLectura.orderBy], take: 1 } },
    orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
  });
  const cola = ingresos.filter((i) => i.estado === 'PENDIENTE')
    .sort((a, b) => Number(b.triaje.urgencia === 'ALTA') - Number(a.triaje.urgencia === 'ALTA'));
  return {
    capacidad: capacidadUci, cola,
    camas: camasUci.map((cama) => {
      const ingreso = ingresos.find((i) => i.estado === 'EN_CAMA' && i.cama === cama);
      return { numero: cama, dispositivoId: dispositivoDeCama(cama), ingreso: ingreso ?? null,
        ...estadoTelemetria(ingreso) };
    }),
  };
}

export async function detalleIngreso(id: string) {
  await completarMediciones(id);
  const ingreso = await prisma.ingresoUci.findUnique({
    where: { id }, include: incluirDetalle,
  });
  if (!ingreso) throw new ErrorUci(404, 'El ingreso no existe.');
  return ingreso;
}

export async function salaDispositivo(emulador = false) {
  if (emulador) await completarMediciones();
  const activos = await prisma.ingresoUci.findMany({
    where: { estado: 'EN_CAMA', cama: { in: camasUci } },
    select: { id: true, cama: true, mediciones: { take: 1, orderBy: { tomadaEn: 'desc' },
      select: { pulso: true, temperatura: true, spo2: true } } },
  });
  return { capacidad: capacidadUci, camas: activos.map((i) => ({
    numero: i.cama!, dispositivoId: dispositivoDeCama(i.cama!), ingresoId: i.id,
    ultimaMedicion: i.mediciones[0] ?? null,
    ...(emulador && i.mediciones[0] && {
      muestra: { ...variarMedicion(i.mediciones[0]), timestamp: new Date().toISOString() },
    }),
  })) };
}

export async function recibirLecturaUci(entrada: unknown, emulador = false) {
  if (!signosValidos(entrada)) throw new ErrorUci(400, 'Lectura fuera del rango de entrada.');
  const { dispositivoId, ingresoId, timestamp } = entrada as SignosUci & Record<string, unknown>;
  const fecha = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
  if (typeof ingresoId !== 'string' || typeof dispositivoId !== 'string' ||
      !Number.isFinite(fecha) || fecha > Date.now() + 2000) throw new ErrorUci(400, 'Identificador u hora de muestra inválidos.');
  const { pulso, temperatura, spo2 } = entrada;
  const muestra = { ingresoId, timestamp: new Date(fecha).toISOString(), pulso, temperatura, spo2,
    origen: emulador ? 'AUTOMATICA' as const : 'SENSOR' as const };

  await prisma.$transaction(async (tx) => {
    const ingreso = await ingresoBloqueado(tx, ingresoId);
    if (ingreso.estado !== 'EN_CAMA' || ingreso.cama === null || !camasUci.includes(ingreso.cama) ||
        dispositivoId !== dispositivoDeCama(ingreso.cama) || !ingreso.ingresadoEn ||
        fecha < ingreso.ingresadoEn.getTime()) {
      throw new ErrorUci(409, 'La lectura no pertenece al ingreso activo de ese dispositivo.');
    }
  });
  guardarMuestra(muestra);
}

const cancelarSolicitud = { solicitudId: null, solicitadaEn: null, solicitadaPorId: null };
const plazoMedicionAutomatica = 13_300;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function validarCama(ingreso: IngresoUci) {
  if (ingreso.estado !== 'EN_CAMA') throw new ErrorUci(409, 'El paciente ya no está en esa cama.');
}

export async function solicitarMedicion(id: string, usuario: string, clave: unknown) {
  if (clave !== undefined && (typeof clave !== 'string' || !uuid.test(clave)))
    throw new ErrorUci(400, 'Identificador de solicitud inválido.');
  return prisma.$transaction(async (tx) => {
    const ingreso = await ingresoBloqueado(tx, id);
    validarCama(ingreso);
    if (ingreso.solicitudId) return { solicitudId: ingreso.solicitudId, solicitadaEn: ingreso.solicitadaEn,
      solicitadaPorId: ingreso.solicitadaPorId };
    const solicitudId = typeof clave === 'string' ? clave : randomUUID();
    const previa = await tx.medicionUci.findUnique({ where: { solicitudId } });
    if (previa) {
      if (previa.ingresoId !== id) throw new ErrorUci(409, 'La solicitud pertenece a otro ingreso.');
      return { solicitudId, solicitadaEn: previa.tomadaEn, solicitadaPorId: previa.tomadaPorId };
    }
    const solicitud = { solicitudId, solicitadaEn: new Date(), solicitadaPorId: usuario };
    await tx.ingresoUci.update({ where: { id }, data: solicitud });
    return solicitud;
  });
}

async function completarMediciones(id?: string) {
  const hasta = new Date(Date.now() - plazoMedicionAutomatica);
  const listas = await prisma.ingresoUci.findMany({
    where: { ...(id !== undefined && { id }), estado: 'EN_CAMA', solicitudId: { not: null }, solicitadaEn: { lte: hasta } },
    select: { id: true, solicitudId: true },
  });
  for (const lista of listas) {
    await prisma.$transaction(async (tx) => {
      const ingresos = await tx.$queryRaw<IngresoUci[]>(Prisma.sql`SELECT * FROM "IngresoUci" WHERE id = ${lista.id} FOR UPDATE`);
      const ingreso = ingresos[0];
      if (!ingreso || ingreso.estado !== 'EN_CAMA' || ingreso.solicitudId !== lista.solicitudId ||
          !ingreso.solicitadaEn || ingreso.solicitadaEn > hasta) return;
      const base = await tx.medicionUci.findFirst({ where: { ingresoId: ingreso.id },
        orderBy: [...datosLectura.orderBy], select: { pulso: true, temperatura: true, spo2: true } });
      const ficha = base ? null : await tx.triaje.findUnique({ where: { id: ingreso.triajeId }, select: { edad: true, sexo: true } });
      const { pulso, temperatura, spo2 } = base ? variarMedicion(base) : generarMediciones({ edad: ficha?.edad ?? 40,
        ...(ficha?.sexo && { sexo: ficha.sexo }) });
      await tx.medicionUci.create({ data: { ingresoId: ingreso.id, solicitudId: ingreso.solicitudId,
        pulso, temperatura, spo2, tomadaEn: new Date(), origen: 'AUTOMATICA', tomadaPorId: ingreso.solicitadaPorId } });
      await tx.ingresoUci.update({ where: { id: ingreso.id }, data: cancelarSolicitud });
    });
  }
}

export async function anularMedicion(id: string, usuario: string, clave: unknown) {
  if (typeof clave !== 'string' || !uuid.test(clave)) throw new ErrorUci(400, 'Falta la solicitud de medición.');
  return prisma.$transaction(async (tx) => {
    const ingreso = await ingresoBloqueado(tx, id);
    if (ingreso.solicitudId !== clave) return { cancelada: false };
    if (ingreso.solicitadaPorId !== usuario) throw new ErrorUci(403, 'La solicitud pertenece a otro profesional.');
    await tx.ingresoUci.update({ where: { id }, data: cancelarSolicitud });
    return { cancelada: true };
  });
}
