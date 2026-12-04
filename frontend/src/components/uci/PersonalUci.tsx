import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, type Group } from 'three';
import { tiemposUci } from '../../services/remedicionUci';
import { CajaUci } from './EntornoUci';
import { PersonajeTriaje } from './PersonajeTriaje';
import { recorrerUci, rutaEnfermeria, rutaRondaUci, type PuntoUci } from './navegacionUci';
import type { MedicionEscenaUci } from './tiposEscenaUci';

export function Enfermeria({
  medicion,
  suave,
  objetivoRef,
}: {
  medicion?: MedicionEscenaUci;
  suave: boolean;
  objetivoRef: React.RefObject<PuntoUci>;
}) {
  const {
    fase = 'LISTO',
    cama = 1,
    transcurrido = 0,
    regresoDesde,
    avanceRegreso = 1,
  } = medicion ?? {};
  const enCamino = fase === 'ENFERMERA_EN_CAMINO';
  const regreso = fase === 'REGRESANDO';
  const manos = fase === 'COLOCANDO_SENSORES' || fase === 'MIDIENDO';
  const ruta = rutaEnfermeria(cama);
  const movimiento = enCamino || regreso;
  const inicioRegreso = regresoDesde ?? transcurrido;
  const avance =
    fase === 'LISTO'
      ? 0
      : enCamino
        ? (transcurrido - tiemposUci.salida) / (tiemposUci.llegada - tiemposUci.salida)
        : regreso
          ? avanceRegreso * (1 - (transcurrido - inicioRegreso) / tiemposUci.regreso)
          : 1;
  const enCama = fase !== 'LISTO';
  const fichaRuta = recorrerUci(ruta, suave ? Number(enCama && !regreso) : avance);
  useFrame(() => {
    objetivoRef.current = fichaRuta.posicion;
  });

  const medirTemperatura = manos && transcurrido < tiemposUci.temperatura;
  const junto = enCama && !movimiento && !suave;
  return (
    <group>
      <PersonajeTriaje
        posicion={fichaRuta.posicion}
        giro={
          movimiento && !suave
            ? fichaRuta.giro + (regreso ? Math.PI : 0)
            : enCama
              ? Math.PI / 2
              : 0.1
        }
        escala={0.98}
        uniforme="#206b67"
        papel="enfermería"
        pausa={suave}
        gesto={movimiento && !suave ? 'caminar' : manos ? 'señalar' : 'idle_respirando'}
        ritmo={Math.min(2.3, Math.max(0.75, fichaRuta.distancia / 5.1))}
        manos={junto && manos ? [medirTemperatura ? 1.32 : 1.06, 0.39] : undefined}
      />
      {junto && manos && (
        <group
          position={[
            fichaRuta.posicion[0] + 0.45,
            medirTemperatura ? 1.26 : 1.01,
            fichaRuta.posicion[2] - 0.14,
          ]}
        >
          <CajaUci
            pos={[0.03, 0, 0]}
            tam={medirTemperatura ? [0.16, 0.048, 0.047] : [0.063, 0.037, 0.05]}
            color="#e4eadd"
          />
          {medirTemperatura && fase === 'MIDIENDO' && (
            <mesh position={[0.37, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <coneGeometry args={[0.044, 0.61, 12]} />
              <meshBasicMaterial color="#ed7565" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}

export function PersonalUci({ suave }: { suave: boolean }) {
  const ronda = useRef<Group>(null);
  useFrame(({ clock }, delta) => {
    if (!ronda.current || suave) return;
    const { posicion, giro } = recorrerUci(rutaRondaUci, (clock.elapsedTime % 5.1) / 5.1);
    ronda.current.position.set(...posicion);
    const diferencia =
      MathUtils.euclideanModulo(giro - ronda.current.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
    ronda.current.rotation.y += diferencia * Math.min(1, delta * 10);
  });
  return (
    <>
      <PersonajeTriaje
        posicion={[-0.48, 0, 4.02]}
        giro={0.1}
        escala={0.93}
        uniforme="#32627d"
        papel="personal de fondo"
        gesto={suave ? 'idle_respirando' : 'entregar_documento'}
        pausa={suave}
        manos={[0.96, 0.39]}
      />
      <group ref={ronda} position={rutaRondaUci[0]}>
        <PersonajeTriaje
          posicion={[0, 0, 0]}
          escala={0.89}
          uniforme="#3d7d70"
          papel="personal de ronda"
          gesto={suave ? 'idle_respirando' : 'caminar'}
          ritmo={0.76}
          pausa={suave}
        />
      </group>
    </>
  );
}
