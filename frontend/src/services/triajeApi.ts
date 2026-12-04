import { API } from './api';
import { capturaDeConsulta, type Consulta, type Evaluacion, type Paciente } from './triajeEstado';
import type { CapturaAutomatica } from './flujoTriajeUci';

export async function solicitarTriaje(
  ruta: string,
  signal: AbortSignal,
  method = 'GET',
  payload?: unknown
) {
  const token = localStorage.getItem('medisync_token');
  const respuesta = await fetch(API + ruta, {
    signal,
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const body = await respuesta.json().catch(() => null);
  if (!respuesta.ok) throw new Error(body?.error || 'No se pudo completar la solicitud.');
  return body;
}

export async function obtenerCaptura(
  paciente: Paciente,
  capturaId: string,
  signal: AbortSignal
): Promise<CapturaAutomatica> {
  const datos = await solicitarTriaje('/mediciones/generar', signal, 'POST', {
    edad: paciente.edad,
    sexo: paciente.sexo || undefined,
    capturaId,
  });
  if (
    datos?.origen !== 'AUTOMATICA' ||
    datos.capturaId !== capturaId ||
    !['peso', 'talla', 'pulso', 'temperatura', 'spo2'].every((campo) =>
      Number.isFinite(datos[campo])
    ) ||
    !Number.isFinite(Date.parse(datos.tomadaEn))
  ) {
    throw new Error('No se recibió una captura automática válida.');
  }
  return datos;
}

export async function identificar(dni: string, signal: AbortSignal): Promise<Partial<Paciente>> {
  const datos = await solicitarTriaje('/consultar-dni', signal, 'POST', { dni });
  if (typeof datos?.nombreCompleto !== 'string' || !datos.nombreCompleto.trim())
    throw new Error('Escribe el nombre del paciente.');
  return {
    nombreCompleto: datos.nombreCompleto,
    ...(Number.isInteger(datos.edad) &&
      datos.edad >= 0 &&
      datos.edad <= 130 && { edad: datos.edad }),
  };
}

export async function evaluarConsulta(
  consulta: Consulta,
  signal: AbortSignal
): Promise<Evaluacion> {
  const captura = capturaDeConsulta(consulta);
  if (!captura) throw new Error('Faltan las mediciones de la consulta.');
  const resultado = await solicitarTriaje('/triaje', signal, 'POST', {
    sintomas: consulta.sintomas.trim(),
    contexto: {
      pulso: captura.monitor.frecuenciaCardiaca,
      temperatura: captura.monitor.temperatura,
      spo2: captura.monitor.spo2,
      edad: consulta.paciente.edad,
      peso: captura.peso,
      talla: captura.altura,
    },
  });
  if (
    !resultado ||
    !['ALTA', 'MEDIA', 'BAJA', 'NULA'].includes(resultado.urgencia) ||
    typeof resultado.especialidad !== 'string' ||
    typeof resultado.recomendacion !== 'string'
  )
    throw new Error('La evaluación recibida no es válida.');
  return resultado;
}

export async function persistirResultado(
  consulta: Consulta,
  resultado: Evaluacion,
  signal: AbortSignal
) {
  if (resultado.urgencia === 'NULA') return;
  const id = consulta.idGuardado;
  const datos = await solicitarTriaje(
    id ? '/triajes/' + encodeURIComponent(id) : '/triajes',
    signal,
    id ? 'PUT' : 'POST',
    {
      ...consulta.paciente,
      nombreCompleto: consulta.paciente.nombreCompleto.trim(),
      dni: consulta.dni,
      telefono: consulta.telefono,
      sintomas: consulta.sintomas.trim(),
      urgencia: resultado.urgencia,
      especialidad: resultado.especialidad,
      recomendacion: resultado.recomendacion,
      mediciones: capturaDeConsulta(consulta),
      consultaId: consulta.id,
    }
  );
  if (typeof datos?.id !== 'string' || !datos.id)
    throw new Error('El servidor no devolvió el registro guardado.');
  return datos.id as string;
}

export function retirarRegistro(id: string, signal: AbortSignal) {
  return solicitarTriaje('/triajes/' + encodeURIComponent(id), signal, 'DELETE');
}
