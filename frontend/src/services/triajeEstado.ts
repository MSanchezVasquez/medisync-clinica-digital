import type { ContextoTriaje, MedicionesIngreso } from './flujoTriajeUci';

export const etapas = [
  'llegada',
  'identificacion',
  'antropometria',
  'entrevista',
  'evaluando',
  'resultado',
  'derivacion',
] as const;
export type Etapa = (typeof etapas)[number] | 'espera' | 'fin';
export type Modo = 'real' | 'demo';
export type Urgencia = 'ALTA' | 'MEDIA' | 'BAJA' | 'NULA';
export type Evaluacion = {
  urgencia: Urgencia;
  especialidad: string;
  recomendacion: string;
  motivo?: string;
  origen?: 'gemini' | 'ejemplo';
};
export type Paciente = {
  dni: string;
  nombreCompleto: string;
  edad?: number;
  sexo?: string;
  peso: number;
  altura: number;
  frecuenciaCardiaca: number;
  temperatura: number;
  spo2: number;
  sintomasEjemplo?: string;
  identidadSimulada?: boolean;
};
export type Registro = {
  id: string;
  nombreCompleto?: string;
  dni?: string;
  edad?: number;
  sexo?: string;
  peso?: number;
  altura?: number;
  sintomas: string;
  telefono?: string;
};
export const nombresEtapas = {
  espera: 'Sin paciente',
  llegada: 'Llegada',
  identificacion: 'Identificación',
  antropometria: 'Antropometría',
  entrevista: 'Entrevista',
  evaluando: 'Evaluación',
  resultado: 'Resultado',
  derivacion: 'Derivación',
  fin: 'Consulta finalizada',
} satisfies Record<Etapa, string>;
export const plazos = {
  llegada: 4600,
  identificacion: 3400,
  antropometria: 5500,
  entrevista: 8600,
  evaluando: 2200,
  resultado: 2500,
  derivacion: 4900,
} as const;
export const sensores = {
  temperatura: {
    colocacion: 180,
    medicion: 850,
    estable: 3100,
    unidad: '°C',
    etiqueta: 'Temperatura',
  },
  spo2: { colocacion: 340, medicion: 1450, estable: 8050, unidad: '%', etiqueta: 'SpO₂' },
  frecuenciaCardiaca: {
    colocacion: 340,
    medicion: 1850,
    estable: 8500,
    unidad: 'bpm',
    etiqueta: 'Pulso',
  },
} as const;
export type Sensor = keyof typeof sensores;
export const listaSensores = Object.keys(sensores) as Sensor[];
export type FaseSensor = 'sin_sensor' | 'colocando' | 'midiendo' | 'estable';
export type FaseDictado = 'inactivo' | 'escuchando' | 'transcribiendo' | 'confirmado';

export type Consulta = {
  modo: Modo;
  etapa: Etapa;
  dni: string;
  id: string;
  turno: string;
  paciente?: Paciente;
  sintomas: string;
  dictado: FaseDictado;
  autoDictado: boolean;
  transcurrido: number;
  estables: Partial<Record<Sensor, string>>;
  resultado?: Evaluacion;
  idGuardado?: string;
  edicion?: Registro;
  errorDni?: string;
  errorEvaluacion?: string;
  guardadoPendiente?: boolean;
  antropometriaEn?: string;
};
export type Accion =
  | { tipo: 'iniciar'; id: string; turno: string }
  | { tipo: 'reiniciar'; modo: Modo; dni?: string }
  | { tipo: 'dni'; dni: string }
  | { tipo: 'paciente'; paciente: Paciente }
  | { tipo: 'ficha'; edad: number; sexo: string }
  | { tipo: 'errorDni'; mensaje: string }
  | { tipo: 'tick'; tiempo: number; fecha: number }
  | { tipo: 'omitir'; fecha: number }
  | { tipo: 'texto'; texto: string; dictado?: FaseDictado }
  | { tipo: 'dictado'; fase: FaseDictado }
  | { tipo: 'confirmar' }
  | { tipo: 'evaluar' }
  | { tipo: 'resultado'; resultado: Evaluacion; id?: string; pendiente?: boolean }
  | { tipo: 'errorEvaluacion'; mensaje: string }
  | { tipo: 'guardado'; id: string }
  | { tipo: 'falloGuardado'; mensaje?: string }
  | { tipo: 'derivar' };

