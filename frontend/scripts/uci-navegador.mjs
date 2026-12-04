import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const { chromium } = process.env.MEDISYNC_PLAYWRIGHT
  ? await import(pathToFileURL(process.env.MEDISYNC_PLAYWRIGHT))
  : await import('playwright');
const web = process.env.MEDISYNC_WEB;
const api = process.env.MEDISYNC_API;
const emuladorToken = process.env.UCI_EMULADOR_TOKEN;
const carpeta = resolve(process.env.MEDISYNC_QA || 'test-results/uci-v4');
assert.ok(emuladorToken && [web, api].every((url) => new URL(url).hostname === '127.0.0.1'));
await mkdir(carpeta, { recursive: true });

const errores = [];
const salidas = [];
const rig = [];
const fotos = [];
const vistas = [
  [1366, 768, 1],
  [1366, 768, 2],
  [1920, 1080, 1],
  [1920, 1080, 2],
];
const navegador = await chromium.launch({
  executablePath: process.env.MEDISYNC_CHROME || undefined,
  args:
    process.env.MEDISYNC_GPU === '1'
      ? ['--enable-webgl', '--enable-gpu']
      : ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const contexto = await navegador.newContext({
  viewport: { width: 1366, height: 768 },
  acceptDownloads: true,
});
const page = await contexto.newPage();
page.setDefaultTimeout(28000);
page.on('pageerror', (error) => errores.push(error.message));
page.on('console', (msg) => {
  if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource:'))
    errores.push(msg.text());
  if (msg.text().startsWith('MediSync escena'))
    void msg
      .args()[1]
      .jsonValue()
      .then((dato) => rig.push(dato))
      .catch(() => {});
});
await contexto.addInitScript(() => {
  const original = CanvasRenderingContext2D.prototype.fillText;
  const dibujos = new WeakMap();
  window.monitoresQA = {};
  CanvasRenderingContext2D.prototype.fillText = function (texto, x, y, ...opciones) {
    if (this.canvas.width >= 1024 && typeof texto === 'string') {
      if (texto.startsWith('CAMA ')) {
        const dibujo = { cama: texto, renglones: [] };
        dibujos.set(this.canvas, dibujo);
        window.monitoresQA[texto] = dibujo.renglones;
      }
      dibujos.get(this.canvas)?.renglones.push({ texto, x, y });
    }
    return original.call(this, texto, x, y, ...opciones);
  };
});

const boton = (name) => page.getByRole('button', { name, exact: true });
const tab = (name) =>
  page.getByRole('tab', { name: name === 'Cola' ? /^Cola(?: \(\d+\))?$/ : name, exact: true });
const titulo = (name) => page.getByRole('heading', { name, exact: true }).waitFor();
const escena = () => page.locator('[data-uci-3d="lista"] canvas').waitFor();
const hora = () => new Date().toISOString();
const fotografia = async (nombre) => {
  await page.evaluate(
    () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
  );
  await page.screenshot({ path: resolve(carpeta, nombre + '.png'), timeout: 30000 });
  fotos.push(nombre + '.png');
};
const cdp = await contexto.newCDPSession(page);
const capturaDispositivo = async (cliente, nombre, [width, height, dpr]) => {
  const { data } = await cliente.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    optimizeForSpeed: true,
  });
  const png = Buffer.from(data, 'base64');
  assert.equal(png.readUInt32BE(16), width * dpr, nombre + ' ancho');
  assert.equal(png.readUInt32BE(20), height * dpr, nombre + ' alto');
  await writeFile(resolve(carpeta, nombre + '.png'), png);
  fotos.push(nombre + '.png');
};
const cambiarVista = async ([width, height, deviceScaleFactor]) => {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor,
    mobile: false,
  });
  await page.waitForFunction(
    ({ w, h, dpr }) => innerWidth === w && innerHeight === h && devicePixelRatio === dpr,
    { w: width, h: height, dpr: deviceScaleFactor }
  );
};
const matriz = async (nombre, respaldo = false) => {
  await escena();
  for (const v of vistas) {
    await cambiarVista(v);
    const dimensiones = await page.locator('.uci-escena').evaluate((nodo) => {
      const caja = nodo.getBoundingClientRect();
      return { inferior: caja.bottom, pagina: document.documentElement.scrollHeight };
    });
    assert.ok(
      dimensiones.inferior < v[1] + 2 && dimensiones.pagina <= v[1] + 2,
      JSON.stringify(dimensiones)
    );
    if (respaldo)
      await page.locator('.uci-medicion').getByText('Midiendo…', { exact: true }).waitFor();
    await capturaDispositivo(cdp, nombre + '-' + v[0] + 'x' + v[1] + '-dpr' + v[2], v);
  }
  await cambiarVista(vistas[0]);
};
const peticion = async (ruta, token, method = 'GET', body, esperado = null) => {
  const respuesta = await fetch(api + ruta, {
    method,
    signal: AbortSignal.timeout(10000),
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const datos = await respuesta.json().catch(() => null);
  if (esperado !== null) assert.equal(respuesta.status, esperado, JSON.stringify(datos));
  else assert.ok(respuesta.ok, ruta + ' devolvió ' + respuesta.status + ' ' + (datos?.error ?? ''));
  return datos;
};
const omitir = async () => {
  const skip = boton('Omitir animación');
  if (await skip.isVisible()) await skip.click();
};
const borrador = () =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem('medisync:triaje:v2')));
const signo = ({ pulso, temperatura, spo2 }) => ({ pulso, temperatura, spo2 });

