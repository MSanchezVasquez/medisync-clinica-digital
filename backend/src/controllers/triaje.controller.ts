import { type Request, type Response } from 'express';
import { notificarAgenteNoCode } from '../services/nocode.service.js';
import { prisma } from '../lib/prisma.js';
import { Prisma, type Triaje } from '@prisma/client';
import { bloquearTriaje, ErrorUci } from '../services/uci.service.js';
import { sincronizarIngresoDeTriaje } from '../services/triajeUci.service.js';
import { medicionesDeCaptura } from '../services/mediciones.service.js';

function capturaIngreso(valor: unknown): Prisma.InputJsonObject | undefined {
  if (!valor || typeof valor !== 'object') return;
  const entrada = valor as { peso?: number; altura?: number; monitor?: Record<string, unknown> };
  const monitor = entrada.monitor;
  if (typeof entrada.peso !== 'number' || !Number.isFinite(entrada.peso) ||
      typeof entrada.altura !== 'number' || !Number.isFinite(entrada.altura) || !monitor) return;
  const { frecuenciaCardiaca, temperatura, spo2, timestamp, estables, fuentes } = monitor;
  if (typeof frecuenciaCardiaca !== 'number' || !Number.isFinite(frecuenciaCardiaca) ||
      typeof temperatura !== 'number' || !Number.isFinite(temperatura) ||
      typeof spo2 !== 'number' || !Number.isFinite(spo2) ||
      typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp))) return;
  const horas: Record<string, string> = {};
  if (estables && typeof estables === 'object') {
    const datos = estables as Record<string, unknown>;
    for (const id of ['frecuenciaCardiaca', 'temperatura', 'spo2']) {
      if (typeof datos[id] === 'string' && Number.isFinite(Date.parse(datos[id]))) horas[id] = datos[id];
    }
  }
  const procedencia: Record<string, string> = {};
  if (fuentes && typeof fuentes === 'object') {
    const datos = fuentes as Record<string, unknown>;
    for (const id of ['frecuenciaCardiaca', 'temperatura', 'spo2']) {
      if (datos[id] === 'sensor' || datos[id] === 'manual') procedencia[id] = datos[id];
    }
  }
  return { peso: entrada.peso, altura: entrada.altura, monitor: { frecuenciaCardiaca, temperatura, spo2, timestamp, estables: horas, fuentes: procedencia } };
}

async function resolverCaptura(valor: unknown, usuarioId: string | undefined, edad: unknown) {
  if (valor == null) return undefined;
  const id = (valor as { capturaId?: unknown }).capturaId;
  if (id === undefined) {
    const captura = capturaIngreso(valor);
    if (!captura) throw new ErrorUci(400, 'La captura de ingreso contiene datos inválidos.');
    return { captura };
  }
  const medida = typeof id === 'string' && usuarioId && await medicionesDeCaptura(id, usuarioId);
  if (!medida || Number(edad) !== medida.edad)
    throw new ErrorUci(422, 'La captura automática no corresponde a esta consulta.');
  return medida;
}

export const obtenerDashboard = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const ahora = new Date();
    const iniciHoy = new Date(
      ahora.getFullYear(),
      ahora.getMonth(),
      ahora.getDate(),
    );

    const [pacientesHoy, urgenciasAltas] = await Promise.all([
      prisma.triaje.count({
        where: {
          fecha: {
            gte: iniciHoy,
          },
        },
      }),
      prisma.triaje.count({
        where: {
          urgencia: 'ALTA',
        },
      }),
    ]);

    res.json({ pacientesHoy, urgenciasAltas });
  } catch (error) {
    console.error('Error al obtener métricas del dashboard:', error);
    res
      .status(500)
      .json({ error: 'Error interno al consultar métricas del sistema.' });
  }
};

