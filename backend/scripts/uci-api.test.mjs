
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const base = process.env.UCI_TEST_API;

test('UCI protege escrituras, coordina camas y conserva la primera captura', { skip: !base }, async () => {
  assert.equal(new URL(base).hostname, '127.0.0.1', 'Ejecutar solo contra la API local de pruebas.');
  const seed = await readFile(new URL('../prisma/seed.ts', import.meta.url), 'utf8');
  const admin = { email: /emailAdmin = '([^']+)'/.exec(seed)[1], password: /passwordPlana = '([^']+)'/.exec(seed)[1] };
  const request = async (path, method = 'GET', body, token) => {
    const r = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    return { status: r.status, datos: await r.json().catch(() => null) };
  };
  assert.equal((await request('/uci/sala')).status, 401);
  const login = await request('/auth/login', 'POST', admin);
  const adminToken = login.datos.token;
  assert.ok(adminToken);
  assert.equal((await request('/uci/sala', 'GET', undefined, adminToken)).status, 200);
  assert.equal((await request('/uci/ingresos', 'POST', {}, adminToken)).status, 403);
  const cuenta = { email: randomUUID() + '@uci.test', password: 'Clave-e2e-2026!', nombre: 'Profesional QA', rol: 'MEDICO' };
  assert.equal((await request('/usuarios', 'POST', cuenta, adminToken)).status, 201);
  const medico = (await request('/auth/login', 'POST', cuenta)).datos.token;
  assert.ok(medico);
  const instante = new Date(Date.now() - 30000).toISOString();
  const crear = async (dni) => {
    const guardado = await request('/triajes', 'POST', {
      nombreCompleto: 'Paciente de control', dni, edad: 54, peso: 70, altura: 170, sintomas: 'Control de integración.',
      urgencia: 'MEDIA', especialidad: 'Control QA', recomendacion: 'Caso de prueba.',
      mediciones: { peso: 70, altura: 170, monitor: { frecuenciaCardiaca: 76, temperatura: 37, spo2: 98,
        timestamp: instante, fuentes: { frecuenciaCardiaca: 'sensor', temperatura: 'sensor', spo2: 'sensor' } } },
    }, medico);
    assert.equal(guardado.status, 201);
    return guardado.datos;
  };
  const proponer = async (triaje) => {
    const r = await request('/uci/ingresos', 'POST', { triajeId: triaje.id }, medico);
    assert.equal(r.status, 201);
    return r.datos;
  };
  const origen = await crear('90084001');
  const [uno, dos] = await Promise.all([proponer(origen), proponer(origen)]);
  assert.equal(uno.id, dos.id);
  assert.equal(uno.origen, 'PROPUESTO_MANUAL');

  const otro = await proponer(await crear('90084002'));
  const aceptar = (id, cama, token = medico) => request('/uci/ingresos/' + id + '/aceptar', 'PATCH', { cama }, token);
  assert.equal((await aceptar(uno.id, 1, adminToken)).status, 403);
  const carrera = await Promise.all([aceptar(uno.id, 1), aceptar(otro.id, 1)]);
  assert.deepEqual(carrera.map((r) => r.status).sort(), [200, 409]);
  const ingresado = carrera.find(({ status }) => status === 200).datos;
  const paciente = ingresado.id === uno.id ? origen : { dni: '90084002' };
  const duplicado = await proponer(await crear(paciente.dni));
  assert.equal((await aceptar(duplicado.id, 2)).status, 409);

  const detalle = await request('/uci/ingresos/' + ingresado.id, 'GET', undefined, medico);
  assert.equal(detalle.datos.mediciones.length, 1);
  assert.equal(detalle.datos.mediciones[0].tomadaEn, instante);
  assert.equal(detalle.datos.mediciones[0].origen, 'SENSOR');
  assert.equal(detalle.datos.mediciones[0].tomadaPor.nombre, 'Profesional QA');
  const salida = await request('/uci/ingresos/' + ingresado.id + '/egresar', 'PATCH', undefined, medico);
  assert.equal(salida.datos.estado, 'EGRESADO');
  assert.equal(salida.datos.cama, null);
  assert.equal((await aceptar(duplicado.id, 1)).status, 200);
  await request('/uci/ingresos/' + duplicado.id + '/egresar', 'PATCH', undefined, medico);
});
