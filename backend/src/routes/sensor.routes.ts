import { Router, type Router as ExpressRouter } from 'express';
import { registrarSensor } from '../controllers/sensor.controller.js';
import { consultarEstacion, liberarEstacion, mantenerEstacion } from '../controllers/estacion.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';

const router: ExpressRouter = Router();

router.post('/', registrarSensor);
router.get('/estacion', consultarEstacion);
router.put('/sesion/:id', verificarToken, mantenerEstacion);
router.delete('/sesion/:id', verificarToken, liberarEstacion);

export default router;
