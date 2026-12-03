import { useEffect, useState } from 'react';
import type { CapturaMonitor } from '../services/flujoTriajeUci';

export const dispositivoUci5 = 'DISP-UCI-05';
export type EstadoSenal = 'activa' | 'interrumpida' | 'reconectando';
type RegistroSenal = {
  fase: EstadoSenal | 'recuperada';
  lectura?: CapturaMonitor;
  reanudarEn?: number;
};
function clave(caso: string) {
  return 'medisync:uci-senal:v2:' + caso;
}
function leer(caso: string): RegistroSenal | undefined {
  try {
    const datos = JSON.parse(sessionStorage.getItem(clave(caso)) ?? 'null') as RegistroSenal | null;
    if (datos && ['activa', 'interrumpida', 'reconectando', 'recuperada'].includes(datos.fase))
      return datos;
  } catch {
    /* Almacenamiento inaccesible. */
  }
}
export function haySenalGuardada(caso: string) {
  return Boolean(leer(caso)?.lectura);
}

export function useSenalUci(caso: string, habilitada: boolean, ingreso?: CapturaMonitor) {
  const [senal, setSenal] = useState<RegistroSenal>(
    () => leer(caso) ?? { fase: 'activa', lectura: ingreso }
  );
  useEffect(() => {
    if (!habilitada) return;
    try {
      sessionStorage.setItem(clave(caso), JSON.stringify(senal));
    } catch {
      /* Estado en memoria. */
    }
    if (senal.fase !== 'reconectando') return;
    const timer = window.setTimeout(
      () => setSenal((previo) => ({ ...previo, fase: 'recuperada' })),
      Math.max(0, (senal.reanudarEn ?? 0) - Date.now())
    );
    return () => window.clearTimeout(timer);
  }, [caso, habilitada, senal]);
  function alternarSenal() {
    setSenal((previo) => {
      if (previo.fase === 'reconectando') return previo;
      return previo.fase === 'interrumpida'
        ? { ...previo, fase: 'reconectando', reanudarEn: Date.now() + 1800 }
        : { ...previo, fase: 'interrumpida' };
    });
  }
  return { fase: senal.fase, lectura: senal.lectura ?? ingreso, alternarSenal };
}
