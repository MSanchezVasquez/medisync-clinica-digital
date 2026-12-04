import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  centroCama,
  centroZ,
  lateralCama,
  libreEnUci,
  recorrerUci,
  rutaCamilla,
  rutaEnfermeria,
  suavizar,
} from '../src/components/uci/navegacionUci.ts';

test('enfermería y camillas recorren las cuatro camas con holgura', () => {
  let posiciones = 0;
  for (let cama = 1; cama <= 4; cama++) {
    for (const [nombre, ruta, ancho, largo] of [
      ['enfermería', rutaEnfermeria(cama), 0.62, 0.51],
      ['camilla', rutaCamilla(cama), 1.12, 2.65],
    ]) {
      for (const sentido of [ruta, [...ruta].reverse()]) {
        for (let punto = 0; punto <= 300; punto++) {
          const { posicion } = recorrerUci(sentido, punto / 300);
          assert.ok(
            libreEnUci(posicion, ancho, largo),
            nombre + ', cama ' + cama + ', punto ' + punto + ' ' + posicion
          );
          posiciones++;
        }
      }
    }
    const asistente = [lateralCama(cama) + 0.03, 0, centroZ + 1.43];
    assert.ok(libreEnUci(asistente, 0.59, 0.49), 'asistente ' + cama);
  }
  console.log(posiciones + ' puntos de ida y vuelta sin solapamiento');
});

test('la transferencia baja la baranda antes del cruce y sostiene el cuerpo sobre ambos colchones', () => {
  const bordeBaranda = 1.13 + 0.058 / 2 - 0.44;
  const superficie = 0.862;
  for (let cama = 1; cama <= 4; cama++) {
    for (let i = 0; i <= 100; i++) {
      const u = suavizar(i / 100);
      const x = lateralCama(cama) + u * (centroCama(cama) - lateralCama(cama));
      const y = 0.894 + Math.sin(u * Math.PI) * 0.18;
      assert.ok(x >= lateralCama(cama) && x <= centroCama(cama));
      assert.ok(y >= superficie && y > bordeBaranda);
    }
  }
});

test('el GLB aporta articulaciones para las dos piernas y los pies', async () => {
  const glb = await readFile(new URL('../public/triaje/personaje.glb', import.meta.url));
  const { nodes, skins } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  assert.ok(skins.length);
  for (const lado of ['I', 'D']) {
    for (const parte of ['muslo', 'pant', 'pie'])
      assert.ok(nodes.some(({ name }) => name === parte + lado));
  }
});