let emulador;
try {
  const seed = await readFile(new URL('../../backend/prisma/seed.ts', import.meta.url), 'utf8');
  const admin = await peticion('/auth/login', null, 'POST', {
    email: /emailAdmin = '([^']+)'/.exec(seed)[1],
    password: /passwordPlana = '([^']+)'/.exec(seed)[1],
  });
  const cuenta = {
    email: randomUUID() + '@uci.test',
    password: 'Local-uci-2026!',
    nombre: 'Ana QA UCI',
    rol: 'ENFERMERO',
  };
  assert.equal((await peticion('/usuarios', admin.token, 'POST', cuenta)).usuario.rol, 'ENFERMERO');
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
  await page.getByText(/UCI: 0\/4 camas/).waitFor();
  await page.goto(web + '/uci-virtual');
  await page
    .getByText(/Aún no hay pacientes en la UCI/)
    .first()
    .waitFor();
  await matriz('01-vacia');
  await page.goto(web + '/dashboard');
  await boton('Nueva consulta').click();
  await titulo('Llegada');
  await boton('Recibir paciente').click();
  await omitir();
  await titulo('Identificación');
  const dni = String(90000000 + Math.floor(Math.random() * 900000));
  const nombre = 'Marta Salazar QA';
  await page.getByLabel('DNI', { exact: true }).fill(dni);
  await page.getByLabel('Nombre completo').fill(nombre);
  await page.getByLabel('Edad (años)').fill('57');
  await boton('Siguiente').click();
  await titulo('Antropometría');
  await boton('Siguiente').click();
  await titulo('Entrevista');
  const sintomas = 'QA ALTA, falta de aire, mareos';
  await page.getByLabel('Transcripción de síntomas').fill(sintomas);
  await boton('Confirmar síntomas').click();
  await page.waitForFunction(
    () => document.body.innerText.split('Automático · Estable').length >= 4
  );
  const previo = await borrador();
  await page.reload();
  await titulo('Entrevista');
  await page.waitForFunction(
    () => document.body.innerText.split('Automático · Estable').length >= 4
  );
  const despues = await borrador();
  for (const campo of ['captura', 'paciente', 'lecturas', 'sintomas'])
    assert.deepEqual(despues[campo], previo[campo]);
  salidas.push({ recarga: 'mismo borrador (identidad, antropometría, signos y síntomas)' });

  const otra = await contexto.newPage();
  await otra.goto(web + '/uci-virtual');
  await otra
    .getByText(/Aún no hay pacientes en la UCI/)
    .first()
    .waitFor();
  await otra.getByRole('tab', { name: /^Cola/ }).click();
  await page.bringToFront();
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
  const pendiente = (await peticion('/uci/sala', token)).cola.find(
    (i) => i.triaje.nombreCompleto === nombre
  );
  assert.equal(pendiente.estado, 'PENDIENTE');
  assert.equal(pendiente.origen, 'TRIAJE_ALTA');
  assert.equal(pendiente.mediciones[0].origen, 'AUTOMATICA');
  salidas.push({
    fecha: hora(),
    ruta: 'GET /uci/sala',
    triajeId: pendiente.triajeId,
    ingresoId: pendiente.id,
    estado: pendiente.estado,
    cama: pendiente.cama,
    inicial: signo(pendiente.mediciones[0]),
  });
  await otra.getByText(nombre, { exact: true }).first().waitFor();
  await otra.bringToFront();
  const paginaTriaje = page;
  await otra.locator('[data-uci-3d="lista"] canvas').waitFor();
  const colaCDP = await contexto.newCDPSession(otra);
  for (const [width, height, deviceScaleFactor] of vistas) {
    await colaCDP.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile: false,
    });
    await capturaDispositivo(
      colaCDP,
      '02-cola-' + width + 'x' + height + '-dpr' + deviceScaleFactor,
      [width, height, deviceScaleFactor]
    );
  }
  await otra.close();
  await paginaTriaje.bringToFront();
  await boton('Continuar en la UCI').click();
  await page.waitForURL('**/uci-virtual?triaje=' + pendiente.triajeId);
  await titulo(nombre);
  await page.getByText(dni, { exact: true }).waitFor();
  const asignada = (await peticion('/uci/sala', token)).camas[0];
  assert.equal(asignada.ingreso.id, pendiente.id);
  assert.equal(asignada.ingreso.estado, 'EN_CAMA');
  salidas.push({
    fecha: hora(),
    ruta: 'PATCH /uci/ingresos/desde-triaje/:id → GET /uci/sala',
    ingresoId: asignada.ingreso.id,
    estado: asignada.ingreso.estado,
    cama: asignada.numero,
    paciente: nombre,
    peso: asignada.ingreso.triaje.peso,
    talla: asignada.ingreso.triaje.altura,
  });
  await tab('Síntomas').click();
  await page.getByRole('list', { name: 'Síntomas' }).getByText('mareos', { exact: true }).waitFor();
  await escena();
  await page.waitForTimeout(4750);
  await fotografia('traslado-en-camilla');
  await page.locator('.uci-traslado').waitFor({ state: 'hidden' });
  await tab('Paciente').click();
  await boton('Enfocar cama').click();
  await page.waitForTimeout(750);
  await matriz('03-cama-ocupada');
  await boton('Ver cama de lado').click();
  await page.waitForTimeout(850);
  await fotografia('silueta-lateral');
  await boton('Ver cama desde arriba').click();
  await page.waitForTimeout(850);
  await fotografia('silueta-cenital');

  await tab('Signos vitales').click();
  await page.getByText('Historial de mediciones').waitFor();
  await boton('Volver a medir').click();
  await page.getByText('Enfermería en camino', { exact: true }).waitFor();
  await boton('Seguir al personal de enfermería').click();
  await page.locator('.uci-medicion').getByText('Midiendo…', { exact: true }).waitFor();
  await matriz('04-midiendo', true);
  await boton('Acercar al monitor').click();
  await page.getByText('Resultado registrado', { exact: true }).waitFor();
  const ficha = await peticion('/uci/ingresos/' + pendiente.id, token);
  const [registrada, inicial] = ficha.mediciones;
  assert.equal(ficha.mediciones.length, 2);
  assert.equal(registrada.origen, 'AUTOMATICA');
  assert.equal(registrada.tomadaPor.nombre, cuenta.nombre);
  assert.notDeepEqual(signo(registrada), signo(inicial));
  assert.ok(Math.abs(registrada.pulso - inicial.pulso) <= 7);
  assert.ok(Math.abs(registrada.temperatura - inicial.temperatura) <= 0.6);
  assert.ok(Math.abs(registrada.spo2 - inicial.spo2) <= 3);
  const numeros = [registrada.pulso, registrada.temperatura, registrada.spo2].map(Number);
  await page.waitForFunction(
    (valores) => {
      const lecturas = window.monitoresQA['CAMA 01'] ?? [];
      const valoresMonitor = lecturas
        .filter(({ y }) => y >= 338 && y <= 399)
        .map(({ texto }) => Number(texto.replace(',', '.')));
      return valores.every((valor) => valoresMonitor.includes(valor));
    },
    numeros,
    { timeout: 11000 }
  );
  const monitor = await page.evaluate(() => window.monitoresQA['CAMA 01']);
  const panel = await page.locator('.uci-panel').innerText();
  assert.match(panel, /Automático/i);
  salidas.push({
    fecha: hora(),
    ruta: 'GET /uci/ingresos/:id',
    inicial: signo(inicial),
    registrada: signo(registrada),
    origen: registrada.origen,
    autor: registrada.tomadaPor.nombre,
    monitor,
    panel,
  });
  await matriz('05-resultado');

  const dispositivos = await peticion('/uci/sala', emuladorToken);
  assert.equal(dispositivos.camas.length, 1);
  assert.equal(dispositivos.camas[0].ingresoId, pendiente.id);
  assert.ok(dispositivos.camas[0].muestra);
  assert.ok(!JSON.stringify(dispositivos).includes(dni));
  emulador = spawn(
    process.execPath,
    [
      new URL('../../iot-device/iot-simulador.js', import.meta.url).pathname
        .replace(/^\/([A-Za-z]:)/, '$1')
        .replaceAll('%20', ' '),
    ],
    {
      env: {
        ...process.env,
        NODE_ENV: 'test',
        UCI_PERMITIR_EMULADOR: '1',
        IOT_API_URL: api + '/sensores',
      },
      windowsHide: true,
    }
  );
  let telemetria;
  for (let i = 0; i < 12; i++) {
    const actual = (await peticion('/uci/sala', token)).camas[0];
    telemetria = actual.lectura;
    if (telemetria?.origen === 'AUTOMATICA') break;
    await new Promise((ok) => setTimeout(ok, 700));
  }
  assert.equal(telemetria?.origen, 'AUTOMATICA');
  assert.equal(telemetria.ingresoId, pendiente.id);
  salidas.push({
    fecha: hora(),
    ruta: 'GET /uci/sala (emulador) → POST /sensores → GET /uci/sala (personal)',
    destino: dispositivos.camas[0],
    telemetria,
  });
  emulador.kill();
  emulador = undefined;

  const preparar = async (nombreCompleto, i, urgencia = 'ALTA') => {
    const captura = await peticion('/mediciones/generar', token, 'POST', {
      edad: 29 + i * 12,
      capturaId: randomUUID(),
    });
    return peticion(
      '/triajes',
      token,
      'POST',
      {
        nombreCompleto,
        dni: String(91000000 + Math.floor(Math.random() * 900000)),
        edad: 29 + i * 12,
        sintomas: 'Caso de control QA de UCI',
        especialidad: 'Control de integración',
        recomendacion: 'Registro sintético',
        urgencia,
        mediciones: { capturaId: captura.capturaId },
      },
      201
    );
  };
  for (const [i, alias] of ['Diego QA UCI', 'Elena QA UCI', 'Sofía QA UCI'].entries()) {
    const triaje = await preparar(alias, i);
    const cama = await peticion('/uci/ingresos/desde-triaje/' + triaje.id, token, 'PATCH');
    assert.equal(cama.cama, i + 2);
  }
  const media = await preparar('Media QA UCI', 2, 'MEDIA');
  const baja = await preparar('Baja QA UCI', 1, 'BAJA');
  const nula = await preparar('Nula QA UCI', 1, 'NULA');
  const lista = await peticion('/uci/sala', token);
  assert.ok(lista.cola.every((i) => ![media.id, baja.id, nula.id].includes(i.triajeId)));
  await peticion('/uci/ingresos', token, 'POST', { triajeId: baja.id }, 422);
  await peticion('/uci/ingresos', token, 'POST', { triajeId: nula.id }, 422);
  const propuesta = await peticion('/uci/ingresos', token, 'POST', { triajeId: media.id }, 201);
  assert.equal(propuesta.estado, 'PENDIENTE');
  await peticion('/uci/ingresos/' + propuesta.id + '/aceptar', token, 'PATCH', {}, 409);
  await tab('Cola').click();
  await page.getByText('Sala llena · Esperando cama', { exact: true }).waitFor();
  await boton('Volver a la vista general').click();
  await page.waitForTimeout(1200);
  const fps = await page.evaluate(
    () =>
      new Promise((ok) => {
        let frames = 0;
        const t0 = performance.now();
        function cuadro(t) {
          if (t - t0 >= 4500) {
            const gl = document.querySelector('.uci-canvas canvas').getContext('webgl2');
            const ext = gl?.getExtension('WEBGL_debug_renderer_info');
            ok({
              fps: Math.round(((frames * 1000) / (t - t0)) * 10) / 10,
              renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
            });
          } else {
            frames++;
            requestAnimationFrame(cuadro);
          }
        }
        requestAnimationFrame(cuadro);
      })
  );
  salidas.push({ salaLlena: lista.camas.length, propuesta: propuesta.id, ...fps });
  await matriz('06-sala-llena');
  await tab('Paciente').click();
  await boton('Liberar cama UCI').click();
  await boton('Confirmar alta simulada').click();
  await titulo('Alta simulada');
  await page.getByText('Sin síntomas actuales en la simulación.', { exact: true }).waitFor();
  await page.reload();
  await titulo('Alta simulada');
  const egreso = await peticion('/uci/ingresos/' + pendiente.id, token);
  assert.equal(egreso.estado, 'EGRESADO');
  assert.equal(egreso.cama, null);
  assert.equal(egreso.mediciones[0].detalle.tipo, 'ALTA_SIMULADA');
  assert.deepEqual(egreso.mediciones[0].detalle.sintomasActuales, []);
  assert.equal(egreso.triaje.sintomas, sintomas);
  salidas.push({
    fecha: hora(),
    ruta: 'PATCH /uci/ingresos/:id/liberar',
    ingresoId: egreso.id,
    estado: egreso.estado,
    cama: egreso.cama,
    mediciones: egreso.mediciones.length,
  });
  await tab('Cola').click();
  await page
    .locator('.uci-cola li')
    .filter({ hasText: 'Media QA UCI' })
    .getByRole('button', { name: 'Confirmar ingreso' })
    .click();
  const reemplazo = (await peticion('/uci/sala', token)).camas[0].ingreso;
  assert.equal(reemplazo.id, propuesta.id);
  salidas.push({ aceptacionDesdeCola: 'un clic', cama: reemplazo.cama });

  if (process.env.MEDISYNC_GALERIA !== '0') {
    for (let v = 0; v < 4; v++) {
      for (const vista of ['frente', 'perfil', 'espalda']) {
        await page.goto(
          web + '/uci-virtual?debug=escena&galeria=cuello&variante=' + v + '&angulo=' + vista
        );
        await escena();
        await fotografia('cuello-' + v + '-' + vista);
      }
    }
    for (let v = 0; v < 3; v++) {
      for (const [i, pose] of [
        'reposo',
        'marcha',
        'gesto',
        'sentado',
        'camilla',
        'cama',
      ].entries()) {
        const color = ['ALTA', 'MEDIA', 'BAJA', 'NULA'][(v + i) % 4];
        await page.goto(
          web +
            '/uci-virtual?debug=escena&galeria=pulsera&variante=' +
            v +
            '&pose=' +
            pose +
            '&urgencia=' +
            color
        );
        await escena();
        await fotografia('pulsera-' + v + '-' + pose + '-' + color);
      }
    }
    for (const color of ['ALTA', 'MEDIA', 'BAJA', 'NULA']) {
      await page.goto(
        web + '/uci-virtual?debug=escena&galeria=pulsera&variante=1&pose=cama&urgencia=' + color
      );
      await escena();
      await fotografia('pulsera-color-' + color);
    }
    assert.ok(
      rig.some(({ grafo }) => grafo.some((nodo) => nodo.nombre === 'piel' && nodo.juntoAlCuello))
    );
    assert.ok(rig.every(({ grafo }) => !grafo.some((nodo) => nodo.nombre === 'cuello')));
    assert.ok(
      rig.some(({ grafo }) =>
        grafo.some((nodo) => nodo.nombre === 'pulsera' && nodo.padre === 'anteI')
      )
    );
  }
  assert.deepEqual(errores, []);
  console.log(
    'E2E correcto: ' + salidas.length + ' eslabones registrados, ' + fotos.length + ' capturas.'
  );
} catch (error) {
  await page.screenshot({ path: resolve(carpeta, 'error.png'), timeout: 6000 }).catch(() => {});
  throw error;
} finally {
  emulador?.kill();
  await writeFile(
    resolve(carpeta, 'navegador.json'),
    JSON.stringify({ salidas, fotos, errores }, null, 2)
  );
  await writeFile(resolve(carpeta, 'grafo.json'), JSON.stringify(rig, null, 2));
  await navegador.close();
}
