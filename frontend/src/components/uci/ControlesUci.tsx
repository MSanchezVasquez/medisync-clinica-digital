import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';

import { centroCama, libreEnUci, type PuntoUci } from './navegacionUci';
import type { VistaEscenaUci } from './tiposEscenaUci';

const teclasMovimiento = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
]);

const inicial = new Vector3(0, 8.9, 13);
export function ControlesUci({
  vista,
  numero,
  suave,
  objetivoPersonal,
}: {
  vista: VistaEscenaUci;
  numero: number;
  suave: boolean;
  objetivoPersonal: React.RefObject<PuntoUci>;
}) {
  const { camera, gl, size } = useThree();
  const teclas = useRef(new Set<string>());
  const destino = useRef(new Vector3());
  const foco = useRef(new Vector3());
  const matriz = useRef(new Matrix4());
  const giro = useRef(new Quaternion());
  const primera = useRef(true);

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || size.width === 0 || size.height === 0) return;
    const aspecto = size.width / size.height;
    const minHorizontal = vista === 'general' ? 36 : 23;
    const tangente = Math.max(
      Math.tan(MathUtils.degToRad(23)),
      Math.tan(MathUtils.degToRad(minHorizontal)) / aspecto
    );
    camera.setFocalLength(camera.getFilmHeight() / (2 * tangente));
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, vista]);
  useEffect(() => {
    const canvas = gl.domElement;
    let puntero: { id: number; x: number; y: number } | undefined;

    const enfocar = (event: PointerEvent) => {
      if (vista !== 'libre' || !event.isPrimary || event.button !== 0 || gl.xr.isPresenting) return;
      canvas.focus({ preventScroll: true });
      puntero = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };

    const mirar = (event: PointerEvent) => {
      if (!puntero || event.pointerId !== puntero.id || gl.xr.isPresenting) return;
      const dx = event.clientX - puntero.x;
      const dy = event.clientY - puntero.y;
      puntero = { id: event.pointerId, x: event.clientX, y: event.clientY };
      camera.rotation.set(
        MathUtils.clamp(camera.rotation.x - dy * 0.004, -1.2, 1.2),
        camera.rotation.y - dx * 0.004,
        0,
        'YXZ'
      );
    };

    const soltar = (event: PointerEvent) => {
      if (event.pointerId === puntero?.id) puntero = undefined;
    };

    const presionarTecla = (event: KeyboardEvent) => {
      if (vista !== 'libre' || !teclasMovimiento.has(event.code)) return;
      event.preventDefault();
      teclas.current.add(event.code);
    };

    const soltarTecla = (event: KeyboardEvent) => teclas.current.delete(event.code);
    const limpiar = () => {
      teclas.current.clear();
      puntero = undefined;
    };

    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute(
      'aria-label',
      'Recorrido 3D de la UCI. Usa WASD o las flechas para moverte.'
    );
    canvas.style.setProperty('touch-action', 'none');
    canvas.addEventListener('pointerdown', enfocar);
    window.addEventListener('pointermove', mirar);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    canvas.addEventListener('keydown', presionarTecla);
    window.addEventListener('keyup', soltarTecla);
    canvas.addEventListener('blur', limpiar);
    window.addEventListener('blur', limpiar);
    return () => {
      limpiar();
      canvas.removeEventListener('pointerdown', enfocar);
      window.removeEventListener('pointermove', mirar);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      canvas.removeEventListener('keydown', presionarTecla);
      window.removeEventListener('keyup', soltarTecla);
      canvas.removeEventListener('blur', limpiar);
      window.removeEventListener('blur', limpiar);
    };
  }, [camera, gl, vista]);

  useFrame(({ camera, gl }, delta) => {
    if (gl.xr.isPresenting) return;
    const x = centroCama(numero);
    if (vista !== 'libre') {
      const punto = objetivoPersonal.current;
      if (vista === 'general') {
        destino.current.copy(inicial);
        foco.current.set(0, 0.54, -1.36);
      }
      if (vista === 'cama') {
        destino.current.set(x + 1.68, 3.06, 2.1);
        foco.current.set(x, 0.89, -2.18);
      }
      if (vista === 'lateral') {
        destino.current.set(x - 3.25, 2.12, -1.39);
        foco.current.set(x, 0.95, -2.11);
      }
      if (vista === 'cenital') {
        destino.current.set(x, 5.38, -1.99);
        foco.current.set(x, 0.75, -2.22);
      }
      if (vista === 'monitor') {
        destino.current.set(x + 0.9, 2.12, -0.37);
        foco.current.set(x + 1.08, 1.94, -1.74);
      }
      if (vista === 'personal') {
        destino.current.set(punto[0] + 1.42, 2.76, Math.min(5.2, punto[2] + 2.45));
        foco.current.set(punto[0], 1.04, punto[2]);
      }
      const avance = suave || primera.current ? 1 : 1 - Math.exp(-Math.min(delta, 0.35) * 6.7);
      camera.position.lerp(destino.current, avance);
      matriz.current.lookAt(camera.position, foco.current, camera.up);
      giro.current.setFromRotationMatrix(matriz.current);
      camera.quaternion.slerp(giro.current, avance);
      primera.current = false;
      return;
    }
    if (camera.position.y > 2.8 || camera.position.z > 5.32) {
      camera.position.set(MathUtils.clamp(x - 1.5, -8.8, 8.8), 2.2, 1.9);
      camera.lookAt(x, 0.97, -2.14);
    }
    if (teclas.current.size === 0) return;

    const adelante = Number(teclas.current.has('KeyW') || teclas.current.has('ArrowUp'));
    const atras = Number(teclas.current.has('KeyS') || teclas.current.has('ArrowDown'));
    const derecha = Number(teclas.current.has('KeyD') || teclas.current.has('ArrowRight'));
    const izquierda = Number(teclas.current.has('KeyA') || teclas.current.has('ArrowLeft'));
    const avance = adelante - atras;
    const lateral = derecha - izquierda;
    const paso = (2.2 * Math.min(delta, 0.05)) / Math.max(1, Math.hypot(avance, lateral));
    const seno = Math.sin(camera.rotation.y);
    const coseno = Math.cos(camera.rotation.y);

    const nx = MathUtils.clamp(
      camera.position.x + paso * (lateral * coseno - avance * seno),
      -9.12,
      9.12
    );
    const nz = MathUtils.clamp(
      camera.position.z - paso * (lateral * seno + avance * coseno),
      -4.86,
      5.32
    );
    if (libreEnUci([nx, 0, nz], 0.38, 0.38)) camera.position.set(nx, camera.position.y, nz);
  });

  return null;
}
