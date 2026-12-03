import { Router, type Router as ExpressRouter } from 'express';
import {
  registrarSensor,
  streamSensores,
} from '../controllers/sensor.controller.js';
import { consultarEstacion, liberarEstacion, mantenerEstacion } from '../controllers/estacion.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';

const router: ExpressRouter = Router();

router.post('/', registrarSensor);
router.get('/stream', streamSensores);
router.get('/estacion', consultarEstacion);
router.put('/sesion/:id', verificarToken, mantenerEstacion);
router.delete('/sesion/:id', verificarToken, liberarEstacion);

export default router;
