import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = process.env.MEDISYNC_PLAYWRIGHT
  ? await import(pathToFileURL(process.env.MEDISYNC_PLAYWRIGHT))
  : await import('playwright');
const web = process.env.MEDISYNC_WEB || 'http://127.0.0.1:5203';
const api = process.env.MEDISYNC_API || 'http://127.0.0.1:3033/api';
const device = process.env.IOT_TRIAJE_TOKEN;
const carpeta = resolve(process.env.MEDISYNC_QA || 'test-results/triaje-v2');
const puntos = new Set([new URL(web).origin, new URL(api).origin]);
const perfiles = [
  { width: 1366, height: 768, dpr: 1 },
  { width: 1366, height: 768, dpr: 2 },
  { width: 1920, height: 1080, dpr: 1 },
  { width: 1920, height: 1080, dpr: 2 },
  { width: 390, height: 844, dpr: 1 },
  { width: 390, height: 844, dpr: 2 },
];
const seed = await readFile('backend/prisma/seed.ts', 'utf8');
const email = /emailAdmin = '([^']+)'/.exec(seed)[1];
const password = /passwordPlana = '([^']+)'/.exec(seed)[1];
const pausa = (pag) => pag.getByRole('button', { name: 'Pausar', exact: true });
const saltar = (pag) => pag.getByRole('button', { name: 'Omitir animación', exact: true }).click();
const boton = (pag, name) => pag.getByRole('button', { name, exact: true });
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const puesto = (pag) =>
  pag.evaluate(() => JSON.parse(sessionStorage.getItem('medisync:triaje:v2')));
