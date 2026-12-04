export type PuntoUci = [number, number, number];
export type RectanguloUci = { nombre: string; x: number; z: number; ancho: number; fondo: number };

export const centroCama = (n: number) => (n - 2.5) * 4.5;
export const centroZ = -2.06;
export const posicionPuesto: PuntoUci = [0, 0, 3.1];
export const rutaRondaUci: PuntoUci[] = [
  [7.63, 0, 2.15],
  [8.46, 0, 2.15],
  [8.46, 0, 3.14],
  [7.63, 0, 3.14],
  [7.63, 0, 2.15],
];
export const puertaUci: PuntoUci = [-10.76, 0, 3.48];
export const lateralCama = (n: number) => centroCama(n) - 1.72;

export const obstaculosUci: RectanguloUci[] = [
  { nombre: 'puesto', x: 0.28, z: 4.75, ancho: 3.1, fondo: 0.72 },
  { nombre: 'armario', x: 8.22, z: 4.15, ancho: 1.35, fondo: 0.85 },
  ...Array.from({ length: 4 }, (_, i) => {
    const x = centroCama(i + 1);
    return [
      { nombre: 'cama ' + (i + 1), x, z: centroZ, ancho: 1.53, fondo: 3.01 },
      { nombre: 'instrumental ' + (i + 1), x: x + 1.1, z: -3.8, ancho: 0.92, fondo: 1.39 },
      { nombre: 'suero ' + (i + 1), x: x + 1.91, z: -3.53, ancho: 0.32, fondo: 0.32 },
      { nombre: 'cortina ' + (i + 1), x: x + 2.2, z: -4.34, ancho: 0.19, fondo: 1.63 },
    ];
  }).flat(),
];

export function rutaEnfermeria(cama: number): PuntoUci[] {
  const x = lateralCama(cama);
  return [
    posicionPuesto,
    [0, 0, 1.22],
    [x, 0, 1.22],
    [x, 0, -2.44],
    [centroCama(cama) - 1.12, 0, -2.44],
  ];
}

export function rutaCamilla(cama: number): PuntoUci[] {
  const x = lateralCama(cama);
  return [puertaUci, [-8.65, 0, 3.48], [-8.65, 0, 1.65], [x, 0, 1.65], [x, 0, centroZ]];
}

export function recorrerUci(ruta: PuntoUci[], avance: number) {
  const longitudes = ruta.slice(1).map((b, i) => Math.hypot(b[0] - ruta[i][0], b[2] - ruta[i][2]));
  const distancia = longitudes.reduce((suma, n) => suma + n, 0);
  let pendiente = Math.max(0, Math.min(1, avance)) * distancia;
  let indice = 0;
  while (indice < longitudes.length - 1 && pendiente > longitudes[indice]) {
    pendiente -= longitudes[indice++];
  }
  const a = ruta[indice];
  const b = ruta[indice + 1];
  const fraccion = longitudes[indice] ? pendiente / longitudes[indice] : 0;
  const posicion: PuntoUci = [a[0] + (b[0] - a[0]) * fraccion, 0, a[2] + (b[2] - a[2]) * fraccion];
  return { posicion, giro: Math.atan2(b[0] - a[0], b[2] - a[2]), distancia };
}

export function libreEnUci([x, , z]: PuntoUci, ancho: number, fondo: number) {
  return (
    (x - ancho / 2 > -9.7 ||
      (x - ancho / 2 > -11.88 && z - fondo / 2 >= 2.13 && z + fondo / 2 <= 4.83)) &&
    x + ancho / 2 < 9.7 &&
    z - fondo / 2 > -5.2 &&
    z + fondo / 2 < 5.65 &&
    obstaculosUci.every(
      (r) => Math.abs(r.x - x) > (r.ancho + ancho) / 2 || Math.abs(r.z - z) > (r.fondo + fondo) / 2
    )
  );
}

export const tiemposTraslado = {
  puerta: 760,
  llegada: 6100,
  asistencia: 7500,
  colchón: 9500,
  conexion: 11300,
  fin: 17500,
};
export const suavizar = (fraccion: number) => {
  const n = Math.max(0, Math.min(1, fraccion));
  return n * n * (3 - 2 * n);
};
