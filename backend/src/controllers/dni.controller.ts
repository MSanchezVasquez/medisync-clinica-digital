import type { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';

const urlProveedor = 'https://api.decolecta.com/v1/reniec/dni';
const ingresoManual = 'Puedes ingresar el nombre del paciente manualmente.';

async function buscarEnHistorial(dni: string): Promise<string | undefined> {
  try {
    const registro = await prisma.triaje.findFirst({
      where: { dni, nombreCompleto: { not: '' } },
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      select: { nombreCompleto: true },
    });
    return registro?.nombreCompleto?.trim();
  } catch {
    console.warn('Consulta de DNI: historial no disponible.');
    return undefined;
  }
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

export async function consultarDni(req: Request, res: Response): Promise<void> {
  res.set('Cache-Control', 'no-store');

  const dni = texto(req.body?.dni);
  if (!/^\d{8}$/.test(dni)) {
    res.status(400).json({ error: 'El DNI debe contener exactamente 8 dígitos.' });
    return;
  }

  const registrado = await buscarEnHistorial(dni);
  if (registrado) {
    res.json({ nombreCompleto: registrado });
    return;
  }

  const token = process.env.DNI_API_TOKEN?.trim();
  if (!token) {
    res.status(503).json({ error: 'La consulta externa de DNI no está habilitada. ' + ingresoManual });
    return;
  }

  try {
    const url = new URL(urlProveedor);
    url.searchParams.set('numero', dni);
    const respuesta = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });

    if (respuesta.status === 404) {
      res.status(404).json({ error: 'No se encontraron datos para el DNI ingresado. ' + ingresoManual });
      return;
    }
    if (!respuesta.ok) {
      console.warn('Consulta de DNI: el proveedor devolvió HTTP', respuesta.status);
      res.status(503).json({ error: 'La consulta de DNI no está disponible. ' + ingresoManual });
      return;
    }

    const datos = await respuesta.json();
    const nombreCompleto = [datos?.first_name, datos?.first_last_name, datos?.second_last_name]
      .map(texto)
      .filter(Boolean)
      .join(' ') || texto(datos?.full_name);
    if (datos?.document_number !== dni || !nombreCompleto) {
      throw new Error('Respuesta inválida del proveedor');
    }

    res.json({ nombreCompleto });
  } catch {
    console.warn('Consulta de DNI: no se pudo obtener una respuesta válida del proveedor.');
    res.status(503).json({ error: 'La consulta de DNI no está disponible. ' + ingresoManual });
  }
}