const etapa = (pag, nombre) => pag.getByRole('heading', { name: nombre, exact: true }).waitFor();
let token;
const casos = [];
const capturas = [];
const errores = [];
let siguienteDni = 90000200;
await mkdir(carpeta, { recursive: true });
const navegador = await chromium.launch({
  executablePath: process.env.MEDISYNC_CHROME || undefined,
  args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

async function contexto(perfil) {
  const context = await navegador.newContext({
    viewport: { width: perfil.width, height: perfil.height },
    deviceScaleFactor: perfil.dpr,
    isMobile: perfil.width === 390,
    hasTouch: perfil.width === 390,
    locale: 'es-PE',
    acceptDownloads: true,
    reducedMotion: 'no-preference',
  });
  await context.route('**/*', (ruta) => {
    const url = new URL(ruta.request().url());
    return puntos.has(url.origin) || !['http:', 'https:'].includes(url.protocol)
      ? ruta.continue()
      : ruta.abort();
  });
  if (token)
    await context.addInitScript((valor) => localStorage.setItem('medisync_token', valor), token);
  if (modo === 'flujo')
    await context.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (tipo, ...args) {
        return ['webgl', 'webgl2', 'experimental-webgl'].includes(tipo)
          ? null
          : getContext.call(this, tipo, ...args);
      };
    });
  if (modo === 'capturas') {
    // Mantiene el DPR del perfil durante la captura. La adaptación se verifica por separado.
    await context.addInitScript(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    });
  }
  const pag = await context.newPage();
  pag.on('pageerror', (error) => {
    if (modo !== 'flujo' || !/Error creating WebGL context/.test(error.message))
      errores.push(error.message);
  });
  pag.setDefaultTimeout(modo === 'capturas' ? 35000 : 17000);
  return { pag, context };
}
async function login() {
  const { pag, context } = await contexto(perfiles[0]);
  await pag.goto(web + '/dashboard');
  await pag.locator('input[type=email]').fill(email);
  await pag.locator('input[type=password]').fill(password);
  await boton(pag, 'Iniciar Sesión').click();
  await pag.getByRole('heading', { name: 'Panel de control' }).waitFor();
  await pag.getByText('Activo', { exact: true }).waitFor();
  token = await pag.evaluate(() => localStorage.getItem('medisync_token'));
  assert.ok(token);
  await context.close();
}
async function apiJson(path, options = {}) {
  const res = await fetch(api + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      ...options.headers,
    },
  });
  assert.ok(res.ok, path + ' HTTP ' + res.status);
  return res.status === 204 ? null : res.json();
}
async function pruebaLayout(pag) {
  const geometria = await pag.evaluate(() => {
    const canvas = document.querySelector('.escena-triaje canvas');
    const escena = document.querySelector('.escena-triaje').getBoundingClientRect();
    const pie = document.querySelector('.tarjeta-triaje footer').getBoundingClientRect();
    return {
      alto: innerHeight,
      pagina: document.documentElement.scrollHeight,
      arriba: escena.top,
      abajo: escena.bottom,
      pie: pie.bottom,
      dpr: canvas && Math.round((canvas.width / canvas.clientWidth) * 100) / 100,
    };
  });
  assert.ok(geometria.pagina <= geometria.alto + 1);
  assert.ok(
    geometria.arriba >= 0 &&
      geometria.abajo <= geometria.alto &&
      geometria.pie <= geometria.alto + 1
  );
  return geometria.dpr;
}
async function captura(pag, nombre) {
  const dpr = await pruebaLayout(pag);
  const esperado = await pag.evaluate(() => Math.min(devicePixelRatio, 2));
  assert.ok(
    dpr !== null && Math.abs(dpr - esperado) < 0.03,
    'DPR del canvas ' + dpr + '; esperado ' + esperado
  );
  await pag.mouse.move(1, 1);
  await pag.screenshot({ path: resolve(carpeta, nombre + '.png'), timeout: 25000 });
  capturas.push({ archivo: nombre + '.png', dpr });
}
async function fuenteSensor(pag) {
  if (!device) throw new Error('Falta IOT_TRIAJE_TOKEN para probar la estación');
  const activa = (await puesto(pag)).sesionSensor;
  const headers = { Authorization: 'Bearer ' + device };
  let datos;
  for (let i = 0; i < 22; i++) {
    datos = await apiJson('/sensores/estacion', { headers });
    if (datos?.sesion === activa) break;
    await esperar(300);
  }
  assert.equal(datos?.sesion, activa);
  const lectura = {
    dispositivoId: 'DISP-TRIAJE-01',
    sesion: activa,
    timestamp: new Date().toISOString(),
    temperatura: 37.2,
    spo2: 98,
    frecuenciaCardiaca: 77,
  };
  const fuera = await fetch(api + '/sensores', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...lectura, sesion: 'fuera-de-consulta' }),
  });
  assert.equal(fuera.status, 409);
  await apiJson('/sensores', { method: 'POST', headers, body: JSON.stringify(lectura) });
  await pag.getByText('Sensor · Estable', { exact: true }).first().waitFor();
  assert.equal((await puesto(pag)).lecturas.temperatura.fecha, lectura.timestamp);
}
async function fuenteManual(pag) {
  if (!(await pag.getByText('Ingresar signos manualmente', { exact: true }).isVisible()))
    await saltar(pag);
  await pag.getByText('Ingresar signos manualmente', { exact: true }).click();
  await pag.getByLabel('Temperatura', { exact: true }).fill('37.2');
  await pag.getByLabel('SpO₂', { exact: true }).fill('98');
  await pag.getByLabel('Pulso', { exact: true }).fill('77');
  await boton(pag, 'Confirmar signos').click();
  await pag.getByText('Manual · Estable', { exact: true }).first().waitFor();
}
async function sintomas(pag, urgencia) {
  await pag
    .getByLabel('Transcripción de síntomas')
    .fill('QA ' + urgencia + ' · texto de verificación del sistema.');
  await boton(pag, 'Confirmar síntomas').click();
}
async function irResultado(pag, guardarImagen) {
  const url = '**/api/triaje';
  let continuar;
  const capturada = new Promise((resolver) => {
    continuar = resolver;
  });
  const observar = async (ruta) => {
    const respuesta = await ruta.fetch();
    await capturada;
    await ruta.fulfill({ response: respuesta });
  };
  if (guardarImagen) await pag.route(url, observar);
  try {
    await boton(pag, 'Evaluar').click();
    await etapa(pag, 'Evaluación');
    if (guardarImagen) await guardarImagen('05-evaluacion');
    continuar();
    await etapa(pag, 'Resultado');
    if (guardarImagen) await guardarImagen('06-resultado');
  } finally {
    continuar();
    if (guardarImagen) await pag.unroute(url, observar);
  }
}
async function derivar(pag, urgencia, imagen) {
  await boton(pag, 'Derivar').click();
  await etapa(pag, 'Derivación');
  if (imagen) {
    await esperar(1950);
    await pausa(pag).click();
    await imagen('07-derivacion-' + urgencia.toLowerCase());
    await boton(pag, 'Reanudar').click();
  }
  if ((await puesto(pag)).etapa === 'derivacion') await saltar(pag);
  await pag.getByText('Derivación completada.', { exact: true }).waitFor();
}
async function recorrido(perfil, urgencia, fotos = false, conSensor = false, depurar = false) {
  const { pag, context } = await contexto(perfil);
  const prefijo = perfil.width + 'x' + perfil.height + '-dpr' + perfil.dpr;
  const imagen = fotos ? (nombre) => captura(pag, prefijo + '-' + nombre) : undefined;
  const dni = String(++siguienteDni);
  const antes = await apiJson('/triajes');
  pag.on('dialog', (dialog) => dialog.accept());
  try {
    await pag.goto(web + '/triaje' + (depurar ? '?debug=colisiones' : ''));
    await etapa(pag, 'Llegada');
    if (fotos) {
      await pag.locator('[data-escena=lista]').waitFor({ timeout: 26000 });
      await pruebaLayout(pag);
    }
    await boton(pag, 'Recibir paciente').click();
    if (imagen) {
      await esperar(600);
      if (await pausa(pag).isVisible()) await pausa(pag).click();
      await imagen('01-llegada');
      await boton(pag, 'Reanudar').click();
    }
    if (await boton(pag, 'Siguiente').isVisible()) await boton(pag, 'Siguiente').click();
    await etapa(pag, 'Identificación');
    await pag.getByLabel('DNI', { exact: true }).fill(dni);
    if (conSensor) {
      await pag.getByText(/escribe el nombre del paciente/i).waitFor();
    }
    await pag.getByLabel('Nombre completo').fill('Paciente de control QA');
    await pag.getByLabel('Edad (años)').fill('44');
    if (imagen) await imagen('02-identificacion');
    await boton(pag, 'Siguiente').click();
    await etapa(pag, 'Antropometría');
    await pag.getByLabel('Peso (kg)').fill('72.4');
    await pag.getByLabel('Talla (cm)').fill('171');
    await boton(pag, 'Confirmar peso y talla').click();
    if (!(await boton(pag, 'Siguiente').isEnabled())) await saltar(pag);
    if (imagen) await imagen('03-antropometria');
    await boton(pag, 'Siguiente').click();
    await etapa(pag, 'Entrevista');
    assert.equal(await boton(pag, 'Evaluar').isEnabled(), false);
    await sintomas(pag, urgencia);
    assert.equal(await boton(pag, 'Evaluar').isEnabled(), false);
    if (conSensor) await fuenteSensor(pag);
    else await fuenteManual(pag);
    if (imagen) await imagen('04-entrevista');
    if (conSensor) {
      await pag.reload({ waitUntil: 'domcontentloaded' });
      await etapa(pag, 'Entrevista');
      assert.equal((await puesto(pag)).lecturas.spo2.fuente, 'sensor');
      assert.ok(await boton(pag, 'Evaluar').isEnabled());
    }
    await irResultado(pag, imagen);
    await pag.getByText(urgencia, { exact: true }).first().waitFor();
    await derivar(pag, urgencia, imagen);
    const guardada = await puesto(pag);
    const despues = await apiJson('/triajes');
    assert.equal(despues.length, antes.length + Number(urgencia !== 'NULA'));
    if (urgencia !== 'NULA') {
      const registro = despues.find(({ id }) => id === guardada.idGuardado);
      assert.equal(registro.dni, dni);
      assert.equal(
        registro.mediciones.monitor.fuentes.temperatura,
        conSensor ? 'sensor' : 'manual'
      );
    }
    casos.push({ urgencia, perfil: prefijo, fuente: conSensor ? 'sensor' : 'manual' });
    return { pag, context, guardada };
  } catch (error) {
    await pag
      .screenshot({ path: resolve(carpeta, 'error-' + prefijo + '-' + urgencia + '.png') })
      .catch(() => {});
    await context.close();
    throw error;
  }
}

