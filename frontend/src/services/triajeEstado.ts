import type {
  CapturaAutomatica,
  CapturaMonitor,
  FuenteMedicion,
  MedicionesIngreso,
  Sensor,
} from './flujoTriajeUci';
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
export type PaginaTriaje = (typeof etapas)[number];
export function paginaDe(etapa: Etapa): PaginaTriaje {
  return etapa === 'espera' ? 'llegada' : etapa === 'fin' ? 'derivacion' : etapa;
}
export type Urgencia = 'ALTA' | 'MEDIA' | 'BAJA' | 'NULA';
export type Evaluacion = {
  modelo?: string;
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
  entrevista: 9400,
  evaluando: 900,
  resultado: 750,
  derivacion: 4900,
} as const;
export const sensores = {
  temperatura: {
    colocacion: 650,
    medicion: 1000,
    estable: 4000,
    unidad: '°C',
    etiqueta: 'Temperatura',
    min: 20,
    max: 50,
  },
  spo2: {
    colocacion: 900,
    medicion: 1300,
    estable: 9000,
    unidad: '%',
    etiqueta: 'SpO₂',
    min: 0,
    max: 100,
  },
  frecuenciaCardiaca: {
    colocacion: 900,
    medicion: 1400,
    estable: 9400,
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
  capturaId?: string;
  captura?: CapturaAutomatica;
  errorCaptura?: string;
  medir: boolean;
  revision: number;
  snapshots: Partial<Record<PaginaTriaje, SnapshotTriaje>>;
  escenaRestaurada?: SnapshotTriaje['escena'];
  resultado?: Evaluacion;
  idGuardado?: string;
  propuestaUci?: boolean;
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
  | { tipo: 'prepararCaptura'; id: string }
  | { tipo: 'captura'; captura: CapturaAutomatica }
  | { tipo: 'errorCaptura'; mensaje: string }
  | { tipo: 'tick'; tiempo: number }
  | { tipo: 'siguiente'; id?: string }
  | { tipo: 'omitir' }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'dictado'; fase: FaseDictado }
  | { tipo: 'confirmar' }
  | { tipo: 'evaluar' }
  | { tipo: 'resultado'; resultado: Evaluacion }
  | { tipo: 'errorEvaluacion'; mensaje: string }
  | { tipo: 'derivar'; id?: string }
  | { tipo: 'guardado'; id: string; propuesta?: boolean }
  | { tipo: 'retirado' };

type DatosEtapa = Pick<
  Consulta,
  | 'dni'
  | 'paciente'
  | 'sintomas'
  | 'dictado'
  | 'lecturas'
  | 'resultado'
  | 'medir'
  | 'captura'
  | 'capturaId'
>;
export type SnapshotTriaje = {
  etapa: PaginaTriaje;
  datos: DatosEtapa;
  escena: {
    preset: Etapa;
    actores: { paciente: string; enfermera: string; espera: 'sentados' };
    utileria: { sensores: boolean; pulsera: boolean; camilla: boolean; ticket: boolean };
    monitor: Consulta['lecturas'];
  };
};

type Retroceso = { tipo: 'restaurar'; pagina: PaginaTriaje; repetir?: boolean; sesion?: string };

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
    medir: false,
    revision: 0,
    snapshots: {},
  };
}

export function desdeEdicion(registro: Registro, claveRuta = ''): Consulta {
  const consulta: Consulta = {
    ...consultaNueva(),
    etapa: 'entrevista',
    dni: registro.dni ?? '',
    id: 'edicion-' + registro.id + '-' + claveRuta,
    idGuardado: registro.id,
    turno: 'Reevaluación',
    sintomas: registro.sintomas,
    dictado: 'transcribiendo',
    telefono: registro.telefono,
    paciente: {
      nombreCompleto: registro.nombreCompleto ?? '',
      edad: registro.edad ?? undefined,
      sexo: registro.sexo ?? undefined,
      peso: registro.peso ?? registro.mediciones?.peso,
      altura: registro.altura ?? registro.mediciones?.altura,
    },
  };
  return fichaValida(consulta) ? consulta : { ...consulta, etapa: 'identificacion' };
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
  return {
    peso,
    altura,
    monitor,
    ...(consulta.captura && {
      capturaId: consulta.captura.capturaId,
      origen: 'AUTOMATICA' as const,
    }),
  };
}