// Las versiones anteriores de la base ya guardaban triajes con menos columnas.
function leerTriajesDeEsquemaPrevio(id?: string) {
  const filtro = id === undefined ? Prisma.empty : Prisma.sql`WHERE t.id = ${id}`;
  return prisma.$queryRaw<Triaje[]>`
    SELECT t.id, t.telefono, t.sintomas, t.urgencia, t.especialidad, t.recomendacion, t.fecha,
           ficha."nombreCompleto", ficha.dni, ficha.edad, ficha.peso, ficha.altura, ficha.sexo,
           ficha.mediciones, COALESCE(ficha.simulado, false) AS simulado, ficha."medicoId"
    FROM "Triaje" t
    CROSS JOIN LATERAL jsonb_to_record(to_jsonb(t)) AS ficha(
      "nombreCompleto" text, dni text, edad integer, peso double precision, altura double precision,
      sexo text, mediciones jsonb, simulado boolean, "medicoId" text
    )
    ${filtro}
    ORDER BY t.fecha DESC
  `;
}

function leerConCompatibilidad<T>(consulta: Promise<T>, alternativa: () => Promise<T>) {
  return consulta.catch((error: unknown) => {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2022') {
      throw error;
    }
    return alternativa();
  });
}

export const listarTriajes = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const triajes = await leerConCompatibilidad(
      prisma.triaje.findMany({ orderBy: { fecha: 'desc' } }),
      () => leerTriajesDeEsquemaPrevio(),
    );

    res.json(triajes);
  } catch (error) {
    console.error('Error al consultar triajes en la base de datos: ', error);
    res.status(500).json({
      error: 'No se pudieron obtener los triajes desde la base de datos',
    });
  }
};

export const obtenerTriajePorId = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { id } = req.params;

  if (typeof id !== 'string') {
    res
      .status(400)
      .json({ error: 'ID de triaje inválido o no proporcionado.' });
    return;
  }

  try {
    const triaje = await leerConCompatibilidad(
      prisma.triaje.findUnique({ where: { id } }),
      async () => (await leerTriajesDeEsquemaPrevio(id))[0] ?? null,
    );

    if (!triaje) {
      res.status(404).json({ error: 'Triaje no encontrado.' });
      return;
    }

    res.json(triaje);
  } catch (error) {
    console.error('Error al buscar triaje por ID:', error);
    res.status(500).json({ error: 'Error interno al buscar el triaje.' });
  }
};

export const crearTriaje = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const consultaId = typeof req.body?.consultaId === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.body.consultaId)
    ? req.body.consultaId : undefined;
  const usuario = req.usuario;
  try {
    const {
      nombreCompleto,
      dni,
      edad,
      peso,
      altura,
      sexo,
      mediciones,
      telefono,
      sintomas,
      urgencia,
      especialidad,
      recomendacion,
    } = req.body;

    if (!sintomas || !urgencia || !especialidad || !recomendacion) {
      res
        .status(400)
        .json({ error: 'Los datos clínicos diagnósticos son requeridos.' });
      return;
    }

    const medida = await resolverCaptura(mediciones, usuario?.id, edad);
    const captura = medida?.captura;
    const automatica = medida && 'edad' in medida ? medida.captura : undefined;

    const nuevoTriaje = await prisma.$transaction(async (tx) => {
      const triaje = await tx.triaje.create({
      data: {
        ...(consultaId ? { id: consultaId } : {}),
        nombreCompleto: nombreCompleto?.trim() || null,
        dni: dni?.trim() || null,
        edad: edad == null || edad === '' ? null : Number(edad),
        peso: automatica ? Number(automatica.peso) : peso ? Number(peso) : null,
        altura: automatica ? Number(automatica.altura) : altura ? Number(altura) : null,
        sexo: typeof sexo === 'string' ? sexo.trim() || null : null,
        ...(captura ? { mediciones: captura } : {}),
        telefono: telefono?.trim() || null,
        sintomas: sintomas.trim(),
        urgencia: String(urgencia).toUpperCase(),
        especialidad: especialidad.trim(),
        recomendacion: recomendacion.trim(),
        medicoId: usuario?.id || null,
      },
      });
      await sincronizarIngresoDeTriaje(tx, triaje);
      return triaje;
    });

    // 🚀 Integración del Agente No-Code operativo
    void notificarAgenteNoCode({
      id: nuevoTriaje.id,
      dni: nuevoTriaje.dni,
      edad: nuevoTriaje.edad,
      sintomas: nuevoTriaje.sintomas,
      urgencia: nuevoTriaje.urgencia,
      especialidad: nuevoTriaje.especialidad,
      recomendacion: nuevoTriaje.recomendacion,
    });

    res.status(201).json(nuevoTriaje);
  } catch (error) {
    if (error instanceof ErrorUci) { res.status(error.status).json({ error: error.message }); return; }
    if (consultaId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existente = await prisma.triaje.findFirst({ where: { id: consultaId, medicoId: usuario?.id ?? null } });
      if (existente) {
        res.json(existente);
        return;
      }
    }
    console.error('Error al crear triaje:', error);
    res.status(500).json({ error: 'Error interno al registrar el triaje.' });
  }
};

