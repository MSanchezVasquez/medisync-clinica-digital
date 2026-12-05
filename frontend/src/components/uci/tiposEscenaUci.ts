import type { CamaUci, IngresoUci, MedicionUci } from '../../services/uciApi';
import type { FaseUci } from '../../services/remedicionUci';

export type VistaEscenaUci =
  'general' | 'cama' | 'lateral' | 'cenital' | 'monitor' | 'personal' | 'libre';
export type CamaEscenaUci = Pick<CamaUci, 'numero' | 'ingreso' | 'lectura' | 'senal'>;
export type EstadoDatosSala = 'sin-datos' | 'desactualizada' | 'vigente';
export type MedicionEscenaUci = {
  cama: number;
  fase: FaseUci;
  transcurrido: number;
  resultado?: MedicionUci;
  regresoDesde?: number;
  avanceRegreso?: number;
};
export type TrasladoUci = {
  cama: number;
  ingreso: IngresoUci;
  tipo: 'ingreso' | 'egreso';
  inicio: number;
};
