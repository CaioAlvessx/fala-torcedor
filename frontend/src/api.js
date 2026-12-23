export async function api(path, options = {}) {
  let response;
  const timeout = AbortSignal.timeout(15000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let data;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
      signal
    });
    if (response.status === 204) return null;
    data = await response.json().catch(error => {
      if (signal.aborted) throw error;
      return null;
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    if (timeout.aborted) throw new Error('A API demorou para responder. Tente novamente.');
    throw new Error('Não foi possível conectar à API. Verifique se o backend está rodando.');
  }
  if (!response.ok) throw new Error(data?.erro || 'Não foi possível concluir a operação.');
  if (data === null) throw new Error('Resposta inesperada da API. Verifique o backend.');
  return data;
}
export const formatDate = value => value.split('-').reverse().join('/');
export const formatCpf = value =>
  value
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');

export function localToday(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function matchesSearch(value, query, cpf = false) {
  const normalize = text =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLocaleLowerCase('pt-BR');
  const search = query.trim();
  if (cpf) {
    const digits = search.replace(/\D/g, '');
    return !!digits && /^[\d.\-\s]+$/.test(search) && value.includes(digits);
  }
  return normalize(value).includes(normalize(search));
}

export function summarizeSeries(series, teams) {
  return series.map(serie => {
    const inSeries = teams.filter(team => team.serie === serie);
    return {
      serie,
      equipes: inSeries.length,
      torcedores: inSeries.reduce((total, team) => total + team.total_torcedores, 0)
    };
  });
}
