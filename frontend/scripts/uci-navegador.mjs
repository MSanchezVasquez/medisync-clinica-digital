import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = process.env.MEDISYNC_PLAYWRIGHT
  ? await import(pathToFileURL(process.env.MEDISYNC_PLAYWRIGHT))
  : await import('playwright');
const web = process.env.MEDISYNC_WEB || 'http://127.0.0.1:5211';
const api = process.env.MEDISYNC_API || 'http://127.0.0.1:3041/api';
const equipo = process.env.IOT_UCI_TOKEN;
const carpeta = resolve(process.env.MEDISYNC_QA || 'test-results/uci-v3');
assert.ok(equipo, 'Define IOT_UCI_TOKEN para el equipo de pruebas.');
assert.ok(
  [web, api].every((url) => new URL(url).hostname === '127.0.0.1'),
  'Ejecutar solo con un entorno aislado local.'
);
await mkdir(carpeta, { recursive: true });

const errores = [];
const resultados = [];
const fotos = [];
const navegador = await chromium.launch({
  executablePath: process.env.MEDISYNC_CHROME || undefined,
  args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const context = await navegador.newContext({
  viewport: { width: 1366, height: 818 },
  locale: 'es-PE',
  acceptDownloads: true,
});
const page = await context.newPage();
page.on('pageerror', (error) => errores.push(error.message));
page.setDefaultTimeout(27000);
const boton = (name) => page.getByRole('button', { name, exact: true });
const tab = (name) => page.getByRole('tab', { name });
const titulo = (name) => page.getByRole('heading', { name, exact: true }).waitFor();
const omitir = async () => {
  const skip = boton('Omitir animación');
  if (await skip.isVisible()) await skip.click();
};
const ejecutar = async (ruta, token, method = 'GET', body) => {
  const res = await fetch(api + ruta, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const datos = await res.json().catch(() => null);
  return { res, datos };
};
const json = async (...args) => {
  const { res, datos } = await ejecutar(...args);
  assert.ok(res.ok, args[0] + ' devolvió ' + res.status + ' ' + (datos?.error ?? ''));
  return datos;
};
async function verificarVista(pag) {
  const dimensiones = await pag.evaluate(() => {
    const escena = document.querySelector('.uci-escena').getBoundingClientRect();
    return {
      viewport: innerHeight,
      documento: document.documentElement.scrollHeight,
      ancho: innerWidth,
      documentoAncho: document.documentElement.scrollWidth,
      escena: escena.height,
      finalEscena: escena.bottom,
    };
  });
  assert.ok(
    dimensiones.documento <= dimensiones.viewport + 1 &&
      dimensiones.documentoAncho <= dimensiones.ancho + 1
  );
  assert.ok(dimensiones.escena > 140 && dimensiones.finalEscena < dimensiones.viewport);
  return dimensiones;
}
async function captura(nombre, pag = page) {
  await verificarVista(pag);
  await pag.locator('[data-uci-3d="lista"] canvas').waitFor();
  await pag.evaluate(
    () => new Promise((resolver) => requestAnimationFrame(() => requestAnimationFrame(resolver)))
  );
  await pag.screenshot({ path: resolve(carpeta, nombre + '.png'), timeout: 32000 });
  fotos.push(nombre + '.png');
}

try {
  const seed = await readFile(new URL('../../backend/prisma/seed.ts', import.meta.url), 'utf8');
  const admin = await json('/auth/login', undefined, 'POST', {
    email: /emailAdmin = '([^']+)'/.exec(seed)[1],
    password: /passwordPlana = '([^']+)'/.exec(seed)[1],
  });
  const cuenta = {
    email: randomUUID() + '@uci.test',
    password: 'Local-uci-2026!',
    nombre: 'Ana Robles',
    rol: 'ENFERMERO',
  };
  assert.equal((await json('/usuarios', admin.token, 'POST', cuenta)).usuario.rol, 'ENFERMERO');
  await page.goto(web + '/login');
  await page.locator('input[type=email]').fill(cuenta.email);
  await page.locator('input[type=password]').fill(cuenta.password);
  await boton('Iniciar Sesión').click();
  await titulo('Panel de control');
  const sesion = await page.evaluate(() => ({
    token: localStorage.getItem('medisync_token'),
    usuario: localStorage.getItem('medisync_user'),
  }));
  const token = sesion.token;
  assert.ok(token);
  await page.getByText(/UCI: [0-4]\/4 camas/).waitFor();
  await boton('Nueva consulta').click();
  await titulo('Llegada');
  await boton('Recibir paciente').click();
  if (await boton('Siguiente').isVisible()) await boton('Siguiente').click();
  await titulo('Identificación');
  const dni = String(90000000 + Math.floor(Math.random() * 900000));
  await page.getByLabel('DNI', { exact: true }).fill(dni);
  await page.getByLabel('Nombre completo').fill('Marta Salazar Reyes');
  await page.getByLabel('Edad (años)').fill('57');
  await boton('Siguiente').click();
  await titulo('Antropometría');
  await page.getByLabel('Peso (kg)').fill('71');
  await page.getByLabel('Talla (cm)').fill('169');
  await boton('Confirmar peso y talla').click();
  if (!(await boton('Siguiente').isEnabled())) await omitir();
  await boton('Siguiente').click();
  await titulo('Entrevista');
  await page.getByLabel('Transcripción de síntomas').fill('QA ALTA, falta de aire, mareos');
  await boton('Confirmar síntomas').click();
  const manual = page.getByText('Ingresar signos manualmente', { exact: true });
  if (!(await manual.isVisible())) await omitir();
  await manual.click();
  await page.getByLabel('Temperatura', { exact: true }).fill('37.2');
  await page.getByLabel('SpO₂', { exact: true }).fill('98');
  await page.getByLabel('Pulso', { exact: true }).fill('77');
  await boton('Confirmar signos').click();
  await page.getByText('Manual · Estable', { exact: true }).first().waitFor();
  await boton('Evaluar').click();
  await titulo('Resultado');
  await page.getByText('ALTA', { exact: true }).first().waitFor();
  await boton('Derivar').click();
  await titulo('Derivación');
  await omitir();
  await page.getByText('Derivación completada.', { exact: true }).waitFor();
  const descarga = page.waitForEvent('download');
  await boton('Descargar informe').click();
  assert.match((await descarga).suggestedFilename(), /\.pdf$/i);
  await boton('Continuar en la UCI').click();
  await page.waitForURL('**/uci-virtual?triaje=*');
  const triajeId = new URL(page.url()).searchParams.get('triaje');
  await titulo('Cola de ingreso');
  await page.locator('.uci-cola [data-destacado=true]').getByText('Marta Salazar Reyes').waitFor();
  await captura('01-cola');
  resultados.push('Login, inicio, triaje ALTA, PDF y cola destacada');
  await page
    .locator('.uci-cola [data-destacado=true]')
    .getByRole('button', { name: 'Ingresar a cama' })
    .click();
  await boton('Confirmar ingreso').click();
  await page.getByText(/Traslado a la cama/).waitFor();
  await page.waitForTimeout(4150);
  await captura('02-traslado');
  await titulo('Marta Salazar Reyes');
  await page.getByText(dni, { exact: true }).waitFor();
  await tab('Síntomas').click();
  await page.getByRole('list', { name: 'Síntomas' }).getByText('mareos', { exact: true }).waitFor();
  await tab('Signos vitales').click();
  await page.getByText('Historial de mediciones').waitFor();
  await page.locator('.uci-traslado').waitFor({ state: 'hidden' });
  await boton('Enfocar cama').click();
  await page.waitForTimeout(750);
  await captura('03-cama-ocupada');

  const sala = await json('/uci/sala', token);
  const ingreso = sala.camas.find((c) => c.ingreso?.triajeId === triajeId).ingreso;
  const sensor = await json('/uci/sala', equipo);
  const { dispositivoId } = sensor.camas.find((c) => c.ingresoId === ingreso.id);
  const publicar = (signos) =>
    json('/sensores', equipo, 'POST', {
      dispositivoId,
      ingresoId: ingreso.id,
      timestamp: new Date().toISOString(),
      ...signos,
    });
  await boton('Volver a medir').click();
  await page.getByText('Enfermería en camino', { exact: true }).waitFor();
  await boton('Seguir al personal de enfermería').click();
  await page.getByText('Midiendo…', { exact: true }).waitFor();
  await page.waitForTimeout(850);
  await captura('04-midiendo');
  await boton('Acercar al monitor').click();
  await publicar({ pulso: 83, temperatura: 37.5, spo2: 97 });
  await page.getByText('Resultado registrado', { exact: true }).waitFor();
  await page.waitForTimeout(850);
  await captura('05-resultado');
  const ficha = await json('/uci/ingresos/' + ingreso.id, token);
  assert.equal(ficha.mediciones.length, 2);
  assert.equal(ficha.mediciones[0].origen, 'SENSOR');
  assert.equal(ficha.mediciones[0].tomadaPor.nombre, cuenta.nombre);
  assert.equal(ficha.mediciones[0].pulso, 83);
  assert.equal(ficha.mediciones[1].origen, 'MANUAL');
  await boton('Volver a medir').waitFor();
  resultados.push('Traslado, ficha, síntomas, nueva lectura por dispositivo, autor e historial');
  await boton('Volver a medir').click();
  await boton('Ingresar medición manual').click();
  const manualPanel = page.locator('.uci-medicion');
  await manualPanel.getByLabel('Pulso (lpm)').fill('79');
  await manualPanel.getByLabel('Temperatura (°C)').fill('36.9');
  await manualPanel.getByLabel('SpO₂ (%)').fill('98');
  await boton('Guardar medición').click();
  await page.getByText('Resultado registrado', { exact: true }).waitFor();
  const manualGuardado = await json('/uci/ingresos/' + ingreso.id, token);
  assert.equal(manualGuardado.mediciones[0].origen, 'MANUAL');
  assert.equal(manualGuardado.mediciones[0].pulso, 79);
  resultados.push('Respaldo manual después de 15 s');

  const muestra = ficha.mediciones[1];
  const preparar = async (nombreCompleto, i, urgencia = 'ALTA') => {
    const datos = await json('/triajes', token, 'POST', {
      nombreCompleto,
      dni: String(91000000 + Math.floor(Math.random() * 900000)),
      edad: 29 + 12 * i,
      peso: 61 + i * 8,
      altura: 158 + i * 5,
      sintomas: 'Observación en urgencias',
      especialidad: 'Medicina de urgencias',
      recomendacion: 'Valoración por el equipo clínico.',
      urgencia,
      mediciones: {
        peso: 61 + i * 8,
        altura: 158 + i * 5,
        monitor: {
          frecuenciaCardiaca: muestra.pulso + i,
          temperatura: muestra.temperatura,
          spo2: muestra.spo2 - i,
          timestamp: new Date().toISOString(),
          fuentes: { temperatura: 'manual', frecuenciaCardiaca: 'manual', spo2: 'manual' },
        },
      },
    });
    const sala = await json('/uci/sala', token);
    return { triaje: datos, ingreso: sala.cola.find((inc) => inc.triajeId === datos.id) };
  };
  const media = await preparar('Diego Fernández', 2, 'MEDIA');
  assert.equal(media.ingreso, undefined);
  const baja = await preparar('Miguel Alvarado', 1, 'BAJA');
  assert.equal(baja.ingreso, undefined);
  const bloqueo = await ejecutar('/uci/ingresos', token, 'POST', { triajeId: baja.triaje.id });
  assert.equal(bloqueo.res.status, 422);
  for (const [i, nombre] of ['Daniel Paredes', 'Elena Velarde', 'Sofía Castillo'].entries()) {
    const otro = await preparar(nombre, i + 1);
    await json('/uci/ingresos/' + otro.ingreso.id + '/aceptar', token, 'PATCH', { cama: i + 2 });
  }
  await page.goto(web + '/dashboard');
  const historial = page.getByRole('article');
  const mediaEnHistorial = historial.filter({ hasText: 'Diego Fernández' });
  const bajaEnHistorial = historial.filter({ hasText: 'Miguel Alvarado' });
  await bajaEnHistorial.getByRole('heading', { name: 'Miguel Alvarado' }).waitFor();
  assert.equal(await bajaEnHistorial.getByRole('link', { name: 'Abrir en UCI' }).count(), 0);
  assert.equal(
    await bajaEnHistorial.getByRole('button', { name: 'Proponer ingreso a UCI' }).count(),
    0
  );
  await mediaEnHistorial.getByRole('button', { name: 'Proponer ingreso a UCI' }).click();
  await page.waitForURL('**/uci-virtual?triaje=' + media.triaje.id);
  await tab(/Cola de ingreso/).click();
  await page.getByText('Sala llena · Esperando cama', { exact: true }).waitFor();
  await boton('Volver a la vista general').click();
  await page.waitForTimeout(1800);
  await captura('06-sala-llena');
  assert.equal((await json('/uci/sala', token)).camas.filter((c) => c.ingreso).length, 4);
  resultados.push('Capacidad de cuatro camas, MEDIA por propuesta y BAJA excluida');

  const mobile = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  await mobile.addInitScript(({ token, usuario }) => {
    localStorage.setItem('medisync_token', token);
    localStorage.setItem('medisync_user', usuario);
  }, sesion);
  const telefono = await mobile.newPage();
  await telefono.goto(web + '/uci-virtual?triaje=' + triajeId);
  await telefono.getByRole('heading', { name: 'Marta Salazar Reyes' }).waitFor();
  await captura('07-movil', telefono);
  await mobile.close();

  await page.getByRole('button', { name: 'Cama 1 Ocupada' }).click();
  await boton('Volver a medir').click();
  await page.getByText('Enfermería en camino', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Cama 2 Ocupada' }).click();
  await page.getByRole('heading', { name: 'Daniel Paredes' }).waitFor();
  assert.equal((await json('/uci/ingresos/' + ingreso.id, token)).solicitudId, null);
  await page.getByRole('button', { name: 'Cama 1 Ocupada' }).click();
  await boton('Egresar de la UCI').click();
  await boton('Confirmar egreso').click();
  await page.getByText(/Traslado de egreso/).waitFor();
  await page.getByRole('heading', { name: 'Cama libre', exact: true }).waitFor();
  const egresado = await json('/uci/ingresos/' + ingreso.id, token);
  assert.equal(egresado.estado, 'EGRESADO');
  assert.equal(egresado.cama, null);
  assert.equal(egresado.mediciones.length, 3);
  resultados.push('Vista móvil, cambio de cama con cancelación, egreso e historial');
  assert.deepEqual(errores, []);
  console.log(JSON.stringify({ resultados, fotos, errores }, null, 2));
} catch (error) {
  await page.screenshot({ path: resolve(carpeta, 'error.png'), timeout: 12000 }).catch(() => {});
  throw error;
} finally {
  await writeFile(
    resolve(carpeta, 'navegador.json'),
    JSON.stringify({ resultados, fotos, errores }, null, 2)
  );
  await navegador.close();
}
