import { randomInt, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export type Signos = { pulso: number; temperatura: number; spo2: number };
type Perfil = { edad: number; sexo?: string };
export type CapturaAutomatica = Signos & {
  peso: number; talla: number; tomadaEn: string; origen: 'AUTOMATICA';
};

export const identificadorCaptura = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const entre = (min: number, max: number) => randomInt(min, max + 1);
const tomar = ([min, max]: readonly [number, number]) => entre(min, max);
const redondear = (n: number) => Math.round(n * 10) / 10;

// Rangos ilustrativos para el prototipo, no validados para uso clínico.
const rangos = {
  alturas: [
    { hasta: 1, min: 46, max: 79 },
    { hasta: 5, min: 82, max: 117 },
    { hasta: 11, min: 108, max: 151 },
    { hasta: 17, min: 143, max: 179 },
    { hasta: 64, min: 150, max: 189 },
    { hasta: 130, min: 143, max: 180 },
  ],
  imc: [185, 320],
  normal: { pulso: [60, 100], temperatura: [361, 374], spo2: [95, 100] },
  alterado: { pulso: [101, 129], temperatura: [381, 396], spo2: [88, 94] },
} as const;

export function generarMediciones({ edad, sexo }: Perfil, ahora = new Date()): CapturaAutomatica {
  const banda = rangos.alturas.find((nivel) => edad <= nivel.hasta) ?? rangos.alturas[5]!;
  const sexoNormalizado = sexo?.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const ajuste = edad < 12 ? 0 :
    /^(femenino|mujer|f)$/.test(sexoNormalizado ?? '') ? -4 :
      /^(masculino|hombre|m)$/.test(sexoNormalizado ?? '') ? 4 : 0;
  const talla = entre(banda.min + ajuste, banda.max + ajuste);
  const peso = redondear(entre(...rangos.imc) / 10 * (talla / 100) ** 2);
  const perfil = entre(1, 100) <= 70 ? 0 : entre(1, 7);
  const normal = rangos.normal;
  const alterado = rangos.alterado;
  return {
    peso, talla, pulso: tomar(perfil & 1 ? alterado.pulso : normal.pulso),
    temperatura: tomar(perfil & 2 ? alterado.temperatura : normal.temperatura) / 10,
    spo2: tomar(perfil & 4 ? alterado.spo2 : normal.spo2),
    tomadaEn: ahora.toISOString(), origen: 'AUTOMATICA',
  };
}

export function generarSignosDeAlta(): Signos {
  const { pulso, temperatura, spo2 } = rangos.normal;
  return { pulso: tomar(pulso), temperatura: tomar(temperatura) / 10, spo2: tomar(spo2) };
}

export function variarMedicion(base: Signos): Signos {
  function desplazar(valor: number, paso: number, min: number, max: number) {
    const delta = entre(0, 1) ? paso : -paso;
    const intentado = valor + delta;
    return redondear(intentado < min || intentado > max ? valor - delta : intentado);
  }
  return {
    pulso: desplazar(base.pulso, entre(1, 3), 1, 300),
    temperatura: desplazar(base.temperatura, entre(1, 2) / 10, 20, 50),
    spo2: desplazar(base.spo2, 1, 0, 100),
  };
}

export async function generarCaptura(usuarioId: string, perfil: Perfil, id = randomUUID()) {
  const previa = await prisma.capturaMedicion.findUnique({ where: { id } });
  if (previa) return previa.usuarioId === usuarioId ? previa : null;
  const datos = generarMediciones(perfil);
  try {
    return await prisma.capturaMedicion.create({ data: { id, usuarioId, edad: perfil.edad, datos } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    return prisma.capturaMedicion.findFirst({ where: { id, usuarioId } });
  }
}

export async function medicionesDeCaptura(id: string, usuarioId: string) {
  if (!identificadorCaptura.test(id)) return null;
  const fila = await prisma.capturaMedicion.findFirst({ where: { id, usuarioId } });
  if (!fila) return null;
  const d = fila.datos as CapturaAutomatica;
  return {
    edad: fila.edad,
    captura: { capturaId: id, peso: d.peso, altura: d.talla, origen: d.origen,
      monitor: { frecuenciaCardiaca: d.pulso, temperatura: d.temperatura, spo2: d.spo2, timestamp: d.tomadaEn,
        fuentes: { frecuenciaCardiaca: 'automatica', temperatura: 'automatica', spo2: 'automatica' } } },
  };
}
