import { useEffect, useState } from 'react';
import { tiemposTraslado } from '../components/uci/navegacionUci';
import type { TrasladoUci } from '../components/uci/tiposEscenaUci';

export function useAnimatedTraslado(traslado?: TrasladoUci) {
  return useRelojUci(traslado?.inicio, tiemposTraslado.fin);
}

export function useRelojUci(inicio: number | undefined, duracion: number) {
  const [hora, setHora] = useState(0);
  const vigente = inicio !== undefined && hora - inicio < duracion;
  useEffect(() => {
    if (!vigente) return;
    const timer = window.setInterval(() => setHora(performance.now()), 45);
    return () => window.clearInterval(timer);
  }, [vigente, inicio]);
  return inicio === undefined ? duracion : Math.max(0, hora - inicio);
}

export const iniciarRelojUci = () => performance.now();
