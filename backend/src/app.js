import express from 'express';
import cors from 'cors';
import { config, pool } from './db.js';
import { checkSchema } from './schema.js';
import { HttpError } from './validation.js';
import { series } from './routes/series.js';
import { equipes } from './routes/equipes.js';
import { torcedores } from './routes/torcedores.js';
import { handleError } from './middleware/handleError.js';

export const app = express();

app.disable('x-powered-by');
app.use(cors({ origin: config.frontendOrigin }));
app.use(express.json({ limit: '16kb' }));

app.get('/api/health', async (_req, res) => {
  await checkSchema(pool);
  res.json({ status: 'ok' });
});

app.use('/api/series', series);
app.use('/api/equipes', equipes);
app.use('/api/torcedores', torcedores);

app.use((_req, _res, next) => next(new HttpError(404, 'Rota não encontrada.')));
app.use(handleError);
