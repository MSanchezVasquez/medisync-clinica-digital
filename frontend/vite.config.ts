import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'cache-de-vista-previa',
      configurePreviewServer(server) {
        const carpeta = server.config.build.assetsDir;
        const dist = resolve(server.config.root, server.config.build.outDir);
        server.middlewares.use((req, res, next) => {
          const url = req.url?.split('?')[0] ?? '/';
          res.setHeader('Cache-Control', 'no-cache');
          if (url.startsWith('/' + carpeta + '/')) {
            const archivo = url.slice(carpeta.length + 2);
            if (
              !archivo ||
              basename(archivo) !== archivo ||
              !existsSync(resolve(dist, carpeta, archivo))
            ) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'text/plain; charset=utf-8');
              res.end('Recurso de compilación no encontrado');
              return;
            }
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
          next();
        });
      },
    },
  ],
  server: {
    host: true,
    port: 5173,
    watch: {
      usePolling: true,
    },
  },
});
