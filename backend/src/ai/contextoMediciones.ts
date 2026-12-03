
import { ErrorIA } from './aiService.js';

export function contextoMediciones(valor: unknown): string | undefined {
  if (valor == null) return undefined;
  if (typeof valor !== 'object') throw new ErrorIA('ENTRADA', 400, 'El contexto de mediciones no es válido.');
  const contexto = valor as Record<string, unknown>;
  const campos = [
    ['pulso', 'Pulso', 'bpm'], ['temperatura', 'Temperatura', '°C'], ['spo2', 'SpO₂', '%'],
    ['edad', 'Edad', 'años'], ['peso', 'Peso', 'kg'], ['talla', 'Talla', 'cm'],
  ] as const;
  const texto = campos.flatMap(([id, etiqueta, unidad]) => {
    const dato = contexto[id];
    if (dato == null) return [];
    if (typeof dato !== 'number' || !Number.isFinite(dato)) {
      throw new ErrorIA('ENTRADA', 400, 'La medición de ' + etiqueta + ' debe ser numérica.');
    }
    return [etiqueta + ': ' + dato + ' ' + unidad];
  });
  if (!texto.length) return undefined;
  if (contexto.simulado === true) texto.unshift('Mediciones de simulación. No son observaciones clínicas del paciente.');
  return texto.join('\n');
}
