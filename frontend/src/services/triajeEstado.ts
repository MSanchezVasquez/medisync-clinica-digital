import type { CapturaMonitor, FuenteMedicion, MedicionesIngreso, Sensor } from './flujoTriajeUci';
export type { Sensor } from './flujoTriajeUci';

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
export type Urgencia = 'ALTA' | 'MEDIA' | 'BAJA' | 'NULA';
export type Evaluacion = {
  urgencia: Urgencia;
  especialidad: string;
  recomendacion: string;
  motivo?: string;
};
export type Paciente = {
  nombreCompleto: string;
  edad?: number;
  sexo?: string;
  peso?: number;
  altura?: number;
};
export type Registro = {
  id: string;
  nombreCompleto?: string | null;
  dni?: string | null;
  edad?: number | null;
  sexo?: string | null;
  peso?: number | null;
  altura?: number | null;
  sintomas: string;
  telefono?: string;
  mediciones?: MedicionesIngreso | null;
  simulado?: boolean;
};
export const nombresEtapas = {
  espera: 'Llegada',
  llegada: 'Llegada',
  identificacion: 'Identificación',
  antropometria: 'Antropometría',
  entrevista: 'Entrevista',
  evaluando: 'Evaluación',
  resultado: 'Resultado',
  derivacion: 'Derivación',
  fin: 'Derivación',
} satisfies Record<Etapa, string>;
export const plazos = {
  llegada: 4200,
  identificacion: 950,
  antropometria: 3950,
  entrevista: 7500,
  evaluando: 900,
  resultado: 750,
  derivacion: 4900,
} as const;
export const sensores = {
  temperatura: {
    colocacion: 900,
    medicion: 1500,
    unidad: '°C',
    etiqueta: 'Temperatura',
    min: 20,
    max: 50,
  },
  spo2: { colocacion: 1550, medicion: 2250, unidad: '%', etiqueta: 'SpO₂', min: 0, max: 100 },
  frecuenciaCardiaca: {
    colocacion: 1550,
    medicion: 2600,
    unidad: 'bpm',
    etiqueta: 'Pulso',
    min: 1,
    max: 300,
  },
} as const;
export const listaSensores = Object.keys(sensores) as Sensor[];
export type FaseSensor = 'sin_sensor' | 'colocando' | 'midiendo' | 'estable';
export type FaseDictado = 'inactivo' | 'escuchando' | 'transcribiendo' | 'confirmado';
export type Lectura = { valor: number; fecha: string; fuente: FuenteMedicion };
export type Consulta = {
  etapa: Etapa;
  dni: string;
  id: string;
  turno: string;
  paciente: Paciente;
  sintomas: string;
  dictado: FaseDictado;
  transcurrido: number;
  lecturas: Partial<Record<Sensor, Lectura>>;
  sesionSensor: string;
  medir: boolean;
  resultado?: Evaluacion;
  idGuardado?: string;
  errorDni?: string;
  errorEvaluacion?: string;
  telefono?: string;
};
export type Accion =
  | { tipo: 'iniciar'; id: string; turno: string }
  | { tipo: 'reiniciar' }
  | { tipo: 'dni'; dni: string }
  | { tipo: 'ficha'; ficha: Partial<Paciente> }
  | { tipo: 'errorDni'; mensaje: string }
  | { tipo: 'medir' }
  | { tipo: 'tick'; tiempo: number }
  | { tipo: 'siguiente'; id?: string }
  | { tipo: 'omitir' }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'dictado'; fase: FaseDictado }
  | { tipo: 'confirmar' }
  | { tipo: 'lecturas'; lecturas: Partial<Record<Sensor, Lectura>> }
  | { tipo: 'evaluar' }
  | { tipo: 'resultado'; resultado: Evaluacion }
  | { tipo: 'errorEvaluacion'; mensaje: string }
  | { tipo: 'derivar'; id?: string }
  | { tipo: 'retirado' };

const claveConsulta = 'medisync:triaje:v2';
export function consultaNueva(): Consulta {
  return {
    etapa: 'espera',
    dni: '',
    id: '',
    turno: '',
    paciente: { nombreCompleto: '' },
    sintomas: '',
    dictado: 'inactivo',
    transcurrido: 0,
    lecturas: {},
    sesionSensor: '',
    medir: false,
  };
}

