import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../dist/app.js';
import { prisma } from '../dist/lib/prisma.js';

test('Consultar DNI protege el historial y resuelve el nombre con el proveedor cuando hace falta', async (t) => {
  const claveSesion = 'clave-sintetica-dni';
  const tokenProveedor = 'token-sintetico-dni';
  t.mock.method(console, 'warn', () => {});
  process.env.JWT_SECRET = claveSesion;
  process.env.DNI_API_TOKEN = '';
  const token = jwt.sign({ id: 'qa', rol: 'MEDICO' }, claveSesion);
  const solicitar = globalThis.fetch;
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/consultar-dni';
  const dni = '00000000';
  let nombreGuardado = 'María Paciente de Prueba';
  let fallaHistorial = false;
  let devolverProveedor = () => Response.json({
    first_name: 'Ana María',
    first_last_name: 'Prueba',
    second_last_name: 'Sintética',
    document_number: dni,
    extra: 'Campo interno del proveedor',
  });

  const buscar = t.mock.fn(async () => {
    if (fallaHistorial) throw new Error('Historial temporalmente inaccesible');
    return nombreGuardado ? { nombreCompleto: nombreGuardado } : null;
  });
  const buscarOriginal = prisma.triaje.findFirst;
  prisma.triaje.findFirst = buscar;
  t.after(() => { prisma.triaje.findFirst = buscarOriginal; });
  const proveedor = t.mock.method(globalThis, 'fetch', async (url, opciones) => {
    assert.equal(String(url), 'https://api.decolecta.com/v1/reniec/dni?numero=00000000');
    assert.equal(opciones.headers.Authorization, 'Bearer ' + tokenProveedor);
    assert.ok(opciones.signal instanceof AbortSignal);
    return devolverProveedor();
  });

  const consultar = (valor = dni, autenticar = true) => solicitar(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(autenticar && { Authorization: 'Bearer ' + token }),
    },
    body: JSON.stringify({ dni: valor }),
  });
  assert.equal((await consultar(dni, false)).status, 401);
  assert.equal((await consultar(0)).status, 400);
  assert.equal(buscar.mock.callCount(), 0);

  const local = await consultar(' ' + dni + ' ');
  assert.equal(local.status, 200);
  assert.equal(local.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await local.json(), { nombreCompleto: nombreGuardado });
  assert.equal(buscar.mock.calls[0].arguments[0].where.dni, dni);
  assert.equal(proveedor.mock.callCount(), 0);

  nombreGuardado = '';
  const sinToken = await consultar();
  assert.equal(sinToken.status, 503);
  assert.match((await sinToken.json()).error, /manualmente/);
  assert.equal(proveedor.mock.callCount(), 0);

  process.env.DNI_API_TOKEN = ' ' + tokenProveedor + ' ';
  const externo = await consultar();
  assert.equal(externo.status, 200);
  assert.deepEqual(await externo.json(), { nombreCompleto: 'Ana María Prueba Sintética' });

  fallaHistorial = true;
  assert.equal((await consultar()).status, 200);

  devolverProveedor = () => new Response(null, { status: 404 });
  assert.equal((await consultar()).status, 404);
  for (const estado of [401, 429, 502]) {
    devolverProveedor = () => new Response(null, { status: estado });
    assert.equal((await consultar()).status, 503);
  }
  devolverProveedor = () => Response.json({ full_name: 'Otro registro', document_number: '99999999' });
  assert.equal((await consultar()).status, 503);
  devolverProveedor = () => { throw new DOMException('Plazo agotado', 'TimeoutError'); };
  assert.equal((await consultar()).status, 503);
});
