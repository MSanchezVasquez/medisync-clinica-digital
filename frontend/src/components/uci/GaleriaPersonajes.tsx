import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Group } from 'three';
import { CajaUci } from './EntornoUci';
import { PersonajeTriaje, type Gesto } from './PersonajeTriaje';
import { urgenciaPulsera } from './coloresPulsera';

const perfiles = [
  { papel: 'paciente', uniforme: '#666087', piel: '#b98968' },
  { papel: 'enfermería', uniforme: '#267e7e', piel: '#d7aa89' },
  { papel: 'camillero', uniforme: '#31697f', piel: '#ac7657' },
  { papel: 'personal de fondo', uniforme: '#894d50', piel: '#955f51' },
];
const poses: Record<string, Gesto> = {
  reposo: 'idle_respirando',
  marcha: 'caminar',
  gesto: 'hablar_gesticulando',
  sentado: 'sentado',
  camilla: 'acostarse',
  cama: 'acostarse',
};
const escalaPaciente = [
  [0.85, 0.92, 0.93],
  [1, 1, 1],
  [1.19, 1.12, 1.09],
] as const;

export function GaleriaPersonajes({
  modo,
  parametros,
}: {
  modo: 'cuello' | 'pulsera';
  parametros: URLSearchParams;
}) {
  const sujeto = useRef<Group>(null);
  const referencia = useMemo(() => new Vector3(), []);
  const perfil = Number(parametros.get('variante')) || 0;
  const muestra = perfiles[perfil] ?? perfiles[0];
  const postura = parametros.get('pose') ?? 'reposo';
  const acostado = postura === 'camilla' || postura === 'cama';
  const urgencia =
    modo === 'pulsera' ? urgenciaPulsera(parametros.get('urgencia') ?? 'ALTA') : undefined;
  const angulo = parametros.get('angulo');
  const escala =
    modo === 'pulsera' ? (escalaPaciente[perfil] ?? escalaPaciente[1]) : escalaPaciente[1];

  useFrame(({ camera }) => {
    const nodo = sujeto.current?.getObjectByName(modo === 'cuello' ? 'cabeza' : 'pulsera');
    if (!nodo) return;
    referencia.set(0, modo === 'cuello' ? 0.043 : 0, 0);
    nodo.localToWorld(referencia);
    const [x, y, z] = referencia;
    if (modo === 'cuello') {
      camera.position.set(
        x + (angulo === 'perfil' ? 0.83 : 0),
        y + 0.02,
        z + (angulo === 'espalda' ? -0.85 : angulo === 'perfil' ? 0.02 : 0.85)
      );
    } else {
      camera.position.set(x - 0.295, y + (acostado ? 0.41 : 0.04), z + (acostado ? 0.13 : 0.37));
    }
    camera.lookAt(referencia);
  });

  return (
    <group>
      {acostado && (
        <CajaUci
          pos={[0, 0.75, 0.18]}
          tam={[1.07, 0.24, 2.44]}
          color={postura === 'cama' ? '#c5ddc2' : '#9eb5bf'}
        />
      )}
      <group
        ref={sujeto}
        rotation={[acostado ? -Math.PI / 2 : 0, 0, 0]}
        position={[0, acostado ? 0.92 : 0, acostado ? 0.9 : 0]}
        scale={escala}
      >
        <PersonajeTriaje
          posicion={[0, 0, 0]}
          papel={modo === 'pulsera' ? 'paciente' : muestra.papel}
          uniforme={modo === 'pulsera' ? '#666087' : muestra.uniforme}
          piel={muestra.piel}
          gesto={modo === 'cuello' ? 'idle_respirando' : (poses[postura] ?? 'idle_respirando')}
          fijarPose={acostado}
          pulsera={urgencia ? { urgencia } : undefined}
        />
      </group>
    </group>
  );
}