export function desdeEdicion(registro: Registro, claveRuta = ''): Consulta {
  const monitor = registro.simulado ? undefined : registro.mediciones?.monitor;
  const lecturas: Consulta['lecturas'] = {};
  for (const sensor of listaSensores) {
    if (monitor && lecturaValida(sensor, monitor[sensor])) {
      lecturas[sensor] = {
        valor: monitor[sensor],
        fecha: monitor.estables?.[sensor] ?? monitor.timestamp,
        fuente: monitor.fuentes?.[sensor] ?? 'manual',
      };
    }
  }
  return {
    ...consultaNueva(),
    etapa: 'entrevista',
    dni: registro.dni ?? '',
    id: 'edicion-' + registro.id + '-' + claveRuta,
    idGuardado: registro.id,
    sesionSensor: 'edicion-' + claveRuta + '-' + registro.id,
    turno: 'Reevaluación',
    sintomas: registro.sintomas,
    dictado: 'transcribiendo',
    telefono: registro.telefono,
    lecturas,
    paciente: {
      nombreCompleto: registro.nombreCompleto ?? '',
      edad: registro.edad ?? undefined,
      sexo: registro.sexo ?? undefined,
      peso: registro.peso ?? registro.mediciones?.peso,
      altura: registro.altura ?? registro.mediciones?.altura,
    },
  };
}

export function fichaValida(consulta: Consulta) {
  const { edad, nombreCompleto } = consulta.paciente;
  return (
    /^\d{8}$/.test(consulta.dni) &&
    nombreCompleto.trim().length >= 2 &&
    edad != null &&
    Number.isInteger(edad) &&
    edad >= 0 &&
    edad <= 130
  );
}

export function dimensionesValidas({ peso, altura }: Paciente) {
  return (
    peso != null && peso >= 0.3 && peso <= 500 && altura != null && altura >= 20 && altura <= 280
  );
}

export function lecturaValida(sensor: Sensor, valor: unknown): valor is number {
  return (
    typeof valor === 'number' &&
    Number.isFinite(valor) &&
    valor >= sensores[sensor].min &&
    valor <= sensores[sensor].max
  );
}

export function faseSensor(consulta: Consulta, sensor: Sensor): FaseSensor {
  if (consulta.lecturas[sensor]) return 'estable';
  if (consulta.etapa !== 'entrevista') return 'sin_sensor';
  const { colocacion, medicion } = sensores[sensor];
  if (consulta.transcurrido >= medicion) return 'midiendo';
  return consulta.transcurrido >= colocacion ? 'colocando' : 'sin_sensor';
}

export function valorSensor(consulta: Consulta, sensor: Sensor) {
  return consulta.lecturas[sensor]?.valor;
}

export function entrevistaCompleta(consulta: Consulta) {
  return (
    fichaValida(consulta) &&
    dimensionesValidas(consulta.paciente) &&
    consulta.sintomas.trim() !== '' &&
    consulta.dictado === 'confirmado' &&
    listaSensores.every((sensor) => consulta.lecturas[sensor])
  );
}

export function capturaDeConsulta(consulta: Consulta): MedicionesIngreso | undefined {
  const { peso, altura } = consulta.paciente;
  const { frecuenciaCardiaca, temperatura, spo2 } = consulta.lecturas;
  if (peso === undefined || altura === undefined || !frecuenciaCardiaca || !temperatura || !spo2)
    return;
  const estables = {
    frecuenciaCardiaca: frecuenciaCardiaca.fecha,
    temperatura: temperatura.fecha,
    spo2: spo2.fecha,
  };
  const monitor: CapturaMonitor = {
    frecuenciaCardiaca: frecuenciaCardiaca.valor,
    temperatura: temperatura.valor,
    spo2: spo2.valor,
    timestamp: Object.values(estables).sort().at(-1)!,
    estables,
    fuentes: {
      frecuenciaCardiaca: frecuenciaCardiaca.fuente,
      temperatura: temperatura.fuente,
      spo2: spo2.fuente,
    },
  };
  return { peso, altura, monitor };
}

function cambiar(estado: Consulta, etapa: Etapa): Consulta {
  return { ...estado, etapa, transcurrido: 0 };
}
function avanzar(estado: Consulta, tiempo: number): Consulta {
  if (estado.etapa === 'llegada' && tiempo >= plazos.llegada)
    return cambiar(estado, 'identificacion');
  if (estado.etapa === 'derivacion' && tiempo >= plazos.derivacion) return cambiar(estado, 'fin');
  return { ...estado, transcurrido: tiempo };
}