async function regresiones() {
  const { pag, context, guardada } = await recorrido(perfiles[0], 'ALTA', false, true);
  try {
    const informe = pag.waitForEvent('download');
    await boton(pag, 'Descargar informe').click();
    assert.match((await informe).suggestedFilename(), /\.pdf$/i);
    await boton(pag, 'Continuar en la UCI').click();
    await pag.waitForURL('**/uci-virtual?triaje=' + guardada.idGuardado);
    await boton(pag, 'Cortar señal').click();
    await pag.reload();
    await pag.getByText('Sin señal del sensor', { exact: true }).waitFor();
    const monitor = pag.getByRole('region', { name: 'Monitor de la Cama 5' });
    assert.match(await monitor.innerText(), /77 bpm/);
    await boton(pag, 'Reconectar sensor').click();
    await pag.getByText('Señal recuperada', { exact: true }).waitFor();
    assert.match(await monitor.innerText(), /77 bpm/);
    await pag.getByRole('link', { name: '← Volver al triaje' }).click();
    await etapa(pag, 'Derivación');
    await boton(pag, 'Atrás').click();
    await etapa(pag, 'Resultado');
    assert.equal((await puesto(pag)).escenaRestaurada.utileria.camilla, false);
    await boton(pag, 'Atrás').click();
    await etapa(pag, 'Evaluación');
    assert.equal((await puesto(pag)).resultado, undefined);
    await boton(pag, 'Atrás').click();
    await etapa(pag, 'Entrevista');
    await pag.getByLabel('Transcripción de síntomas').fill('QA error temporal');
    await boton(pag, 'Confirmar síntomas').click();
    await boton(pag, 'Evaluar').click();
    await pag.getByText('Gemini alcanzó el límite de cuota.', { exact: true }).waitFor();
    await boton(pag, 'Reintentar').click();
    await pag.getByText('Gemini alcanzó el límite de cuota.', { exact: true }).waitFor();
    assert.equal((await apiJson('/triajes/' + guardada.idGuardado)).urgencia, 'ALTA');
    await boton(pag, 'Atrás').click();
    await etapa(pag, 'Entrevista');
    await sintomas(pag, 'MEDIA');
    await irResultado(pag);
    await derivar(pag, 'MEDIA');
    assert.equal((await puesto(pag)).idGuardado, guardada.idGuardado);
    assert.equal((await apiJson('/triajes/' + guardada.idGuardado)).urgencia, 'MEDIA');
    await boton(pag, 'Volver a Antropometría').click();
    await etapa(pag, 'Antropometría');
    const restaurada = await puesto(pag);
    assert.deepEqual(restaurada.lecturas, {});
    assert.equal(restaurada.sintomas, '');
    assert.equal(restaurada.paciente.peso, 72.4);
    await boton(pag, 'Atrás').click();
    await etapa(pag, 'Identificación');
    assert.equal((await puesto(pag)).paciente.peso, undefined);
    await boton(pag, 'Atrás').click();
    await etapa(pag, 'Llegada');
    await boton(pag, 'Recibir paciente').click();
    await boton(pag, 'Siguiente').click();
    await etapa(pag, 'Identificación');
    await pag.goBack({ waitUntil: 'domcontentloaded' });
    await etapa(pag, 'Llegada');
    await pag.goto(web + '/dashboard');
    const registro = pag.locator('article').filter({ hasText: 'Paciente de control QA' });
    const edicion = registro
      .count()
      .then((n) =>
        n ? registro.first().getByRole('button', { name: 'Editar' }) : boton(pag, 'Editar').first()
      );
    await (await edicion).click();
    await etapa(pag, 'Entrevista');
    await sintomas(pag, 'NULA');
    await irResultado(pag);
    await boton(pag, 'Eliminar registro anterior').click();
    await pag
      .getByText('La evaluación anterior sigue en el historial.')
      .waitFor({ state: 'hidden' });
    await apiJson('/sensores', {
      method: 'POST',
      body: JSON.stringify({
        dispositivoId: 'DISP-UCI-04',
        paciente: 'QA',
        frecuenciaCardiaca: 79,
        temperatura: 36.8,
        spo2: 97,
      }),
    });
    await pag.goto(web + '/uci-virtual');
    await boton(pag, 'Abrir monitor').click();
    await pag.getByText('Telemetría activa', { exact: true }).waitFor();
    casos.push({
      controles: [
        'PDF',
        'Cama 4',
        'Cama 5 y recarga',
        'BACK',
        'edición',
        'eliminación',
        'PUT con mismo id',
      ],
    });
  } finally {
    await context.close();
  }
}

