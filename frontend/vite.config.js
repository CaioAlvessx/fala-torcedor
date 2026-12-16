import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { readPorts } from '../backend/src/config.js';

const envDir = fileURLToPath(new URL('../', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, envDir, ''), ...process.env };
  const { port, frontendPort } = readPorts(env);
  const target = `http://127.0.0.1:${port}`;
  const proxy = {
    '/api': {
      target,
      configure(server) {
        server.on('error', (_error, _req, res) => {
          if (!res.writeHead || res.headersSent) return;
          res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(
            JSON.stringify({
              erro: 'A API está indisponível. Verifique o terminal e execute npm run dev na raiz.'
            })
          );
        });
      }
    }
  };
  return {
    plugins: [react()],
    envDir,
    server: { port: frontendPort, strictPort: true, proxy },
    preview: { port: 4173, strictPort: true, proxy }
  };
});
