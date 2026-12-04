import { useEffect } from 'react';
import { tiemposUci, type FaseUci } from '../services/remedicionUci';

export function useBipUci(fase: FaseUci, transcurrido: number) {
  const estabilizada = fase === 'MIDIENDO' && transcurrido >= tiemposUci.temperatura;
  useEffect(() => {
    if (!estabilizada || !navigator.userActivation?.hasBeenActive || !window.AudioContext) return;
    const contexto = new AudioContext();
    const oscilador = contexto.createOscillator();
    const ganancia = contexto.createGain();
    oscilador.frequency.value = 815;
    ganancia.gain.setValueAtTime(0.045, contexto.currentTime);
    ganancia.gain.exponentialRampToValueAtTime(0.001, contexto.currentTime + 0.17);
    oscilador.connect(ganancia).connect(contexto.destination);
    oscilador.start();
    oscilador.stop(contexto.currentTime + 0.18);
    oscilador.onended = () => void contexto.close().catch(() => {});
    return () => {
      if (contexto.state !== 'closed') void contexto.close().catch(() => {});
    };
  }, [estabilizada]);
}