const modo = process.env.MEDISYNC_CHECK ?? 'todo';
try {
  await login();
  if (modo !== 'capturas') {
    await regresiones();
    for (const urgencia of ['NULA', 'BAJA'])
      await (await recorrido(perfiles[0], urgencia)).context.close();
  }
  if (modo !== 'flujo') {
    for (const [indice, perfil] of perfiles.entries()) {
      const urgencia = ['ALTA', 'MEDIA', 'BAJA', 'NULA', 'BAJA', 'ALTA'][indice];
      if (process.env.MEDISYNC_PERFIL && Number(process.env.MEDISYNC_PERFIL) !== indice + 1)
        continue;
      try {
        await (await recorrido(perfil, urgencia, true)).context.close();
        console.log('Capturas', perfil, urgencia);
      } catch (error) {
        errores.push(error.stack ?? String(error));
        console.error(error.message);
      }
    }
    const { pag, context } = await recorrido(perfiles[0], 'ALTA', false, false, true);
    await pag.locator('[data-escena=lista]').waitFor();
    await captura(pag, 'debug-colisiones');
    await context.close();
  }
} catch (error) {
  errores.push(error.stack ?? String(error));
  console.error(error);
} finally {
  await navegador.close();
  await writeFile(
    resolve(carpeta, 'resultado-e2e.json'),
    JSON.stringify({ casos, capturas, errores }, null, 2)
  );
}
assert.deepEqual(errores, []);