export const actualizarTriaje = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = String(req.params.id);
    const {
      nombreCompleto,
      dni,
      edad,
      peso,
      altura,
      sexo,
      mediciones,
      telefono,
      sintomas,
      urgencia,
      especialidad,
      recomendacion,
    } = req.body;

    const medida = await resolverCaptura(mediciones, req.usuario?.id, edad);
    const captura = medida?.captura;
    const automatica = medida && 'edad' in medida ? medida.captura : undefined;

    const triajeActualizado = await prisma.$transaction(async (tx) => {
      await bloquearTriaje(tx, id);
      const existe = await tx.triaje.findUnique({ where: { id } });
      if (!existe) throw new ErrorUci(404, 'El triaje solicitado no existe.');
      const triaje = await tx.triaje.update({
      where: { id },
      data: {
        nombreCompleto: nombreCompleto ? String(nombreCompleto).trim() : null,
        dni: dni ? String(dni).trim() : null,
        edad: edad == null || edad === '' ? null : Number(edad),
        peso: automatica ? Number(automatica.peso) : peso ? Number(peso) : null,
        altura: automatica ? Number(automatica.altura) : altura ? Number(altura) : null,
        ...(typeof sexo === 'string' ? { sexo: sexo.trim() || null } : {}),
        ...(captura ? { mediciones: captura, simulado: false } : {}),
        telefono: telefono ? String(telefono).trim() : null,
        sintomas: sintomas ? String(sintomas).trim() : existe.sintomas,
        urgencia: urgencia ? String(urgencia).toUpperCase() : existe.urgencia,
        especialidad: especialidad
          ? String(especialidad).trim()
          : existe.especialidad,
        recomendacion: recomendacion
          ? String(recomendacion).trim()
          : existe.recomendacion,
      },
      });
      await sincronizarIngresoDeTriaje(tx, triaje);
      return triaje;
    });

    res.json(triajeActualizado);
  } catch (error) {
    if (error instanceof ErrorUci) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('❌ Error al actualizar triaje:', error);
    res.status(500).json({ error: 'Error interno al actualizar el triaje.' });
  }
};

export const eliminarTriaje = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = String(req.params.id);

    await prisma.$transaction(async (tx) => {
      await bloquearTriaje(tx, id);
      const triaje = await tx.triaje.findUnique({ where: { id }, select: { id: true } });
      if (!triaje) throw new ErrorUci(404, 'El triaje no existe o ya fue eliminado.');
      const ocupado = await tx.ingresoUci.findFirst({ where: { triajeId: id, estado: 'EN_CAMA' }, select: { id: true } });
      if (ocupado) throw new ErrorUci(409, 'Egresa al paciente de la UCI antes de eliminar su triaje.');
      await tx.triaje.delete({ where: { id } });
    });

    res.json({ mensaje: 'Triaje clínico eliminado correctamente.' });
  } catch (error) {
    if (error instanceof ErrorUci) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Error al eliminar triaje:', error);
    res.status(500).json({ error: 'Error interno al eliminar el triaje.' });
  }
};
