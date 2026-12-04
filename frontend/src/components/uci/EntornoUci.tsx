import { useLayoutEffect, useRef } from 'react';
import { Object3D, type InstancedMesh } from 'three';
import type { PuntoUci } from './navegacionUci';
import { centroCama } from './navegacionUci';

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
  return (
    <mesh position={pos} castShadow receiveShadow>
      <boxGeometry args={tam} />
      <meshStandardMaterial
        color={color}
        roughness={brillo ? 0.45 : 0.78}
        emissive={brillo ? color : '#000000'}
        emissiveIntensity={brillo ? 0.52 : 0}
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
      <cylinderGeometry args={[radio, radio, alto, 10]} />
      <meshStandardMaterial color={color} roughness={0.42} metalness={0.36} />
    </mesh>
  );
}

function Repetidos({
  posiciones,
  tam,
  color,
}: {
  posiciones: PuntoUci[];
  tam: PuntoUci;
  color: string;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const instancia = ref.current;
    if (!instancia) return;
    const nodo = new Object3D();
    posiciones.forEach(([x, y, z], i) => {
      nodo.position.set(x, y, z);
      nodo.updateMatrix();
      instancia.setMatrixAt(i, nodo.matrix);
    });
    instancia.instanceMatrix.needsUpdate = true;
    instancia.computeBoundingSphere();
  }, [posiciones]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, posiciones.length]} receiveShadow>
      <boxGeometry args={tam} />
      <meshStandardMaterial color={color} roughness={0.77} />
    </instancedMesh>
  );
}

const ejeX = Array.from({ length: 20 }, (_, i) => [i - 9.5, 0.003, 0.05] as PuntoUci);
const ejeZ = Array.from({ length: 12 }, (_, i) => [0, 0.003, i - 5.5] as PuntoUci);
const luminarias = [1, 2, 3, 4].map((cama) => [centroCama(cama), 3.54, -4.69] as PuntoUci);
const rieles = [1, 2, 3, 4].map((cama) => [centroCama(cama), 1.18, -4.9] as PuntoUci);

export function EntornoUci() {
  return (
    <group>
      <CajaUci pos={[0, -0.06, 0.25]} tam={[19.4, 0.12, 10.9]} color="#a6b6b1" />
      <Repetidos posiciones={ejeX} tam={[0.012, 0.005, 10.6]} color="#81928f" />
      <Repetidos posiciones={ejeZ} tam={[19.4, 0.005, 0.012]} color="#81928f" />
      <CajaUci pos={[0, 1.85, -5.03]} tam={[19.4, 3.7, 0.2]} color="#dadbd0" />
      <CajaUci pos={[0, 0.2, -4.91]} tam={[19.4, 0.38, 0.045]} color="#487c7f" />
      <CajaUci pos={[9.68, 1.82, 0.25]} tam={[0.2, 3.64, 10.45]} color="#bfc7bf" />
      <CajaUci pos={[-9.68, 1.82, -1.38]} tam={[0.2, 3.64, 7.15]} color="#c2ceca" />
      <CajaUci pos={[-9.66, 2.94, 3.42]} tam={[0.23, 1.45, 2.46]} color="#859b98" />
      <CajaUci pos={[-9.53, 1.15, 2.39]} tam={[0.15, 2.3, 0.095]} color="#5b7475" />
      <CajaUci pos={[-9.53, 1.15, 4.47]} tam={[0.15, 2.3, 0.095]} color="#5b7475" />
      <Repetidos posiciones={luminarias} tam={[2.65, 0.09, 0.35]} color="#fbf4dc" />
      <Repetidos posiciones={rieles} tam={[3.55, 0.16, 0.11]} color="#688287" />
      {rieles.map(([x], i) => (
        <group key={x}>
          <CajaUci pos={[x + 0.24, 1.27, -4.81]} tam={[0.37, 0.235, 0.08]} color="#e6e8e0" />
          <CajaUci pos={[x + 0.15, 1.27, -4.758]} tam={[0.036, 0.045, 0.021]} color="#176846" />
          <CajaUci pos={[x + 0.32, 1.27, -4.758]} tam={[0.036, 0.045, 0.021]} color="#76896f" />
          {i < 3 && (
            <group position={[x + 2.2, 0, -4.17]}>
              <CajaUci pos={[0, 2.65, 0]} tam={[0.06, 0.07, 1.6]} color="#859a9a" />
              {Array.from({ length: 9 }, (_, pliegue) => (
                <CajaUci
                  key={pliegue}
                  pos={[Math.cos(pliegue * 2.3) * 0.04, 1.55, pliegue * 0.17 - 0.68]}
                  tam={[0.048, 2.13, 0.18]}
                  color={pliegue % 2 ? '#9bb6ab' : '#aec3b8'}
                />
              ))}
            </group>
          )}
        </group>
      ))}
      <group position={[0.28, 0, 4.75]}>
        <CajaUci pos={[0, 0.44, 0]} tam={[2.96, 0.88, 0.67]} color="#456c73" />
        <CajaUci pos={[0, 0.93, 0]} tam={[3.12, 0.115, 0.76]} color="#c9d6c7" />
        <CajaUci pos={[0.52, 1.13, 0]} tam={[0.56, 0.325, 0.07]} color="#203b40" />
        <CajaUci pos={[0.52, 1.13, -0.046]} tam={[0.46, 0.235, 0.018]} color="#428b87" brillo />
        <CajaUci pos={[-0.72, 1, 0.02]} tam={[0.28, 0.028, 0.33]} color="#f3efe4" />
      </group>
      <group position={[8.22, 0, 4.15]}>
        <CajaUci pos={[0, 0.91, 0]} tam={[1.35, 1.8, 0.85]} color="#92a9a7" />
        <CajaUci pos={[-0.055, 0.91, -0.44]} tam={[0.018, 1.69, 0.025]} color="#465c61" />
        <CajaUci pos={[0.05, 0.94, -0.46]} tam={[0.055, 0.23, 0.04]} color="#d8e5e0" />
      </group>
    </group>
  );
}
