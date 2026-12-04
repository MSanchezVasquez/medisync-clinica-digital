import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faseEn } from '../src/services/remedicionUci.ts';

test('la re-medición recorre cada fase y mantiene el resultado hasta que vuelven al puesto', () => {
  assert.equal(faseEn(0), 'SOLICITADA');
  assert.equal(faseEn(1200), 'ENFERMERA_EN_CAMINO');
  assert.equal(faseEn(4800), 'COLOCANDO_SENSORES');
  assert.equal(faseEn(6200), 'MIDIENDO');
  assert.equal(faseEn(12000, 6000), 'MIDIENDO');
  assert.equal(faseEn(13400, 6000), 'RESULTADO');
  assert.equal(faseEn(16000, 6000), 'REGRESANDO');
  assert.equal(faseEn(19000, 6000), 'LISTO');
});

test('la ausencia de señal deja la medición disponible para ingreso manual, y cancelar vuelve a reposo', () => {
  assert.equal(faseEn(20000), 'MIDIENDO');
  assert.equal(faseEn(20001, undefined, 20000), 'REGRESANDO');
  assert.equal(faseEn(23900, undefined, 20000), 'LISTO');
});
