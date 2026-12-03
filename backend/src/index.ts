import './env.js';
import app from './app.js';
import { comprobarIaAlArrancar } from './controllers/ia.controller.js';

const PORT = process.env.PORT || 3000;

app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(
    `🚀 Servidor backend de MediSync corriendo en http://localhost:${PORT}`,
  );
  void comprobarIaAlArrancar();
});
