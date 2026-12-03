import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector2, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function EfectosTriaje({ calidad }: { calidad: boolean }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const dpr = viewport.dpr;
  const salida = useRef<EffectComposer | null>(null);

  useEffect(() => {
    if (!calidad) return;
    const composer = new EffectComposer(gl as WebGLRenderer);
    const render = new RenderPass(scene, camera);
    const ao = new GTAOPass(
      scene,
      camera,
      Math.max(1, Math.round(size.width * dpr)),
      Math.max(1, Math.round(size.height * dpr))
    );
    ao.updateGtaoMaterial({ radius: 0.53, thickness: 0.23, samples: 8, distanceFallOff: 0.59 });
    ao.blendIntensity = 0.25;
    const bloom = new UnrealBloomPass(new Vector2(size.width, size.height), 0.11, 0.22, 1.65);
    const smaa = new SMAAPass();
    const color = new OutputPass();
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
    for (const pass of [render, ao, bloom, smaa, color]) composer.addPass(pass);
    salida.current = composer;
    return () => {
      salida.current = null;
      for (const pass of [render, ao, bloom, smaa, color]) pass.dispose();
      composer.dispose();
    };
  }, [calidad, camera, dpr, gl, scene, size.width, size.height]);

  useFrame((estado, delta) => {
    if (salida.current) salida.current.render(delta);
    else estado.gl.render(estado.scene, estado.camera);
  }, 1);
  return null;
}