const claveConsulta = 'medisync:triaje-unificado:v1';
const claveIngresoUci = 'medisync:triaje-uci:v1';
export function consultaNueva(modo: Modo, dni = ''): Consulta {
  return {
    modo,
    etapa: 'espera',
    dni,
    id: '',
    turno: '',
    sintomas: '',
    dictado: 'inactivo',
    autoDictado: false,
    transcurrido: 0,
    estables: {},
  };
}

export function medicionesSimuladas(dni: string, guardado?: Registro) {
  const semilla = [...dni].reduce((total, numero) => (total * 31 + Number(numero)) >>> 0, 7);
  return {
    peso: guardado?.peso ?? (535 + (semilla % 370)) / 10,
    altura: guardado?.altura ?? 152 + ((semilla >>> 7) % 35),
    frecuenciaCardiaca: 67 + ((semilla >>> 4) % 23),
    temperatura: (362 + ((semilla >>> 11) % 13)) / 10,
    spo2: 96 + ((semilla >>> 18) % 4),
  };
}

export function desdeEdicion(registro: Registro): Consulta {
  const dni = registro.dni ?? '';
  return {
    ...consultaNueva('real', dni),
    etapa: 'entrevista',
    id: 'edicion-' + registro.id,
    turno: 'Reevaluación',
    edicion: registro,
    sintomas: registro.sintomas,
    dictado: 'transcribiendo',
    paciente: {
      ...medicionesSimuladas(dni, registro),
      dni,
      nombreCompleto: registro.nombreCompleto ?? 'Paciente registrado',
      edad: registro.edad ?? undefined,
      sexo: registro.sexo,
    },
  };
}

export function faseSensor(consulta: Consulta, sensor: Sensor): FaseSensor {
  if (consulta.estables[sensor]) return 'estable';
  if (consulta.etapa !== 'entrevista') return 'sin_sensor';
  if (consulta.transcurrido >= sensores[sensor].medicion) return 'midiendo';
  return consulta.transcurrido >= sensores[sensor].colocacion ? 'colocando' : 'sin_sensor';
}

export function valorSensor(consulta: Consulta, sensor: Sensor) {
  if (!consulta.paciente) return undefined;
  const objetivo = consulta.paciente[sensor];
  const fase = faseSensor(consulta, sensor);
  if (fase === 'estable') return objetivo;
  if (fase !== 'midiendo') return undefined;
  const { medicion, estable } = sensores[sensor];
  const progreso = (consulta.transcurrido - medicion) / (estable - medicion);
  const variacion = sensor === 'temperatura' ? 0.35 : sensor === 'spo2' ? 2 : 7;
  const valor = objetivo + Math.sin(progreso * 19) * (1 - progreso) * variacion;
  return sensor === 'temperatura' ? Math.round(valor * 10) / 10 : Math.round(valor);
}

export function entrevistaCompleta(consulta: Consulta) {
  return Boolean(
    consulta.paciente &&
    consulta.sintomas.trim() &&
    consulta.dictado === 'confirmado' &&
    listaSensores.every((sensor) => consulta.estables[sensor])
  );
}

export function capturaDeConsulta(consulta: Consulta): MedicionesIngreso | undefined {
  const paciente = consulta.paciente;
  if (!paciente || !listaSensores.every((id) => consulta.estables[id])) return;
  const horas = listaSensores.map((id) => consulta.estables[id]!).sort();
  return {
    peso: paciente.peso,
    altura: paciente.altura,
    monitor: {
      frecuenciaCardiaca: paciente.frecuenciaCardiaca,
      temperatura: paciente.temperatura,
      spo2: paciente.spo2,
      timestamp: horas[horas.length - 1],
      estables: consulta.estables,
    },
  };
}

function cambiarEtapa(estado: Consulta, etapa: Etapa): Consulta {
  return { ...estado, etapa, transcurrido: 0 };
}

