import { type Request, type Response } from "express";
import { AiService, ErrorIA, motivoIa } from "../ai/aiService.js";
import { listarPrompts } from "../ai/promptLibrary.js";
import { TECNICAS_PROMPT, type TecnicaPrompt } from "../ai/types.js";
import { contextoMediciones } from "../ai/contextoMediciones.js";

const aiService = new AiService();

function responderErrorIa(res: Response, error: unknown) {
  const errorSeguro =
    error instanceof ErrorIA
      ? error
      : new ErrorIA("CONEXION", 500, "No se pudo procesar el pre-triaje.");
  console.error('Error IA:', errorSeguro.codigo, errorSeguro.proveedor ?? errorSeguro.message);
  res
    .status(errorSeguro.status)
    .json({ error: errorSeguro.message, codigo: errorSeguro.codigo,
      ...(errorSeguro.codigo !== 'ENTRADA' && { motivo: motivoIa(errorSeguro) }),
      ...(errorSeguro.proveedor && { proveedor: errorSeguro.proveedor }),
    });
}

export const estadoIa = async (_req: Request, res: Response): Promise<void> => {
  const estado = await aiService.estado();
  res.status(estado.activo ? 200 : 503).json(estado);
};

export async function comprobarIaAlArrancar() {
  const estado = await aiService.estado();
  if (estado.activo) console.info('Estado Gemini: activo');
}

export const obtenerPrompts = (_req: Request, res: Response): void => {
  res.json(listarPrompts());
};

export const evaluarIa = async (req: Request, res: Response): Promise<void> => {
  const tecnicaSolicitada = req.body?.tecnica ?? "few-shot";
  if (!TECNICAS_PROMPT.includes(tecnicaSolicitada)) {
    res
      .status(400)
      .json({ error: "La técnica debe ser zero-shot, one-shot o few-shot." });
    return;
  }
  const cancelacion = new AbortController();
  const cancelar = () => { if (!res.writableEnded) cancelacion.abort(); };
  res.once('close', cancelar);
  if (res.destroyed) cancelar();
  try {
    const tecnica = tecnicaSolicitada as TecnicaPrompt;
    const respuesta = await aiService.evaluar(
      req.body?.sintomas, tecnica, contextoMediciones(req.body?.contexto), cancelacion.signal,
    );
    if (cancelacion.signal.aborted) return;
    res.json({
      ...respuesta,
      tecnica,
      promptId: listarPrompts().find((prompt) => prompt.tecnica === tecnica)
        ?.id,
    });
  } catch (error) {
    if (!cancelacion.signal.aborted) responderErrorIa(res, error);
  } finally {
    res.off('close', cancelar);
  }
};
