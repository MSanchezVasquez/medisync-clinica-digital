import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping } from 'three';
import type { CamaUci } from '../../services/uciApi';
import { LimiteEscena } from './LimiteEscena';

export function EscenaUci({
  camas,
  numero,
  alElegir,
}: {
  camas: CamaUci[];
  numero: number;
  alElegir: (n: number) => void;
}) {
  return (
    <LimiteEscena
      alternativa={
        <p className="uci-fallback">La escena 3D no está disponible. Selecciona una cama arriba.</p>
      }
    >
      <Canvas
        camera={{ position: [0, 8, 10], fov: 66 }}
        gl={{ antialias: true, toneMapping: NeutralToneMapping }}
        dpr={[1, 1.65]}
        onCreated={({ camera }) => camera.lookAt(0, 0, -2)}
      >
        <color attach="background" args={['#253b42']} />
        <ambientLight intensity={1.8} />
        <directionalLight position={[2, 6, 2]} intensity={2} />
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[24, 15]} />
          <meshStandardMaterial color="#adb8b6" />
        </mesh>
        {camas.map((c) => (
          <group
            key={c.numero}
            position={[(c.numero - 2.5) * 4.4, 0, -2]}
            onClick={() => alElegir(c.numero)}
          >
            <mesh position={[0, 0.35, 0]}>
              <boxGeometry args={[1.4, 0.55, 2.8]} />
              <meshStandardMaterial color={c.numero === numero ? '#4bacad' : '#21616a'} />
            </mesh>
            <mesh position={[0, 0.7, 0]}>
              <boxGeometry args={[1.32, 0.23, 2.65]} />
              <meshStandardMaterial color={c.ingreso ? '#74c7ba' : '#e1e6e1'} />
            </mesh>
          </group>
        ))}
      </Canvas>
    </LimiteEscena>
  );
}