function avanzar(estado: Consulta, tiempo: number, fecha: number): Consulta {
  const siguiente = { ...estado, transcurrido: tiempo };
  switch (estado.etapa) {
    case 'llegada':
      return tiempo >= plazos.llegada ? cambiarEtapa(estado, 'identificacion') : siguiente;
    case 'identificacion':
      return estado.paciente &&
        (estado.modo === 'demo' || (estado.paciente.edad !== undefined && estado.paciente.sexo)) &&
        tiempo >= plazos.identificacion
        ? cambiarEtapa(estado, 'antropometria')
        : siguiente;
    case 'antropometria':
      if (tiempo < plazos.antropometria) return siguiente;
      return {
        ...cambiarEtapa(estado, 'entrevista'),
        antropometriaEn: new Date(fecha).toISOString(),
        autoDictado: Boolean(estado.paciente?.sintomasEjemplo && !estado.sintomas),
        dictado: estado.paciente?.sintomasEjemplo && !estado.sintomas ? 'escuchando' : 'inactivo',
      };
    case 'entrevista': {
      const estables = { ...estado.estables };
      for (const sensor of listaSensores) {
        if (!estables[sensor] && tiempo >= sensores[sensor].estable)
          estables[sensor] = new Date(fecha).toISOString();
      }
      if (!estado.autoDictado) return { ...siguiente, estables };
      const palabras = estado.paciente?.sintomasEjemplo?.split(/\s+/) ?? [];
      const cantidad = Math.min(palabras.length, Math.floor(tiempo / 400));
      return {
        ...siguiente,
        estables,
        sintomas: palabras.slice(0, cantidad).join(' '),
        dictado: cantidad ? 'transcribiendo' : 'escuchando',
        autoDictado: cantidad < palabras.length,
      };
    }
    case 'evaluando':
      return estado.resultado && tiempo >= plazos.evaluando
        ? cambiarEtapa(siguiente, 'resultado')
        : siguiente;
    case 'derivacion':
      return tiempo >= plazos.derivacion ? cambiarEtapa(estado, 'fin') : siguiente;
    default:
      return siguiente;
  }
}

export function reductorConsulta(estado: Consulta, accion: Accion): Consulta {
  switch (accion.tipo) {
    case 'iniciar':
      return estado.etapa !== 'espera'
        ? estado
        : { ...cambiarEtapa(estado, 'llegada'), id: accion.id, turno: accion.turno };
    case 'reiniciar':
      return consultaNueva(accion.modo, accion.dni);
    case 'dni': {
      const dni = accion.dni.replace(/\D/g, '').slice(0, 8);
      if (dni === estado.dni) return estado;
      return {
        ...cambiarEtapa(
          consultaNueva(estado.modo, dni),
          estado.etapa === 'espera' ? 'espera' : 'identificacion'
        ),
        id: estado.id,
        turno: estado.turno,
      };
    }
    case 'paciente':
      return estado.etapa === 'identificacion'
        ? { ...estado, paciente: accion.paciente, errorDni: undefined, transcurrido: 0 }
        : estado;
    case 'ficha':
      return estado.paciente &&
        estado.etapa === 'identificacion' &&
        Number.isInteger(accion.edad) &&
        accion.edad >= 0 &&
        accion.edad <= 120 &&
        accion.sexo
        ? {
            ...estado,
            paciente: { ...estado.paciente, edad: accion.edad, sexo: accion.sexo },
            transcurrido: 0,
          }
        : estado;
    case 'errorDni':
      return { ...estado, errorDni: accion.mensaje };
    case 'tick':
      return avanzar(estado, accion.tiempo, accion.fecha);
    case 'omitir': {
      if (estado.etapa === 'entrevista') {
        const tiempo = Math.max(
          plazos.entrevista,
          (estado.paciente?.sintomasEjemplo?.split(/\s+/).length ?? 0) * 400
        );
        return avanzar(estado, tiempo, accion.fecha);
      }
      if (estado.etapa in plazos && estado.etapa !== 'resultado') {
        return avanzar(estado, plazos[estado.etapa as keyof typeof plazos], accion.fecha);
      }
      return estado.etapa === 'resultado' ? { ...estado, transcurrido: plazos.resultado } : estado;
    }
    case 'texto':
      if (estado.etapa === 'evaluando' || !estado.paciente) return estado;
      return {
        ...estado,
        etapa: 'entrevista',
        sintomas: accion.texto,
        dictado: accion.dictado ?? 'transcribiendo',
        autoDictado: false,
        resultado: undefined,
        errorEvaluacion: undefined,
        guardadoPendiente: false,
      };
    case 'dictado':
      return estado.etapa === 'entrevista'
        ? { ...estado, dictado: accion.fase, autoDictado: false }
        : estado;
    case 'confirmar':
      return estado.etapa === 'entrevista' && estado.sintomas.trim()
        ? { ...estado, dictado: 'confirmado', autoDictado: false }
        : estado;
    case 'evaluar':
      return estado.etapa === 'entrevista' && entrevistaCompleta(estado)
        ? { ...cambiarEtapa(estado, 'evaluando'), errorEvaluacion: undefined }
        : estado;
    case 'resultado':
      return estado.etapa === 'evaluando'
        ? {
            ...(estado.transcurrido >= plazos.evaluando
              ? cambiarEtapa(estado, 'resultado')
              : estado),
            resultado: accion.resultado,
            idGuardado: accion.id,
            guardadoPendiente: accion.pendiente,
            edicion: accion.resultado.urgencia === 'NULA' ? estado.edicion : undefined,
          }
        : estado;
    case 'errorEvaluacion':
      return { ...cambiarEtapa(estado, 'entrevista'), errorEvaluacion: accion.mensaje };
    case 'guardado':
      return {
        ...estado,
        idGuardado: accion.id,
        guardadoPendiente: false,
        errorEvaluacion: undefined,
        edicion: undefined,
      };
    case 'falloGuardado':
      return { ...estado, errorEvaluacion: accion.mensaje };
    case 'derivar':
      return estado.etapa === 'resultado' && estado.resultado && !estado.guardadoPendiente
        ? cambiarEtapa(estado, 'derivacion')
        : estado;
  }
}

