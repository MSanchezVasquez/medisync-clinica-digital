export type Sensor = 'frecuenciaCardiaca' | 'temperatura' | 'spo2';
export type FuenteMedicion = 'sensor' | 'manual' | 'automatica';
export type CapturaMonitor = Record<Sensor, number> & {
  timestamp: string;
  estables?: Partial<Record<Sensor, string>>;
  fuentes?: Partial<Record<Sensor, FuenteMedicion>>;
};

export type MedicionesIngreso = {
  peso: number;
  altura: number;
  monitor: CapturaMonitor;
  capturaId?: string;
  origen?: 'AUTOMATICA';
};
export type CapturaAutomatica = {
  capturaId: string;
  peso: number;
  talla: number;
  pulso: number;
  temperatura: number;
  spo2: number;
  tomadaEn: string;
  origen: 'AUTOMATICA';
};
export type ContextoTriaje = {
  nombreCompleto: string | null;
  sintomas: string;
  urgencia: string;
  especialidad: string;
  recomendacion?: string;
  edad?: number | null;
  sexo?: string;
  peso?: number | null;
  altura?: number | null;
  mediciones?: MedicionesIngreso;
};

export function rutaUciDesdeTriaje(id: string) {
  return '/uci-virtual?triaje=' + encodeURIComponent(id);
}
