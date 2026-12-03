import { Suspense, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useReducedMotion } from 'framer-motion';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { nombresEtapas, type Consulta } from '../../services/triajeEstado';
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

function AjustarCalidad({ bajar, movil }: { bajar: () => void; movil: boolean }) {
  const muestra = useRef({ cuadros: 0, segundos: 0, calentamiento: 0, lentas: 0 });
  useFrame((_, delta) => {
    if (document.hidden || delta >= 1) return;
    const actual = muestra.current;
    actual.calentamiento += delta;
    if (actual.calentamiento < 1.5) return;
    actual.cuadros++;
    actual.segundos += delta;
    if (actual.segundos < 0.9) return;
    actual.lentas = actual.cuadros / actual.segundos < (movil ? 28 : 47) ? actual.lentas + 1 : 0;
    actual.cuadros = 0;
    actual.segundos = 0;
    if (actual.lentas >= 2) bajar();
  });
  return null;
}

function ConfirmarCarga({ lista }: { lista: () => void }) {
  const notificada = useRef(false);
  useFrame(({ gl }) => {
    if (!notificada.current && gl.info.render.frame > 0) {
      notificada.current = true;
      lista();
    }
  });
  return null;
}

export default function EstacionTriaje3D({
  consulta,
  pausa,
  ritmo,
  camaraLibre,
  voz,
  ocupado,
}: Props) {
  const reducido = Boolean(useReducedMotion());
  const [movil] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const [calidad, setCalidad] = useState(!movil);
  const [cargada, setCargada] = useState(false);
  const [compatible, setCompatible] = useState(true);
  const alternativa = (
    <div
      role="status"
      className="grid h-full place-items-center bg-slate-800 px-5 text-center text-white"
    >
      <div className="max-w-sm rounded-xl border border-slate-600 bg-slate-900 p-5">
        <p className="text-sm text-slate-300">Escena 3D no disponible</p>
        <p key={consulta.etapa} className="my-2 text-xl font-semibold text-teal-200">
          {nombresEtapas[consulta.etapa]}
        </p>
        <p className="text-sm">Puedes completar la consulta en la Hoja de triaje.</p>
      </div>
    </div>
  );
  return (
    <div
      className="relative h-[20rem] bg-slate-800 sm:h-[27rem] xl:h-[30rem]"
      data-escena={cargada ? 'lista' : compatible ? 'cargando' : 'alternativa'}
    >
      <LimiteEscena alternativa={alternativa} alFallar={() => setCompatible(false)}>
        <Canvas
          shadows={calidad ? { type: PCFShadowMap } : false}
          gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.02, antialias: false }}
          dpr={calidad ? [1, movil ? 1.3 : 2] : 1}
          camera={{ position: [0.4, 4.15, 13], fov: 45, near: 0.1, far: 60 }}
          onCreated={({ camera, gl }) => {
            camera.lookAt(0, 1.04, -1.2);
            const contexto = gl.getContext();
            const ext = contexto.getExtension('WEBGL_debug_renderer_info');
            const dispositivo = ext && contexto.getParameter(ext.UNMASKED_RENDERER_WEBGL);
            if (
              typeof dispositivo === 'string' &&
              /swiftshader|llvmpipe|software/i.test(dispositivo)
            )
              setCalidad(false);
          }}
          fallback={alternativa}
        >
          {calidad && <AjustarCalidad bajar={() => setCalidad(false)} movil={movil} />}
          <SalaClinica altaCalidad={calidad} />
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
            <ConfirmarCarga lista={() => setCargada(true)} />
          </Suspense>
          <MonitorTriaje consulta={consulta} pausa={pausa || reducido} />
          <EfectosTriaje calidad={calidad} />
        </Canvas>
      </LimiteEscena>
      {!cargada && compatible && (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 rounded bg-slate-900/90 px-2 py-1 text-xs text-white"
        >
          Cargando personajes…
        </p>
      )}
      {cargada && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_66%,rgba(15,23,42,0.10))]" />
      )}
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