function cambiar(estado: Consulta, etapa: Etapa): Consulta {
  return { ...estado, etapa, transcurrido: 0 };
}
function avanzar(estado: Consulta, tiempo: number): Consulta {
  if (estado.etapa === 'llegada' && tiempo >= plazos.llegada)
    return cambiar(estado, 'identificacion');
  if (estado.etapa === 'derivacion' && tiempo >= plazos.derivacion) return cambiar(estado, 'fin');
  if (estado.etapa === 'entrevista' && estado.captura) {
    const { pulso, temperatura, spo2, tomadaEn } = estado.captura;
    const valores = { frecuenciaCardiaca: pulso, temperatura, spo2 };
    let lecturas = estado.lecturas;
    for (const sensor of listaSensores) {
      if (tiempo >= sensores[sensor].estable && !lecturas[sensor])
        lecturas = {
          ...lecturas,
          [sensor]: { valor: valores[sensor], fecha: tomadaEn, fuente: 'automatica' },
        };
    }
    return { ...estado, transcurrido: tiempo, lecturas };
  }
  return { ...estado, transcurrido: tiempo };
}

export function snapshotDe(estado: Consulta): SnapshotTriaje {
  const { etapa, dni, paciente, sintomas, dictado, lecturas, resultado, medir } = estado;
  const pagina = paginaDe(etapa);
  const posicionPaciente: Record<Etapa, string> = {
    espera: 'fuera',
    llegada: 'entrada',
    identificacion: 'admisión',
    antropometria: 'balanza',
    entrevista: 'silla',
    evaluando: 'silla',
    resultado: 'silla',
    derivacion: 'salida de la estación',
    fin: resultado?.urgencia ?? 'salida',
  };
  const sensoresColocados =
    pagina === 'entrevista' || pagina === 'evaluando' || pagina === 'resultado';
  return {
    etapa: pagina,
    datos: {
      dni,
      paciente,
      sintomas,
      dictado,
      lecturas,
      resultado,
      medir,
      captura: estado.captura,
      capturaId: estado.capturaId,
    },
    escena: {
      preset: etapa,
      actores: {
        paciente: posicionPaciente[etapa],
        enfermera: ['espera', 'llegada', 'identificacion'].includes(etapa)
          ? 'admisión'
          : 'estación',
        espera: 'sentados',
      },
      utileria: {
        sensores: sensoresColocados,
        pulsera: Boolean(resultado),
        camilla: pagina === 'derivacion' && resultado?.urgencia === 'ALTA',
        ticket: etapa !== 'espera',
      },
      monitor: sensoresColocados || pagina === 'derivacion' ? lecturas : {},
    },
  };
}

export function retrocesoDescarta(estado: Consulta, pagina: PaginaTriaje, repetir = false) {
  const indice = etapas.indexOf(pagina) - Number(repetir);
  return Boolean(
    (indice < etapas.indexOf('resultado') && estado.resultado) ||
    (indice < etapas.indexOf('entrevista') &&
      listaSensores.some((sensor) => estado.lecturas[sensor]))
  );
}

function aplicarEstadoDeEscena(estado: Consulta, snapshot: SnapshotTriaje): Consulta {
  return { ...estado, revision: estado.revision + 1, escenaRestaurada: snapshot.escena };
}

function restaurar(estado: Consulta, accion: Retroceso): Consulta {
  const { pagina, repetir } = accion;
  const indice = etapas.indexOf(pagina);
  const actual = etapas.indexOf(paginaDe(estado.etapa));
  if (indice > actual || (indice === actual && !repetir)) return estado;
  const datos = repetir ? estado : (estado.snapshots[pagina]?.datos ?? estado);
  const conservarHasta = indice - Number(repetir);
  const identificacion = conservarHasta >= 1;
  const dimensiones = conservarHasta >= 2;
  const entrevista = conservarHasta >= 3;
  const recapturar = pagina === 'antropometria' || pagina === 'entrevista';
  const evaluacion = conservarHasta >= 4 && pagina === 'resultado' && !repetir;
  const paginaDestino =
    pagina === 'llegada' ? 'espera' : pagina === 'resultado' && repetir ? 'evaluando' : pagina;
  const resultado =
    evaluacion || (pagina === 'derivacion' && repetir)
      ? (datos.resultado ?? estado.resultado)
      : undefined;
  const restaurado: Consulta = {
    ...estado,
    etapa: pagina === 'derivacion' && repetir ? 'resultado' : paginaDestino,
    dni: identificacion ? datos.dni : '',
    paciente: identificacion
      ? {
          nombreCompleto: datos.paciente.nombreCompleto,
          edad: datos.paciente.edad,
          sexo: datos.paciente.sexo,
          peso: dimensiones ? datos.paciente.peso : undefined,
          altura: dimensiones ? datos.paciente.altura : undefined,
        }
      : { nombreCompleto: '' },
    medir: dimensiones && pagina !== 'antropometria',
    sintomas: entrevista ? datos.sintomas : '',
    dictado: entrevista ? (pagina === 'entrevista' ? 'transcribiendo' : datos.dictado) : 'inactivo',
    lecturas: entrevista && !recapturar ? datos.lecturas : {},
    captura: dimensiones && !recapturar ? datos.captura : undefined,
    capturaId: dimensiones && !recapturar ? datos.capturaId : undefined,
    errorCaptura: undefined,
    propuestaUci: undefined,
    resultado,
    turno: pagina === 'llegada' ? '' : estado.turno,
    transcurrido: 0,
    errorDni: undefined,
    errorEvaluacion:
      paginaDestino === 'evaluando' ? 'Puedes solicitar la evaluación de nuevo.' : undefined,
    snapshots: Object.fromEntries(
      Object.entries(estado.snapshots).filter(
        ([paso]) => etapas.indexOf(paso as PaginaTriaje) < indice
      )
    ),
  };
  const snapshot = snapshotDe(restaurado);
  return aplicarEstadoDeEscena(
    {
      ...restaurado,
      snapshots: { ...restaurado.snapshots, [snapshot.etapa]: snapshot },
    },
    snapshot
  );
}

