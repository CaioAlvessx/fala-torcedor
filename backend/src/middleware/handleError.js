import { HttpError } from '../validation.js';
import { isConnectionError } from '../diagnostics.js';

export function handleError(error, req, res, _next) {
  if (
    isConnectionError(error) ||
    ['28P01', '28000', '3D000', '42P01', '42703', '57014'].includes(error.code)
  ) {
    console.error('Banco indisponível:', error.code || error.name);
    return res.status(503).json({
      erro: 'Banco de dados indisponível. Verifique o PostgreSQL e execute npm run setup.'
    });
  }
  if (error.code === '23505') {
    const messages = {
      torcedor_cpf_key: 'Este CPF já está cadastrado.',
      serie_nome_unico: 'Já existe uma série com esse nome.'
    };
    return res
      .status(409)
      .json({ erro: messages[error.constraint] || 'Já existe uma equipe com esse nome.' });
  }

  if (['23503', '23001'].includes(error.code)) {
    const isSerie = error.constraint === 'equipe_serie_fk';
    let message;
    if (req.method === 'DELETE') {
      message = isSerie
        ? 'Esta série possui equipes. Transfira ou exclua as equipes antes de excluir a série.'
        : 'Esta equipe possui torcedores. Transfira ou exclua os torcedores antes de excluir a equipe.';
    } else {
      message = `A ${isSerie ? 'série' : 'equipe'} selecionada não existe mais. Atualize a página.`;
    }
    return res.status(409).json({ erro: message });
  }

  if (error.type === 'entity.parse.failed') return res.status(400).json({ erro: 'JSON inválido.' });
  if (error.type === 'entity.too.large')
    return res.status(413).json({ erro: 'Requisição muito grande.' });
  if (error instanceof URIError) return res.status(400).json({ erro: 'Endereço inválido.' });
  if (['23514', '22001', '22007', '22008', '22P05'].includes(error.code))
    return res.status(400).json({ erro: 'Dados inválidos. Confira os campos informados.' });
  if (error instanceof HttpError) return res.status(error.status).json({ erro: error.message });
  console.error('Falha na API:', error.code || error.name);
  res.status(500).json({ erro: 'Não foi possível concluir a operação. Tente novamente.' });
}
