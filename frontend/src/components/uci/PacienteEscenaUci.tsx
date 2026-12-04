import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CanvasTexture,
  DoubleSide,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  type Group,
  type Mesh,
} from 'three';
import type { IngresoUci } from '../../services/uciApi';
import { BarraUci, CajaUci } from './EntornoUci';
import { PersonajeTriaje } from './PersonajeTriaje';
import { urgenciaPulsera } from './coloresPulsera';
import { type PuntoUci, suavizar } from './navegacionUci';

const limitar = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const variacion = (edad: number | null) =>
  edad !== null && edad >= 65 ? 'mayor' : edad !== null && edad < 27 ? 'joven' : 'adulto';

type Cobija = { ancho: number; largo: number; capa: number };
function Manta({ ancho, largo, capa, suave }: Cobija & { suave: boolean }) {
  const mesh = useRef<Mesh>(null);
  const tela = useMemo(() => {
    const geometria = new PlaneGeometry(ancho, largo, 36, 50);
    const puntos = geometria.getAttribute('position');
    for (let i = 0; i < puntos.count; ++i) {
      const xBase = puntos.getX(i);
      const x =
        xBase + Math.max(0, -xBase) * 1.25 * Math.exp(-((puntos.getY(i) - 0.41) ** 2) / 0.1);
      const y = puntos.getY(i);
      const u = x / ancho;
      const v = y / largo;
      const piernas = Math.exp(-((Math.abs(u) - 0.145) ** 2) / 0.018);
      const pies = Math.exp(-((v + 0.38) ** 2) / 0.008) * 0.149;
      const rodilla = Math.exp(-((v + 0.038) ** 2) / 0.025) * 0.05;
      const dobladillo = 0.06 * Math.pow(Math.abs(u) * 2, 6);
      const arrugas =
        Math.cos(x * 43 + y * 9) * Math.sin(y * 8) * 0.008 + Math.sin(y * 37 + x * 5) * 0.004;
      puntos.setX(i, x);
      puntos.setZ(i, 0.085 + piernas * (0.062 + pies + rodilla) - dobladillo + arrugas);
    }
    geometria.computeVertexNormals();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const fibra = ctx.createImageData(64, 64);
      for (let i = 0; i < 4096; i++) {
        const u = i % 64;
        const v = (i / 64) | 0;
        fibra.data.set(
          [
            128 + 12 * Math.sin((u * Math.PI) / 4),
            128 + 12 * Math.cos((v * Math.PI) / 4),
            250,
            255,
          ],
          i * 4
        );
      }
      ctx.putImageData(fibra, 0, 0);
    }
    const normalMap = new CanvasTexture(canvas);
    normalMap.wrapS = normalMap.wrapT = RepeatWrapping;
    normalMap.repeat.set(5, 8);
    normalMap.anisotropy = 4;
    const material = new MeshStandardMaterial({
      color: '#408e87',
      roughness: 0.9,
      side: DoubleSide,
      normalMap,
    });
    return { geometria, material, normalMap };
  }, [ancho, largo]);
  useEffect(
    () => () => {
      tela.geometria.dispose();
      tela.material.dispose();
      tela.normalMap.dispose();
    },
    [tela]
  );
  useFrame(({ clock }) => {
    if (mesh.current)
      mesh.current.position.y = capa + (suave ? 0 : Math.sin(clock.elapsedTime * 2.6) * 0.007);
  });
  return (
    <mesh
      ref={mesh}
      position={[0, capa, 0.44]}
      rotation={[-Math.PI / 2, 0, 0]}
      geometry={tela.geometria}
      material={tela.material}
      receiveShadow
      castShadow
    />
  );
}

export function PacienteEscena({
  ingreso,
  pulso,
  respaldo,
  suave,
  conectado,
}: {
  ingreso: IngresoUci;
  pulso?: number;
  respaldo: number;
  suave: boolean;
  conectado: boolean;
}) {
  const perfil = ingreso.triaje;
  const urgencia = urgenciaPulsera(perfil.urgencia);
  const escala = limitar((perfil.altura || 171) / 171, 0.76, 1.18);
  const complexion = limitar(Math.sqrt((perfil.peso || 68) / 68) / escala, 0.84, 1.19);
  const offset = 0.98 * escala;
  const luz = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (luz.current)
      luz.current.visible = !!pulso && (suave || ((clock.elapsedTime * pulso) / 60) % 1 < 0.29);
  });
  return (
    <group>
      <group
        position={[0, 0.924, offset]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[complexion * escala, escala, escala]}
      >
        <PersonajeTriaje
          posicion={[0, 0, 0]}
          uniforme="#85b9b7"
          papel="paciente en cama"
          pulsera={urgencia ? { urgencia } : undefined}
          gesto="acostarse"
          fijarPose
          reposoUci={{ respaldo, variante: variacion(perfil.edad), quieto: suave }}
        />
      </group>
      <Manta ancho={0.98 * complexion} largo={1.63 * escala} capa={0.935} suave={suave} />
      {conectado && (
        <group position={[-0.315 * complexion, 0.995, -0.02]}>
          <CajaUci pos={[0, 0, 0]} tam={[0.057, 0.039, 0.065]} color="#e5e7d9" />
          <mesh ref={luz} position={[0, 0.027, 0]}>
            <sphereGeometry args={[0.011, 8, 6]} />
            <meshBasicMaterial color="#fb555a" />
          </mesh>
          <CajaUci pos={[-0.012, 0.04, -0.43]} tam={[0.12, 0.06, 0.135]} color="#567d9f" />
        </group>
      )}
    </group>
  );
}

export function ColchonArticulado({ angulo }: { angulo: number }) {
  const respaldo = useRef<Group>(null);
  useFrame((_, delta) => {
    if (respaldo.current)
      respaldo.current.rotation.x +=
        (angulo - respaldo.current.rotation.x) * suavizar(Math.min(1, delta * 6));
  });
  return (
    <group>
      <CajaUci pos={[0, 0.742, 0.684]} tam={[1.22, 0.24, 1.38]} color="#eef2e5" />
      <CajaUci pos={[0, 0.616, 0.684]} tam={[1.32, 0.065, 1.42]} color="#6d8588" />
      <group ref={respaldo} position={[0, 0.742, 0.018]}>
        <CajaUci pos={[0, 0, -0.66]} tam={[1.22, 0.24, 1.32]} color="#edf2e4" />
        <CajaUci pos={[0, -0.13, -0.66]} tam={[1.31, 0.065, 1.32]} color="#728c8f" />
        <mesh position={[0, 0.147, -0.695]} scale={[0.37, 0.041, 0.224]} castShadow>
          <sphereGeometry args={[1, 22, 12]} />
          <meshStandardMaterial color="#fff7e6" roughness={0.94} />
        </mesh>
      </group>
    </group>
  );
}

export function RuedasUci({ largo = 1.1, ancho = 0.495 }: { largo?: number; ancho?: number }) {
  const puntos: PuntoUci[] = [
    [-ancho, 0.09, -largo],
    [ancho, 0.09, -largo],
    [-ancho, 0.09, largo],
    [ancho, 0.09, largo],
  ];
  return (
    <>
      {puntos.map((p, i) => (
        <group key={i} position={p}>
          <BarraUci pos={[0, 0.09, 0]} radio={0.045} alto={0.14} />
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.085, 0.085, 0.072, 14]} />
            <meshStandardMaterial color="#2f4348" />
          </mesh>
        </group>
      ))}
    </>
  );
}
