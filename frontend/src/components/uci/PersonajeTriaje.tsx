import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import {
  AnimationMixer,
  LoopOnce,
  MathUtils,
  MeshStandardMaterial,
  SkinnedMesh,
  type AnimationAction,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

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
}) {
  const gltf = useLoader(GLTFLoader, import.meta.env.BASE_URL + 'triaje/personaje.glb', (loader) =>
    loader.setMeshoptDecoder(MeshoptDecoder)
  );
  const personaje = useMemo(() => {
    const escena = clone(gltf.scene);
    const mallas: SkinnedMesh[] = [];
    escena.traverse((objeto) => {
      if (!(objeto instanceof SkinnedMesh)) return;
      objeto.castShadow = true;
      objeto.receiveShadow = true;
      objeto.frustumCulled = false;
      objeto.material = (objeto.material as MeshStandardMaterial).clone();
      const material = objeto.material as MeshStandardMaterial;
      if (objeto.name === 'uniforme') material.color.set(uniforme);
      if (objeto.name === 'piel' || objeto.name === 'menton') material.color.set(piel);
      if (objeto.name === 'mejilla') material.color.set(fiebre ? '#d17c6b' : piel);
      mallas.push(objeto);
    });
    return { escena, mallas, mezclador: new AnimationMixer(escena) };
  }, [gltf.scene, piel, uniforme, fiebre]);
  const movimiento = useRef<AnimationAction | null>(null);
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
    movimiento.current = siguiente;
  }, [gesto, gltf.animations, personaje, fase]);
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
    const tiempo = clock.elapsedTime + fase * 2;
    const parpadeo = Math.max(0, 1 - Math.abs((tiempo % 4.9) - 0.21) * 12);
    const mandibula = voz ? Math.abs(Math.sin(tiempo * 13) * 0.74 + 0.14) : 0;
    animarRostro(personaje.mallas, parpadeo, mandibula);
    const cabeza = personaje.escena.getObjectByName('cabeza');
    if (cabeza && postura) cabeza.rotation.x += MathUtils.clamp(postura, -0.2, 0.2);
  });
  return (
    <group position={posicion} rotation={[0, giro, 0]} scale={escala} dispose={null}>
      <primitive object={personaje.escena} />
    </group>
  );
}
