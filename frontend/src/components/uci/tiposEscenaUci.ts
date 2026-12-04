import type { IngresoUci, MedicionUci } from '../../services/uciApi';
import type { FaseUci } from '../../services/remedicionUci';

export type VistaEscenaUci =
  'general' | 'cama' | 'lateral' | 'cenital' | 'monitor' | 'personal' | 'libre';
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
