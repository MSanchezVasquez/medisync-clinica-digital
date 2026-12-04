import { setTimeout as esperar } from 'node:timers/promises';
import { obtenerPrompt } from "./promptLibrary.js";
import type { DiagnosticoIA, TecnicaPrompt, Urgencia } from "./types.js";

const URGENCIAS: Urgencia[] = ["ALTA", "MEDIA", "BAJA", "NULA"];
const MAX_SINTOMAS = 3000;
const origenGemini = 'https://generativelanguage.googleapis.com/v1beta/';
const esperaPredeterminada = 65_000;
const pausaReintento = 450;
export const modeloGeminiPredeterminado = 'gemini-3.8-flash';

export type MotivoIA = 'sin_clave' | 'clave_invalida' | 'modelo_no_disponible' |
  'cuota_excedida' | 'red' | 'respuesta_invalida';
export type EstadoIA =
  | { estado: 'activo'; activo: true }
  | { estado: 'inactivo'; activo: false; motivo: MotivoIA };

export class ErrorIA extends Error {
  constructor(
    public readonly codigo: "CONFIGURACION" | "ENTRADA" | "TIMEOUT" | "CUOTA" | "AUTENTICACION" | "MODELO" | "RESPUESTA_INVALIDA" | "CONEXION",
    public readonly status: number,
    message: string,
    public readonly proveedor?: { http: number; estado?: string },
  ) {
    super(message);
    this.name = "ErrorIA";
  }
}

export const validarSintomas = (valor: unknown): string => {
  if (typeof valor !== "string" || !valor.trim()) throw new ErrorIA("ENTRADA", 400, "Ingrese una descripción de síntomas.");
  const sintomas = valor.trim();
  if (sintomas.length > MAX_SINTOMAS) throw new ErrorIA("ENTRADA", 400, `La descripción no debe superar ${MAX_SINTOMAS} caracteres.`);
  return sintomas;
};

export const parsearRespuestaIA = (texto: string): DiagnosticoIA => {
  if (!texto.trim()) throw new ErrorIA("RESPUESTA_INVALIDA", 502, "El modelo devolvió una respuesta vacía.");
  let datos: unknown;
  try {
    datos = JSON.parse(texto.replace(/```json/gi, "").replace(/```/g, "").trim());
  } catch {
    throw new ErrorIA("RESPUESTA_INVALIDA", 502, "El modelo devolvió un formato inesperado.");
  }
  const candidato = (datos ?? {}) as Partial<DiagnosticoIA>;
  if (!URGENCIAS.includes(candidato.urgencia as Urgencia) || typeof candidato.especialidad !== "string" || !candidato.especialidad.trim() || typeof candidato.recomendacion !== "string" || !candidato.recomendacion.trim()) {
    throw new ErrorIA("RESPUESTA_INVALIDA", 502, "La respuesta del modelo no contiene todos los campos esperados.");
  }
  const motivo = typeof candidato.motivo === 'string' ? candidato.motivo.trim() : '';
  return { urgencia: candidato.urgencia as Urgencia, especialidad: candidato.especialidad.trim(), recomendacion: candidato.recomendacion.trim(), ...(motivo ? { motivo } : {}) };
};

export const normalizarErrorProveedor = (error: unknown): ErrorIA => {
  if (error instanceof ErrorIA) return error;
  if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))
    return new ErrorIA('TIMEOUT', 504, 'Gemini tardó demasiado en responder.');
  const mensaje = error instanceof Error ? error.message.toLowerCase() : "";
  if (mensaje.includes("429") || mensaje.includes("quota") || mensaje.includes("rate limit")) return new ErrorIA("CUOTA", 429, "El servicio de IA alcanzó temporalmente su límite de solicitudes.");
  if (mensaje.includes("401") || mensaje.includes("403") || mensaje.includes("api key") || mensaje.includes("permission")) return new ErrorIA("AUTENTICACION", 503, "La configuración de acceso al servicio de IA no es válida.");
  return new ErrorIA("CONEXION", 502, "No fue posible comunicarse con el servicio de IA.");
};

