import { useMemo } from 'react';
import { BufferGeometry, Vector3 } from 'three';
import type { Consulta } from '../../services/triajeEstado';
import {
  anclas,
  escenaEn,
  obstaculos,
  placaTallimetro,
  puertas,
  recorridos,
  type Punto,
} from './navegacionTriaje';

function Guía({ puntos }: { puntos: Punto[] }) {
  const segmentos = useMemo(() => puntos.slice(1).flatMap((p, i) => [puntos[i], p]), [puntos]);
  return (
    <lineSegments>
      <bufferGeometry
        onUpdate={(geometry: BufferGeometry) => {
          geometry.setFromPoints(
            segmentos.map(([x, y, z]) => new Vector3(x, Math.max(0.035, y), z))
          );
        }}
      />
      <lineBasicMaterial color="#10edba" depthTest={false} transparent opacity={0.92} />
    </lineSegments>
  );
}

export function MarcadoresSala({ consulta }: { consulta: Consulta }) {
  const escena = escenaEn(consulta);
  const placa =
    consulta.etapa === 'antropometria' && consulta.medir
      ? [placaTallimetro(consulta.transcurrido / 1000, consulta.paciente.altura)]
      : [];
  const actores = [escena.paciente, escena.enfermera, escena.camillero, ...escena.personas].filter(
    (actor) => !!actor
  );
  return (
    <group name="Diagnóstico de colisiones">
      {[...obstaculos, ...puertas(escena.entrada, escena.emergencia), ...placa].map((caja) => (
        <mesh position={caja.centro} key={caja.nombre} name={caja.nombre}>
          <boxGeometry args={caja.tamaño} />
          <meshBasicMaterial
            color="#fb5266"
            wireframe
            depthTest={false}
            transparent
            opacity={0.64}
          />
        </mesh>
      ))}
      {Object.entries(recorridos).map(([nombre, puntos]) => (
        <Guía key={nombre} puntos={puntos} />
      ))}
      {Object.entries(anclas).map(([nombre, p]) => (
        <mesh key={nombre} name={nombre} position={[p[0], p[1] + 0.08, p[2]]}>
          <sphereGeometry args={[0.075, 10, 6]} />
          <meshBasicMaterial color="#f9e485" depthTest={false} />
        </mesh>
      ))}
      {actores.map((actor) => (
        <mesh
          key={actor.nombre}
          position={[actor.posicion[0], actor.posicion[1] + 0.85, actor.posicion[2]]}
        >
          <capsuleGeometry args={[0.25, 1.2, 4, 8]} />
          <meshBasicMaterial
            color="#8fd9ff"
            wireframe
            depthTest={false}
            transparent
            opacity={0.48}
          />
        </mesh>
      ))}
    </group>
  );
}
