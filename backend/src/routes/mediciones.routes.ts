import { Router, type Router as ExpressRouter } from 'express';
import { verificarSesionUci } from '../middlewares/auth.middleware.js';
import { generarCaptura, identificadorCaptura } from '../services/mediciones.service.js';

const router: ExpressRouter = Router();

router.post('/generar', verificarSesionUci, async (req, res) => {
  const { edad, sexo, capturaId } = req.body ?? {};
  if (typeof edad !== 'number' || !Number.isInteger(edad) || edad < 0 || edad > 130 ||
      (sexo !== undefined && sexo !== null && typeof sexo !== 'string') ||
      (capturaId !== undefined && (typeof capturaId !== 'string' || !identificadorCaptura.test(capturaId)))) {
    res.status(400).json({ error: 'Revisa la edad, el sexo y el identificador de captura.' });
    return;
  }
  if (!req.usuario?.id) {
    res.status(401).json({ error: 'Inicia sesión para tomar mediciones.' });
    return;
  }
  try {
    const fila = await generarCaptura(req.usuario.id, { edad, sexo: sexo || undefined }, capturaId);
    if (!fila || fila.edad !== edad) {
      res.status(409).json({ error: 'La captura corresponde a otro perfil. Inicia una nueva medición.' });
      return;
    }
    res.json({ capturaId: fila.id, ...(fila.datos as object) });
  } catch {
    res.status(500).json({ error: 'No se pudo registrar la captura. Puedes reintentar.' });
  }
});

export default router;
