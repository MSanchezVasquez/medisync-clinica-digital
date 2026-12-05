import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping, PCFShadowMap } from 'three';
import { createXRStore, useXRSessionModeSupported, XR, XROrigin } from '@react-three/xr';
import { useAnimatedTraslado } from '../../hooks/useAnimatedTraslado';
import { LimiteEscena } from './LimiteEscena';
import { ArquitecturaUci, BastidorUci } from './ArquitecturaUci';
import { ControlesUci } from './ControlesUci';
import { BarandasUci, InstrumentalUci, MonitorUci } from './EquipoUci';
import { ColchonArticulado, PacienteEscena, RuedasUci } from './PacienteEscenaUci';
import { PersonalUci, Enfermeria } from './PersonalUci';
import { TrasladoEscenaUci } from './TrasladoEscenaUci';
import { GaleriaPersonajes } from './GaleriaPersonajes';
import {
  centroCama,
  centroZ,
  posicionPuesto,
  tiemposTraslado,
  type PuntoUci,
} from './navegacionUci';
import type {
  CamaEscenaUci,
  EstadoDatosSala,
  MedicionEscenaUci,
  TrasladoUci,
  VistaEscenaUci,
} from './tiposEscenaUci';

type Props = {
  camas: CamaEscenaUci[];
  estadoSala: EstadoDatosSala;
  numero: number;
  vista: VistaEscenaUci;
  suave: boolean;
  traslado?: TrasladoUci;
  medicion?: MedicionEscenaUci;
  alElegir: (n: number) => void;
};

const visor = createXRStore({ emulate: false, enterGrantedSession: false });

function PlazaClinica({
  cama,
  estadoSala,
  seleccionada,
  suave,
  movimiento,
  t,
  medicion,
  alElegir,
}: {
  cama: CamaEscenaUci;
  estadoSala: EstadoDatosSala;
  seleccionada: boolean;
  suave: boolean;
  movimiento?: TrasladoUci;
  t: number;
  medicion?: MedicionEscenaUci;
  alElegir: (n: number) => void;
}) {
  const entrando = movimiento?.tipo === 'ingreso';
  const saliendo = movimiento?.tipo === 'egreso';
  const lateral = !!movimiento && t >= tiemposTraslado.llegada && t < tiemposTraslado.conexion;
  const ocupante = entrando ? movimiento.ingreso : cama.ingreso;
  const paciente =
    entrando && t < tiemposTraslado.colchón
      ? null
      : saliendo
        ? t < tiemposTraslado.asistencia
          ? movimiento.ingreso
          : cama.ingreso
        : ocupante;
  const respaldo = paciente && !lateral ? Math.PI / 6 : 0;
  const conectando = !!entrando && t < tiemposTraslado.conexion;
  const alta = paciente?.estado === 'EGRESADO';
  const lectura = paciente && !alta && paciente.id === cama.ingreso?.id ? cama.lectura : null;

  return (
    <group
      name={'puesto-uci-' + cama.numero}
      position={[centroCama(cama.numero), 0, centroZ]}
      onClick={(e) => {
        e.stopPropagation();
        alElegir(cama.numero);
      }}
    >
      <BastidorUci seleccionada={seleccionada} />
      <RuedasUci />
      <ColchonArticulado angulo={respaldo} />
      <BarandasUci baja={lateral} />
      <InstrumentalUci />
      <MonitorUci
        cama={{
          ...cama,
          ingreso: paciente,
          lectura,
          senal: paciente && !alta ? cama.senal : 'EN_ESPERA',
        }}
        medicion={medicion}
        suave={suave}
        pendiente={conectando}
        estadoSala={estadoSala}
      />
      {paciente && (
        <PacienteEscena
          ingreso={paciente}
          respaldo={respaldo}
          suave={suave}
          conectado={!conectando}
          pulso={lectura?.pulso ?? paciente.mediciones[0]?.pulso}
        />
      )}
    </group>
  );
}

function PlantaUci({
  camas,
  estadoSala,
  numero,
  vista,
  suave,
  traslado,
  medicion,
  alElegir,
  cargar,
}: Props & { cargar: () => void }) {
  useEffect(cargar, [cargar]);
  const personal = useRef<PuntoUci>(posicionPuesto);
  const t = useAnimatedTraslado(suave ? undefined : traslado);
  const movimiento = traslado && t < tiemposTraslado.fin && !suave ? traslado : undefined;
  const muestras = new URLSearchParams(window.location.search);
  const galeria = muestras.get('debug') === 'escena' ? muestras.get('galeria') : null;

  return (
    <>
      <color attach="background" args={[galeria ? '#b8c9c5' : '#c2d0c7']} />
      <hemisphereLight color="#f0f6ed" groundColor="#758b80" intensity={1.81} />
      <directionalLight
        position={[-3.8, 8.2, 3.6]}
        color="#fff0d5"
        intensity={2.3}
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-13}
        shadow-camera-right={12}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0004}
        shadow-normalBias={0.021}
      />
      <directionalLight position={[8, 5, -2.9]} color="#d9f0eb" intensity={0.42} />
      {galeria === 'cuello' || galeria === 'pulsera' ? (
        <GaleriaPersonajes modo={galeria} parametros={muestras} />
      ) : (
        <>
          <ArquitecturaUci traslado={movimiento ? t : undefined} />
          <ControlesUci vista={vista} numero={numero} suave={suave} objetivoPersonal={personal} />
          {camas.map((cama) => (
            <PlazaClinica
              key={cama.numero}
              cama={cama}
              estadoSala={estadoSala}
              seleccionada={cama.numero === numero}
              suave={suave}
              movimiento={movimiento?.cama === cama.numero ? movimiento : undefined}
              t={t}
              medicion={medicion?.cama === cama.numero ? medicion : undefined}
              alElegir={alElegir}
            />
          ))}
          <Enfermeria medicion={medicion} suave={suave} objetivoRef={personal} />
          <PersonalUci suave={suave} />
          {movimiento && <TrasladoEscenaUci key={movimiento.inicio} traslado={movimiento} />}
        </>
      )}
    </>
  );
}

export function SalaUci3D(props: Props) {
  const aceptaVisor = useXRSessionModeSupported('immersive-vr');
  const [errorVisor, setErrorVisor] = useState(false);
  const [lista, setLista] = useState(false);
  const cargar = useCallback(() => setLista(true), []);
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
          camera={{ position: [0, 8.9, 13], near: 0.08, far: 42 }}
          shadows={{ type: PCFShadowMap }}
          gl={{
            antialias: true,
            toneMapping: NeutralToneMapping,
            alpha: false,
            powerPreference: 'high-performance',
          }}
          dpr={[1, 2]}
        >
          <Suspense fallback={null}>
            <XR store={visor}>
              <XROrigin position={[0, 0, 2.2]} />
              <PlantaUci {...props} cargar={cargar} />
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
