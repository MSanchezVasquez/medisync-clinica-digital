import { Router, type Router as ExpressRouter } from 'express';
import { registrarSensor } from '../controllers/sensor.controller.js';

const router: ExpressRouter = Router();

router.post('/', registrarSensor);

export default router;
