import { readFile } from 'node:fs/promises';

export async function migrate(pool) {
  const sql = await readFile(new URL('../../database/schema.sql', import.meta.url), 'utf8');
  const client = await pool.connect();
  try {
    await client.query(sql);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function checkSchema(pool) {
  // Verifica as tabelas e colunas usadas pelo CRUD, além da conexão.
  await pool.query('SELECT id, nome FROM serie LIMIT 0');
  await pool.query('SELECT id, nome, data_fundacao, serie_id FROM equipe LIMIT 0');
  await pool.query('SELECT id, nome, cpf, data_nascimento, equipe_id FROM torcedor LIMIT 0');
}
