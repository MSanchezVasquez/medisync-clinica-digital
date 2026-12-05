import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ErrorUci,
  mensajeUci,
  obtenerSalaUci,
  uci,
  type IngresoUci,
  type SalaUci,
} from '../services/uciApi';

export function useSesionUci() {
  const navegar = useNavigate();
  return useCallback(
    (error: unknown) => {
      if (error instanceof ErrorUci && error.status === 401) {
        localStorage.removeItem('medisync_token');
        localStorage.removeItem('medisync_user');
        navegar('/login', { replace: true });
        return 'Tu sesión venció. Inicia sesión nuevamente.';
      }
      return mensajeUci(error);
    },
    [navegar]
  );
}

export function useSalaUci() {
  const [sala, setSala] = useState<SalaUci>();
  const [avisoRed, setAvisoRed] = useState('');
  const [revision, setRevision] = useState(0);
  const revisar = useCallback(() => setRevision((n) => n + 1), []);
  const manejarError = useSesionUci();
  useEffect(() => {
    const aborto = new AbortController();
    let siguiente = 0;
    async function consultar() {
      try {
        const datos = await obtenerSalaUci(aborto.signal);
        if (aborto.signal.aborted) return;
        setSala(datos);
        setAvisoRed('');
      } catch (error) {
        if (!aborto.signal.aborted) setAvisoRed(manejarError(error));
      } finally {
        if (!aborto.signal.aborted) siguiente = window.setTimeout(consultar, 5000);
      }
    }
    void consultar();
    return () => {
      aborto.abort();
      window.clearTimeout(siguiente);
    };
  }, [manejarError, revision]);
  return { sala, avisoRed, revisar, manejarError };
}

export function useHistorialUci(ingreso: IngresoUci | null) {
  const [detalle, setDetalle] = useState<IngresoUci>();
  const [errorLecturas, setErrorLecturas] = useState('');
  const referencia = ingreso?.mediciones[0]?.id;
  const id = ingreso?.id;
  const manejarError = useSesionUci();
  useEffect(() => {
    if (!id) return;
    const aborto = new AbortController();
    uci<IngresoUci>('/ingresos/' + encodeURIComponent(id), { signal: aborto.signal })
      .then((datos) => {
        if (aborto.signal.aborted) return;
        setDetalle(datos);
        setErrorLecturas('');
      })
      .catch((error) => {
        if (!aborto.signal.aborted) setErrorLecturas(manejarError(error));
      });
    return () => aborto.abort();
  }, [id, referencia, manejarError]);
  return {
    historial: (detalle?.id === id ? detalle?.mediciones : ingreso?.mediciones) ?? [],
    errorLecturas,
  };
}

export function useMovimientoReducido() {
  const consulta = useRef<MediaQueryList | null>(null);
  const [reducido, setReducido] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    consulta.current = matchMedia('(prefers-reduced-motion: reduce)');
    const actualizar = (evento: MediaQueryListEvent) => setReducido(evento.matches);
    consulta.current.addEventListener('change', actualizar);
    const media = consulta.current;
    return () => media.removeEventListener('change', actualizar);
  }, []);
  return reducido;
}
