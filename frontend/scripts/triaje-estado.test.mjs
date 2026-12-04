import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  capturaDeConsulta,
  consultaNueva,
  desdeEdicion,
  entrevistaCompleta,
  guardarCheckpoint,
  leerConsulta,
  plazos,
  reductorConsulta,
  retrocesoDescarta,
} from '../src/services/triajeEstado.ts';

const tomadaEn = '2026-12-03T17:00:00.000Z';
const clasificacion = { urgencia: 'ALTA', especialidad: 'Emergencia', recomendacion: 'Revisar.' };
const aplicar = (consulta, ...acciones) => acciones.reduce(reductorConsulta, consulta);
const regresar = (consulta, pagina, repetir = false) =>
  reductorConsulta(consulta, { tipo: 'restaurar', pagina, repetir });

function tomar(consulta, capturaId = 'primera-captura', peso = 72.4) {
  return aplicar(
    consulta,
    { tipo: 'prepararCaptura', id: capturaId },
    {
      tipo: 'captura',
      captura: {
        capturaId,
        peso,
        talla: 174,
        temperatura: 38,
        spo2: 98,
        pulso: 82,
        origen: 'AUTOMATICA',
        tomadaEn,
      },
    }
  );
}

function entrevista() {
  const antropometria = aplicar(
    consultaNueva(),
    { tipo: 'iniciar', id: 'consulta-pruebas', turno: 'T-014' },
    { tipo: 'omitir' },
    { tipo: 'dni', dni: '90000001' },
    { tipo: 'ficha', ficha: { nombreCompleto: 'Paciente QA', edad: 35 } },
    { tipo: 'siguiente', id: 'primera-captura' }
  );
  return aplicar(tomar(antropometria), { tipo: 'omitir' }, { tipo: 'siguiente' });
}

function completar(consulta = entrevista()) {
  return aplicar(
    consulta,
    { tipo: 'texto', texto: 'Síntomas registrados.' },
    { tipo: 'confirmar' },
    { tipo: 'omitir' }
  );
}

function derivacion() {
  return aplicar(
    completar(),
    { tipo: 'evaluar' },
    { tipo: 'resultado', resultado: clasificacion },
    { tipo: 'derivar', id: 'registro-previo' }
  );
}

test('el sensor revela valores existentes en secuencia y Omitir deja la captura intacta', () => {
  const inicio = entrevista();
  assert.equal(inicio.etapa, 'entrevista');
  assert.deepEqual(inicio.lecturas, {});
  assert.equal(aplicar(inicio, { tipo: 'evaluar' }), inicio);
  const termometro = aplicar(inicio, { tipo: 'tick', tiempo: 4000 });
  assert.deepEqual(Object.keys(termometro.lecturas), ['temperatura']);
  assert.equal(termometro.lecturas.temperatura.valor, 38);
  const lista = completar(termometro);
  assert.equal(lista.captura, inicio.captura);
  assert.equal(entrevistaCompleta(lista), true);
  assert.equal(capturaDeConsulta(lista).monitor.fuentes.temperatura, 'automatica');
  assert.equal(capturaDeConsulta(lista).capturaId, inicio.captura.capturaId);
  assert.equal(aplicar(lista, { tipo: 'evaluar' }).etapa, 'evaluando');
});

