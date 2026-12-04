import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Object3D, type InstancedMesh } from 'three';
import { BarraUci, CajaUci } from './EntornoUci';
import { centroCama, suavizar, tiemposTraslado, type PuntoUci } from './navegacionUci';

const muros = '#dbe1d8';
const marfil = '#f4f0df';
const jade = '#3e706f';
const metal = '#a7b9b5';
const placas = Array.from({ length: 4 }, (_, i) => centroCama(i + 1));
const losas: PuntoUci[] = Array.from({ length: 135 }, (_, i) => [
  (i % 15) * 1.6 - 12,
  -0.026,
  Math.floor(i / 15) * 1.34 - 5,
]);
const leds: PuntoUci[] = placas.map((x) => [x, 3.22, -4.41]);
const matices = ['#b7c5b9', '#bdc9be', '#b6c2ba'];

function Pavimento() {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const piso = ref.current;
    if (!piso) return;
    const losa = new Object3D();
    losas.forEach((pos, i) => {
      losa.position.set(...pos);
      losa.updateMatrix();
      piso.setMatrixAt(i, losa.matrix);
    });
    piso.instanceMatrix.needsUpdate = true;
    piso.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, losas.length]} receiveShadow>
      <boxGeometry args={[1.585, 0.05, 1.325]} />
      <meshStandardMaterial color="#b6c3b8" roughness={0.91} />
    </instancedMesh>
  );
}

function Cortina({ x, color }: { x: number; color: string }) {
  const tela = useMemo(() => {
    const forma = new BufferGeometry();
    const puntos: number[] = [];
    const indices: number[] = [];
    const segmentos = 48;
    for (let i = 0; i <= segmentos; i++) {
      const f = i / segmentos;
      const onda = Math.sin(f * Math.PI * 14);
      const z = 0.91 * f - 0.47;
      puntos.push(onda * 0.075, 0.45 + onda * 0.026, z, onda * 0.059, 2.55, z);
      if (i < segmentos) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    forma.setAttribute('position', new BufferAttribute(new Float32Array(puntos), 3));
    forma.setIndex(indices);
    forma.computeVertexNormals();
    return forma;
  }, []);
  useEffect(() => () => tela.dispose(), [tela]);
  return (
    <group position={[x, 0, -4.37]}>
      <CajaUci pos={[0, 2.7, 0.12]} tam={[0.076, 0.065, 1.32]} color={metal} />
      <mesh geometry={tela} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.94} side={2} />
      </mesh>
    </group>
  );
}

function PuertasUci({ t }: { t: number | undefined }) {
  const hojas = [-1, 1] as const;
  const abierta =
    t === undefined
      ? 0
      : suavizar(t / tiemposTraslado.puerta) * suavizar((tiemposTraslado.fin - t) / 730);
  return (
    <group position={[-9.72, 0, 3.48]}>
      <CajaUci pos={[0, 2.59, 0]} tam={[0.27, 0.19, 2.8]} color={metal} />
      {hojas.map((lado) => (
        <group key={lado} position={[0, 0, lado * (0.65 + 1.29 * abierta)]}>
          <CajaUci pos={[0, 0.78, 0]} tam={[0.1, 1.55, 1.29]} color={jade} />
          <CajaUci pos={[0, 2.03, 0]} tam={[0.089, 0.92, 1.29]} color={metal} />
          <CajaUci pos={[0.053, 2.02, 0]} tam={[0.014, 0.73, 1.1]} color="#799a95" />
          <CajaUci pos={[0.08, 1.07, -0.22 * lado]} tam={[0.14, 0.045, 0.32]} color={marfil} />
        </group>
      ))}
    </group>
  );
}

