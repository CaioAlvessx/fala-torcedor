import { ConfigError } from './config.js';

export function isConnectionError(error) {
  return (
    [
      'ECONNREFUSED',
      'ECONNRESET',
      'ENOTFOUND',
      'EAI_AGAIN',
      'ETIMEDOUT',
      'EPIPE',
      '08000',
      '08001',
      '08003',
      '08006',
      '57P01',
      '57P02',
      '57P03',
      '53300'
    ].includes(error.code) ||
    /connection (?:terminated|timeout)|timeout exceeded when trying to connect|query read timeout/i.test(
      error.message || ''
    )
  );
}

export function describeError(error) {
  if (error instanceof ConfigError) return error.message;
  if (isConnectionError(error)) {
    return 'PostgreSQL indisponível. Execute npm run setup (Docker) ou inicie seu PostgreSQL e confira DATABASE_URL no .env.';
  }
  if (error.code === '28P01' || error.code === '28000') {
    return 'O PostgreSQL recusou a autenticação. Confira usuário e senha de DATABASE_URL no .env.';
  }
  if (error.code === '3D000') {
    return 'O banco informado em DATABASE_URL não existe. Crie esse banco no PostgreSQL e execute npm run db:migrate.';
  }
  if (error.code === '42P01' || error.code === '42703') {
    return 'O esquema do banco está ausente ou incompatível. Execute npm run db:migrate e confira DATABASE_URL.';
  }
  if (error.code === 'EADDRINUSE') {
    return 'A porta da API está ocupada. Encerre a outra instância ou altere PORT no .env.';
  }
  if (error.code === 'EACCES')
    return 'Sem permissão para abrir a porta da API. Altere PORT no .env.';
  return `Falha inesperada (${error.code || error.name || 'Error'}). Confira a configuração do ambiente.`;
}
