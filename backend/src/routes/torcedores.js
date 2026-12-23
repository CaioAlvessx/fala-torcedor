import { Router } from 'express';
import { pool } from '../db.js';
import { HttpError, parseId, validate } from '../validation.js';

export const torcedores = Router();

const torcedorSelect = `
  SELECT t.id, t.nome, t.cpf,
         to_char(t.data_nascimento, 'YYYY-MM-DD') AS data_nascimento,
         t.equipe_id, e.nome AS equipe_nome, s.nome AS equipe_serie
  FROM torcedor t
  JOIN equipe e ON e.id = t.equipe_id
  JOIN serie s ON s.id = e.serie_id
`;

torcedores.get('/', async (_req, res) => {
  const { rows } = await pool.query(torcedorSelect + ' ORDER BY t.nome, t.id');
  res.json(rows);
});

torcedores.get('/:id', async (req, res) => {
  const { rows } = await pool.query(torcedorSelect + ' WHERE t.id = $1', [parseId(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Torcedor não encontrado.');
  res.json(rows[0]);
});

torcedores.post('/', async (req, res) => {
  const values = validate(req.body, 'torcedor');
  const { rows } = await pool.query(
    'INSERT INTO torcedor (nome, cpf, data_nascimento, equipe_id) VALUES ($1,$2,$3,$4) RETURNING id',
    values
  );
  res.status(201).json(rows[0]);
});

torcedores.put('/:id', async (req, res) => {
  const values = validate(req.body, 'torcedor');
  const { rowCount } = await pool.query(
    'UPDATE torcedor SET nome=$1, cpf=$2, data_nascimento=$3, equipe_id=$4 WHERE id=$5',
    [...values, parseId(req.params.id)]
  );
  if (!rowCount) throw new HttpError(404, 'Torcedor não encontrado.');
  res.json({ mensagem: 'Torcedor atualizado.' });
});

torcedores.delete('/:id', async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM torcedor WHERE id=$1', [
    parseId(req.params.id)
  ]);
  if (!rowCount) throw new HttpError(404, 'Torcedor não encontrado.');
  res.status(204).end();
});