export function leerConsulta(): Consulta | null {
  try {
    const guardado = sessionStorage.getItem(claveConsulta);
    if (!guardado) return null;
    const consulta = JSON.parse(guardado) as Consulta;
    if (
      !consulta ||
      !['demo', 'real'].includes(consulta.modo) ||
      ![...etapas, 'espera', 'fin'].includes(consulta.etapa) ||
      typeof consulta.dni !== 'string' ||
      typeof consulta.sintomas !== 'string' ||
      !consulta.estables
    )
      return null;
    return consulta;
  } catch {
    return null;
  }
}

export function quitarCheckpoint() {
  try {
    sessionStorage.removeItem(claveConsulta);
  } catch {
    /* Sesión inaccesible. */
  }
}

export function guardarCheckpoint(consulta: Consulta) {
  try {
    if (consulta.etapa === 'espera' || consulta.etapa === 'fin') {
      sessionStorage.removeItem(claveConsulta);
      return;
    }
    const etapa =
      consulta.etapa === 'evaluando'
        ? consulta.resultado
          ? 'resultado'
          : 'entrevista'
        : consulta.etapa;
    sessionStorage.setItem(
      claveConsulta,
      JSON.stringify({
        ...consulta,
        etapa,
        transcurrido: 0,
        dictado:
          consulta.dictado === 'escuchando' && !consulta.autoDictado
            ? 'transcribiendo'
            : consulta.dictado,
      })
    );
  } catch {
    /* La consulta sigue en memoria si el navegador bloquea el almacenamiento. */
  }
}

export function contextoDeConsulta(consulta: Consulta): ContextoTriaje | undefined {
  const mediciones = capturaDeConsulta(consulta);
  if (!consulta.paciente || !consulta.resultado || !mediciones) return;
  const { nombreCompleto, edad, sexo } = consulta.paciente;
  const { urgencia, especialidad, recomendacion } = consulta.resultado;
  return {
    nombreCompleto,
    edad,
    sexo,
    sintomas: consulta.sintomas,
    urgencia,
    especialidad,
    recomendacion,
    mediciones,
  };
}

export function guardarIngresoUci(consulta: Consulta) {
  const triaje = contextoDeConsulta(consulta);
  if (!triaje) return;
  try {
    sessionStorage.setItem(claveIngresoUci, JSON.stringify({ clave: consulta.id, triaje }));
  } catch {
    /* El enlace conserva el contexto en el estado del navegador. */
  }
  return { clave: consulta.id, triaje };
}

export function leerIngresoUci(): { clave: string; triaje: ContextoTriaje } | null {
  try {
    const guardado = sessionStorage.getItem(claveIngresoUci);
    if (!guardado) return null;
    const datos = JSON.parse(guardado);
    return typeof datos?.clave === 'string' && datos?.triaje?.mediciones?.monitor?.timestamp
      ? datos
      : null;
  } catch {
    return null;
  }
}
