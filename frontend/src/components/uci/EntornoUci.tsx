import type { PuntoUci } from './navegacionUci';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { useEffect, useMemo } from 'react';

export function CajaUci({
  pos,
  tam,
  color,
  brillo = false,
}: {
  pos: PuntoUci;
  tam: PuntoUci;
  color: string;
  brillo?: boolean;
}) {
  const [x, y, z] = tam;
  const forma = useMemo(
    () => new RoundedBoxGeometry(x, y, z, 1, Math.min(0.055, x * 0.27, y * 0.27, z * 0.27)),
    [x, y, z]
  );
  useEffect(() => () => forma.dispose(), [forma]);
  return (
    <mesh position={pos} castShadow receiveShadow>
      <primitive object={forma} attach="geometry" />
      <meshStandardMaterial
        color={color}
        roughness={0.79}
        emissive={brillo ? color : '#000000'}
        emissiveIntensity={brillo ? 0.6 : 0}
      />
    </mesh>
  );
}

export function BarraUci({
  pos,
  alto,
  radio = 0.03,
  color = '#b2c0c1',
}: {
  pos: PuntoUci;
  alto: number;
  radio?: number;
  color?: string;
}) {
  return (
    <mesh position={pos} castShadow>
      <cylinderGeometry args={[radio, radio, alto, 12]} />
      <meshStandardMaterial color={color} roughness={0.44} metalness={0.24} />
    </mesh>
  );
}
