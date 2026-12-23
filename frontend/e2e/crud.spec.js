import { test as base, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function checkAccessibility(page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
}

// Cada teste remove somente os registros que ele próprio criou.
const test = base.extend({
  records: async ({ request }, use) => {
    const records = { series: [], teams: [], fans: [] };
    await use(records);
    for (const [entity, ids] of [
      ['torcedores', records.fans],
      ['equipes', records.teams],
      ['series', records.series]
    ]) {
      for (const id of ids) {
        const response = await request.delete(`/api/${entity}/${id}`);
        expect([204, 404]).toContain(response.status());
      }
    }
  }
});

function testCpf() {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (let length = 9; length <= 10; length++) {
    const sum = digits.reduce((total, digit, index) => total + digit * (length + 1 - index), 0);
    const remainder = (sum * 10) % 11;
    digits.push(remainder === 10 ? 0 : remainder);
  }
  return digits.join('');
}

async function selectPage(page, name) {
  await page
    .getByRole('navigation')
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

async function createSerie(page, records, name) {
  await page.getByRole('button', { name: /^(Nova série|Cadastrar primeira série)$/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome da série').fill(name);
  const [response] = await Promise.all([
    page.waitForResponse(
      response => response.url().endsWith('/api/series') && response.request().method() === 'POST'
    ),
    dialog.getByRole('button', { name: 'Cadastrar série', exact: true }).click()
  ]);
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  records.series.push(id);
  await expect(dialog).not.toBeVisible();
  return id;
}

async function createTeam(page, records, name, serieId) {
  await page.getByRole('button', { name: 'Nova equipe', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome da equipe').fill(name);
  await dialog.getByLabel('Data de fundação').fill('1950-05-10');
  await dialog.getByRole('combobox', { name: 'Série', exact: true }).selectOption(String(serieId));
  const [response] = await Promise.all([
    page.waitForResponse(
      response => response.url().endsWith('/api/equipes') && response.request().method() === 'POST'
    ),
    dialog.getByRole('button', { name: 'Cadastrar equipe', exact: true }).click()
  ]);
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  records.teams.push(id);
  await expect(dialog).not.toBeVisible();
  return id;
}

test('CRUD completo: séries, equipes, torcedores, consulta, busca, transferência e exclusão', async ({
  page,
  records
}) => {
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const serieName = `Série A ${token}`;
  const otherSerie = `Série B ${token}`;
  const teamName = `Grêmio UI ${token}`;
  const otherTeam = `Clube UI ${token}`;
  const fanName = `João UI ${token}`;
  const cpf = testCpf();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('img', { name: /G4Flex/ })).toBeVisible();
  await selectPage(page, 'Séries');
  const serieId = await createSerie(page, records, serieName);
  const otherSerieId = await createSerie(page, records, otherSerie);
  await selectPage(page, 'Equipes');
  const firstId = await createTeam(page, records, teamName, otherSerieId);
  const secondId = await createTeam(page, records, otherTeam, otherSerieId);
  await checkAccessibility(page);

  await page.getByRole('button', { name: teamName, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('10/05/1950', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Editar cadastro' }).click();
  await dialog.getByRole('combobox', { name: 'Série', exact: true }).selectOption(String(serieId));
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByLabel('Buscar equipe').fill(`gremio ui ${token}`);
  await expect(page.getByRole('button', { name: teamName, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: otherTeam, exact: true })).toHaveCount(0);
  await page
    .getByRole('combobox', { name: 'Série', exact: true })
    .selectOption(String(otherSerieId));
  await expect(page.getByText('Nenhum resultado encontrado')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros', exact: true }).first().click();

  // Duplicidade mantém os dados preenchidos e mostra a mensagem da API.
  await page.getByRole('button', { name: 'Nova equipe', exact: true }).click();
  await dialog.getByLabel('Nome da equipe').fill(teamName.toLowerCase());
  await dialog.getByLabel('Data de fundação').fill('1950-05-10');
  await dialog.getByRole('combobox', { name: 'Série', exact: true }).selectOption(String(serieId));
  await dialog.getByRole('button', { name: 'Cadastrar equipe', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Já existe uma equipe com esse nome.');
  await expect(dialog.getByLabel('Nome da equipe')).toHaveValue(teamName.toLowerCase());
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await dialog.getByRole('button', { name: 'Descartar alterações', exact: true }).click();

  await selectPage(page, 'Torcedores');
  await page.getByRole('button', { name: 'Novo torcedor', exact: true }).click();
  await dialog.getByLabel('Nome completo').fill(fanName);
  await dialog.getByLabel('CPF', { exact: true }).fill('11111111111');
  await dialog.getByLabel('Data de nascimento').fill('2000-02-29');
  await dialog.getByRole('combobox', { name: 'Equipe', exact: true }).selectOption(String(firstId));
  await dialog.getByRole('button', { name: 'Cadastrar torcedor', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Informe um CPF válido.');
  await dialog.getByLabel('CPF', { exact: true }).fill(cpf);
  const [created] = await Promise.all([
    page.waitForResponse(
      response =>
        response.url().endsWith('/api/torcedores') && response.request().method() === 'POST'
    ),
    dialog.getByRole('button', { name: 'Cadastrar torcedor', exact: true }).click()
  ]);
  expect(created.status()).toBe(201);
  const { id: fanId } = await created.json();
  records.fans.push(fanId);
  await expect(dialog).not.toBeVisible();
  await page.getByLabel('Buscar torcedor').fill(`joao ui ${token}`);
  await expect(page.getByRole('button', { name: fanName, exact: true })).toBeVisible();
  await page.getByLabel('Buscar torcedor').fill(`${cpf.slice(0, 3)}.${cpf.slice(3, 6)}`);
  await expect(page.getByRole('button', { name: fanName, exact: true })).toBeVisible();
  await page.getByRole('button', { name: fanName, exact: true }).click();
  await expect(dialog.getByText('29/02/2000', { exact: true })).toBeVisible();
  await expect(dialog.getByText(teamName, { exact: true })).toBeVisible();
  await checkAccessibility(page);
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();

  await selectPage(page, 'Equipes');
  await page.getByRole('button', { name: `Excluir ${teamName}`, exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Equipe com torcedores' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Confirmar exclusão' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Ver torcedores', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Equipe', exact: true })).toHaveValue(
    String(firstId)
  );
  await page.getByRole('button', { name: `Editar ${fanName}`, exact: true }).click();
  await expect(dialog.getByLabel('CPF', { exact: true })).toHaveValue(
    cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  );
  await dialog
    .getByRole('combobox', { name: 'Equipe', exact: true })
    .selectOption(String(secondId));
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: fanName, exact: true })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Equipe', exact: true }).selectOption(String(secondId));
  await expect(page.getByRole('button', { name: fanName, exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Excluir ${fanName}`, exact: true }).click();
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByRole('button', { name: fanName, exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Excluir ${fanName}`, exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirmar exclusão', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: fanName, exact: true })).toHaveCount(0);

  await selectPage(page, 'Equipes');
  for (const name of [teamName, otherTeam]) {
    await page.getByRole('button', { name: `Excluir ${name}`, exact: true }).click();
    await dialog.getByRole('button', { name: 'Confirmar exclusão', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }

  await selectPage(page, 'Séries');
  await page.getByRole('button', { name: `Editar ${serieName}`, exact: true }).click();
  await dialog.getByLabel('Nome da série').fill(otherSerie.toLowerCase());
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Já existe uma série com esse nome.');
  await dialog.getByLabel('Nome da série').fill(`${serieName} editada`);
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(dialog).not.toBeVisible();
  for (const name of [`${serieName} editada`, otherSerie]) {
    await page.getByRole('button', { name: `Excluir ${name}`, exact: true }).click();
    await dialog.getByRole('button', { name: 'Confirmar exclusão', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

function serie(id, nome, total_equipes = 0, total_torcedores = 0) {
  return { id, nome, total_equipes, total_torcedores };
}

test('preserva alterações ao cancelar saída e mantém o layout dentro da tela', async ({ page }) => {
  await page.route('**/api/series', route => route.fulfill({ json: [serie(1, 'Série A')] }));
  await page.goto('/');
  await selectPage(page, 'Equipes');
  await page.getByRole('button', { name: 'Nova equipe', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome da equipe').fill('Alteração não salva');
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('heading', { name: 'Descartar alterações?' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Continuar editando', exact: true }).click();
  await expect(dialog.getByLabel('Nome da equipe')).toHaveValue('Alteração não salva');
  await expect(dialog.getByLabel('Nome da equipe')).toBeFocused();
  await checkAccessibility(page);
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await dialog.getByRole('button', { name: 'Descartar alterações', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
});

test('mostra falha no carregamento e permite tentar novamente', async ({ page }) => {
  await page.route('**/api/equipes', route =>
    route.fulfill({ status: 503, json: { erro: 'Banco indisponível para teste.' } })
  );
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Banco indisponível para teste.');
  await expect(
    page.getByRole('button', { name: /Novo torcedor|Cadastrar primeira (equipe|série)/ })
  ).toBeDisabled();
  await page.unroute('**/api/equipes');
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /G4Flex/ })).toBeVisible();
});

test('sem séries, só libera equipes depois de cadastrar a primeira', async ({ page }) => {
  const series = [];
  await page.route('**/api/equipes', route => route.fulfill({ json: [] }));
  await page.route('**/api/torcedores', route => route.fulfill({ json: [] }));
  await page.route('**/api/series', route => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: series });
    series.push(serie(1, route.request().postDataJSON().nome));
    return route.fulfill({ status: 201, json: { id: 1 } });
  });
  await page.goto('/');
  await selectPage(page, 'Séries');
  await expect(page.getByText('Nenhuma série cadastrada', { exact: true })).toBeVisible();
  await checkAccessibility(page);

  await selectPage(page, 'Equipes');
  await expect(page.getByRole('button', { name: 'Nova equipe', exact: true })).toHaveCount(0);
  await expect(page.getByText(/cadastre primeiro uma série/)).toBeVisible();
  await page.getByRole('button', { name: 'Cadastrar primeira série', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Nova série', exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Nome da série')).toBeFocused();
  await dialog.getByLabel('Nome da série').fill('Série A');
  await checkAccessibility(page);
  await dialog.getByRole('button', { name: 'Cadastrar série', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('row', { name: /Série A/ })).toContainText('0 equipes');

  await selectPage(page, 'Equipes');
  await page.getByRole('button', { name: 'Nova equipe', exact: true }).click();
  await expect(
    dialog.getByRole('combobox', { name: 'Série', exact: true }).getByRole('option')
  ).toHaveText(['Selecione uma série', 'Série A']);
});

test('orienta o primeiro cadastro e abre diretamente o formulário de equipe', async ({ page }) => {
  await page.route('**/api/series', route => route.fulfill({ json: [serie(1, 'Série A')] }));
  await page.route('**/api/equipes', route => route.fulfill({ json: [] }));
  await page.route('**/api/torcedores', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.getByText('Nenhum torcedor cadastrado', { exact: true })).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Cadastrar primeira equipe', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Nova equipe', exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Nome da equipe')).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(dialog).not.toBeVisible();
});

test('uma lista inválida da API mostra erro recuperável sem derrubar a interface', async ({
  page
}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/equipes', route => route.fulfill({ json: { inesperado: true } }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Resposta inesperada da API');
  await page.unroute('**/api/equipes');
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Torcedores', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('botão Séries mostra os totais e abre as equipes da série escolhida', async ({ page }) => {
  const team = (id, nome, serie_id, serie_nome, total_torcedores) => ({
    id,
    nome,
    serie_id,
    serie_nome,
    total_torcedores,
    data_fundacao: '1950-05-10'
  });
  await page.route('**/api/torcedores', route => route.fulfill({ json: [] }));
  await page.route('**/api/series', route =>
    route.fulfill({
      json: [serie(1, 'Série A', 1, 4), serie(2, 'Série B', 2, 3), serie(3, 'Série C')]
    })
  );
  await page.route('**/api/equipes', route =>
    route.fulfill({
      json: [
        team(1, 'Clube Um', 2, 'Série B', 2),
        team(2, 'Clube Dois', 2, 'Série B', 1),
        team(3, 'Clube Três', 1, 'Série A', 4)
      ]
    })
  );
  await page.goto('/');
  await selectPage(page, 'Séries');
  await expect(page.getByRole('row', { name: /Série B/ })).toContainText('2 equipes');
  await expect(page.getByRole('row', { name: /Série B/ })).toContainText('3');
  await expect(page.getByRole('row', { name: /Série C/ })).toContainText('0 equipes');
  await checkAccessibility(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 700 });
  const button = await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Séries/ })
    .boundingBox();
  expect(button.x + button.width).toBeLessThanOrEqual(320);
  await page.setViewportSize(size);
  // Uma série com equipes não pode ser excluída.
  await page.getByRole('button', { name: 'Excluir Série B', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Série com equipes' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Confirmar exclusão' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Ver equipes: Série B', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Equipes', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Série', exact: true })).toHaveValue('2');
  await expect(page.getByRole('button', { name: 'Clube Um', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clube Três', exact: true })).toHaveCount(0);
});
