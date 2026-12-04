import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  alturaPersonaje,
  escalaPersonaje,
  escenaEn,
  enCamilla,
  limitarCamara,
  obstaculos,
  penetracion,
  placaTallimetro,
  puertas,
} from '../src/components/uci/navegacionTriaje.ts';
import { plazos, consultaNueva, reductorConsulta } from '../src/services/triajeEstado.ts';

const etapas = [
  'espera',
  'llegada',
  'identificacion',
  'antropometria',
  'entrevista',
  'evaluando',
  'resultado',
  'derivacion',
  'fin',
];
const urgencias = ['ALTA', 'MEDIA', 'BAJA', 'NULA'];
const observaciones = [];
function inspeccionar(etapa, urgencia, llamada, momento) {
  const estado = {
    etapa,
    transcurrido: momento,
    medir: true,
    resultado: { urgencia, especialidad: 'QA', recomendacion: 'QA' },
  };
  const escena = escenaEn(estado);
  const limites = [...obstaculos, ...puertas(escena.entrada, escena.emergencia)];
  const actores = [escena.paciente, escena.enfermera, escena.camillero, ...escena.personas].filter(
    Boolean
  );
  const fallo = (problema) =>
    observaciones.push({ urgencia, llamada, etapa, ms: momento, problema });
  for (const a of actores) {
    for (const caja of limites) {
      const error = penetracion(a.posicion, caja);
      if (!a.apoyos?.includes(caja.nombre) && error > 0.02)
        fallo(a.nombre + ' / ' + caja.nombre + ' · ' + error.toFixed(3) + ' m');
    }
  }
  for (let i = 0; i < actores.length; i++) {
    for (const b of actores.slice(i + 1)) {
      const a = actores[i];
      if (Math.hypot(a.posicion[0] - b.posicion[0], a.posicion[2] - b.posicion[2]) < 0.48)
        fallo(a.nombre + ' / ' + b.nombre);
    }
  }
  if (escena.camilla)
    for (const z of [-0.64, 0, 0.64]) {
      const centro = enCamilla(escena.camilla.posicion, escena.camilla.giro, z);
      for (const caja of limites) {
        const error = penetracion(centro, caja, 0.43, 0.82);
        if (error > 0.02) fallo('camilla / ' + caja.nombre + ' · ' + error.toFixed(3) + ' m');
      }
    }
}

test('cápsulas, mobiliario y recorrido de camilla mantienen el límite de 2 cm', () => {
  for (const urgencia of urgencias) {
    for (const velocidad of [1, 2]) {
      for (const etapa of etapas) {
        const duracion = plazos[etapa] ?? 0;
        for (let t = 0; t < duracion; t += 16 * velocidad)
          inspeccionar(etapa, urgencia, velocidad + '×', t);
        inspeccionar(etapa, urgencia, velocidad + '×', duracion);
        inspeccionar(etapa, urgencia, 'Omitir', duracion);
      }
    }
    for (const etapa of etapas.slice(0, -1).reverse()) {
      const previo = {
        ...consultaNueva(),
        etapa: 'fin',
        resultado: { urgencia, especialidad: 'QA', recomendacion: 'QA' },
      };
      const restaurada = reductorConsulta(previo, {
        tipo: 'restaurar',
        pagina: etapa === 'espera' ? 'llegada' : etapa,
      });
      inspeccionar(restaurada.etapa, urgencia, 'Atrás', 0);
      if (restaurada.etapa in plazos)
        inspeccionar(restaurada.etapa, urgencia, 'Adelante', plazos[restaurada.etapa]);
    }
  }
  assert.equal(observaciones.length, 0, JSON.stringify(observaciones.slice(0, 18), null, 2));
});

test('cámara libre se detiene ante mobiliario y límites de la sala', () => {
  const origen = [-3.42, 0.65, 0.76];
  const tope = limitarCamara(origen, [-3.42, 0.65, -0.31], 0, 0);
  assert.deepEqual(tope, origen);
  assert.equal(limitarCamara([0, 2, 5], [0, 2, 12], 0, 0)[2], 6.05);
});

test('la placa del tallímetro se detiene encima del avatar a distintas alturas', () => {
  for (const altura of [155, 170, 188, 215]) {
    for (let t = 0; t <= 3960; t += 16) {
      const escena = escenaEn({ etapa: 'antropometria', medir: true, transcurrido: t });
      const placa = placaTallimetro(t / 1000, altura);
      const penetrada = penetracion(
        escena.paciente.posicion,
        placa,
        0.25,
        alturaPersonaje * escalaPersonaje(altura)
      );
      assert.ok(penetrada <= 0.02, altura + ' cm · ' + t + ' ms · ' + penetrada + ' m');
    }
  }
});
