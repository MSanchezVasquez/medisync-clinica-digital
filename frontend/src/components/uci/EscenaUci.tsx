import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MathUtils, NeutralToneMapping, PCFShadowMap, type Group } from 'three';
import { createXRStore, useXRSessionModeSupported, XR, XROrigin } from '@react-three/xr';
import type { CamaUci } from '../../services/uciApi';
import { tiemposUci } from '../../services/remedicionUci';
import { useAnimatedTraslado } from '../../hooks/useAnimatedTraslado';
import { LimiteEscena } from './LimiteEscena';
import { BarraUci, CajaUci, EntornoUci } from './EntornoUci';
import { ControlesUci } from './ControlesUci';
import { BarandasUci, InstrumentalUci, MonitorUci } from './EquipoUci';
import { ColchonArticulado, PacienteEscena, RuedasUci } from './PacienteEscenaUci';
import { PersonajeTriaje } from './PersonajeTriaje';
import { TrasladoEscenaUci } from './TrasladoEscenaUci';
import {
  centroCama,
  centroZ,
  posicionPuesto,
  recorrerUci,
  rutaEnfermeria,
  rutaRondaUci,
  tiemposTraslado,
  type PuntoUci,
} from './navegacionUci';
import type { MedicionEscenaUci, TrasladoUci, VistaEscenaUci } from './tiposEscenaUci';

function Enfermeria({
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
    fase === 'LISTO' || fase === 'SOLICITADA'
      ? 0
      : enCamino
        ? (transcurrido - tiemposUci.salida) / (tiemposUci.llegada - tiemposUci.salida)
        : regreso
          ? avanceRegreso * (1 - (transcurrido - inicioRegreso) / tiemposUci.regreso)
          : 1;
  const enCama = fase !== 'LISTO' && fase !== 'SOLICITADA';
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
        pausa={suave}
        gesto={
          movimiento && !suave
            ? 'caminar'
            : manos
              ? 'señalar'
              : fase === 'SOLICITADA'
                ? 'levantarse'
                : 'idle_respirando'
        }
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

function PersonalFondo({ suave }: { suave: boolean }) {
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
        gesto={suave ? 'idle_respirando' : 'entregar_documento'}
        pausa={suave}
        manos={[0.96, 0.39]}
      />
      <group ref={ronda} position={rutaRondaUci[0]}>
        <PersonajeTriaje
          posicion={[0, 0, 0]}
          escala={0.89}
          uniforme="#3d7d70"
          gesto={suave ? 'idle_respirando' : 'caminar'}
          ritmo={0.76}
          pausa={suave}
        />
      </group>
    </>
  );
}

function SalaEscena({
  camas,
  numero,
  vista,
  suave,
  traslado,
  medicion,
  alElegir,
  alCargar,
}: Props & { alCargar: () => void }) {
  useEffect(alCargar, [alCargar]);
  const objetivoRef = useRef<PuntoUci>(posicionPuesto);
  const t = useAnimatedTraslado(suave ? undefined : traslado);
  const enTraslado = !!traslado && t < tiemposTraslado.fin;
  return (
    <>
      <color attach="background" args={['#455d60']} />
      <hemisphereLight color="#eff6f4" groundColor="#798e86" intensity={2.02} />
      <directionalLight
        position={[-3.9, 7.5, 3.4]}
        intensity={2.45}
        color="#fff3d9"
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.00045}
        shadow-normalBias={0.025}
      />
      <EntornoUci />
      <ControlesUci vista={vista} numero={numero} suave={suave} objetivoPersonal={objetivoRef} />
      {camas.map((original) => {
        const mov = enTraslado && traslado.cama === original.numero ? traslado : undefined;
        const cama =
          mov?.tipo === 'ingreso' && !original.ingreso
            ? { ...original, ingreso: mov.ingreso }
            : original;
        const saliendo = mov?.tipo === 'egreso';
        const entrando = mov?.tipo === 'ingreso';
        const lateral = !!mov && t >= tiemposTraslado.llegada && t < tiemposTraslado.conexion;
        const ingreso =
          entrando && t < tiemposTraslado.colchón
            ? null
            : saliendo && t < tiemposTraslado.asistencia
              ? mov.ingreso
              : saliendo && cama.ingreso?.id === mov.ingreso.id
                ? null
                : cama.ingreso;
        const asignada = ingreso && !lateral;
        const altura = asignada ? Math.PI / 6 : 0;
        const pulso = cama.lectura?.pulso ?? ingreso?.mediciones[0]?.pulso;
        const proceso = medicion?.cama === cama.numero ? medicion : undefined;
        return (
          <group
            key={cama.numero}
            position={[centroCama(cama.numero), 0, centroZ]}
            onClick={(e) => {
              e.stopPropagation();
              alElegir(cama.numero);
            }}
          >
            <CajaUci pos={[0, 0.261, 0]} tam={[0.98, 0.19, 2.5]} color="#43696c" />
            <CajaUci pos={[0, 0.46, 0]} tam={[0.72, 0.29, 1.42]} color="#7a9294" />
            <BarraUci pos={[-0.37, 0.46, 0]} alto={0.34} radio={0.045} />
            <CajaUci pos={[0, 0.74, 1.42]} tam={[1.4, 0.53, 0.1]} color="#90aea9" />
            <CajaUci pos={[0, 0.76, -1.43]} tam={[1.39, 0.59, 0.1]} color="#789b97" />
            <CajaUci
              pos={[0, 0.79, 1.484]}
              tam={[0.48, 0.13, 0.026]}
              color={numero === cama.numero ? '#2ca6a0' : '#618689'}
              brillo={numero === cama.numero}
            />
            <RuedasUci />
            <ColchonArticulado angulo={altura} />
            <BarandasUci baja={lateral} />
            <InstrumentalUci />
            <MonitorUci
              cama={
                saliendo && !ingreso
                  ? { ...cama, ingreso: null, lectura: null, senal: 'EN_ESPERA' }
                  : cama
              }
              medicion={proceso}
              suave={suave}
              pendiente={!!entrando && t < tiemposTraslado.conexion}
            />
            {ingreso && (
              <PacienteEscena
                ingreso={ingreso}
                respaldo={altura}
                suave={suave}
                conectado={!entrando || t >= tiemposTraslado.colchón + 720}
                pulso={pulso}
              />
            )}
          </group>
        );
      })}
      <Enfermeria medicion={medicion} suave={suave} objetivoRef={objetivoRef} />
      <PersonalFondo suave={suave} />
      {enTraslado && <TrasladoEscenaUci key={traslado.inicio} traslado={traslado} />}
    </>
  );
}

