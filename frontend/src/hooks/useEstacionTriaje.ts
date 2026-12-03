import { useEffect, useRef, type Dispatch } from 'react';
import { API } from '../services/api';
import { listaSensores, lecturaValida, type Accion, type Consulta } from '../services/triajeEstado';
import { solicitarTriaje } from '../services/triajeApi';

export function useEstacionTriaje(sesion: string | undefined, dispatch: Dispatch<Accion>) {
  const vigente = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!sesion) return;
    vigente.current = sesion;
    const ruta = '/sensores/sesion/' + encodeURIComponent(sesion);
    const controller = new AbortController();
    let timer: number | undefined;
    let ultima = '';
    async function consultar() {
      const limite = AbortSignal.timeout(5000);
      try {
        const datos = await solicitarTriaje(
          ruta,
          AbortSignal.any([limite, controller.signal]),
          'PUT'
        );
        if (datos?.sesion !== sesion || controller.signal.aborted) return;
        const lectura = datos.lectura;
        if (
          !lectura ||
          lectura.timestamp === ultima ||
          typeof lectura.timestamp !== 'string' ||
          Date.parse(lectura.timestamp) < datos.inicio
        )
          return;
        const lecturas: Consulta['lecturas'] = {};
        for (const sensor of listaSensores) {
          if (lecturaValida(sensor, lectura[sensor])) {
            lecturas[sensor] = {
              valor: lectura[sensor],
              fecha: lectura.timestamp,
              fuente: 'sensor',
            };
          }
        }
        ultima = lectura.timestamp;
        dispatch({ tipo: 'lecturas', lecturas });
      } catch {
        // La entrevista habilita el ingreso manual cuando vence la espera.
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(consultar, 2300);
      }
    }
    void consultar();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      vigente.current = undefined;
      window.setTimeout(() => {
        if (vigente.current === sesion) return;
        const token = localStorage.getItem('medisync_token');
        if (token)
          void fetch(API + ruta, {
            method: 'DELETE',
            keepalive: true,
            headers: { Authorization: 'Bearer ' + token },
          }).catch(() => {});
      }, 50);
    };
  }, [dispatch, sesion]);
}
