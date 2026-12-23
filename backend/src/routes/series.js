import { Router } from 'express';
import { pool } from '../db.js';
import { HttpError, parseId, validate } from '../validation.js';

export const series = Router();

const serieSelect = `
  SELECT s.id, s.nome,
         (SELECT COUNT(*)::int FROM equipe e WHERE e.serie_id = s.id) AS total_equipes,
         (SELECT COUNT(*)::int
          FROM torcedor t
          JOIN equipe e ON e.id = t.equipe_id
          WHERE e.serie_id = s.id) AS total_torcedores
  FROM serie s
`;

series.get('/', async (_req, res) => {
  const { rows } = await pool.query(serieSelect + ' ORDER BY s.nome, s.id');
  res.json(rows);
});

series.get('/:id', async (req, res) => {
  const { rows } = await pool.query(serieSelect + ' WHERE s.id = $1', [parseId(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Série não encontrada.');
  res.json(rows[0]);
});

series.post('/', async (req, res) => {
  const values = validate(req.body, 'serie');
  const { rows } = await pool.query('INSERT INTO serie (nome) VALUES ($1) RETURNING id', values);
  res.status(201).json(rows[0]);
});

series.put('/:id', async (req, res) => {
  const values = validate(req.body, 'serie');
  const { rowCount } = await pool.query('UPDATE serie SET nome=$1 WHERE id=$2', [
    ...values,
    parseId(req.params.id)
  ]);
  if (!rowCount) throw new HttpError(404, 'Série não encontrada.');
  res.json({ mensagem: 'Série atualizada.' });
});

series.delete('/:id', async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM serie WHERE id=$1', [parseId(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Série não encontrada.');
  res.status(204).end();
});
