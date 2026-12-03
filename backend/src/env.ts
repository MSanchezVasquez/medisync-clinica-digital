import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

config({
  path: ['../.env', '../../.env'].map((ruta) => fileURLToPath(new URL(ruta, import.meta.url))),
  quiet: true,
});
