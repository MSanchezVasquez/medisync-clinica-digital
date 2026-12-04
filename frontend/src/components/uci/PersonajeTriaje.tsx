import { useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useLoader } from '@react-three/fiber';
import {
  AnimationMixer,
  LoopOnce,
  MathUtils,
  MeshStandardMaterial,
  SkinnedMesh,
  type AnimationAction,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ajustePies } from './navegacionTriaje';
import { DepurarRig } from './DepurarRig';
import { PulseraTriaje, type Pulsera } from './PulseraTriaje';

type Punto = [number, number, number];
export type Gesto =
  | 'idle_respirando'
  | 'caminar'
  | 'girar'
  | 'sentarse'
  | 'sentado'
  | 'levantarse'
  | 'hablar_gesticulando'
  | 'señalar'
  | 'entregar_documento'
  | 'acostarse'
  | 'empujar_camilla';

function animarRostro(mallas: SkinnedMesh[], parpadeo: number, mandibula: number) {
  for (const malla of mallas) {
    if (!malla.morphTargetInfluences) continue;
    const indice = malla.morphTargetDictionary?.Parpadeo;
    malla.morphTargetInfluences[indice ?? 0] = indice === undefined ? mandibula : parpadeo;
  }
}

function alinearBrazos(rig: ReturnType<typeof clone>, objetivo: [alto: number, distancia: number]) {
  const superior = 0.258;
  const inferior = 0.244;
  const vertical = 1.42 - ajustePies - objetivo[0];
  const horizontal = objetivo[1];
  const distancia = Math.min(superior + inferior - 0.003, Math.hypot(vertical, horizontal));
  const flexion = Math.acos(
    (distancia ** 2 - superior ** 2 - inferior ** 2) / (2 * superior * inferior)
  );
  const hombro =
    Math.atan2(horizontal, vertical) -
    Math.atan2(inferior * Math.sin(flexion), superior + inferior * Math.cos(flexion));
  for (const lado of ['I', 'D']) {
    rig.getObjectByName('brazo' + lado)?.rotation.set(-hombro, 0, 0);
    rig.getObjectByName('ante' + lado)?.rotation.set(-flexion, 0, 0);
  }
}

