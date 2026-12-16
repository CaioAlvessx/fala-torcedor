import { copyFileSync, constants, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export const envPath = fileURLToPath(new URL('../../.env', import.meta.url));

export class ConfigError extends Error {}

export function readPorts(env) {
  const port = Number(env.PORT || 3001);
  const frontendPort = Number(env.FRONTEND_PORT || 5173);
  for (const [name, value] of [
    ['PORT', port],
    ['FRONTEND_PORT', frontendPort]
  ]) {
    if (!Number.isInteger(value) || value < 1 || value > 65535) {
      throw new ConfigError(`${name} deve ser uma porta inteira entre 1 e 65535.`);
    }
  }
  if (port === frontendPort) throw new ConfigError('PORT e FRONTEND_PORT devem ser diferentes.');
  return { port, frontendPort };
}

export function usesLocalCompose(databaseUrl) {
  const url = new URL(databaseUrl);
  return (
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
    (!url.port || url.port === '5432') &&
    url.pathname === '/fala_torcedor' &&
    url.username === 'postgres' &&
    url.password === 'postgres' &&
    !url.search
  );
}

export function readConfig(env) {
  if (!env.DATABASE_URL?.trim()) {
    throw new ConfigError('Defina DATABASE_URL no arquivo .env da raiz. Veja .env.example.');
  }
  let database;
  try {
    database = new URL(env.DATABASE_URL);
    if (
      !['postgres:', 'postgresql:'].includes(database.protocol) ||
      !database.hostname ||
      database.pathname.length < 2
    )
      throw new Error();
  } catch {
    throw new ConfigError(
      'DATABASE_URL inválida. Use postgresql://usuario:senha@host:porta/banco.'
    );
  }
  const { port, frontendPort } = readPorts(env);
  return {
    databaseUrl: env.DATABASE_URL,
    port,
    frontendPort,
    frontendOrigin: env.FRONTEND_ORIGIN || `http://localhost:${frontendPort}`
  };
}

export function loadConfig() {
  // Só cria a configuração de desenvolvimento quando nenhuma conexão foi fornecida.
  // COPYFILE_EXCL impede que um .env existente seja sobrescrito.
  if (!existsSync(envPath) && !process.env.DATABASE_URL && process.env.NODE_ENV !== 'production') {
    try {
      copyFileSync(
        new URL('../../.env.example', import.meta.url),
        envPath,
        constants.COPYFILE_EXCL
      );
      console.log('.env criado na raiz com os valores locais de .env.example.');
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw new ConfigError('Não foi possível criar .env. Copie .env.example para .env na raiz.');
      }
    }
  }
  dotenv.config({ path: envPath, quiet: true });
  return readConfig(process.env);
}
