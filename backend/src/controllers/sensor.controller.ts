import { type Request, type Response } from 'express';
import { ErrorUci, recibirLecturaUci } from '../services/uci.service.js';
import { credencialUci } from '../services/telemetriaUci.service.js';

export const registrarSensor = async (req: Request, res: Response): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  try {
    if (!credencialUci(req.header('Authorization'))) throw new ErrorUci(401, 'Credencial de dispositivo inválida.');
    await recibirLecturaUci(req.body);
    res.status(201).json({ registrada: true });
  } catch (error) {
    if (error instanceof ErrorUci) res.status(error.status).json({ error: error.message });
    else res.status(500).json({ error: 'No se pudo registrar la lectura de UCI.' });
  }
};
