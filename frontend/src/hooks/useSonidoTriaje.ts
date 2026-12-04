import { useEffect, useRef, useState } from 'react';
import { valorSensor, type Consulta } from '../services/triajeEstado';

function tono(audio: AudioContext, frecuencia: number, duracion: number, volumen: number) {
  if (audio.state !== 'running') return;
  const inicio = audio.currentTime;
  const oscilador = audio.createOscillator();
  const ganancia = audio.createGain();
  oscilador.frequency.value = frecuencia;
  ganancia.gain.setValueAtTime(0.001, inicio);
  ganancia.gain.exponentialRampToValueAtTime(volumen, inicio + 0.012);
  ganancia.gain.exponentialRampToValueAtTime(0.001, inicio + duracion);
  oscilador.connect(ganancia).connect(audio.destination);
  oscilador.start(inicio);
  oscilador.stop(inicio + duracion);
}

export function useSonidoTriaje(consulta: Consulta, pausado: boolean) {
  const [activo, setActivo] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const temperatura = consulta.lecturas.temperatura?.fecha;
  const pulso =
    consulta.etapa === 'entrevista' ? valorSensor(consulta, 'frecuenciaCardiaca') : undefined;
  const { etapa } = consulta;

  useEffect(
    () => () => {
      void audio.current?.close();
    },
    []
  );
  useEffect(() => {
    if (!activo || pausado || !audio.current) return;
    if (etapa === 'llegada' || etapa === 'resultado') tono(audio.current, 490, 0.19, 0.024);
  }, [activo, etapa, pausado]);
  useEffect(() => {
    if (activo && !pausado && audio.current && temperatura && etapa === 'entrevista')
      tono(audio.current, 790, 0.14, 0.032);
  }, [activo, etapa, pausado, temperatura]);
  const periodo = pulso ? Math.round(60000 / pulso / 60) * 60 : undefined;
  useEffect(() => {
    if (!activo || pausado || !periodo) return;
    const timer = window.setInterval(() => {
      if (audio.current) tono(audio.current, 355, 0.07, 0.014);
    }, periodo);
    return () => window.clearInterval(timer);
  }, [activo, pausado, periodo]);

  async function alternar() {
    if (activo) {
      setActivo(false);
      await audio.current?.suspend().catch(() => undefined);
      return;
    }
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      setActivo(true);
    } catch {
      setActivo(false);
    }
  }

  return { activo, alternar };
}
