import { useEffect, useRef, useState } from 'react';

type Reconocimiento = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((evento: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((evento: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type NavegadorConVoz = Window & {
  SpeechRecognition?: new () => Reconocimiento;
  webkitSpeechRecognition?: new () => Reconocimiento;
};

export function useDictadoTriaje() {
  const instancia = useRef<Reconocimiento | null>(null);
  const [voz, setVoz] = useState(false);
  const [aviso, setAviso] = useState('');

  function detener() {
    instancia.current?.stop();
  }

  function cancelar() {
    const motor = instancia.current;
    instancia.current = null;
    if (motor) {
      motor.onend = null;
      motor.onresult = null;
      motor.onerror = null;
      motor.abort();
    }
    setAviso('');
    setVoz(false);
  }

  function dictar(
    base: string,
    callbacks: { iniciar: () => void; texto: (texto: string) => void; terminar: () => void }
  ) {
    if (instancia.current) return;
    const navegador = window as NavegadorConVoz;
    const Reconocimiento = navegador.SpeechRecognition ?? navegador.webkitSpeechRecognition;
    if (!Reconocimiento) {
      setAviso('El navegador no admite el micrófono para dictado. Puedes escribir los síntomas.');
      return;
    }
    const motor = new Reconocimiento();
    motor.lang = 'es-PE';
    motor.continuous = true;
    motor.interimResults = true;
    function terminar() {
      instancia.current = null;
      setVoz(false);
      callbacks.terminar();
    }
    motor.onresult = ({ results }) => {
      const transcrito = Array.from(results, (resultado) => resultado[0].transcript.trim()).join(
        ' '
      );
      callbacks.texto([base.trim(), transcrito].filter(Boolean).join(' ').slice(0, 3000));
    };
    motor.onerror = ({ error }) => {
      setAviso(
        error === 'not-allowed'
          ? 'El micrófono no tiene permiso. Puedes escribir los síntomas.'
          : 'Se interrumpió el dictado. Puedes reintentarlo o escribir los síntomas.'
      );
      terminar();
    };
    motor.onend = terminar;
    try {
      motor.start();
      instancia.current = motor;
      setAviso('');
      setVoz(true);
      callbacks.iniciar();
    } catch {
      setAviso('No se pudo activar el micrófono. Puedes escribir los síntomas.');
    }
  }

  useEffect(
    () => () => {
      const motor = instancia.current;
      if (motor) {
        motor.onend = null;
        motor.onerror = null;
        motor.onresult = null;
        motor.abort();
      }
    },
    []
  );

  return { dictar, detener, cancelar, voz, aviso };
}
