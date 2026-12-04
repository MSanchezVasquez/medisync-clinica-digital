import { useEffect } from 'react';
import { Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';

export function DepurarRig({ escena, papel }: { escena: Object3D; papel: string }) {
  useEffect(() => {
    escena.updateWorldMatrix(true, true);
    const cabeza = escena.getObjectByName('cabeza');
    if (!cabeza) return;
    const cuello = cabeza.localToWorld(new Vector3(0, -0.037, 0));
    const vertice = new Vector3();
    const grafo: Record<string, unknown>[] = [];
    escena.traverse((nodo) => {
      const ficha: Record<string, unknown> = {
        nombre: nodo.name,
        tipo: nodo.type,
        padre: nodo.parent?.name,
        visible: nodo.visible,
      };
      if (nodo instanceof Mesh) {
        const material = Array.isArray(nodo.material) ? nodo.material[0] : nodo.material;
        let distancia2 = Infinity;
        const puntos = nodo.geometry.getAttribute('position');
        for (let i = 0; i < puntos.count; i++) {
          nodo.getVertexPosition(i, vertice);
          distancia2 = Math.min(distancia2, nodo.localToWorld(vertice).distanceToSquared(cuello));
        }
        Object.assign(ficha, {
          geometria: nodo.geometry.type,
          material: material.name || material.type,
          color:
            material instanceof MeshStandardMaterial ? '#' + material.color.getHexString() : null,
          distanciaCuelloCm: Math.round(Math.sqrt(distancia2) * 1000) / 10,
          juntoAlCuello: distancia2 <= 0.25 ** 2,
        });
      }
      grafo.push(ficha);
    });
    console.info('MediSync escena', { papel, grafo });
  }, [escena, papel]);
  return null;
}
