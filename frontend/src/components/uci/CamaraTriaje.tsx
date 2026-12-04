import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CatmullRomCurve3, MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { Consulta, Etapa, Urgencia } from '../../services/triajeEstado';
import { escenaEn, limitarCamara } from './navegacionTriaje';

type Punto = [number, number, number];
type Vista = { posicion: Punto; mirar: Punto; fov: number };
const vistas: Record<Etapa, Vista> = {
  espera: { posicion: [0.15, 3.6, 6.05], mirar: [-0.25, 1.1, -1.45], fov: 63 },
  llegada: { posicion: [-4.42, 2.6, 5.44], mirar: [-5.53, 1.0, 1.15], fov: 56 },
  identificacion: { posicion: [-1.22, 2.35, 4.28], mirar: [-3.39, 1.18, -0.31], fov: 38 },
  antropometria: { posicion: [-0.87, 4.65, 3.32], mirar: [-0.55, 0.79, 0.39], fov: 35 },
  entrevista: { posicion: [4.57, 2.15, 4.9], mirar: [2.03, 1.06, 0.13], fov: 37 },
  evaluando: { posicion: [4.8, 2.1, 3.09], mirar: [2.74, 1.14, -0.65], fov: 36 },
  resultado: { posicion: [2.92, 2.08, 3.72], mirar: [1.72, 1.0, 0.18], fov: 36 },
  derivacion: { posicion: [4.54, 2.65, 5.45], mirar: [3.78, 1.14, -0.8], fov: 44 },
  fin: { posicion: [4.54, 2.65, 5.45], mirar: [3.78, 1.14, -0.8], fov: 44 },
};
const vistasDestino: Record<Urgencia, Vista> = {
  ALTA: { posicion: [5.7, 3.1, 5.82], mirar: [5.58, 0.98, -0.7], fov: 52 },
  MEDIA: { posicion: [3.2, 2.48, 2.88], mirar: [4.34, 1.2, -2.08], fov: 43 },
  BAJA: { posicion: [-1.86, 2.42, 4.2], mirar: [-4.52, 1.02, -2.26], fov: 45 },
  NULA: { posicion: [-3.22, 2.62, 4.1], mirar: [-6.0, 1.09, -0.43], fov: 44 },
};
const teclasMovimiento = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);
function suavizar(t: number) {
  return t * t * (3 - 2 * t);
}

