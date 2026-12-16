import { once } from 'node:events';
import { describeError } from './diagnostics.js';
import { checkSchema } from './schema.js';

let pool;
try {
  const { app } = await import('./app.js');
  const db = await import('./db.js');
  pool = db.pool;
  await checkSchema(pool);
  const server = app.listen(db.config.port);
  await once(server, 'listening');
  console.log(`API disponível em http://localhost:${db.config.port}`);
  let stopping = false;
  for (const signal of ['SIGTERM', 'SIGINT'])
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      const timeout = setTimeout(() => {
        server.closeAllConnections();
        process.exit(1);
      }, 5000);
      timeout.unref();
      server.close(async () => {
        await pool.end();
        clearTimeout(timeout);
        process.exit(0);
      });
    });
} catch (error) {
  console.error('Não foi possível iniciar a API:', describeError(error));
  await pool?.end();
  process.exitCode = 1;
}
