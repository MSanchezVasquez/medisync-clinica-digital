import type { Urgencia } from '../../services/triajeEstado';

export const coloresPulsera: Record<Urgencia, string> = {
  ALTA: '#e34147',
  MEDIA: '#e6a128',
  BAJA: '#35a96e',
  NULA: '#838e9b',
};
export function urgenciaPulsera(valor: string): Urgencia | undefined {
  return Object.hasOwn(coloresPulsera, valor) ? (valor as Urgencia) : undefined;
}