export function CamaraTriaje({
  consulta,
  libre,
  reducido,
}: {
  consulta: Consulta;
  libre: boolean;
  reducido: boolean;
}) {
  const obtenerEscena = useThree((estado) => estado.get);
  const teclas = useRef(new Set<string>());
  const paso = useRef<string | undefined>(undefined);
  const mirada = useRef(new Vector3(0, 1.1, -1.45));
  const origenMirada = useRef(new Vector3());
  const curva = useRef<CatmullRomCurve3 | null>(null);
  const desdeFov = useRef(46);
  const temporal = useRef(new Vector3());

  useEffect(() => {
    const { camera, gl } = obtenerEscena();
    const canvas = gl.domElement;
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute(
      'aria-label',
      'Escena 3D del triaje. En cámara libre usa WASD o flechas para moverte.'
    );
    if (!libre) return;
    camera.rotation.reorder('YXZ');
    let presionado: number | undefined;
    const foco = (e: PointerEvent) => {
      if (e.isPrimary && e.button === 0) {
        presionado = e.pointerId;
        canvas.focus({ preventScroll: true });
      }
    };
    const mover = (e: PointerEvent) => {
      if (e.pointerId !== presionado) return;
      camera.rotation.x = MathUtils.clamp(camera.rotation.x - e.movementY * 0.0035, -1.1, 1.0);
      camera.rotation.y -= e.movementX * 0.0035;
    };
    const soltar = (e: PointerEvent) => {
      if (e.pointerId === presionado) presionado = undefined;
    };
    const bajar = (e: KeyboardEvent) => {
      if (teclasMovimiento.has(e.code)) {
        e.preventDefault();
        teclas.current.add(e.code);
      }
    };
    const subir = (e: KeyboardEvent) => teclas.current.delete(e.code);
    const limpiar = () => {
      presionado = undefined;
      teclas.current.clear();
    };
    canvas.addEventListener('pointerdown', foco);
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    canvas.addEventListener('keydown', bajar);
    window.addEventListener('keyup', subir);
    canvas.addEventListener('blur', limpiar);
    window.addEventListener('blur', limpiar);
    return () => {
      limpiar();
      canvas.removeEventListener('pointerdown', foco);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      canvas.removeEventListener('keydown', bajar);
      window.removeEventListener('keyup', subir);
      canvas.removeEventListener('blur', limpiar);
      window.removeEventListener('blur', limpiar);
    };
  }, [libre, obtenerEscena]);

  useFrame(({ camera, size }, delta) => {
    if (libre) {
      paso.current = undefined;
      const v = teclas.current;
      const longitudinal =
        Number(v.has('KeyW') || v.has('ArrowUp')) - Number(v.has('KeyS') || v.has('ArrowDown'));
      const lateral =
        Number(v.has('KeyD') || v.has('ArrowRight')) - Number(v.has('KeyA') || v.has('ArrowLeft'));
      const avance = Math.min(delta, 0.05) * 2.4;
      if (longitudinal || lateral) {
        const origen = camera.position.toArray();
        camera.translateX(avance * lateral);
        camera.translateZ(-avance * longitudinal);
        const { entrada, emergencia } = escenaEn(consulta, reducido);
        camera.position.set(
          ...limitarCamara(origen, camera.position.toArray(), entrada, emergencia)
        );
      }
      return;
    }
    const { etapa, resultado, transcurrido } = consulta;
    const vista =
      (etapa === 'derivacion' || etapa === 'fin') && resultado
        ? vistasDestino[resultado.urgencia]
        : vistas[etapa];
    const clave =
      etapa + (etapa === 'derivacion' || etapa === 'fin' ? (resultado?.urgencia ?? '') : '');
    const camara = camera as PerspectiveCamera;
    const aumento = size.width / size.height < 1.05 ? 8 : 0;
    if (paso.current !== clave) {
      const inicio = camera.position.clone();
      const fin = new Vector3(...vista.posicion);
      const arco = inicio.clone().lerp(fin, 0.45);
      arco.y += etapa === 'llegada' ? 0.75 : 0.35;
      curva.current = new CatmullRomCurve3([inicio, arco, fin]);
      origenMirada.current.copy(mirada.current);
      desdeFov.current = camara.fov;
      paso.current = clave;
    }
    const fijo =
      reducido || Boolean(consulta.escenaRestaurada) || etapa === 'espera' || etapa === 'fin';
    const avance = fijo
      ? 1
      : suavizar(
          Math.min(
            1,
            transcurrido / (etapa === 'llegada' ? 3600 : etapa === 'derivacion' ? 4100 : 980)
          )
        );
    if (curva.current) camera.position.copy(curva.current.getPoint(avance, temporal.current));
    temporal.current.set(...vista.mirar);
    if (etapa === 'derivacion' && !reducido) {
      const { camilla, paciente } = escenaEn(consulta);
      const objetivo = camilla?.posicion ?? paciente?.posicion;
      if (objetivo) temporal.current.set(objetivo[0], 0.94, objetivo[2]);
    }
    mirada.current
      .copy(origenMirada.current)
      .lerp(temporal.current, etapa === 'derivacion' ? Math.max(0.72, avance) : avance);
    camera.lookAt(mirada.current);
    const fov = MathUtils.lerp(desdeFov.current, vista.fov + aumento, avance);
    if (Math.abs(camara.fov - fov) > 0.05) {
      camara.fov = fov;
      camara.updateProjectionMatrix();
    }
  });
  return null;
}
