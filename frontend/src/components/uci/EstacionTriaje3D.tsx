import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { useReducedMotion } from 'framer-motion';
import { ACESFilmicToneMapping, PCFSoftShadowMap } from 'three';
import type { Consulta } from '../../services/triajeEstado';
import { CamaraTriaje } from './CamaraTriaje';
import { CoreografiaTriaje } from './CoreografiaTriaje';
import { EfectosTriaje } from './EfectosTriaje';
import { MonitorTriaje, SalaClinica } from './EntornoTriaje';
import { LimiteEscena } from './LimiteEscena';

type Props = {
  consulta: Consulta;
  pausa: boolean;
  ritmo: number;
  camaraLibre: boolean;
  voz: boolean;
  ocupado: boolean;
};

export default function EstacionTriaje3D({
  consulta,
  pausa,
  ritmo,
  camaraLibre,
  voz,
  ocupado,
}: Props) {
  const reducido = Boolean(useReducedMotion());
  const alternativa = (
    <p
      role="status"
      className="grid h-full min-h-64 place-items-center bg-slate-800 px-5 text-center text-sm text-white"
    >
      Escena 3D no disponible. La Hoja de triaje permanece activa.
    </p>
  );
  return (
    <div className="relative h-[20rem] bg-slate-800 sm:h-[27rem] xl:h-[30rem]">
      <LimiteEscena alternativa={alternativa}>
        <Canvas
          shadows={{ type: PCFSoftShadowMap }}
          gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.02, antialias: false }}
          dpr={[1, 2]}
          camera={{ position: [0.4, 4.15, 13], fov: 45, near: 0.1, far: 60 }}
          onCreated={({ camera }) => camera.lookAt(0, 1.04, -1.2)}
          fallback={alternativa}
        >
          <SalaClinica altaCalidad />
          <CamaraTriaje consulta={consulta} libre={camaraLibre} reducido={reducido} />
          <Suspense fallback={null}>
            <CoreografiaTriaje
              consulta={consulta}
              voz={voz}
              pausa={pausa}
              ritmo={ritmo}
              reducido={reducido}
              ocupado={ocupado}
            />
          </Suspense>
          <MonitorTriaje consulta={consulta} pausa={pausa || reducido} />
          <EfectosTriaje calidad />
        </Canvas>
      </LimiteEscena>
      {reducido && (
        <p
          key={consulta.etapa}
          className="pointer-events-none absolute bottom-3 left-3 rounded bg-slate-900/90 px-2 py-1 text-xs text-white"
        >
          Cámara sin movimiento
        </p>
      )}
    </div>
  );
}
