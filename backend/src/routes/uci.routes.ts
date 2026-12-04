
import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import { verificarSesionUci } from '../middlewares/auth.middleware.js';
import { prisma } from '../lib/prisma.js';
import { aceptarDesdeTriaje, aceptarIngreso, anularMedicion, registrarMedicionManual, solicitarMedicion, detalleIngreso, egresarIngreso, ErrorUci, obtenerSala, proponerIngreso, salaDispositivo } from '../services/uci.service.js';

import { credencialUci } from '../services/telemetriaUci.service.js';

const router: ExpressRouter = Router();
type Accion = (req: Request, usuario: string) => Promise<unknown>;

function responder(accion: Accion, escritura = false, status = 200) {
  return async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    try {
      if (!req.usuario?.id) throw new ErrorUci(401, 'Inicia sesión para acceder a la UCI.');
      const usuario = await prisma.user.findUnique({
        where: { id: req.usuario.id }, select: { activo: true, id: true, rol: true },
      });
      if (!usuario?.activo) throw new ErrorUci(401, 'La sesión de UCI ya no está activa.');
      if (escritura && !['MEDICO', 'ENFERMERO'].includes(usuario.rol))
        throw new ErrorUci(403, 'La operación requiere un médico o enfermero.');
      res.status(status).json(await accion(req, usuario.id));
    } catch (error) {
      if (error instanceof ErrorUci) res.status(error.status).json({ error: error.message });
      else {
        console.error('Error interno de UCI:', error instanceof Error ? error.name : 'Error');
        res.status(500).json({ error: 'No se pudo completar la operación en UCI.' });
      }
    }
  };
}

router.get('/sala', async (req, res, next) => {
  const credencial = credencialUci(req.header('Authorization'));
  if (!credencial) return next();
  res.set('Cache-Control', 'no-store');
  try {
    res.json(await salaDispositivo(credencial === 'EMULADOR'));
  } catch {
    res.status(500).json({ error: 'No se pudo consultar la asignación de dispositivos.' });
  }
});
router.use(verificarSesionUci);
router.get('/sala', responder(() => obtenerSala()));
router.post('/ingresos', responder((req) => {
  if (typeof req.body?.triajeId !== 'string' || !req.body.triajeId.trim()) throw new ErrorUci(400, 'Indica el triaje de origen.');
  return proponerIngreso(req.body.triajeId);
}, true, 201));
router.get('/ingresos/:id', responder((req) => detalleIngreso(String(req.params.id))));
router.patch('/ingresos/desde-triaje/:id', responder((req, usuario) => aceptarDesdeTriaje(String(req.params.id), usuario), true));
router.patch('/ingresos/:id/aceptar', responder((req, usuario) => aceptarIngreso(String(req.params.id), req.body?.cama, usuario), true));
router.patch('/ingresos/:id/egresar', responder((req) => egresarIngreso(String(req.params.id)), true));

router.post('/ingresos/:id/mediciones/solicitar', responder((req, usuario) =>
  solicitarMedicion(String(req.params.id), usuario, req.body?.solicitudId), true));
router.post('/ingresos/:id/mediciones', responder((req, usuario) =>
  registrarMedicionManual(String(req.params.id), usuario, req.body), true, 201));
router.delete('/ingresos/:id/mediciones/solicitud', responder((req, usuario) =>
  anularMedicion(String(req.params.id), usuario, req.query.id), true));

export default router;
