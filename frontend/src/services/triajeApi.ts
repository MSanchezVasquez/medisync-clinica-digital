import { API } from './api';
import { consultarPacientePractica, evaluarTriajePractica } from './flujoTriajeUci';
import {
  capturaDeConsulta,
  medicionesSimuladas,
  type Consulta,
  type Evaluacion,
  type Paciente,
} from './triajeEstado';

async function solicitar(ruta: string, signal: AbortSignal, method = 'GET', payload?: unknown) {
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

export async function identificar(consulta: Consulta, signal: AbortSignal): Promise<Paciente> {
  if (consulta.modo === 'demo') return consultarPacientePractica(consulta.dni, signal);
  const datos = await solicitar('/consultar-dni', signal, 'POST', { dni: consulta.dni });
  if (typeof datos?.nombreCompleto !== 'string' || !datos.nombreCompleto.trim()) {
    throw new Error('La consulta de DNI no devolvió un nombre válido.');
  }
  const identidadSimulada =
    datos.simulado === true || datos.nombreCompleto.startsWith('PACIENTE REGISTRADO DNI ');
  const semilla = Number(consulta.dni);
  return {
    ...medicionesSimuladas(consulta.dni),
    dni: consulta.dni,
    nombreCompleto: datos.nombreCompleto,
    edad:
      Number.isInteger(datos.edad) && datos.edad >= 0 && datos.edad <= 120
        ? datos.edad
        : identidadSimulada
          ? 24 + (semilla % 53)
          : undefined,
    sexo:
      typeof datos.sexo === 'string' && datos.sexo.trim()
        ? datos.sexo
        : identidadSimulada
          ? semilla % 2
            ? 'Femenino'
            : 'Masculino'
          : undefined,
    identidadSimulada,
  };
}

export async function evaluarConsulta(
  consulta: Consulta,
  signal: AbortSignal
): Promise<Evaluacion> {
  if (consulta.modo === 'demo')
    return evaluarTriajePractica(consulta.dni, consulta.sintomas.trim(), signal);
  const captura = capturaDeConsulta(consulta);
  if (!captura) throw new Error('Faltan mediciones estables.');
  const resultado = await solicitar('/triaje', signal, 'POST', {
    sintomas: consulta.sintomas.trim(),
    contexto: {
      pulso: captura.monitor.frecuenciaCardiaca,
      temperatura: captura.monitor.temperatura,
      spo2: captura.monitor.spo2,
      edad: consulta.paciente?.edad,
      peso: captura.peso,
      talla: captura.altura,
      simulado: true,
    },
  });
  if (
    !resultado ||
    !['ALTA', 'MEDIA', 'BAJA', 'NULA'].includes(resultado.urgencia) ||
    typeof resultado.especialidad !== 'string' ||
    typeof resultado.recomendacion !== 'string'
  ) {
    throw new Error('La evaluación recibida no es válida.');
  }
  return resultado;
}

export async function persistirResultado(
  consulta: Consulta,
  resultado: Evaluacion,
  signal: AbortSignal
) {
  const id = consulta.edicion?.id ?? consulta.idGuardado;
  if (resultado.urgencia === 'NULA') return;
  const datos = await solicitar(
    id ? '/triajes/' + encodeURIComponent(id) : '/triajes',
    signal,
    id ? 'PUT' : 'POST',
    {
      nombreCompleto: consulta.paciente?.nombreCompleto,
      dni: consulta.dni || undefined,
      edad: consulta.paciente?.edad,
      peso: consulta.paciente?.peso,
      altura: consulta.paciente?.altura,
      sexo: consulta.paciente?.sexo,
      telefono: consulta.edicion?.telefono,
      sintomas: consulta.sintomas.trim(),
      urgencia: resultado.urgencia,
      especialidad: resultado.especialidad,
      recomendacion: resultado.recomendacion,
      mediciones: capturaDeConsulta(consulta),
      simulado: true,
      consultaId: consulta.id,
    }
  );
  if (typeof datos?.id !== 'string' || !datos.id)
    throw new Error('El servidor no devolvió el registro guardado.');
  return datos.id as string;
}

export async function retirarRegistro(id: string, signal: AbortSignal) {
  await solicitar('/triajes/' + encodeURIComponent(id), signal, 'DELETE');
}
