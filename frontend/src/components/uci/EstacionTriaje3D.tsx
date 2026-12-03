import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ACESFilmicToneMapping, PCFSoftShadowMap } from 'three';
import type { Consulta } from '../../services/triajeEstado';
import { EfectosTriaje } from './EfectosTriaje';
import { MonitorTriaje, SalaClinica } from './EntornoTriaje';
import { LimiteEscena } from './LimiteEscena';
import { PersonajeTriaje } from './PersonajeTriaje';

type Props = {
  consulta: Consulta;
  pausa: boolean;
  ritmo: number;
  camaraLibre: boolean;
  voz: boolean;
};

export default function EstacionTriaje3D({ consulta, pausa, ritmo }: Props) {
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
          <Suspense fallback={null}>
            <PersonajeTriaje posicion={[-3.44, 0, -1.6]} giro={0.18} pausa={pausa} ritmo={ritmo} />
            <PersonajeTriaje
              posicion={[-7.05, -0.4, -3.07]}
              gesto="sentado"
              giro={0.13}
              fase={0.3}
              uniforme="#894d50"
              piel="#b78966"
              pausa={pausa}
            />
            <PersonajeTriaje
              posicion={[-6.25, -0.4, -3.01]}
              gesto="sentado"
              giro={-0.14}
              fase={1.57}
              uniforme="#846840"
              pausa={pausa}
            />
            <PersonajeTriaje
              posicion={[-5.44, -0.4, -3.11]}
              gesto="sentado"
              giro={0.3}
              fase={2.07}
              uniforme="#53567a"
              piel="#955f51"
              pausa={pausa}
            />
            {consulta.etapa !== 'espera' && (
              <PersonajeTriaje
                posicion={[-5.6, 0, 0.6]}
                giro={0.34}
                uniforme="#524686"
                pausa={pausa}
                ritmo={ritmo}
              />
            )}
          </Suspense>
          <MonitorTriaje consulta={consulta} pausa={pausa} />
          <EfectosTriaje calidad />
        </Canvas>
      </LimiteEscena>
    </div>
  );
}
