import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { projectRoot, readConfig, readPorts, usesLocalCompose } from '../src/config.js';
import { describeError } from '../src/diagnostics.js';

const run = promisify(execFile);
const localUrl = 'postgresql://postgres:postgres@localhost:5432/fala_torcedor';

test('valida conexão e portas sem expor credenciais nas mensagens', () => {
  assert.equal(readConfig({ DATABASE_URL: localUrl }).port, 3001);
  assert.equal(
    readConfig({ DATABASE_URL: localUrl, FRONTEND_PORT: '5180' }).frontendOrigin,
    'http://localhost:5180'
  );
  for (const value of ['', 'http://usuario:segredo@host/banco', 'postgresql://host']) {
    assert.throws(
      () => readConfig({ DATABASE_URL: value }),
      error => !error.message.includes('segredo')
    );
  }
  for (const value of ['abc', '-1', '0', '65536', '3001.5']) {
    assert.throws(() => readPorts({ PORT: value }));
    assert.throws(() => readPorts({ FRONTEND_PORT: value }));
  }
  assert.throws(() => readPorts({ PORT: '5173' }));
  assert.equal(usesLocalCompose(localUrl), true);
  for (const value of [
    localUrl.replace('localhost', 'db.example.com'),
    localUrl.replace('5432', '5433'),
    localUrl.replace('postgres:postgres', 'postgres:outrasenha'),
    `${localUrl}?sslmode=require`
  ]) {
    assert.equal(usesLocalCompose(value), false);
  }
  assert.match(describeError({ code: '28P01', message: 'segredo' }), /autenticação/);
  assert.match(describeError({ code: '3D000' }), /não existe/);
  assert.match(describeError({ code: '42P01' }), /db:migrate/);
});

test('cria .env na raiz, respeita arquivos existentes e variáveis externas e exige configuração em produção', async t => {
  const root = await mkdtemp(join(projectRoot, '.config-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const src = join(root, 'backend', 'src');
  await mkdir(src, { recursive: true });
  await copyFile(new URL('../src/config.js', import.meta.url), join(src, 'config.js'));
  await writeFile(join(root, 'backend', 'package.json'), '{"type":"module"}');
  await writeFile(join(root, '.env.example'), `DATABASE_URL=${localUrl}\nPORT=3020\n`);
  const env = { ...process.env };
  for (const key of ['DATABASE_URL', 'PORT', 'FRONTEND_PORT', 'FRONTEND_ORIGIN', 'NODE_ENV'])
    delete env[key];
  const command = [
    '--input-type=module',
    '-e',
    "import { loadConfig } from './src/config.js'; console.log(JSON.stringify(loadConfig()));"
  ];
  const execute = extra =>
    run(process.execPath, command, { cwd: join(root, 'backend'), env: { ...env, ...extra } });
  await assert.rejects(execute({ NODE_ENV: 'production' }), /Defina DATABASE_URL/);
  const external = await execute({ DATABASE_URL: localUrl, PORT: '3030' });
  assert.match(external.stdout, /"port":3030/);
  await assert.rejects(readFile(join(root, '.env')), { code: 'ENOENT' });
  const first = await execute({});
  assert.match(first.stdout, /\.env criado na raiz/);
  assert.match(first.stdout, /"port":3020/);
  const existing = `DATABASE_URL=${localUrl}\nPORT=3040\n`;
  await writeFile(join(root, '.env'), existing);
  const second = await execute({ PORT: '3050' });
  assert.match(second.stdout, /"port":3050/);
  assert.equal(await readFile(join(root, '.env'), 'utf8'), existing);
  await writeFile(join(root, '.env'), 'PORT=3040\n');
  await assert.rejects(execute({}), /Defina DATABASE_URL/);
  assert.equal(await readFile(join(root, '.env'), 'utf8'), 'PORT=3040\n');
});
