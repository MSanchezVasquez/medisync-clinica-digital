import test from "node:test";
import assert from "node:assert/strict";
import { AiService, ErrorIA, normalizarErrorProveedor, parsearRespuestaIA, validarSintomas } from "./aiService.js";

test("acepta una entrada clínica normal", () => {
  assert.equal(validarSintomas("  fiebre y tos  "), "fiebre y tos");
});

test("rechaza una entrada vacía", () => {
  assert.throws(() => validarSintomas("   "), (error: ErrorIA) => error.codigo === "ENTRADA");
});

test("rechaza una entrada demasiado extensa", () => {
  assert.throws(() => validarSintomas("a".repeat(3001)), (error: ErrorIA) => error.codigo === "ENTRADA");
});

test("procesa JSON válido aunque esté delimitado como bloque", () => {
  const respuesta = parsearRespuestaIA('```json\n{"urgencia":"BAJA","especialidad":"Medicina General","recomendacion":"Solicitar cita."}\n```');
  assert.equal(respuesta.urgencia, "BAJA");
});

test("rechaza una respuesta vacía", () => {
  assert.throws(() => parsearRespuestaIA(""), (error: ErrorIA) => error.codigo === "RESPUESTA_INVALIDA");
});

test("rechaza JSON con urgencia inesperada", () => {
  assert.throws(() => parsearRespuestaIA('{"urgencia":"CRITICA","especialidad":"X","recomendacion":"Y"}'), (error: ErrorIA) => error.codigo === "RESPUESTA_INVALIDA");
});

test("clasifica errores de cuota sin exponer el mensaje original", () => {
  const error = normalizarErrorProveedor(new Error("429 quota exceeded secret detail"));
  assert.equal(error.codigo, "CUOTA");
  assert.doesNotMatch(error.message, /secret detail/);
});

test("falla de forma comprensible cuando falta la API key", async () => {
  const servicio = new AiService("");
  await assert.rejects(() => servicio.evaluar("dolor leve"), (error: ErrorIA) => error.codigo === "CONFIGURACION");
});

test("prioriza el error de entrada aunque falte la API key", async () => {
  const servicio = new AiService("");
  await assert.rejects(() => servicio.evaluar("   "), (error: ErrorIA) => error.codigo === "ENTRADA");
});

test('reporta la ausencia de clave sin consultar al proveedor', async () => {
  const servicio = new AiService('', 'gemini-test', 100, async () => {
    assert.fail('No debe contactar al proveedor sin una clave');
  });
  assert.deepEqual(await servicio.estado(), { estado: 'inactivo', activo: false, motivo: 'sin_clave' });
});

for (const [http, motivo] of [
  [403, 'clave_invalida'], [404, 'modelo_no_disponible'], [429, 'cuota_excedida'],
  [502, 'red'], [400, 'respuesta_invalida'],
] as const) {
  test('distingue el estado de Gemini: ' + motivo, async () => {
    const servicio = new AiService('  "clave-de-prueba"  ', 'gemini-test', 100, async (_url, req) => {
      assert.equal(new Headers(req?.headers).get('x-goog-api-key'), 'clave-de-prueba');
      return Response.json({ error: { message: 'detalle privado' } }, { status: http });
    });
    assert.deepEqual(await servicio.estado(), { estado: 'inactivo', activo: false, motivo });
    await assert.rejects(() => servicio.evaluar('dolor leve'), (error: ErrorIA) =>
      error.proveedor?.http === http && !error.message.includes('detalle privado'));
  });
}

test('verifica el modelo, cachea el estado y exige respuesta estructurada', async () => {
  let consultas = 0;
  const servicio = new AiService('clave-de-prueba', 'gemini-test', 100, async (_url, req) => {
    consultas++;
    if (req?.method === 'GET') return Response.json({ supportedGenerationMethods: ['generateContent'] });
    const body = JSON.parse(String(req?.body));
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    return Response.json({ candidates: [{ content: { parts: [{ text: '{}' }] } }] });
  });
  assert.equal((await servicio.estado()).activo, true);
  assert.equal((await servicio.estado()).activo, true);
  assert.equal(consultas, 1);
  await assert.rejects(() => servicio.evaluar('dolor leve'), (error: ErrorIA) => error.codigo === 'RESPUESTA_INVALIDA');
  assert.deepEqual(await servicio.estado(), { estado: 'inactivo', activo: false, motivo: 'respuesta_invalida' });
});

test('recupera un 503 con un único intento en el modelo alternativo', async () => {
  const solicitudes: { url: string; cuerpo: RequestInit['body'] }[] = [];
  const servicio = new AiService('clave-de-prueba', 'gemini-principal', 2500, async (url, req) => {
    solicitudes.push({ url: String(url), cuerpo: req?.body });
    if (solicitudes.length === 1)
      return Response.json({ error: { status: 'UNAVAILABLE' } }, { status: 503 });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      urgencia: 'BAJA', especialidad: 'Medicina general', recomendacion: 'Evaluación de prueba.', motivo: 'Caso sintético.',
    }) }] } }] });
  }, 'models/gemini-alternativo');

  const respuesta = await servicio.evaluar('dolor leve');
  assert.equal(respuesta.modelo, 'gemini-alternativo');
  assert.equal(solicitudes.length, 2);
  const [principal, alternativo] = solicitudes;
  assert.ok(principal && alternativo);
  assert.match(principal.url, /gemini-principal:generateContent$/);
  assert.match(alternativo.url, /gemini-alternativo:generateContent$/);
  assert.equal(alternativo.cuerpo, principal.cuerpo);
  assert.equal((await servicio.estado()).activo, true);
});

test('respeta la cuota y conserva el error original sin llamar a otro modelo', async () => {
  let solicitudes = 0;
  const servicio = new AiService('clave-de-prueba', 'gemini-principal', 2500, async () => {
    solicitudes++;
    return Response.json({ error: { status: 'RESOURCE_EXHAUSTED' } }, { status: 429 });
  }, 'gemini-alternativo');
  await assert.rejects(() => servicio.evaluar('dolor leve'), (error: ErrorIA) => error.status === 429);
  assert.equal(solicitudes, 1);
});

test('cancela el reintento si se cierra la solicitud', async () => {
  let solicitudes = 0;
  const cancelacion = new AbortController();
  const servicio = new AiService('clave-de-prueba', 'gemini-principal', 2500, async () => {
    solicitudes++;
    setTimeout(() => cancelacion.abort(), 5);
    return Response.json({ error: { status: 'UNAVAILABLE' } }, { status: 503 });
  }, 'gemini-alternativo');
  await assert.rejects(() => servicio.evaluar('dolor leve', 'few-shot', undefined, cancelacion.signal));
  assert.equal(solicitudes, 1);
});

test('devuelve 504 si vence el plazo mientras se lee el cuerpo de Gemini', async () => {
  const servicio = new AiService('clave-de-prueba', 'gemini-principal', 60, async (_url, req) => {
    const body = new ReadableStream({
      start(controller) {
        const demora = setTimeout(() => controller.close(), 400);
        req?.signal?.addEventListener('abort', () => {
          clearTimeout(demora);
          controller.error(req.signal?.reason);
        }, { once: true });
      },
    });
    return new Response(body);
  }, '');
  await assert.rejects(() => servicio.evaluar('dolor leve'), (error: ErrorIA) =>
    error.codigo === 'TIMEOUT' && error.status === 504);
});
