import { Router } from 'express';
import { pool } from '../db.js';
import { HttpError, parseId, validate } from '../validation.js';

export const equipes = Router();

const equipeSelect = `
  SELECT e.id, e.nome,
         to_char(e.data_fundacao, 'YYYY-MM-DD') AS data_fundacao,
         e.serie_id, s.nome AS serie_nome,
         (SELECT COUNT(*)::int FROM torcedor t WHERE t.equipe_id = e.id) AS total_torcedores
  FROM equipe e
  JOIN serie s ON s.id = e.serie_id
`;

equipes.get('/', async (_req, res) => {
  const { rows } = await pool.query(equipeSelect + ' ORDER BY e.nome, e.id');
  res.json(rows);
});

equipes.get('/:id', async (req, res) => {
  const { rows } = await pool.query(equipeSelect + ' WHERE e.id = $1', [parseId(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Equipe não encontrada.');
  res.json(rows[0]);
});

equipes.post('/', async (req, res) => {
  const values = validate(req.body, 'equipe');
  const { rows } = await pool.query(
    'INSERT INTO equipe (nome, data_fundacao, serie_id) VALUES ($1,$2,$3) RETURNING id',
    values
  );
  res.status(201).json(rows[0]);
});

equipes.put('/:id', async (req, res) => {
  const values = validate(req.body, 'equipe');
  const { rowCount } = await pool.query(
    'UPDATE equipe SET nome=$1, data_fundacao=$2, serie_id=$3 WHERE id=$4',
    [...values, parseId(req.params.id)]
  );
  if (!rowCount) throw new HttpError(404, 'Equipe não encontrada.');
  res.json({ mensagem: 'Equipe atualizada.' });
});

equipes.delete('/:id', async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM equipe WHERE id=$1', [parseId(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Equipe não encontrada.');
  res.status(204).end();
});