test('Atrás desde derivación conserva el registro y restaura la escena', () => {
  const inicial = derivacion();
  assert.equal(inicial.snapshots.derivacion.escena.utileria.camilla, true);
  const resultado = regresar(inicial, 'resultado');
  assert.equal(resultado.idGuardado, 'registro-previo');
  assert.equal(resultado.escenaRestaurada.utileria.camilla, false);
  assert.equal(resultado.resultado.urgencia, 'ALTA');
  const evaluacion = regresar(resultado, 'evaluando');
  assert.equal(evaluacion.resultado, undefined);
  assert.equal(evaluacion.escenaRestaurada.utileria.pulsera, false);
  assert.ok(evaluacion.errorEvaluacion);
  const anterior = regresar(evaluacion, 'entrevista');
  assert.equal(anterior.sintomas, inicial.sintomas);
  assert.equal(anterior.dictado, 'transcribiendo');
  assert.equal(anterior.captura, undefined);
  const nueva = aplicar(
    tomar(anterior, 'segunda-captura'),
    { tipo: 'confirmar' },
    { tipo: 'omitir' },
    { tipo: 'evaluar' },
    { tipo: 'resultado', resultado: { ...clasificacion, urgencia: 'MEDIA' } },
    { tipo: 'derivar' }
  );
  assert.equal(nueva.idGuardado, inicial.idGuardado);
  assert.equal(nueva.resultado.urgencia, 'MEDIA');
});

test('Atrás restablece signos, síntomas, dimensiones e identificación en sus etapas', () => {
  const consulta = derivacion();
  assert.equal(retrocesoDescarta(consulta, 'antropometria'), true);
  const peso = regresar(consulta, 'antropometria');
  assert.equal(peso.captura, undefined);
  assert.equal(peso.medir, false);
  assert.equal(peso.sintomas, '');
  assert.deepEqual(peso.lecturas, {});
  assert.deepEqual(peso.escenaRestaurada.monitor, {});
  assert.equal(peso.escenaRestaurada.utileria.sensores, false);
  const datos = regresar(peso, 'identificacion');
  assert.equal(datos.paciente.nombreCompleto, 'Paciente QA');
  assert.equal(datos.paciente.peso, undefined);
  const llegada = regresar(datos, 'llegada');
  assert.equal(llegada.etapa, 'espera');
  assert.equal(llegada.dni, '');
  assert.equal(llegada.escenaRestaurada.preset, 'espera');
});

test('Repetir entrevista prepara una captura nueva y conserva la identificación', () => {
  const primera = completar();
  const consulta = regresar(primera, 'entrevista', true);
  assert.equal(consulta.dni, primera.dni);
  assert.equal(consulta.sintomas, '');
  assert.deepEqual(consulta.lecturas, {});
  assert.equal(consulta.capturaId, undefined);
  const segunda = tomar(consulta, 'segunda', 75);
  assert.notEqual(segunda.capturaId, primera.capturaId);
  assert.equal(segunda.paciente.peso, 75);
});

test('Edición de un registro histórico solicita una captura nueva', () => {
  const anterior = derivacion();
  const ficha = {
    id: anterior.idGuardado,
    sintomas: anterior.sintomas,
    ...anterior.paciente,
    dni: anterior.dni,
  };
  const consulta = desdeEdicion({ ...ficha, mediciones: capturaDeConsulta(anterior) });
  assert.equal(consulta.etapa, 'entrevista');
  assert.equal(consulta.idGuardado, anterior.idGuardado);
  assert.equal(consulta.captura, undefined);
  assert.deepEqual(consulta.lecturas, {});
  assert.equal(desdeEdicion({ ...ficha, edad: undefined }).etapa, 'identificacion');
});

test('Recargar evaluación conserva la captura y habilita el reintento', () => {
  const datos = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => datos.get(key),
    setItem: (key, value) => datos.set(key, value),
    removeItem: (key) => datos.delete(key),
  };
  const consulta = aplicar(completar(), { tipo: 'evaluar' });
  guardarCheckpoint(consulta);
  const recargada = leerConsulta();
  assert.equal(recargada.etapa, 'evaluando');
  assert.equal(recargada.transcurrido, 0);
  assert.ok(recargada.errorEvaluacion);
  assert.deepEqual(recargada.captura, consulta.captura);
  assert.deepEqual(recargada.lecturas, consulta.lecturas);
  assert.equal(recargada.snapshots.entrevista.datos.paciente.peso, 72.4);
  assert.ok(plazos.entrevista >= 9400);
});