export function ArquitecturaUci({ traslado }: { traslado?: number }) {
  return (
    <group name="arquitectura-uci">
      <Pavimento />
      <CajaUci pos={[0.4, -0.095, 0.2]} tam={[22.95, 0.135, 11.2]} color="#879e94" />
      <CajaUci pos={[0, 1.75, -5.13]} tam={[19.62, 3.5, 0.24]} color={muros} />
      <CajaUci pos={[0, 0.24, -4.982]} tam={[19.46, 0.43, 0.1]} color={jade} />
      <CajaUci pos={[9.78, 1.65, 0.21]} tam={[0.2, 3.3, 10.57]} color={muros} />
      <CajaUci pos={[-9.76, 1.65, -1.5]} tam={[0.2, 3.3, 7.1]} color={muros} />
      <CajaUci pos={[-9.76, 1.65, 5.17]} tam={[0.2, 3.3, 0.65]} color={muros} />
      <CajaUci pos={[-10.65, 1.5, 1.95]} tam={[1.64, 3, 0.13]} color={jade} />
      <CajaUci pos={[-12.28, 1.37, 3.49]} tam={[0.13, 2.74, 3.18]} color={muros} />
      <PuertasUci t={traslado} />
      {placas.map((x, i) => (
        <group key={x}>
          <CajaUci pos={[x, 1.93, -4.971]} tam={[4.21, 2.43, 0.075]} color={matices[i % 3]} />
          <CajaUci pos={[x, 1.57, -4.9]} tam={[3.08, 0.33, 0.14]} color={marfil} />
          <CajaUci pos={[x - 1.16, 1.57, -4.817]} tam={[0.37, 0.21, 0.035]} color={jade} />
          {[-0.76, -0.26, 0.23, 0.74].map((dx, index) => (
            <BarraUci
              key={dx}
              pos={[x + dx, 1.57, -4.807]}
              alto={0.082}
              radio={0.038}
              color={index < 2 ? '#448371' : '#c6a058'}
            />
          ))}
          <CajaUci pos={leds[i]} tam={[3.14, 0.064, 0.33]} color="#f4deb5" brillo />
          <CajaUci pos={[x, 3.26, -4.73]} tam={[3.44, 0.13, 0.73]} color={marfil} />
          {i < 3 && <Cortina x={x + 2.2} color={i === 1 ? '#91aea7' : '#9eb6a7'} />}
        </group>
      ))}
      <group position={[0.28, 0, 4.75]}>
        <CajaUci pos={[0, 0.45, 0]} tam={[2.84, 0.88, 0.67]} color="#527a74" />
        <CajaUci pos={[0, 0.92, 0]} tam={[3.11, 0.13, 0.78]} color={marfil} />
        <CajaUci pos={[0, 0.49, 0.349]} tam={[1.91, 0.46, 0.045]} color="#305b59" />
        <CajaUci pos={[0.67, 1.18, 0]} tam={[0.63, 0.36, 0.07]} color="#27413e" />
        <CajaUci pos={[0.67, 1.18, -0.047]} tam={[0.53, 0.26, 0.024]} color="#70b6a1" brillo />
        <CajaUci pos={[-0.67, 1.015, 0.02]} tam={[0.26, 0.044, 0.19]} color="#f5ead5" />
      </group>
      <group position={[8.22, 0, 4.15]}>
        <CajaUci pos={[0, 0.92, 0]} tam={[1.28, 1.84, 0.82]} color="#a4b6ad" />
        {[-0.29, 0.29].map((x) => (
          <group key={x} position={[x, 0.97, -0.42]}>
            <CajaUci pos={[0, 0, 0]} tam={[0.55, 1.6, 0.052]} color={marfil} />
            <CajaUci pos={[x * -0.56, 0, -0.064]} tam={[0.044, 0.29, 0.077]} color={jade} />
          </group>
        ))}
      </group>
    </group>
  );
}

export function BastidorUci({ seleccionada }: { seleccionada: boolean }) {
  return (
    <group name="bastidor-articulado">
      <CajaUci pos={[0, 0.24, 0]} tam={[0.88, 0.12, 2.46]} color="#527774" />
      <group rotation={[0.19, 0, 0]}>
        <CajaUci pos={[-0.26, 0.44, 0]} tam={[0.16, 0.23, 1.4]} color={metal} />
        <CajaUci pos={[0.26, 0.44, 0]} tam={[0.16, 0.23, 1.4]} color={metal} />
      </group>
      <CajaUci pos={[0, 0.59, 0]} tam={[1.26, 0.12, 2.71]} color="#6d9691" />
      <CajaUci pos={[0, 0.72, -1.41]} tam={[1.27, 0.57, 0.14]} color="#75a29a" />
      <CajaUci pos={[0, 0.77, 1.39]} tam={[1.23, 0.49, 0.15]} color="#9ab9b0" />
      <CajaUci pos={[0, 0.75, 1.477]} tam={[0.78, 0.285, 0.037]} color="#385f60" />
      <CajaUci
        pos={[0, 0.79, 1.502]}
        tam={[0.36, 0.042, 0.016]}
        color={seleccionada ? '#72e7bb' : '#829d95'}
        brillo={seleccionada}
      />
    </group>
  );
}