export function reductorConsulta(estado: Consulta, accion: Accion): Consulta {
  switch (accion.tipo) {
    case 'iniciar':
      return estado.etapa === 'espera'
        ? { ...cambiar(estado, 'llegada'), id: accion.id, turno: accion.turno }
        : estado;
    case 'reiniciar':
      return consultaNueva();
    case 'dni':
      return estado.etapa === 'identificacion'
        ? {
            ...estado,
            dni: accion.dni.replace(/\D/g, '').slice(0, 8),
            paciente: { nombreCompleto: '' },
            errorDni: undefined,
          }
        : estado;
    case 'ficha':
      if (estado.etapa !== 'identificacion' && estado.etapa !== 'antropometria') return estado;
      return {
        ...estado,
        paciente: { ...estado.paciente, ...accion.ficha },
        ...(estado.etapa === 'antropometria' && { medir: false, transcurrido: 0 }),
      };
    case 'errorDni':
      return estado.etapa === 'identificacion' ? { ...estado, errorDni: accion.mensaje } : estado;
    case 'medir':
      return estado.etapa === 'antropometria' && dimensionesValidas(estado.paciente)
        ? { ...estado, medir: true, transcurrido: 0 }
        : estado;
    case 'tick':
      return avanzar(estado, accion.tiempo);
    case 'omitir':
      return estado.etapa in plazos && (estado.etapa !== 'antropometria' || estado.medir)
        ? avanzar(estado, plazos[estado.etapa as keyof typeof plazos])
        : estado;
    case 'siguiente':
      if (estado.etapa === 'llegada') return cambiar(estado, 'identificacion');
      if (estado.etapa === 'identificacion' && fichaValida(estado))
        return cambiar(estado, 'antropometria');
      if (
        estado.etapa === 'antropometria' &&
        estado.medir &&
        estado.transcurrido >= plazos.antropometria &&
        dimensionesValidas(estado.paciente)
      )
        return { ...cambiar(estado, 'entrevista'), sesionSensor: accion.id ?? estado.id };
      return estado;
    case 'texto':
      return estado.etapa === 'entrevista'
        ? {
            ...estado,
            sintomas: accion.texto,
            dictado: estado.dictado === 'escuchando' ? 'escuchando' : 'transcribiendo',
            errorEvaluacion: undefined,
          }
        : estado;
    case 'dictado':
      return estado.etapa === 'entrevista' ? { ...estado, dictado: accion.fase } : estado;
    case 'confirmar':
      return estado.etapa === 'entrevista' && estado.sintomas.trim()
        ? { ...estado, dictado: 'confirmado' }
        : estado;
    case 'lecturas': {
      if (estado.etapa !== 'entrevista') return estado;
      const lecturas = { ...estado.lecturas };
      for (const sensor of listaSensores) {
        const lectura = accion.lecturas[sensor];
        if (
          lectura &&
          lecturaValida(sensor, lectura.valor) &&
          Number.isFinite(Date.parse(lectura.fecha)) &&
          (lectura.fuente === 'manual' || !lecturas[sensor])
        )
          lecturas[sensor] = lectura;
      }
      return { ...estado, lecturas };
    }
    case 'evaluar':
      if (
        !entrevistaCompleta(estado) ||
        (estado.etapa !== 'entrevista' && estado.etapa !== 'evaluando')
      )
        return estado;
      return { ...cambiar(estado, 'evaluando'), errorEvaluacion: undefined };
    case 'resultado':
      return estado.etapa === 'evaluando'
        ? { ...cambiar(estado, 'resultado'), resultado: accion.resultado }
        : estado;
    case 'errorEvaluacion':
      return { ...estado, errorEvaluacion: accion.mensaje };
    case 'derivar':
      return estado.etapa === 'resultado' && estado.resultado
        ? {
            ...cambiar(estado, 'derivacion'),
            idGuardado: accion.id ?? estado.idGuardado,
            errorEvaluacion: undefined,
          }
        : estado;
    case 'retirado':
      return { ...estado, idGuardado: undefined, errorEvaluacion: undefined };
  }
}

export function leerConsulta(): Consulta | null {
  try {
    const guardado = sessionStorage.getItem(claveConsulta);
    if (!guardado) return null;
    const consulta = JSON.parse(guardado) as Consulta;
    return consulta &&
      [...etapas, 'espera', 'fin'].includes(consulta.etapa) &&
      consulta.paciente &&
      consulta.lecturas
      ? consulta
      : null;
  } catch {
    return null;
  }
}

export function quitarCheckpoint() {
  try {
    sessionStorage.removeItem(claveConsulta);
  } catch {
    /* Almacenamiento inaccesible. */
  }
}

export function guardarCheckpoint(consulta: Consulta) {
  try {
    if (consulta.etapa === 'espera') return quitarCheckpoint();
    const transcurrido =
      consulta.etapa === 'antropometria' && consulta.transcurrido >= plazos.antropometria
        ? plazos.antropometria
        : 0;
    sessionStorage.setItem(
      claveConsulta,
      JSON.stringify({
        ...consulta,
        transcurrido,
        dictado: consulta.dictado === 'escuchando' ? 'transcribiendo' : consulta.dictado,
        errorEvaluacion:
          consulta.etapa === 'evaluando'
            ? (consulta.errorEvaluacion ?? 'La evaluación se interrumpió. Puedes reintentar.')
            : consulta.errorEvaluacion,
      })
    );
  } catch {
    /* La consulta sigue en memoria. */
  }
}
