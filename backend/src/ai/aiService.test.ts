import test from "node:test";
import assert from "node:assert/strict";
import { AiService, ErrorIA, normalizarErrorProveedor, parsearRespuestaIA, validarSintomas } from "./aiService.js";
import { consultarPacientePractica, evaluarCasoPractica } from './practicaTriaje.js';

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

test('envía los síntomas escritos y las mediciones del perfil ficticio al evaluador', async () => {
  const sintomas = 'Dolor de cabeza durante la tarde';
  const resultado = await evaluarCasoPractica({
    evaluar: async (entrada, tecnica, mediciones) => {
      assert.equal(entrada, sintomas);
      assert.equal(tecnica, 'few-shot');
      assert.match(mediciones ?? '', /Edad: 28 años/);
      assert.match(mediciones ?? '', /Talla: 168 cm/);
      assert.match(mediciones ?? '', /SpO₂: 99 %/);
      assert.doesNotMatch(mediciones ?? '', /00000002|Paciente de práctica/);
      return { urgencia: 'MEDIA', especialidad: 'Ejemplo', recomendacion: 'Resultado de prueba.' };
    },
  }, '00000002', sintomas);
  assert.equal(resultado.origen, 'gemini');
  assert.equal(resultado.urgencia, 'MEDIA');
});

test('sin Gemini solo evalúa los síntomas de ejemplo del propio paciente', async () => {
  const servicio = new AiService('');
  const paciente = consultarPacientePractica('00000001');
  const resultado = await evaluarCasoPractica(servicio, paciente.dni, paciente.sintomasEjemplo);
  assert.equal(resultado.origen, 'ejemplo');
  await assert.rejects(
    () => evaluarCasoPractica(servicio, paciente.dni, 'Un síntoma diferente.'),
    (error: ErrorIA) => error.codigo === 'CONFIGURACION'
  );
  assert.throws(() => consultarPacientePractica('99999999'), (error: ErrorIA) => error.status === 404);
});
