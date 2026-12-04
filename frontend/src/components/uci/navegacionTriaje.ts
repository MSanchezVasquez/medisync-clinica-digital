import type { Consulta, Urgencia } from '../../services/triajeEstado';

export type Punto = [number, number, number];
type Gesto =
  'idle_respirando' | 'caminar' | 'sentarse' | 'sentado' | 'levantarse' | 'empujar_camilla';
type Caja = { nombre: string; centro: Punto; tamaño: Punto };
type Actor = {
  nombre: string;
  posicion: Punto;
  giro: number;
  gesto: Gesto;
  ritmo: number;
  apoyos?: string[];
};
type Camilla = { posicion: Punto; giro: number; ritmo: number; paciente: boolean };

export const anclas = {
  entrada: [-7.15, 0, 3.65],
  admision: [-3.42, 0, 0.54],
  enfermeria: [-3.42, 0, -1.58],
  balanza: [-0.57, 0.147, 0.54],
  tallimetro: [-0.1, 1.72, 0.26],
  pieSilla: [1.54, 0, 1.08],
  asiento: [1.54, -0.26, 0.5],
  respaldo: [1.54, 0.97, 0.01],
  enfermera: [2.81, 0, 0.63],
  colchon: [0, 0.59, 0.84],
  emergencia: [6.47, 0, -3.72],
  observacion: [4.43, 0, -3.71],
  consulta: [-5.53, -0.333, -2.88],
  salida: [-7.15, 0, 3.55],
} satisfies Record<string, Punto>;
export const destinos: Record<Urgencia, Punto> = {
  ALTA: anclas.emergencia,
  MEDIA: anclas.observacion,
  BAJA: anclas.consulta,
  NULA: anclas.salida,
};
export const sillasEspera = [-7.09, -6.31, -5.53, -4.75];
export const obstaculos: Caja[] = [
  { nombre: 'muro oeste', centro: [-8.4, 1.7, 0.4], tamaño: [0.13, 3.4, 11.1] },
  { nombre: 'muro este', centro: [8.4, 1.7, 0.4], tamaño: [0.13, 3.4, 11.1] },
  { nombre: 'muro de fondo', centro: [0, 1.75, -5.1], tamaño: [17, 3.5, 0.18] },
  { nombre: 'mostrador', centro: [-3.42, 0.375, -0.76], tamaño: [2.45, 0.75, 0.99] },
  { nombre: 'balanza', centro: [-0.56, 0.073, 0.55], tamaño: [0.84, 0.146, 0.84] },
  { nombre: 'tallímetro', centro: [-0.1, 1.185, 0.26], tamaño: [0.054, 2.37, 0.065] },
  { nombre: 'asiento de triaje', centro: [1.54, 0.415, 0.36], tamaño: [0.74, 0.11, 0.75] },
  { nombre: 'respaldo de triaje', centro: anclas.respaldo, tamaño: [0.74, 0.88, 0.15] },
  { nombre: 'carro de equipos', centro: [2.62, 0.414, -0.6], tamaño: [0.88, 0.828, 0.69] },
  { nombre: 'mesa de evaluación', centro: [3.42, 0.46, -1.12], tamaño: [0.65, 0.92, 0.48] },
  { nombre: 'jamba oeste de entrada', centro: [-7.94, 1.05, 2.7], tamaño: [0.14, 2.1, 0.18] },
  { nombre: 'jamba este de entrada', centro: [-6.36, 1.05, 2.7], tamaño: [0.14, 2.1, 0.18] },
  { nombre: 'jamba oeste de emergencia', centro: [5.38, 1.05, -4.73], tamaño: [0.14, 2.1, 0.18] },
  { nombre: 'jamba este de emergencia', centro: [7.55, 1.05, -4.73], tamaño: [0.14, 2.1, 0.18] },
  ...sillasEspera.flatMap((x, n): Caja[] => [
    { nombre: 'asiento ' + n, centro: [x, 0.22, -2.92], tamaño: [0.67, 0.445, 0.68] },
    { nombre: 'respaldo ' + n, centro: [x, 0.76, -3.25], tamaño: [0.67, 0.65, 0.09] },
  ]),
];

const rutas = {
  llegada: [anclas.entrada, [-7.15, 0, 2.12], [-6.38, 0, 1.34], [-4.27, 0, 1.34], anclas.admision],
  peso: [anclas.admision, [-1.5, 0, 1.29], [-0.57, 0.17, 1.33], anclas.balanza],
  silla: [anclas.balanza, [-0.57, 0.16, 1.29], [-0.57, 0, 1.67], [1.54, 0, 1.61], anclas.pieSilla],
  enfermera: [anclas.enfermera, [3.22, 0, 1.26], [5.32, 0, 1.55], [5.31, 0, -3.32]],
  abordaje: [anclas.pieSilla, [2.0, 0, 1.28], [2.72, 0, 1.28]],
  MEDIA: [anclas.pieSilla, [1.54, 0, 1.93], [4.43, 0, 1.93], anclas.observacion],
  BAJA: [anclas.pieSilla, [1.54, 0, 1.9], [-5.53, 0, 1.9], [-5.53, 0, -2.23]],
  NULA: [anclas.pieSilla, [1.54, 0, 2.08], [-6.25, 0, 2.08], [-7.15, 0, 2.08], anclas.salida],
} satisfies Record<string, Punto[]>;
const salidaCamilla: Punto[] = [
  [2.7, 0, 2.05],
  [5.45, 0, 2.05],
];
for (let i = 1; i <= 12; i++) {
  const angulo = ((i / 12) * Math.PI) / 2;
  salidaCamilla.push([5.45 + Math.sin(angulo) * 1.02, 0, 1.03 + Math.cos(angulo) * 1.02]);
}
salidaCamilla.push(anclas.emergencia);

