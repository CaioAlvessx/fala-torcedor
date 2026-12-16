import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { ConfigError, projectRoot, usesLocalCompose } from '../backend/src/config.js';
import { describeError, isConnectionError } from '../backend/src/diagnostics.js';
import { checkSchema, migrate } from '../backend/src/schema.js';

function checkPort(port, name) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', error => {
      reject(
        new ConfigError(
          `A porta ${port} (${name}) não está disponível (${error.code}). Encerre a outra instância ou altere ${name === 'API' ? 'PORT' : 'FRONTEND_PORT'} no .env.`
        )
      );
    });
    server.listen(port, () => server.close(resolve));
  });
}

function startLocalDatabase() {
  console.log('Iniciando o PostgreSQL local com Docker Compose…');
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['compose', 'up', '-d', '--wait', 'db'], {
      cwd: projectRoot,
      stdio: 'inherit'
    });
    child.once('error', () =>
      reject(
        new ConfigError(
          'Docker Compose não encontrado. Instale e inicie o Docker ou configure DATABASE_URL para um PostgreSQL já instalado.'
        )
      )
    );
    child.once('exit', code =>
      code === 0
        ? resolve()
        : reject(
            new ConfigError(
              'Não foi possível iniciar o PostgreSQL local. Confira o Docker e a porta 5432; tente docker compose up -d --wait db.'
            )
          )
    );
  });
}

let pool;
try {
  const db = await import('../backend/src/db.js');
  pool = db.pool;
  if (process.argv.includes('--dev')) {
    await checkPort(db.config.port, 'API');
    await checkPort(db.config.frontendPort, 'frontend');
  }
  try {
    await pool.query('SELECT 1');
  } catch (error) {
    if (
      !isConnectionError(error) ||
      !usesLocalCompose(db.config.databaseUrl) ||
      process.env.NODE_ENV === 'production'
    )
      throw error;
    await startLocalDatabase();
  }
  await migrate(pool);
  await checkSchema(pool);
  console.log(
    'Banco pronto. Equipes e torcedores disponíveis; nenhum cadastro existente foi removido.'
  );
} catch (error) {
  console.error('Preparação interrompida:', describeError(error));
  process.exitCode = 1;
} finally {
  await pool?.end();
}
