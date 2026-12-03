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

const fecha = '2026-12-03T17:00:00.000Z';
const id = 'consulta-pruebas';
const clasificacion = { urgencia: 'ALTA', especialidad: 'Emergencia', recomendacion: 'Revisar.' };
const aplicar = (consulta, ...acciones) => acciones.reduce(reductorConsulta, consulta);
const regresar = (consulta, pagina, repetir = false) =>
  reductorConsulta(consulta, { tipo: 'restaurar', pagina, repetir, sesion: 'nueva-sesion' });

function entrevista() {
  return aplicar(
    consultaNueva(),
    { tipo: 'iniciar', id, turno: 'T-014' },
    { tipo: 'omitir' },
    { tipo: 'dni', dni: '90000001' },
    { tipo: 'ficha', ficha: { nombreCompleto: 'Paciente QA', edad: 35 } },
    { tipo: 'siguiente' },
    { tipo: 'ficha', ficha: { peso: 72.4, altura: 174 } },
    { tipo: 'medir' },
    { tipo: 'omitir' },
    { tipo: 'siguiente', id }
  );
}

function completar(consulta = entrevista()) {
  return aplicar(
    consulta,
    { tipo: 'texto', texto: 'Síntomas registrados por el operador.' },
    { tipo: 'confirmar' },
    {
      tipo: 'lecturas',
      lecturas: {
        temperatura: { valor: 38, fecha, fuente: 'manual' },
        spo2: { valor: 98, fecha, fuente: 'sensor' },
        frecuenciaCardiaca: { valor: 82, fecha, fuente: 'sensor' },
      },
    }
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

test('Omitir no genera signos y Evaluar exige síntomas confirmados y las tres capturas', () => {
  const inicio = entrevista();
  assert.equal(inicio.etapa, 'entrevista');
  assert.deepEqual(reductorConsulta(inicio, { tipo: 'omitir' }).lecturas, {});
  assert.equal(reductorConsulta(inicio, { tipo: 'evaluar' }), inicio);
  const lista = completar(inicio);
  assert.equal(entrevistaCompleta(lista), true);
  assert.equal(capturaDeConsulta(lista).monitor.fuentes.temperatura, 'manual');
  assert.equal(reductorConsulta(lista, { tipo: 'evaluar' }).etapa, 'evaluando');
});

test('Atrás desde derivación conserva el id y retira la camilla del estado visual', () => {
  const inicial = derivacion();
  assert.equal(inicial.snapshots.derivacion.escena.utileria.camilla, true);
  const resultado = regresar(inicial, 'resultado');
  assert.equal(resultado.etapa, 'resultado');
  assert.equal(resultado.idGuardado, 'registro-previo');
  assert.equal(resultado.escenaRestaurada.utileria.camilla, false);
  assert.equal(resultado.resultado.urgencia, 'ALTA');
  const evaluacion = regresar(resultado, 'evaluando');
  assert.equal(evaluacion.resultado, undefined);
  assert.ok(evaluacion.errorEvaluacion);
  const entrevista = regresar(evaluacion, 'entrevista');
  assert.equal(entrevista.sintomas, inicial.sintomas);
  assert.equal(entrevista.dictado, 'transcribiendo');
  const nueva = aplicar(
    entrevista,
    { tipo: 'confirmar' },
    { tipo: 'evaluar' },
    { tipo: 'resultado', resultado: { ...clasificacion, urgencia: 'MEDIA' } },
    { tipo: 'derivar' }
  );
  assert.equal(nueva.idGuardado, inicial.idGuardado);
});

test('Atrás elimina signos, síntomas y dimensiones según la etapa propietaria', () => {
  const consulta = derivacion();
  assert.equal(retrocesoDescarta(consulta, 'antropometria'), true);
  const peso = regresar(consulta, 'antropometria');
  assert.equal(peso.paciente.peso, 72.4);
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

test('Repetir entrevista conserva ficha y dimensiones, y asigna otra sesión de sensor', () => {
  const consulta = regresar(completar(), 'entrevista', true);
  assert.equal(consulta.paciente.peso, 72.4);
  assert.equal(consulta.sintomas, '');
  assert.deepEqual(consulta.lecturas, {});
  assert.equal(consulta.sesionSensor, 'nueva-sesion');
});

test('La edición no convierte mediciones históricas de ejemplo en lecturas clínicas', () => {
  const consulta = derivacion();
  const antigua = desdeEdicion({
    id,
    sintomas: consulta.sintomas,
    simulado: true,
    mediciones: capturaDeConsulta(consulta),
  });
  assert.equal(antigua.etapa, 'entrevista');
  assert.equal(antigua.idGuardado, id);
  assert.deepEqual(antigua.lecturas, {});
});

test('Recargar evaluación preserva la página y habilita el reintento', () => {
  const datos = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => datos.get(key),
    setItem: (key, value) => datos.set(key, value),
    removeItem: (key) => datos.delete(key),
  };
  const consulta = reductorConsulta(completar(), { tipo: 'evaluar' });
  guardarCheckpoint(consulta);
  const recargada = leerConsulta();
  assert.equal(recargada.etapa, 'evaluando');
  assert.equal(recargada.transcurrido, 0);
  assert.ok(recargada.errorEvaluacion);
  assert.equal(recargada.snapshots.entrevista.datos.paciente.peso, 72.4);
  assert.equal(plazos.entrevista, 7500);
});
