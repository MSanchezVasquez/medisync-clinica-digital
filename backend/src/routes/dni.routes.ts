import { Router, type Router as ExpressRouter } from 'express';
import { consultarDni } from '../controllers/dni.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';

const router: ExpressRouter = Router();

router.post('/', verificarToken, consultarDni);

export default router;
