import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector2, type Group, type Vector3 } from 'three';
import type { Urgencia } from '../../services/triajeEstado';
import { coloresPulsera } from './coloresPulsera';

export type Pulsera = {
  urgencia: Urgencia;
  progreso?: number;
  destino?: React.RefObject<Vector3>;
};

// El antebrazo del rig tiene radio máximo de 4,3 cm. En esta sección ya empieza a ahusarse.
const seccion = [
  [0.042, -0.011],
  [0.043, -0.0125],
  [0.047, -0.0125],
  [0.048, -0.01],
  [0.048, 0.01],
  [0.047, 0.0125],
  [0.043, 0.0125],
  [0.042, 0.011],
  [0.042, -0.011],
].map(([r, y]) => new Vector2(r, y));

export function PulseraTriaje({ urgencia, progreso = 1, destino }: Pulsera) {
  const ancla = useRef<Group>(null);
  useFrame(() => {
    if (destino && ancla.current) ancla.current.getWorldPosition(destino.current);
  });
  const ajuste = 1 + (1 - progreso) * 0.36;
  const color = coloresPulsera[urgencia];
  return (
    <group ref={ancla} name="pulsera" position={[0, -0.2035, 0.002]} visible={progreso > 0.015}>
      <group scale={[ajuste, 1, ajuste]}>
        <mesh name="banda-muñeca-izquierda" castShadow>
          <latheGeometry args={[seccion, 32]} />
          <meshStandardMaterial
            color={color}
            roughness={0.53}
            emissive={color}
            emissiveIntensity={progreso * 0.25}
          />
        </mesh>
        <mesh name="cierre" position={[-0.044, 0, 0.014]} rotation={[0, -1.24, 0]}>
          <boxGeometry args={[0.022, 0.019, 0.005]} />
          <meshStandardMaterial color="#f1ede4" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}
