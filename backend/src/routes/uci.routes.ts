
import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import { Prisma, type Role } from '@prisma/client';
import { verificarSesionUci } from '../middlewares/auth.middleware.js';
import { prisma } from '../lib/prisma.js';
import { aceptarDesdeTriaje, aceptarIngreso, anularMedicion, solicitarMedicion, detalleIngreso, egresarIngreso, ErrorUci, obtenerSala, proponerIngreso, salaDispositivo } from '../services/uci.service.js';

import { credencialUci } from '../services/telemetriaUci.service.js';

const router: ExpressRouter = Router();
type Accion = (req: Request, usuario: string) => Promise<unknown>;

const rolesAsistenciales: readonly Role[] = ['MEDICO', 'ENFERMERO'];
const rolesGestionCamas: readonly Role[] = ['ADMIN', ...rolesAsistenciales];

function responder(accion: Accion, roles?: readonly Role[], status = 200) {
  return async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    try {
      if (!req.usuario?.id) throw new ErrorUci(401, 'Inicia sesión para acceder a la UCI.');
      const usuario = await prisma.user.findUnique({
        where: { id: req.usuario.id }, select: { activo: true, id: true, rol: true },
      });
      if (!usuario?.activo) throw new ErrorUci(401, 'La sesión de UCI ya no está activa.');
      if (roles && !roles.includes(usuario.rol))
        throw new ErrorUci(403, 'Tu rol no permite realizar esta operación en la UCI.');
      res.status(status).json(await accion(req, usuario.id));
    } catch (error) {
      if (error instanceof ErrorUci) res.status(error.status).json({ error: error.message });
      else if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2021' || error.code === 'P2022')
      ) {
        console.error('Esquema de UCI incompleto:', error.code);
        res.status(503).json({ error: 'Faltan migraciones de la base de datos de UCI.' });
      } else {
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
}, rolesAsistenciales, 201));
router.get('/ingresos/:id', responder((req) => detalleIngreso(String(req.params.id))));
router.patch('/ingresos/desde-triaje/:id', responder((req, usuario) => aceptarDesdeTriaje(String(req.params.id), usuario), rolesGestionCamas));
router.patch('/ingresos/:id/aceptar', responder((req, usuario) => aceptarIngreso(String(req.params.id), req.body?.cama, usuario), rolesGestionCamas));
router.patch('/ingresos/:id/egresar', responder((req) => egresarIngreso(String(req.params.id)), rolesAsistenciales));
router.patch('/ingresos/:id/liberar', responder((req, usuario) => egresarIngreso(String(req.params.id), usuario), rolesGestionCamas));

router.post('/ingresos/:id/mediciones/solicitar', responder((req, usuario) =>
  solicitarMedicion(String(req.params.id), usuario, req.body?.solicitudId), rolesAsistenciales));
router.delete('/ingresos/:id/mediciones/solicitud', responder((req, usuario) =>
  anularMedicion(String(req.params.id), usuario, req.query.id), rolesAsistenciales));

export default router;