type Props = {
  camas: CamaUci[];
  numero: number;
  vista: VistaEscenaUci;
  suave: boolean;
  traslado?: TrasladoUci;
  medicion?: MedicionEscenaUci;
  alElegir: (n: number) => void;
};

const visor = createXRStore({ emulate: false, enterGrantedSession: false });

export function EscenaUci(props: Props) {
  const aceptaVisor = useXRSessionModeSupported('immersive-vr');
  const [errorVisor, setErrorVisor] = useState(false);
  const [lista, setLista] = useState(false);
  const alCargar = useCallback(() => setLista(true), []);
  return (
    <LimiteEscena
      alternativa={
        <p className="uci-fallback">La escena 3D no está disponible. Selecciona una cama arriba.</p>
      }
    >
      <div className="uci-canvas" data-uci-3d={lista ? 'lista' : 'cargando'}>
        {!lista && (
          <p className="uci-fallback" role="status">
            Cargando sala 3D…
          </p>
        )}
        <Canvas
          camera={{ position: [0, 8.2, 11.6], near: 0.13, far: 41 }}
          shadows={{ type: PCFShadowMap }}
          gl={{
            antialias: true,
            toneMapping: NeutralToneMapping,
            alpha: false,
            powerPreference: 'high-performance',
          }}
          dpr={[1, 1.65]}
          onCreated={({ camera }) => camera.lookAt(0, 0.25, -1.47)}
        >
          <Suspense fallback={null}>
            <XR store={visor}>
              <XROrigin position={[0, 0, 2.2]} />
              <SalaEscena {...props} alCargar={alCargar} />
            </XR>
          </Suspense>
        </Canvas>
      </div>
      {aceptaVisor && (
        <button
          type="button"
          className="uci-visor"
          title="Abrir en visor VR"
          aria-label="Abrir en visor VR"
          onClick={() => {
            setErrorVisor(false);
            void visor.enterVR().catch(() => setErrorVisor(true));
          }}
        >
          <svg
            viewBox="0 0 24 24"
            width="19"
            height="19"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            aria-hidden="true"
          >
            <path d="M3 7h18v10h-6l-3-3-3 3H3zM7 12h1m8 0h1" />
          </svg>
        </button>
      )}
      {errorVisor && (
        <p className="uci-traslado" role="status">
          No se pudo iniciar el visor.
        </p>
      )}
    </LimiteEscena>
  );
}
