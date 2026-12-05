import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import jwt from 'jsonwebtoken';
import app from '../dist/app.js';
import { prisma } from '../dist/lib/prisma.js';
import { capacidadUci } from '../dist/services/uci.service.js';

test('la sala distingue camas realmente libres de un esquema de UCI incompleto', async (t) => {
  process.env.JWT_SECRET = 'sesion-sintetica-uci';
  const token = jwt.sign({ id: 'qa', rol: 'MEDICO' }, process.env.JWT_SECRET);
  t.mock.method(console, 'error', () => {});
  const buscarUsuario = prisma.user.findUnique;
  const buscarIngresos = prisma.ingresoUci.findMany;
  let codigo;
  prisma.user.findUnique = async () => ({ id: 'qa', rol: 'MEDICO', activo: true });
  prisma.ingresoUci.findMany = async () => {
    if (codigo) throw new Prisma.PrismaClientKnownRequestError('Detalle privado de prueba', {
      code: codigo,
      clientVersion: Prisma.prismaVersion.client,
    });
    return [];
  };
  t.after(() => {
    prisma.user.findUnique = buscarUsuario;
    prisma.ingresoUci.findMany = buscarIngresos;
  });

  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const sala = 'http://127.0.0.1:' + server.address().port + '/api/uci/sala';
  const consultar = () => fetch(sala, { headers: { Authorization: 'Bearer ' + token } });

  assert.equal((await fetch(sala)).status, 401);
  for (codigo of ['P2021', 'P2022']) {
    const respuesta = await consultar();
    assert.equal(respuesta.status, 503);
    assert.equal(respuesta.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await respuesta.json(), { error: 'Faltan migraciones de la base de datos de UCI.' });
  }

  codigo = undefined;
  const respuesta = await consultar();
  assert.equal(respuesta.status, 200);
  const disponible = await respuesta.json();
  assert.equal(disponible.capacidad, capacidadUci);
  assert.equal(disponible.camas.length, capacidadUci);
  assert.ok(disponible.camas.every((cama, i) => cama.numero === i + 1 && cama.ingreso === null));
  assert.deepEqual(disponible.cola, []);
});