export function reductorConsulta(estado: Consulta, accion: Accion | Retroceso): Consulta {
  if (accion.tipo === 'restaurar') return restaurar(estado, accion);
  const siguiente = reducir(estado, accion);
  if (accion.tipo === 'reiniciar') return aplicarEstadoDeEscena(siguiente, snapshotDe(siguiente));
  if (estado.etapa === siguiente.etapa) return siguiente;
  const previa = snapshotDe(estado);
  const nueva = snapshotDe(siguiente);
  return {
    ...siguiente,
    escenaRestaurada: undefined,
    snapshots: { ...siguiente.snapshots, [previa.etapa]: previa, [nueva.etapa]: nueva },
  };
}

function reducir(estado: Consulta, accion: Accion): Consulta {
  switch (accion.tipo) {
    case 'iniciar':
      return estado.etapa === 'espera'
        ? { ...cambiar(estado, 'llegada'), id: accion.id, turno: accion.turno }
        : estado;
    case 'reiniciar':
      return { ...consultaNueva(), revision: estado.revision };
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
    case 'prepararCaptura':
      return estado.etapa === 'antropometria' || estado.etapa === 'entrevista'
        ? { ...estado, capturaId: accion.id, errorCaptura: undefined }
        : estado;
    case 'errorCaptura':
      return { ...estado, errorCaptura: accion.mensaje };
    case 'captura':
      return (estado.etapa === 'antropometria' || estado.etapa === 'entrevista') &&
        estado.capturaId === accion.captura.capturaId
        ? {
            ...estado,
            captura: accion.captura,
            medir: true,
            transcurrido: 0,
            lecturas: {},
            errorCaptura: undefined,
            paciente: {
              ...estado.paciente,
              peso: accion.captura.peso,
              altura: accion.captura.talla,
            },
          }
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
        return {
          ...cambiar(estado, 'antropometria'),
          capturaId: accion.id,
          captura: undefined,
          errorCaptura: undefined,
        };
      if (
        estado.etapa === 'antropometria' &&
        estado.medir &&
        estado.transcurrido >= plazos.antropometria &&
        dimensionesValidas(estado.paciente)
      )
        return cambiar(estado, 'entrevista');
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
    case 'evaluar':
      if (
        !entrevistaCompleta(estado) ||
        (estado.etapa !== 'entrevista' && estado.etapa !== 'evaluando')
      )
        return estado;
      return {
        ...cambiar(estado, 'evaluando'),
        errorEvaluacion: undefined,
        propuestaUci: undefined,
      };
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
    case 'guardado':
      return {
        ...estado,
        idGuardado: accion.id,
        propuestaUci: accion.propuesta,
        errorEvaluacion: undefined,
      };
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
      ? {
          ...consulta,
          revision: consulta.revision ?? 0,
          snapshots: consulta.snapshots ?? {},
          ...(!consulta.captura &&
            ['antropometria', 'entrevista'].includes(consulta.etapa) && {
              medir: false,
              lecturas: {},
            }),
        }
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
    if (consulta.etapa === 'espera' && !consulta.id) return quitarCheckpoint();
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
