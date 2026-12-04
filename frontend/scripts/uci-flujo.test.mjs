import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faseEn, tiemposUci } from '../src/services/remedicionUci.ts';

test('la nueva medición recorre las fases y espera el resultado del backend', () => {
  assert.equal(faseEn(0), 'ENFERMERA_EN_CAMINO');
  assert.equal(faseEn(4800), 'COLOCANDO_SENSORES');
  assert.equal(faseEn(6200), 'MIDIENDO');
  assert.equal(faseEn(tiemposUci.oxigenoPulso - 1, 6000), 'MIDIENDO');
  assert.equal(faseEn(13400, 6000), 'RESULTADO');
  assert.equal(faseEn(17300, 6000), 'REGRESANDO');
  assert.equal(faseEn(20900, 6000), 'LISTO');
  assert.equal(faseEn(20000), 'MIDIENDO');
});

test('cancelar envía a enfermería de vuelta al puesto', () => {
  assert.equal(faseEn(20001, undefined, 20000), 'REGRESANDO');
  assert.equal(faseEn(23900, undefined, 20000), 'LISTO');
});
