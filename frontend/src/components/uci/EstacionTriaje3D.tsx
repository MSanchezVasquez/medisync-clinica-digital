import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useReducedMotion } from 'framer-motion';
import { NeutralToneMapping, PCFShadowMap, SRGBColorSpace, type PerspectiveCamera } from 'three';
import { nombresEtapas, type Consulta } from '../../services/triajeEstado';
import { CamaraTriaje } from './CamaraTriaje';
import { CoreografiaTriaje } from './CoreografiaTriaje';
import { EfectosTriaje } from './EfectosTriaje';
import { MonitorTriaje, SalaClinica } from './EntornoTriaje';
import { LimiteEscena } from './LimiteEscena';
import { MarcadoresSala } from './MarcadoresSala';

type Props = {
  consulta: Consulta;
  pausa: boolean;
  ritmo: number;
  camaraLibre: boolean;
  voz: boolean;
  ocupado: boolean;
  depurar?: boolean;
};

type Calidad = 'completa' | 'básica' | 'crítica';

function AjustarCalidad({
  calidad,
  limite,
  cambiar,
  software,
}: {
  calidad: Calidad;
  limite: Calidad;
  cambiar: (calidad: Calidad) => void;
  software: boolean;
}) {
  const muestra = useRef({ cuadros: 0, segundos: 0, calentamiento: 0, lentas: 0, buenas: 0 });
  useFrame((_, delta) => {
    if (document.hidden || delta >= 1) return;
    const actual = muestra.current;
    actual.calentamiento += delta;
    if (actual.calentamiento < 1.5) return;
    actual.cuadros++;
    actual.segundos += delta;
    if (actual.segundos < 0.9) return;
    const fps = actual.cuadros / actual.segundos;
    actual.lentas = fps < (calidad === 'completa' ? 38 : software ? 9 : 15) ? actual.lentas + 1 : 0;
    actual.buenas = fps >= (software ? 13 : 50) ? actual.buenas + 1 : 0;
    actual.cuadros = 0;
    actual.segundos = 0;
    if (actual.lentas >= 3 || actual.buenas >= 6) {
      if (actual.lentas >= 3 && calidad !== 'crítica')
        cambiar(calidad === 'completa' ? 'básica' : 'crítica');
      if (actual.buenas >= 6 && calidad !== limite)
        cambiar(calidad === 'crítica' ? 'básica' : limite);
      actual.lentas = 0;
      actual.buenas = 0;
    }
  });
  return null;
}

function CadenciaLimitada() {
  const redibujar = useThree((estado) => estado.invalidate);
  useEffect(() => {
    const timer = window.setInterval(() => redibujar(), 65);
    return () => window.clearInterval(timer);
  }, [redibujar]);
  return null;
}

function AjustarLienzo({ dpr }: { dpr: number }) {
  const obtenerEscena = useThree((estado) => estado.get);
  useEffect(() => {
    const { gl, camera } = obtenerEscena();
    const marco = gl.domElement.parentElement;
    if (!marco) return;
    const actualizar = () => {
      const ancho = Math.max(1, marco.clientWidth);
      const alto = Math.max(1, marco.clientHeight);
      gl.setPixelRatio(dpr);
      gl.setSize(ancho, alto, false);
      const perspectiva = camera as PerspectiveCamera;
      perspectiva.aspect = ancho / alto;
      perspectiva.updateProjectionMatrix();
    };
    const observador = new ResizeObserver(actualizar);
    observador.observe(marco);
    actualizar();
    return () => observador.disconnect();
  }, [dpr, obtenerEscena]);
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
  depurar,
}: Props) {
  const reducido = Boolean(useReducedMotion());
  const [movil] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const [limite, setLimite] = useState<Calidad>(movil ? 'básica' : 'completa');
  const [calidad, setCalidad] = useState<Calidad>(limite);
  const [software, setSoftware] = useState(false);
  const dprBase = Math.min(window.devicePixelRatio || 1, 2);
  const dpr = calidad === 'crítica' ? Math.min(dprBase, 1.25) : dprBase;
  const alta = calidad === 'completa';
  const limitarCuadros = software || calidad === 'crítica';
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
      className="absolute inset-0 bg-slate-800"
      data-escena={cargada ? 'lista' : compatible ? 'cargando' : 'alternativa'}
    >
      <LimiteEscena alternativa={alternativa} alFallar={() => setCompatible(false)}>
        <Canvas
          shadows={alta ? { type: PCFShadowMap } : false}
          gl={{
            toneMapping: NeutralToneMapping,
            toneMappingExposure: 1,
            outputColorSpace: SRGBColorSpace,
            antialias: true,
          }}
          dpr={dpr}
          frameloop={limitarCuadros ? 'demand' : 'always'}
          camera={{ position: [0.2, 3.6, 6.05], fov: 58, near: 0.1, far: 60 }}
          onCreated={({ camera, gl }) => {
            camera.lookAt(0, 1.04, -1.2);
            const contexto = gl.getContext();
            const ext = contexto.getExtension('WEBGL_debug_renderer_info');
            const dispositivo = ext && contexto.getParameter(ext.UNMASKED_RENDERER_WEBGL);
            if (
              typeof dispositivo === 'string' &&
              /swiftshader|llvmpipe|software/i.test(dispositivo)
            ) {
              setLimite('básica');
              setCalidad('básica');
              setSoftware(true);
            }
          }}
          fallback={alternativa}
        >
          <AjustarLienzo dpr={dpr} />
          <AjustarCalidad
            calidad={calidad}
            limite={limite}
            cambiar={setCalidad}
            software={software}
          />
          {limitarCuadros && <CadenciaLimitada />}
          <SalaClinica altaCalidad={alta} />
          {depurar && <MarcadoresSala consulta={consulta} />}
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
          <EfectosTriaje calidad={alta} />
        </Canvas>
      </LimiteEscena>
      {!cargada && compatible && (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute bottom-11 right-3 rounded bg-slate-900/90 px-2 py-1 text-xs text-white"
        >
          Cargando personajes…
        </p>
      )}
      {reducido && (
        <p
          key={consulta.etapa}
          className="pointer-events-none absolute bottom-11 left-3 rounded bg-slate-900/90 px-2 py-1 text-xs text-white"
        >
          Cámara sin movimiento
        </p>
      )}
    </div>
  );
}