export function motivoIa(error: ErrorIA): MotivoIA {
  switch (error.codigo) {
    case 'CONFIGURACION': return 'sin_clave';
    case 'AUTENTICACION': return 'clave_invalida';
    case 'MODELO': return 'modelo_no_disponible';
    case 'CUOTA': return 'cuota_excedida';
    case 'RESPUESTA_INVALIDA': return 'respuesta_invalida';
    default: return 'red';
  }
}

function variable(valor: string) {
  return valor.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

function errorHttp(http: number, body: unknown) {
  const objeto = (body as { error?: { status?: unknown; details?: { reason?: unknown }[] } } | null)?.error;
  const codigo = typeof objeto?.status === 'string' && /^[A-Z_]+$/.test(objeto.status) ? objeto.status : undefined;
  const proveedor = { http, ...(codigo && { estado: codigo }) };
  if (http === 429 || codigo === 'RESOURCE_EXHAUSTED')
    return new ErrorIA('CUOTA', 429, 'Gemini alcanzó el límite de cuota.', proveedor);
  if (http === 404 || codigo === 'NOT_FOUND')
    return new ErrorIA('MODELO', 503, 'El modelo configurado no está disponible para este proyecto de Gemini.', proveedor);
  if ([401, 403].includes(http) || (Array.isArray(objeto?.details) &&
      objeto.details.some(({ reason }) => reason === 'API_KEY_INVALID' || reason === 'API_KEY_SERVICE_BLOCKED')))
    return new ErrorIA('AUTENTICACION', 503, 'Gemini rechazó la clave o los permisos del proyecto.', proveedor);
  if (http === 400)
    return new ErrorIA('RESPUESTA_INVALIDA', 502, 'Gemini rechazó el formato de la solicitud.', proveedor);
  if (http === 504 || codigo === 'DEADLINE_EXCEEDED')
    return new ErrorIA('TIMEOUT', 504, 'Gemini tardó demasiado en responder.', proveedor);
  if (http === 503 || codigo === 'UNAVAILABLE')
    return new ErrorIA('CONEXION', 503, 'Gemini está temporalmente saturado. Puedes reintentar con los datos de esta consulta.', proveedor);
  return new ErrorIA('CONEXION', 502, 'Gemini no pudo procesar la solicitud.', proveedor);
}

function errorTemporal(error: ErrorIA) {
  return error.codigo === 'TIMEOUT' || (error.codigo === 'CONEXION' &&
    (!error.proveedor || [500, 502, 503, 504].includes(error.proveedor.http)));
}

const esquema = {
  type: 'OBJECT',
  required: ['urgencia', 'especialidad', 'recomendacion', 'motivo'],
  properties: {
    urgencia: { type: 'STRING', enum: URGENCIAS },
    especialidad: { type: 'STRING' },
    recomendacion: { type: 'STRING' },
    motivo: { type: 'STRING' },
  },
};

export class AiService {
  private readonly apiKey: string;
  private readonly modelo: string;
  private readonly alternativo: string;
  private readonly limite: number;
  private cache?: { valor: EstadoIA; hasta: number };
  private comprobando: Promise<EstadoIA> | undefined;

  constructor(
    apiKey = process.env.GEMINI_API_KEY ?? '',
    modelo = process.env.GEMINI_MODEL ?? modeloGeminiPredeterminado,
    timeoutMs = Number(process.env.AI_TIMEOUT_MS || esperaPredeterminada),
    private readonly solicitar: typeof fetch = fetch,
    alternativo = process.env.GEMINI_FALLBACK_MODEL ?? '',
  ) {
    this.apiKey = variable(apiKey);
    this.modelo = variable(modelo).replace(/^models\//, '') || modeloGeminiPredeterminado;
    const respaldo = variable(alternativo).replace(/^models\//, '');
    this.alternativo = respaldo === this.modelo ? '' : respaldo;
    this.limite = Number.isFinite(timeoutMs) && timeoutMs >= 1
      ? Math.min(Math.floor(timeoutMs), 120_000) : esperaPredeterminada;
  }

  private async proveedor(recurso: string, signal: AbortSignal, body?: object) {
    if (!this.apiKey) throw new ErrorIA('CONFIGURACION', 503, 'El servidor no tiene configurada la API key de Gemini.');
    signal.throwIfAborted();
    const respuesta = await this.solicitar(origenGemini + recurso, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': this.apiKey, ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
      signal,
      redirect: 'error',
    });
    const json: unknown = await respuesta.json().catch(() => {
      signal.throwIfAborted();
      return null;
    });
    signal.throwIfAborted();
    if (!respuesta.ok) throw errorHttp(respuesta.status, json);
    if (!json) throw new ErrorIA('RESPUESTA_INVALIDA', 502, 'Gemini devolvió una respuesta inválida.');
    return json;
  }

  estado(): Promise<EstadoIA> {
    if (this.cache && Date.now() < this.cache.hasta) return Promise.resolve(this.cache.valor);
    this.comprobando ??= this.comprobar();
    return this.comprobando;
  }

  private async comprobar(): Promise<EstadoIA> {
    let valor: EstadoIA;
    try {
      const modelo = await this.proveedor('models/' + encodeURIComponent(this.modelo),
        AbortSignal.timeout(Math.min(10_000, this.limite))) as {
        supportedGenerationMethods?: string[];
      };
      if (!modelo.supportedGenerationMethods?.includes('generateContent'))
        throw new ErrorIA('MODELO', 503, 'El modelo de Gemini no admite generación de contenido.');
      valor = { estado: 'activo', activo: true };
    } catch (error) {
      const causa = normalizarErrorProveedor(error);
      valor = { estado: 'inactivo', activo: false, motivo: motivoIa(causa) };
      console.warn('Estado Gemini:', valor.motivo, causa.proveedor ?? causa.codigo);
    }
    this.registrarEstado(valor);
    this.comprobando = undefined;
    return valor;
  }

  private registrarEstado(valor: EstadoIA) {
    this.cache = { valor, hasta: Date.now() + 60_000 };
  }

  private async generar(modelo: string, prompt: string, signal: AbortSignal) {
    const resultado = await this.proveedor('models/' + encodeURIComponent(modelo) + ':generateContent', signal, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: esquema },
    }) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    const salida = parsearRespuestaIA(resultado.candidates?.[0]?.content?.parts
      ?.filter((parte) => !parte.thought).map((parte) => parte.text ?? '').join('') ?? '');
    return { ...salida, modelo };
  }

  async evaluar(
    sintomasEntrada: unknown,
    tecnica: TecnicaPrompt = 'few-shot',
    mediciones?: string,
    cancelacion?: AbortSignal,
  ): Promise<DiagnosticoIA & { modelo: string }> {
    const sintomas = validarSintomas(sintomasEntrada);
    const prompt = obtenerPrompt(tecnica).construir(sintomas, mediciones);
    const inicio = performance.now();
    const vencimiento = AbortSignal.timeout(this.limite);
    const signal = cancelacion ? AbortSignal.any([cancelacion, vencimiento]) : vencimiento;
    // Reserva tiempo para el modelo alternativo dentro del mismo plazo total.
    const primerIntento = this.alternativo
      ? AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, Math.floor(this.limite / 2)))])
      : signal;
    try {
      const salida = await this.generar(this.modelo, prompt, primerIntento).catch(async (error: unknown) => {
        const causa = normalizarErrorProveedor(error);
        const pausa = pausaReintento + Math.floor(Math.random() * 150);
        if (signal.aborted || !errorTemporal(causa) || performance.now() - inicio + pausa >= this.limite)
          throw causa;
        await esperar(pausa, undefined, { signal });
        return this.generar(this.alternativo || this.modelo, prompt, signal);
      });
      this.registrarEstado({ estado: 'activo', activo: true });
      return salida;
    } catch (error) {
      const causa = normalizarErrorProveedor(signal.aborted ? signal.reason : error);
      if (!cancelacion?.aborted)
        this.registrarEstado({ estado: 'inactivo', activo: false, motivo: motivoIa(causa) });
      throw causa;
    }
  }
}
