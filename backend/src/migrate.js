import { describeError } from './diagnostics.js';
import { migrate } from './schema.js';
let pool;
try {
  ({ pool } = await import('./db.js'));
  await migrate(pool);
  console.log('Tabelas equipe e torcedor prontas.');
} catch (error) {
  console.error('Não foi possível preparar o banco:', describeError(error));
  process.exitCode = 1;
} finally {
  await pool?.end();
}
