import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = process.env.MEDISYNC_PLAYWRIGHT
  ? await import(pathToFileURL(process.env.MEDISYNC_PLAYWRIGHT))
  : await import('playwright');
const web = process.env.MEDISYNC_WEB ?? 'http://127.0.0.1:5190';
const api = process.env.MEDISYNC_API ?? 'http://127.0.0.1:3026/api';
const carpeta = resolve(process.env.MEDISYNC_QA ?? 'test-results/triaje');
await mkdir(carpeta, { recursive: true });
const origenes = new Set([new URL(web).origin, new URL(api).origin]);
const seed = await readFile('backend/prisma/seed.ts', 'utf8');
const email = /emailAdmin = '([^']+)'/.exec(seed)[1];
const password = /passwordPlana = '([^']+)'/.exec(seed)[1];
const navegador = await chromium.launch({
  executablePath: process.env.MEDISYNC_CHROME || undefined,
  args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const informe = [];
const errores = [];
let token;
let pruebaActual = '';
const checkpoint = (page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem('medisync:triaje-unificado:v1')));
const pausa = (page) => page.getByRole('button', { name: 'Pausar', exact: true });
const salto = (page) => page.getByRole('button', { name: 'Omitir animación' });
const hoja = (page) => page.getByRole('region', { name: 'Hoja de triaje' });
const etapa = (page, nombre) => hoja(page).getByText(nombre, { exact: true }).first().waitFor();
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const registros = async () => {
  const res = await fetch(api + '/triajes', { headers: { Authorization: 'Bearer ' + token } });
  assert.equal(res.status, 200);
  return res.json();
};
async function captura(page, nombre) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: resolve(carpeta, nombre + '.png'),
    timeout: 20000,
    fullPage: page.viewportSize().width < 500,
  });
  console.log('Captura ' + nombre);
}
async function contexto({ sinWebgl = false } = {}) {
  const context = await navegador.newContext({
    viewport: sinWebgl ? { width: 412, height: 880 } : { width: 1320, height: 1020 },
    deviceScaleFactor: 1,
    reducedMotion: sinWebgl ? 'reduce' : 'no-preference',
    acceptDownloads: true,
    locale: 'es-PE',
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return origenes.has(url.origin) || !['http:', 'https:'].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
  await context.addInitScript(
    ({ token, sinWebgl }) => {
      if (token) localStorage.setItem('medisync_token', token);
      if (!sinWebgl) return;
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (['webgl', 'webgl2', 'experimental-webgl'].includes(type)) return null;
        return original.call(this, type, ...args);
      };
      delete window.SpeechRecognition;
      delete window.webkitSpeechRecognition;
    },
    { token, sinWebgl }
  );
  const page = await context.newPage();
  page.setDefaultTimeout(13000);
  page.on('pageerror', (error) => {
    if (sinWebgl && /Error creating WebGL context/i.test(error.message)) return;
    errores.push(pruebaActual + ': ' + error.message);
  });
  return { context, page };
}
async function recargar(page, nombre) {
  const antes = await checkpoint(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await etapa(page, nombre);
  const despues = await checkpoint(page);
  assert.equal(despues.id, antes.id);
  informe.push('Recarga ' + nombre);
}

async function escenaLista(page) {
  await page.locator('[data-escena="lista"]').waitFor({ timeout: 25000 });
}
async function autenticar() {
  const { context, page } = await contexto();
  await page.goto(web + '/dashboard');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
  await page.getByText('Sala de triaje', { exact: true }).waitFor();
  assert.equal(await page.getByText(/Monitoreo IoT en tiempo real/).count(), 0);
  token = await page.evaluate(() => localStorage.getItem('medisync_token'));
  assert.ok(token);
  await captura(page, '00-inicio-sin-paciente');
  await context.close();
}
async function caso({ dni, urgencia, real = false, completo = false }) {
  const { context, page } = await contexto();
  let contextoEnviado;
  let enviadas = 0;
  const antes = await registros();
  const prefijo = real ? '04' : dni.slice(-2);
  try {
    if (real) {
      await page.route('**/api/consultar-dni', (route) => {
        assert.deepEqual(route.request().postDataJSON(), { dni });
        return route.fulfill({
          json: { nombreCompleto: 'PACIENTE REGISTRADO DNI ' + dni, simulado: true },
        });
      });
      await page.route('**/api/triaje', async (route) => {
        contextoEnviado = route.request().postDataJSON().contexto;
        enviadas++;
        if (enviadas === 1) {
          await dormir(2000);
          return route.abort().catch(() => {});
        }
        return route.fulfill({
          json: {
            urgencia,
            especialidad: 'Medicina general',
            recomendacion: 'Observación en este escenario ficticio.',
            motivo: 'Clasificación controlada de prueba para verificar la derivación.',
          },
        });
      });
    }
    await page.goto(web + (real ? '/triaje' : '/triaje?practica=uci&dni=' + dni));
    await etapa(page, 'Sin paciente');
    assert.ok(real || page.url().includes('modo=demo'));
    if (real) await page.getByLabel('DNI del paciente').fill(dni);
    assert.equal(
      await page.getByRole('button', { name: 'Sonido silenciado' }).getAttribute('aria-pressed'),
      'false'
    );
    await page.getByRole('button', { name: 'Iniciar recepción' }).click();
    await etapa(page, 'Llegada');
    if (completo) {
      await pausa(page).click();
      await recargar(page, 'Llegada');
      await escenaLista(page);
      await dormir(1350);
      await pausa(page).click();
      await captura(page, '01-llegada');
      await page.getByRole('button', { name: 'Cámara libre' }).click();
      const canvas = page.locator('canvas[tabindex]');
      await canvas.focus();
      await canvas.press('ArrowUp');
      await page.getByRole('button', { name: 'Seguir cámara' }).click();
    } else await pausa(page).click();
    await salto(page).click();
    await etapa(page, 'Identificación');
    if (completo) {
      await recargar(page, 'Identificación');
      await escenaLista(page);
      await pausa(page).click();
    }
    await page.getByRole('button', { name: 'Escanear DNI' }).click();
    await salto(page).waitFor();
    for (let i = 0; i < 20 && !(await salto(page).isEnabled()); i++) await dormir(100);
    assert.equal(await salto(page).isEnabled(), true);
    if (completo) {
      await page.getByRole('button', { name: 'Reanudar' }).click();
      await dormir(1100);
      await pausa(page).click();
      await captura(page, '02-identificacion');
    }
    if (real) await hoja(page).getByText('Identidad simulada · respuesta de respaldo').waitFor();
    await salto(page).click();
    await etapa(page, 'Antropometría');
    if (completo) {
      await recargar(page, 'Antropometría');
      await escenaLista(page);
      await dormir(2900);
      await pausa(page).click();
      await captura(page, '03-antropometria');
    }
    await salto(page).click();
    await etapa(page, 'Entrevista');
    if (completo) {
      await recargar(page, 'Entrevista');
      await escenaLista(page);
      await dormir(3700);
      await pausa(page).click();
      await captura(page, '04-entrevista-con-sensores');
    }
    const evaluar = page.getByRole('button', { name: 'Evaluar', exact: true });
    assert.equal(await evaluar.isEnabled(), false);
    if (real)
      await page.locator('textarea').fill('Caso ficticio: dolor y malestar general desde ayer.');
    await salto(page).click();
    await page.getByRole('button', { name: 'Confirmar síntomas' }).click();
    assert.equal(await evaluar.isEnabled(), true);
    if (completo) {
      await recargar(page, 'Entrevista');
      assert.equal(await evaluar.isEnabled(), true);
    }
    if (await pausa(page).isVisible()) await pausa(page).click();
    await evaluar.click();
    await etapa(page, 'Evaluación');
    if (completo) {
      await dormir(720);
      await captura(page, '05-evaluacion');
    }
    if (real) {
      for (let i = 0; i < 40 && !contextoEnviado; i++) await dormir(100);
      for (const k of ['edad', 'pulso', 'temperatura', 'spo2', 'peso', 'talla'])
        assert.equal(typeof contextoEnviado[k], 'number', k);
      assert.equal(contextoEnviado.simulado, true);
      await recargar(page, 'Entrevista');
      await evaluar.click();
      await etapa(page, 'Evaluación');
      for (let i = 0; i < 20 && enviadas < 2; i++) await dormir(100);
      assert.equal(enviadas, 2);
      informe.push('Recarga durante la evaluación y reintento sin duplicar el registro');
    }
    for (let i = 0; i < 35 && !(await checkpoint(page))?.resultado; i++) await dormir(120);
    await salto(page).click();
    await etapa(page, 'Resultado');
    if (completo) {
      await recargar(page, 'Resultado');
      await escenaLista(page);
      await dormir(950);
      await pausa(page).click();
      await captura(page, '06-resultado');
    }
    const resultado = await checkpoint(page);
    assert.equal(resultado.resultado.urgencia, urgencia);
    if (urgencia !== 'NULA') {
      const descargando = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Descargar informe' }).click();
      assert.match((await descargando).suggestedFilename(), /\.pdf$/i);
    }
    await salto(page).click();
    await page.getByRole('button', { name: 'Iniciar derivación' }).click();
    await etapa(page, 'Derivación');
    if (completo) await recargar(page, 'Derivación');
    if (!(await pausa(page).isVisible()))
      await page.getByRole('button', { name: 'Reanudar' }).click();
    await escenaLista(page);
    await dormir(2650);
    if (await pausa(page).isVisible()) await pausa(page).click();
    await captura(page, '07-derivacion-' + urgencia.toLowerCase());
    const final = await checkpoint(page);
    if (final.etapa === 'derivacion') await salto(page).click();
    await etapa(page, 'Consulta finalizada');
    if (completo) await recargar(page, 'Consulta finalizada');
    const despues = await registros();
    assert.equal(despues.length, antes.length + (urgencia === 'NULA' ? 0 : 1));
    if (urgencia !== 'NULA') {
      const dato = despues.find((fila) => fila.id === resultado.idGuardado);
      assert.equal(dato.dni, dni);
      assert.deepEqual(dato.mediciones.monitor.estables, resultado.estables);
    }
    if (urgencia === 'ALTA') {
      await page.getByRole('button', { name: 'Continuar en la UCI' }).click();
      await page.waitForURL(/uci-virtual\?practica=triaje/);
      await page
        .getByText(/Cama 5/)
        .first()
        .waitFor();
      const ingreso = await page.evaluate(() =>
        JSON.parse(sessionStorage.getItem('medisync:triaje-uci:v1'))
      );
      assert.deepEqual(ingreso.triaje.mediciones.monitor.estables, resultado.estables);
      await page.locator('canvas').waitFor();
      await dormir(1000);
      await captura(page, '08-cama-5');
      await page.getByRole('button', { name: 'Cortar señal' }).click();
      await page.getByText('Sin señal del sensor', { exact: true }).first().waitFor();
      await page.reload();
      await page.getByText('Sin señal del sensor', { exact: true }).first().waitFor();
      await page.locator('canvas').waitFor();
      await dormir(1000);
      await captura(page, '09-cama-5-recarga-sin-senal');
      await page.goto(web + '/uci-virtual');
      await page
        .getByText(/DISP-UCI-04/)
        .first()
        .waitFor();
      await page.getByRole('button', { name: 'Abrir monitor' }).click();
      await page.getByText('Telemetría activa', { exact: true }).first().waitFor();
      await captura(page, '11-cama-4-iot');
    }
    if (urgencia === 'MEDIA') {
      await page.getByRole('button', { name: 'Ir a observación' }).click();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'destino-observacion');
    }
    if (urgencia === 'BAJA') {
      await page.getByRole('link', { name: 'Ver historial' }).click();
      await page.getByRole('button', { name: 'Editar', exact: true }).first().click();
      await etapa(page, 'Entrevista');
      const edicion = await checkpoint(page);
      assert.equal(edicion.edicion.id, resultado.idGuardado);
      let urgenciaEditada = 'BAJA';
      await page.route('**/api/triaje', (route) =>
        route.fulfill({
          json: {
            urgencia: urgenciaEditada,
            especialidad: 'Orientación',
            recomendacion: 'Escenario ficticio.',
          },
        })
      );
      await page.locator('textarea').fill('Texto ficticio actualizado sin síntomas.');
      await salto(page).click();
      await page.getByRole('button', { name: 'Confirmar síntomas' }).click();
      await page.getByRole('button', { name: 'Evaluar', exact: true }).click();
      await etapa(page, 'Resultado');
      await page.getByRole('button', { name: 'Descargar informe' }).waitFor();
      const actualizado = (await registros()).find(({ id }) => id === edicion.edicion.id);
      assert.equal(actualizado.sintomas, 'Texto ficticio actualizado sin síntomas.');
      urgenciaEditada = 'NULA';
      await page.goto(web + '/dashboard');
      await page.getByRole('button', { name: 'Editar', exact: true }).first().click();
      await etapa(page, 'Entrevista');
      await salto(page).click();
      await page.getByRole('button', { name: 'Confirmar síntomas' }).click();
      await page.getByRole('button', { name: 'Evaluar', exact: true }).click();
      await etapa(page, 'Resultado');
      page.once('dialog', (dialog) => dialog.accept());
      await page.getByRole('button', { name: 'Eliminar registro anterior' }).click();
      for (
        let i = 0;
        i < 15 && (await registros()).some(({ id }) => id === edicion.edicion.id);
        i++
      )
        await dormir(100);
      assert.equal(
        (await registros()).some(({ id }) => id === edicion.edicion.id),
        false
      );
    }
    informe.push(
      prefijo + ' ' + (real ? 'paciente real simulado' : 'demostración ' + dni) + ' → ' + urgencia
    );
  } catch (error) {
    await captura(page, 'error-' + prefijo).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}
async function fallback() {
  const { context, page } = await contexto({ sinWebgl: true });
  await page.goto(web + '/triaje?modo=demo&dni=00000002');
  await page.getByText('Escena 3D no disponible', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Iniciar recepción' }).click();
  await pausa(page).click();
  await salto(page).click();
  await page.getByRole('button', { name: 'Escanear DNI' }).click();
  for (let i = 0; i < 40 && !(await salto(page).isEnabled()); i++) await dormir(100);
  await salto(page).click();
  await etapa(page, 'Antropometría');
  await salto(page).click();
  await etapa(page, 'Entrevista');
  await page.getByRole('button', { name: 'Reanudar' }).click();
  await page.getByRole('button', { name: /dictar con micrófono|dictar síntomas|dictar/i }).click();
  await page.getByText(/navegador no admite el micrófono/i).waitFor();
  await page.locator('textarea').fill('Buen día');
  await salto(page).click();
  await page.getByRole('button', { name: 'Confirmar síntomas' }).click();
  assert.equal(await page.getByRole('button', { name: 'Evaluar', exact: true }).isEnabled(), true);
  await captura(page, '10-movil-sin-webgl-ni-microfono');
  await page.getByRole('button', { name: 'Usar síntomas de ejemplo' }).click();
  await page.getByRole('button', { name: 'Confirmar síntomas' }).click();
  await page.getByRole('button', { name: 'Evaluar', exact: true }).click();
  await etapa(page, 'Resultado');
  await hoja(page).getByText('Destino: Orientación y salida', { exact: true }).waitFor();
  informe.push('Móvil con movimiento reducido, sin WebGL y sin micrófono');
  await context.close();
}
const casos = [
  ['Login e Inicio', autenticar],
  ['Demo 00000001', () => caso({ dni: '00000001', urgencia: 'BAJA', completo: true })],
  ['Demo 00000002', () => caso({ dni: '00000002', urgencia: 'NULA' })],
  ['Demo 00000003', () => caso({ dni: '00000003', urgencia: 'ALTA' })],
  ['Paciente real simulado', () => caso({ dni: '00000008', urgencia: 'MEDIA', real: true })],
  ['Fallback móvil', fallback],
];
try {
  for (const [nombre, ejecutar] of casos) {
    pruebaActual = nombre;
    try {
      await ejecutar();
      console.log('OK ' + nombre);
    } catch (error) {
      const mensaje = error.stack?.slice(0, 1600) ?? String(error);
      errores.push(nombre + ': ' + mensaje);
      console.error(mensaje);
    }
  }
} finally {
  await navegador.close();
  await writeFile(
    resolve(carpeta, 'resultado-e2e.json'),
    JSON.stringify({ informe, errores }, null, 2)
  );
}
assert.deepEqual(errores, []);
