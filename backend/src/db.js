import pg from 'pg';
import { loadConfig } from './config.js';
import { describeError } from './diagnostics.js';

export const config = loadConfig();

// Um pool reaproveita conexões entre as requisições.
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
  query_timeout: 12000
});

// Conexões ociosas também podem cair quando o PostgreSQL reinicia.
pool.on('error', error => console.error('Conexão com o banco encerrada:', describeError(error)));
