export type FaseUci =
  | 'LISTO'
  | 'SOLICITADA'
  | 'ENFERMERA_EN_CAMINO'
  | 'COLOCANDO_SENSORES'
  | 'MIDIENDO'
  | 'RESULTADO'
  | 'REGRESANDO';

export const esperaManual = 15_000;
export const tiemposUci = {
  salida: 500,
  llegada: 4500,
  colocacion: 5300,
  temperatura: 8300,
  oxigenoPulso: 13_300,
  resultado: 3600,
  regreso: 3800,
};
export const faseTexto: Record<FaseUci, string> = {
  LISTO: 'Listo para medir',
  SOLICITADA: 'Medición solicitada',
  ENFERMERA_EN_CAMINO: 'Enfermería en camino',
  COLOCANDO_SENSORES: 'Colocando los sensores',
  MIDIENDO: 'Midiendo…',
  RESULTADO: 'Resultado registrado',
  REGRESANDO: 'Enfermería regresa al puesto',
};

export function faseEn(elapsed: number, resultadoEn?: number, canceladaEn?: number): FaseUci {
  if (canceladaEn !== undefined)
    return elapsed < canceladaEn + tiemposUci.regreso ? 'REGRESANDO' : 'LISTO';
  if (elapsed < tiemposUci.salida) return 'SOLICITADA';
  if (elapsed < tiemposUci.llegada) return 'ENFERMERA_EN_CAMINO';
  if (elapsed < tiemposUci.colocacion) return 'COLOCANDO_SENSORES';
  if (resultadoEn === undefined || elapsed < Math.max(resultadoEn, tiemposUci.oxigenoPulso))
    return 'MIDIENDO';
  const visible = Math.max(resultadoEn, tiemposUci.oxigenoPulso);
  if (elapsed < visible + tiemposUci.resultado) return 'RESULTADO';
  if (elapsed < visible + tiemposUci.resultado + tiemposUci.regreso) return 'REGRESANDO';
  return 'LISTO';
}