export function PersonajeTriaje({
  posicion,
  giro = 0,
  escala = 1,
  gesto = 'idle_respirando',
  ritmo = 1,
  voz = false,
  pausa = false,
  fase = 0,
  uniforme = '#267e7e',
  piel = '#d7aa89',
  fiebre = false,
  postura = 0,
  manos,
  fijarPose = false,
  negar = false,
  reposoUci,
  pulsera,
  papel = 'personaje',
  objetivoMano,
}: {
  posicion: Punto;
  giro?: number;
  escala?: number;
  gesto?: Gesto;
  ritmo?: number;
  voz?: boolean;
  pausa?: boolean;
  fase?: number;
  uniforme?: string;
  piel?: string;
  fiebre?: boolean;
  postura?: number;
  manos?: [alto: number, distancia: number];
  fijarPose?: boolean;
  negar?: boolean;
  pulsera?: Pulsera;
  papel?: string;
  objetivoMano?: React.RefObject<Vector3>;
  reposoUci?: { respaldo: number; variante: 'joven' | 'adulto' | 'mayor'; quieto: boolean };
}) {
  const gltf = useLoader(GLTFLoader, import.meta.env.BASE_URL + 'triaje/personaje.glb', (loader) =>
    loader.setMeshoptDecoder(MeshoptDecoder)
  );
  const variante = reposoUci?.variante;
  const personaje = useMemo(() => {
    const escena = clone(gltf.scene);
    escena.updateMatrixWorld(true);
    const mallas: SkinnedMesh[] = [];
    escena.traverse((objeto) => {
      if (!(objeto instanceof SkinnedMesh)) return;
      objeto.castShadow = true;
      objeto.receiveShadow = true;
      objeto.computeBoundingSphere();
      if (objeto.boundingSphere) objeto.boundingSphere.radius += 0.4;
      objeto.material = (objeto.material as MeshStandardMaterial).clone();
      const material = objeto.material as MeshStandardMaterial;
      if (objeto.name === 'uniforme') material.color.set(uniforme);
      if (objeto.name === 'piel' || objeto.name === 'menton') material.color.set(piel);
      if (variante) {
        if (objeto.name === 'cabello' && variante === 'mayor') material.color.set('#8f9190');
        if (objeto.name === 'cabello' && variante === 'joven') material.color.set('#362720');
        if (objeto.name === 'credencial') objeto.visible = false;
        if (objeto.name === 'zapatos') material.color.set('#9baca6');
      }
      if (objeto.name === 'mejilla') material.color.set(fiebre ? '#d17c6b' : piel);
      mallas.push(objeto);
    });
    return { escena, mallas, mezclador: new AnimationMixer(escena) };
  }, [gltf.scene, piel, uniforme, fiebre, variante]);
  const movimiento = useRef<AnimationAction | null>(null);
  const destino = useRef(new Vector3());
  const antebrazo = personaje.escena.getObjectByName('anteI');
  useEffect(() => {
    const clip = gltf.animations.find((item) => item.name === gesto) ?? gltf.animations[0];
    const siguiente = personaje.mezclador.clipAction(clip);
    siguiente.reset().setEffectiveWeight(1);
    if (['sentarse', 'levantarse', 'acostarse', 'entregar_documento', 'girar'].includes(gesto)) {
      siguiente.setLoop(LoopOnce, 1);
      siguiente.clampWhenFinished = true;
    }
    const anterior = movimiento.current;
    if (anterior && anterior !== siguiente) anterior.crossFadeTo(siguiente, 0.26, false);
    if (gesto === 'idle_respirando' && fase) siguiente.time = fase % clip.duration;
    siguiente.play();
    if (fijarPose) {
      siguiente.time = clip.duration - 0.001;
      personaje.mezclador.update(0);
    }
    movimiento.current = siguiente;
  }, [gesto, gltf.animations, personaje, fase, fijarPose]);
  useEffect(
    () => () => {
      personaje.mezclador.stopAllAction();
      personaje.mezclador.uncacheRoot(personaje.escena);
      for (const malla of personaje.mallas) {
        (malla.material as MeshStandardMaterial).dispose();
        malla.skeleton.dispose();
      }
    },
    [personaje]
  );
  useFrame(({ clock }, delta) => {
    if (pausa) return;
    personaje.mezclador.update(Math.min(delta, 0.055) * ritmo);
    if (manos) alinearBrazos(personaje.escena, manos);
    if (objetivoMano && objetivoMano.current.lengthSq() > 0) {
      const hombro = personaje.escena.getObjectByName('brazoD');
      const codo = personaje.escena.getObjectByName('anteD');
      if (hombro?.parent && codo) {
        const punto = hombro.parent.worldToLocal(destino.current.copy(objetivoMano.current));
        punto.sub(hombro.position);
        const alto = -punto.y;
        const alcance = Math.hypot(punto.x, punto.z);
        const distancia = MathUtils.clamp(Math.hypot(alto, alcance), 0.06, 0.497);
        const superior = 0.258;
        const inferior = 0.244;
        const flexion = Math.acos(
          (distancia ** 2 - superior ** 2 - inferior ** 2) / (2 * superior * inferior)
        );
        hombro.rotation.set(
          -Math.atan2(alcance, alto) +
            Math.atan2(inferior * Math.sin(flexion), superior + inferior * Math.cos(flexion)),
          -Math.atan2(punto.x, punto.z),
          0,
          'YXZ'
        );
        codo.rotation.set(-flexion, 0, 0);
      }
    }
    const tiempo = clock.elapsedTime + fase * 2;
    const parpadeo = Math.max(0, 1 - Math.abs((tiempo % 4.9) - 0.21) * 12);
    const mandibula = voz ? Math.abs(Math.sin(tiempo * 13) * 0.74 + 0.14) : 0;
    animarRostro(personaje.mallas, parpadeo, mandibula);
    const cabeza = personaje.escena.getObjectByName('cabeza');
    if (reposoUci) {
      const reloj = reposoUci.quieto ? 0 : tiempo;
      const torso = personaje.escena.getObjectByName('torso');
      const ante = personaje.escena.getObjectByName('anteI');
      if (torso) {
        torso.rotation.x =
          reposoUci.respaldo + (reposoUci.quieto ? 0 : Math.sin(reloj * 2.6) * 0.014);
        torso.position.z = 0.084 * Math.sin(reposoUci.respaldo * 3);
        torso.scale.z = 1 + Math.sin(reloj * 2.6) * 0.019;
      }
      if (cabeza) {
        cabeza.rotation.y = Math.sin(reloj * 0.62) * 0.045;
        cabeza.position.z = 0.052 * Math.sin(reposoUci.respaldo * 3);
      }
      if (ante) ante.rotation.z = Math.sin(reloj * 0.77) * 0.045;
      if (reposoUci.quieto) animarRostro(personaje.mallas, 0, 0);
    }
    if (cabeza && postura) cabeza.rotation.x += MathUtils.clamp(postura, -0.2, 0.2);
    if (cabeza && negar) cabeza.rotation.y += Math.sin(tiempo * 6) * 0.15;
  });
  return (
    <group position={posicion} rotation={[0, giro, 0]} scale={escala} dispose={null}>
      <group position={[0, -ajustePies, 0]}>
        <primitive object={personaje.escena} />
        {pulsera && antebrazo && createPortal(<PulseraTriaje {...pulsera} />, antebrazo)}
        {new URLSearchParams(window.location.search).get('debug') === 'escena' && (
          <DepurarRig escena={personaje.escena} papel={papel} />
        )}
      </group>
    </group>
  );
}