export const recorridos = { ...rutas, ALTA: salidaCamilla };
const limitar = (x: number) => Math.max(0, Math.min(1, x));
const suave = (x: number) => limitar(x) ** 2 * (3 - 2 * limitar(x));
export const alturaPersonaje = 1.802;
export const ajustePies = 0.045;
export function escalaPersonaje(altura = 170) {
  return Math.max(0.86, Math.min(1.1, altura / (alturaPersonaje * 100)));
}
export function placaTallimetro(t: number, altura?: number): Caja {
  const base = anclas.balanza[1] + alturaPersonaje * escalaPersonaje(altura);
  const final = base + 0.019;
  const inicio = Math.max(2.27, final + 0.2);
  return {
    nombre: 'placa del tallímetro',
    centro: [-0.38, inicio + (final - inicio) * suave((t - 2.4) / 1.5), 0.54],
    tamaño: [0.74, 0.032, 0.24],
  };
}
const distancia = (a: Punto, b: Punto) => Math.hypot(b[0] - a[0], b[2] - a[2]);
function interpolar(a: Punto, b: Punto, t: number): Punto {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function seguir(puntos: Punto[], progreso: number, segundos: number) {
  const distancias = puntos.slice(1).map((b, i) => distancia(puntos[i], b));
  const total = distancias.reduce((a, b) => a + b, 0);
  const recorrido = limitar(progreso) * total;
  const extremo = Math.max(0, puntos.length - 2);
  let anterior = 0;
  for (let i = 0; i <= extremo; i++) {
    const tramo = distancias[i];
    if (recorrido <= anterior + tramo || i === extremo) {
      const [a, b] = [puntos[i], puntos[i + 1]];
      return {
        posicion: interpolar(a, b, limitar((recorrido - anterior) / tramo)),
        giro: Math.atan2(b[0] - a[0], b[2] - a[2]),
        ritmo: total / segundos / 1.35,
      };
    }
    anterior += tramo;
  }
  return { posicion: puntos[0], giro: 0, ritmo: 1 };
}

function actor(
  nombre: string,
  posicion: Punto,
  giro: number,
  gesto: Gesto = 'idle_respirando',
  ritmo = 1,
  apoyos?: string[]
): Actor {
  return { nombre, posicion, giro, gesto, ritmo, apoyos };
}
function caminando(nombre: string, ruta: Punto[], t: number, duracion: number) {
  const movimiento = seguir(ruta, t / duracion, duracion);
  return actor(
    nombre,
    movimiento.posicion,
    movimiento.giro,
    t >= duracion ? 'idle_respirando' : 'caminar',
    movimiento.ritmo
  );
}
const sentado = () => actor('paciente', anclas.asiento, 0.42, 'sentado', 1, ['asiento de triaje']);
export function enCamilla(posicion: Punto, giro: number, z: number, y = 0, x = 0): Punto {
  return [
    posicion[0] + Math.sin(giro) * z + Math.cos(giro) * x,
    y,
    posicion[2] + Math.cos(giro) * z - Math.sin(giro) * x,
  ];
}

export function escenaEn(
  consulta: Pick<Consulta, 'etapa' | 'transcurrido' | 'medir' | 'resultado' | 'escenaRestaurada'>,
  reducido = false
) {
  const { etapa, medir, resultado } = consulta;
  const real = consulta.transcurrido / 1000;
  const restaurada = consulta.escenaRestaurada?.actores.paciente;
  const t =
    reducido || etapa === 'fin'
      ? 99
      : etapa === 'entrevista' && restaurada === 'silla'
        ? Math.max(real, 2.8)
        : real;
  const personas = sillasEspera.flatMap((x, i) =>
    i === 2
      ? []
      : [actor('espera ' + i, [x, -0.333, -2.88], 0, 'sentado', 0.9 + i * 0.08, ['asiento ' + i])]
  );
  let enfermera = ['espera', 'llegada', 'identificacion'].includes(etapa)
    ? actor('enfermera', anclas.enfermeria, 0)
    : actor('enfermera', anclas.enfermera, -1.28);
  let paciente: Actor | undefined;
  let camilla: Camilla | undefined;
  let camillero: Actor | undefined;
  if (etapa === 'llegada')
    paciente = caminando('paciente', rutas.llegada, Math.max(0, t - 0.3), 3.87);
  if (etapa === 'identificacion') paciente = actor('paciente', anclas.admision, Math.PI);
  if (etapa === 'antropometria')
    paciente = medir
      ? caminando('paciente', rutas.peso, t, 2.4)
      : actor('paciente', anclas.admision, 1.3);
  if (etapa === 'entrevista') {
    if (t < 1.9) paciente = caminando('paciente', rutas.silla, t, 1.9);
    else if (t < 2.8)
      paciente = actor(
        'paciente',
        interpolar(anclas.pieSilla, anclas.asiento, suave((t - 1.9) / 0.9)),
        0.42,
        'sentarse',
        1.5,
        ['asiento de triaje']
      );
    else paciente = sentado();
  }
  if (etapa === 'evaluando' || etapa === 'resultado') paciente = sentado();
  if ((etapa === 'derivacion' || etapa === 'fin') && resultado) {
    const { urgencia } = resultado;
    if (urgencia === 'ALTA') {
      const movimiento = seguir(salidaCamilla, (t - 1.85) / 3.05, 3.05);
      camilla = { ...movimiento, paciente: t >= 1.7 };
      camillero = actor(
        'camillero',
        enCamilla(movimiento.posicion, movimiento.giro, -1.43),
        movimiento.giro,
        t >= 1.85 && t < 4.9 ? 'empujar_camilla' : 'idle_respirando',
        movimiento.ritmo
      );
      if (t < 0.6)
        paciente = actor(
          'paciente',
          interpolar(anclas.asiento, anclas.pieSilla, suave(t / 0.6)),
          0.42,
          'levantarse',
          1.7,
          ['asiento de triaje']
        );
      else if (t < 1.7) paciente = caminando('paciente', rutas.abordaje, t - 0.6, 1.1);
    } else {
      if (t < 0.7)
        paciente = actor(
          'paciente',
          interpolar(anclas.asiento, anclas.pieSilla, suave(t / 0.7)),
          0.42,
          'levantarse',
          1.5,
          ['asiento de triaje']
        );
      else if (urgencia === 'BAJA' && t >= 4.05)
        paciente = actor(
          'paciente',
          interpolar(rutas.BAJA.at(-1)!, anclas.consulta, suave((t - 4.05) / 0.85)),
          0,
          t < 4.9 ? 'sentarse' : 'sentado',
          1.6,
          ['asiento 2']
        );
      else
        paciente = caminando(
          'paciente',
          rutas[urgencia],
          t - 0.7,
          urgencia === 'BAJA' ? 3.35 : 4.2
        );
      if (urgencia === 'MEDIA') enfermera = caminando('enfermera', rutas.enfermera, t, 4.9);
    }
  }
  const bajar = (p: Punto) => suave((1.28 - Math.abs(p[2] - 2.7)) / 0.57);
  const entrada =
    etapa === 'llegada' && t < 0.9
      ? 1
      : paciente && Math.abs(paciente.posicion[0] + 7.15) < 1.15
        ? bajar(paciente.posicion)
        : 0;
  const emergencia = camilla ? suave((camilla.posicion[0] - 5.1) / 0.85) : 0;
  return { paciente, enfermera, personas, camilla, camillero, entrada, emergencia };
}

export function puertas(entrada: number, emergencia: number): Caja[] {
  return [
    {
      nombre: 'puerta de entrada',
      centro: [-7.15 - entrada * 1.51, 1.05, 2.7],
      tamaño: [1.4, 2.1, 0.09],
    },
    {
      nombre: 'hoja izquierda de emergencia',
      centro: [5.97 - emergencia * 1.03, 1.05, -4.73],
      tamaño: [1.02, 2.1, 0.09],
    },
    {
      nombre: 'hoja derecha de emergencia',
      centro: [6.97 + emergencia * 1.03, 1.05, -4.73],
      tamaño: [1.02, 2.1, 0.09],
    },
  ];
}

export function penetracion(posicion: Punto, caja: Caja, radio = 0.25, altura = 1.7) {
  const [x, y, z] = posicion;
  const [bx, by, bz] = caja.centro;
  const [hx, hy, hz] = caja.tamaño.map((n) => n / 2);
  const dx = Math.max(0, Math.abs(x - bx) - hx);
  const dy = Math.max(0, by - hy - (y + altura - radio), y + radio - (by + hy));
  const dz = Math.max(0, Math.abs(z - bz) - hz);
  return radio - Math.hypot(dx, dy, dz);
}

export function limitarCamara(
  anterior: Punto,
  intento: Punto,
  entrada: number,
  emergencia: number
): Punto {
  const limitarEje = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  const p: Punto = [
    limitarEje(intento[0], -8.04, 8.04),
    limitarEje(intento[1], 0.58, 4.65),
    limitarEje(intento[2], -4.6, 6.05),
  ];
  const hayColision = (lugar: Punto) =>
    [...obstaculos, ...puertas(entrada, emergencia)].some(
      (caja) => penetracion([lugar[0], lugar[1] - 0.14, lugar[2]], caja, 0.14, 0.28) > 0
    );
  if (!hayColision(p)) return p;
  const lateral: Punto = [p[0], p[1], anterior[2]];
  return hayColision(lateral) ? anterior : lateral;
}
