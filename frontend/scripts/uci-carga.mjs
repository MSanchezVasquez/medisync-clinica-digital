import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = process.env.MEDISYNC_PLAYWRIGHT
  ? await import(pathToFileURL(process.env.MEDISYNC_PLAYWRIGHT))
  : await import('playwright');
const web = process.env.MEDISYNC_WEB || 'http://127.0.0.1:5192';
assert.equal(new URL(web).hostname, '127.0.0.1');
const dist = process.env.MEDISYNC_DIST || 'frontend/dist';
const index = await readFile(join(dist, 'index.html'), 'utf8');
assert.match(index, /<script[^>]+src="[^"]*\/assets\/index-[^"]+\.js"/);
const archivo = (await readdir(join(dist, 'assets'))).find((n) => /^UciVirtual-.*\.js$/.test(n));
assert.ok(archivo, 'La build debe contener el chunk perezoso de UCI');
const chunk = '/assets/' + archivo;
const portada = await fetch(web + '/uci-virtual', { method: 'HEAD' });
const modulo = await fetch(web + chunk, { method: 'HEAD' });
const noExiste = await fetch(web + '/assets/UciVirtual-obsoleto.js', { method: 'HEAD' });
assert.equal(portada.status, 200);
assert.match(portada.headers.get('cache-control'), /no-cache/);
assert.equal(modulo.status, 200);
assert.match(modulo.headers.get('content-type'), /javascript/);
assert.match(modulo.headers.get('cache-control'), /immutable/);
assert.equal(noExiste.status, 404);
console.log(
  JSON.stringify({
    chunk,
    http: modulo.status,
    mime: modulo.headers.get('content-type'),
    cache: modulo.headers.get('cache-control'),
    chunkObsoleto: noExiste.status,
  })
);

const navegador = await chromium.launch({
  executablePath: process.env.MEDISYNC_CHROME || undefined,
  args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  for (const caso of ['limpio', 'recupera', 'persistente']) {
    const context = await navegador.newContext();
    await context.addInitScript(() => {
      localStorage.setItem('medisync_token', 'sesion-carga');
      const visitas = Number(sessionStorage.getItem('prueba:documentos') || 0);
      sessionStorage.setItem('prueba:documentos', String(visitas + 1));
    });
    let intentos = 0;
    const errores = [];
    const pagina = await context.newPage();
    pagina.on('pageerror', (e) => errores.push(e.message));
    await context.route('**/api/uci/sala', (ruta) =>
      ruta.fulfill({
        json: {
          capacidad: 4,
          cola: [],
          camas: [1, 2, 3, 4].map((numero) => ({
            numero,
            ingreso: null,
            dispositivoId: 'DISP-UCI-' + String(numero).padStart(2, '0'),
            lectura: null,
            senal: 'EN_ESPERA',
          })),
        },
      })
    );
    await context.route('**' + chunk, async (ruta) => {
      intentos++;
      const documento = await ruta
        .request()
        .frame()
        .evaluate(() => Number(sessionStorage.getItem('prueba:documentos')));
      return caso === 'persistente' || (caso === 'recupera' && documento === 1)
        ? ruta.fulfill({ status: 404, contentType: 'text/plain', body: 'Fragmento faltante' })
        : ruta.continue();
    });
    await pagina.goto(web + '/uci-virtual', { waitUntil: 'domcontentloaded' }).catch((e) => {
      if (!/ERR_ABORTED/.test(e.message)) throw e;
    });
    if (caso === 'persistente') {
      await pagina.getByRole('heading', { name: 'La página no se pudo cargar' }).waitFor();
      assert.ok(await pagina.getByRole('button', { name: 'Recargar', exact: true }).isVisible());
      assert.equal(await pagina.getByText('Hey developer', { exact: false }).count(), 0);
      await pagina.waitForTimeout(350);
      assert.ok(intentos >= 2);
    } else {
      await pagina.getByRole('heading', { name: 'UCI virtual', exact: true }).waitFor();
      if (caso === 'limpio') assert.deepEqual(errores, []);
    }
    const visitas = await pagina.evaluate(() =>
      Number(sessionStorage.getItem('prueba:documentos'))
    );
    assert.equal(visitas, caso === 'limpio' ? 1 : 2);
    console.log(
      JSON.stringify({
        caso,
        visitas,
        intentos,
        respaldoEnEspanol: caso === 'persistente',
        errores: errores.length,
      })
    );
    await context.close();
  }
} finally {
  await navegador.close();
}
