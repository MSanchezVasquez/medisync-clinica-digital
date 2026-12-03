import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  capturaDeConsulta,
  consultaNueva,
  desdeEdicion,
  entrevistaCompleta,
  faseSensor,
  guardarCheckpoint,
  leerConsulta,
  plazos,
  reductorConsulta,
} from '../src/services/triajeEstado.ts';

const fecha = Date.parse('2026-12-03T17:00:00Z');
const ejemplo = {
  dni: '00000001',
  nombreCompleto: 'Paciente de prueba',
  edad: 35,
  sexo: 'Femenino',
  peso: 72.4,
  altura: 174,
  temperatura: 38,
  spo2: 98,
  frecuenciaCardiaca: 82,
  sintomasEjemplo: 'Fiebre de 38 grados y malestar general desde ayer',
};
const resultado = { urgencia: 'BAJA', especialidad: 'Medicina general', recomendacion: 'Consulta' };
const omitir = (consulta) => reductorConsulta(consulta, { tipo: 'omitir', fecha });
const tick = (consulta, tiempo) =>
  reductorConsulta(consulta, { tipo: 'tick', tiempo, fecha: fecha + tiempo });

function iniciarEntrevista() {
  let consulta = consultaNueva('demo', ejemplo.dni);
  consulta = reductorConsulta(consulta, { tipo: 'iniciar', id: 'prueba', turno: 'T-014' });
  consulta = omitir(consulta);
  consulta = reductorConsulta(consulta, { tipo: 'paciente', paciente: ejemplo });
  consulta = omitir(consulta);
  return omitir(consulta);
}

test('las regiones avanzan por separado y Evaluar exige confirmación y tres valores estables', () => {
  let consulta = iniciarEntrevista();
  assert.equal(consulta.etapa, 'entrevista');
  assert.equal(consulta.dictado, 'escuchando');
  consulta = tick(consulta, 4000);
  assert.equal(faseSensor(consulta, 'temperatura'), 'estable');
  assert.equal(faseSensor(consulta, 'spo2'), 'midiendo');
  assert.equal(consulta.sintomas, ejemplo.sintomasEjemplo);
  consulta = reductorConsulta(consulta, { tipo: 'confirmar' });
  assert.equal(entrevistaCompleta(consulta), false);
  assert.equal(reductorConsulta(consulta, { tipo: 'evaluar' }), consulta);
  consulta = tick(consulta, 8200);
  assert.equal(faseSensor(consulta, 'spo2'), 'estable');
  assert.equal(entrevistaCompleta(consulta), false);
  consulta = tick(consulta, 8600);
  assert.equal(entrevistaCompleta(consulta), true);
  const { monitor } = capturaDeConsulta(consulta);
  assert.equal(monitor.timestamp, new Date(fecha + 8600).toISOString());
  assert.equal(new Set(Object.values(monitor.estables)).size, 3);
  assert.equal(reductorConsulta(consulta, { tipo: 'evaluar' }).etapa, 'evaluando');
});

test('los signos pueden terminar antes del dictado', () => {
  let consulta = omitir(iniciarEntrevista());
  assert.equal(faseSensor(consulta, 'frecuenciaCardiaca'), 'estable');
  assert.equal(entrevistaCompleta(consulta), false);
  consulta = reductorConsulta(consulta, { tipo: 'confirmar' });
  assert.equal(entrevistaCompleta(consulta), true);
});

test('cambiar síntomas invalida la clasificación y cambiar DNI descarta la ficha', () => {
  let consulta = reductorConsulta(omitir(iniciarEntrevista()), { tipo: 'confirmar' });
  consulta = reductorConsulta(consulta, { tipo: 'evaluar' });
  consulta = reductorConsulta(consulta, { tipo: 'resultado', resultado });
  consulta = tick(consulta, plazos.evaluando);
  consulta = reductorConsulta(consulta, { tipo: 'texto', texto: 'Síntomas corregidos' });
  assert.equal(consulta.etapa, 'entrevista');
  assert.equal(consulta.resultado, undefined);
  assert.equal(entrevistaCompleta(consulta), false);
  consulta = reductorConsulta(consulta, { tipo: 'dni', dni: '00000002' });
  assert.equal(consulta.paciente, undefined);
  assert.equal(consulta.sintomas, '');
  assert.deepEqual(consulta.estables, {});
});

test('una reevaluación conserva el registro al fallar y al recibir NULA permite retirarlo', () => {
  let consulta = desdeEdicion({ ...ejemplo, id: 'previo', sintomas: 'Caso para revisar' });
  consulta = reductorConsulta(omitir(consulta), { tipo: 'confirmar' });
  consulta = reductorConsulta(consulta, { tipo: 'evaluar' });
  const pendiente = reductorConsulta(consulta, { tipo: 'resultado', resultado, pendiente: true });
  const fallo = reductorConsulta(pendiente, { tipo: 'falloGuardado', mensaje: 'Sin servicio' });
  assert.equal(fallo.edicion.id, 'previo');
  const guardada = reductorConsulta(fallo, { tipo: 'guardado', id: 'previo' });
  assert.equal(guardada.edicion, undefined);
  assert.equal(guardada.idGuardado, 'previo');
  const nula = reductorConsulta(consulta, {
    tipo: 'resultado',
    resultado: { ...resultado, urgencia: 'NULA' },
  });
  assert.equal(nula.edicion.id, 'previo');
  assert.equal(nula.idGuardado, undefined);
});

test('sessionStorage conserva el resultado terminado y reabre una evaluación interrumpida', () => {
  const datos = new Map();
  globalThis.sessionStorage = {
    getItem: (clave) => datos.get(clave),
    setItem: (clave, valor) => datos.set(clave, valor),
    removeItem: (clave) => datos.delete(clave),
  };
  let consulta = reductorConsulta(omitir(iniciarEntrevista()), { tipo: 'confirmar' });
  consulta = reductorConsulta(consulta, { tipo: 'evaluar' });
  guardarCheckpoint(consulta);
  assert.equal(leerConsulta().etapa, 'entrevista');
  consulta = reductorConsulta(consulta, { tipo: 'resultado', resultado });
  consulta = omitir(consulta);
  consulta = omitir(reductorConsulta(consulta, { tipo: 'derivar' }));
  guardarCheckpoint(consulta);
  assert.equal(leerConsulta().etapa, 'fin');
  assert.deepEqual(leerConsulta().resultado, resultado);
});
