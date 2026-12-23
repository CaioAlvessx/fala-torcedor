import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

test(
  'CRUD HTTP com PostgreSQL real e esquema isolado',
  { skip: !process.env.TEST_DATABASE_URL },
  async t => {
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const schema = `test_${Date.now()}_${process.pid}`;
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.toString();
    const { app } = await import('../src/app.js');
    const { pool } = await import('../src/db.js');
    let server;
    try {
      await pool.query(
        await readFile(new URL('../../database/schema.sql', import.meta.url), 'utf8')
      );
      server = app.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = `http://127.0.0.1:${server.address().port}/api`;
      async function request(path, method = 'GET', body) {
        const response = await fetch(base + path, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body)
        });
        return {
          status: response.status,
          body: response.status === 204 ? null : await response.json()
        };
      }
      let teamId, fanId, serieId, otherSerieId;
      const team = { nome: 'Equipe de Teste', data_fundacao: '1900-01-01' };
      const fan = { nome: 'Pessoa de Teste', cpf: '529.982.247-25', data_nascimento: '2000-02-29' };
      await t.test('banco disponível e listas inicialmente vazias', async () => {
        assert.equal((await request('/health')).status, 200);
        assert.deepEqual((await request('/series')).body, []);
        assert.deepEqual((await request('/equipes')).body, []);
        assert.deepEqual((await request('/torcedores')).body, []);
      });
      await t.test('equipe só é aceita depois que existe uma série cadastrada', async () => {
        assert.equal((await request('/equipes', 'POST', team)).status, 400);
        const missing = await request('/equipes', 'POST', { ...team, serie_id: 1 });
        assert.equal(missing.status, 409);
        assert.match(missing.body.erro, /série selecionada não existe/);
        assert.deepEqual((await request('/equipes')).body, []);

        const created = await request('/series', 'POST', { nome: ' Série A ' });
        assert.equal(created.status, 201);
        serieId = created.body.id;
        team.serie_id = serieId;
        assert.deepEqual((await request(`/series/${serieId}`)).body, {
          id: serieId,
          nome: 'Série A',
          total_equipes: 0,
          total_torcedores: 0
        });
        const duplicate = await request('/series', 'POST', { nome: 'série a' });
        assert.equal(duplicate.status, 409);
        assert.equal(duplicate.body.erro, 'Já existe uma série com esse nome.');
        otherSerieId = (await request('/series', 'POST', { nome: 'Provisória' })).body.id;
        assert.equal(
          (await request(`/series/${otherSerieId}`, 'PUT', { nome: 'Série B' })).status,
          200
        );
        assert.deepEqual(
          (await request('/series')).body.map(serie => serie.nome),
          ['Série A', 'Série B']
        );
      });
      await t.test('cria equipe e impede nome duplicado sem diferenciar maiúsculas', async () => {
        const created = await request('/equipes', 'POST', team);
        assert.equal(created.status, 201);
        teamId = created.body.id;
        assert.equal(
          (await request('/equipes', 'POST', { ...team, nome: team.nome.toLowerCase() })).status,
          409
        );
        const saved = (await request(`/equipes/${teamId}`)).body;
        assert.equal(saved.data_fundacao, team.data_fundacao);
        assert.equal(saved.serie_id, serieId);
        assert.equal(saved.serie_nome, 'Série A');
      });
      await t.test('rejeita CPF inválido e equipe inexistente', async () => {
        assert.equal(
          (await request('/torcedores', 'POST', { ...fan, cpf: '11111111111', equipe_id: teamId }))
            .status,
          400
        );
        assert.equal(
          (await request('/torcedores', 'POST', { ...fan, equipe_id: 999999 })).status,
          409
        );
        assert.equal(
          (await request('/torcedores', 'POST', { ...fan, equipe_id: [teamId] })).status,
          400
        );
      });
      await t.test('cria torcedor, mantém a relação e impede CPF duplicado', async () => {
        const created = await request('/torcedores', 'POST', { ...fan, equipe_id: teamId });
        assert.equal(created.status, 201);
        fanId = created.body.id;
        const saved = (await request(`/torcedores/${fanId}`)).body;
        assert.equal(saved.equipe_nome, team.nome);
        assert.equal(saved.data_nascimento, fan.data_nascimento);
        assert.equal(saved.cpf, '52998224725');
        assert.equal(
          (await request('/torcedores', 'POST', { ...fan, equipe_id: teamId })).status,
          409
        );
        assert.equal((await request('/equipes')).body[0].total_torcedores, 1);
        const [serie] = (await request('/series')).body;
        assert.equal(serie.total_equipes, 1);
        assert.equal(serie.total_torcedores, 1);
      });
      await t.test('bloqueia exclusão de série com equipes', async () => {
        const blocked = await request(`/series/${serieId}`, 'DELETE');
        assert.equal(blocked.status, 409);
        assert.match(blocked.body.erro, /série possui equipes/);
      });
      await t.test('bloqueia exclusão de equipe vinculada', async () => {
        const blocked = await request(`/equipes/${teamId}`, 'DELETE');
        assert.equal(blocked.status, 409);
        assert.match(blocked.body.erro, /equipe possui torcedores/);
      });
      await t.test('edita os dois cadastros e consulta os dados atualizados', async () => {
        assert.equal(
          (
            await request(`/equipes/${teamId}`, 'PUT', {
              ...team,
              nome: 'Equipe Editada',
              serie_id: otherSerieId
            })
          ).status,
          200
        );
        assert.equal(
          (
            await request(`/torcedores/${fanId}`, 'PUT', {
              ...fan,
              nome: 'Torcedor Editado',
              equipe_id: teamId
            })
          ).status,
          200
        );
        const saved = (await request('/torcedores')).body[0];
        assert.equal(saved.nome, 'Torcedor Editado');
        assert.equal(saved.equipe_nome, 'Equipe Editada');
        assert.equal(saved.equipe_serie, 'Série B');
      });
      await t.test('transfere torcedor e atualiza a contagem de ambas as equipes', async () => {
        const second = await request('/equipes', 'POST', { ...team, nome: 'Outra Equipe' });
        assert.equal(second.status, 201);
        const secondId = second.body.id;
        assert.equal(
          (await request(`/torcedores/${fanId}`, 'PUT', { ...fan, equipe_id: secondId })).status,
          200
        );
        assert.equal((await request(`/equipes/${teamId}`)).body.total_torcedores, 0);
        assert.equal((await request(`/equipes/${secondId}`)).body.total_torcedores, 1);
        assert.equal((await request(`/torcedores/${fanId}`)).body.equipe_id, secondId);
        assert.equal((await request(`/equipes/${secondId}`, 'DELETE')).status, 409);
        assert.equal(
          (await request(`/equipes/${secondId}`, 'PUT', { ...team, nome: 'equipe editada' }))
            .status,
          409
        );
        assert.equal(
          (await request(`/torcedores/${fanId}`, 'PUT', { ...fan, equipe_id: teamId })).status,
          200
        );
        assert.equal((await request(`/equipes/${secondId}`, 'DELETE')).status, 204);
      });
      await t.test('rejeita CPF duplicado na edição e preserva o cadastro anterior', async () => {
        const second = await request('/torcedores', 'POST', {
          ...fan,
          nome: 'Outro Torcedor',
          cpf: '11144477735',
          equipe_id: teamId
        });
        assert.equal(second.status, 201);
        const secondId = second.body.id;
        assert.equal(
          (await request(`/torcedores/${secondId}`, 'PUT', { ...fan, equipe_id: teamId })).status,
          409
        );
        assert.equal((await request(`/torcedores/${secondId}`)).body.cpf, '11144477735');
        assert.equal((await request(`/torcedores/${secondId}`, 'DELETE')).status, 204);
      });
      await t.test('valida dados de criação e edição para as três entidades', async () => {
        for (const [path, body] of [
          ['series', { nome: ' ' }],
          ['equipes', { ...team, serie_id: 'Z' }],
          ['torcedores', { ...fan, equipe_id: teamId, data_nascimento: '2025-02-30' }]
        ]) {
          const id = { series: serieId, equipes: teamId, torcedores: fanId }[path];
          for (const invalid of [body, {}, []]) {
            assert.equal((await request(`/${path}`, 'POST', invalid)).status, 400);
            assert.equal((await request(`/${path}/${id}`, 'PUT', invalid)).status, 400);
          }
        }
        assert.equal((await request(`/equipes/${teamId}`)).body.nome, 'Equipe Editada');
      });
      await t.test('retorna 404 para consultas, edições e exclusões inexistentes', async () => {
        for (const [path, body] of [
          ['series', { nome: 'Série C' }],
          ['equipes', team],
          ['torcedores', { ...fan, equipe_id: teamId }]
        ]) {
          for (const method of ['GET', 'PUT', 'DELETE']) {
            assert.equal(
              (await request(`/${path}/2147483647`, method, method === 'PUT' ? body : undefined))
                .status,
              404
            );
          }
        }
      });
      await t.test('rejeita IDs, JSON e rotas inválidos sem expor erros internos', async () => {
        assert.equal((await request('/equipes/1abc')).status, 400);
        assert.equal((await request('/equipes/999999')).status, 404);
        assert.equal((await request('/nao-existe')).status, 404);
        const bad = await fetch(base + '/equipes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{'
        });
        assert.equal(bad.status, 400);
        assert.deepEqual(await bad.json(), { erro: 'JSON inválido.' });
        assert.equal((await request('/equipes/%E0%A4%A')).status, 400);
        assert.equal(
          (await request('/equipes', 'POST', { ...team, nome: 'Time\u0000Teste' })).status,
          400
        );
        assert.equal(
          (await request('/equipes', 'POST', { ...team, nome: 'a'.repeat(20000) })).status,
          413
        );
      });
      await t.test('migração pode ser repetida sem perder os cadastros', async () => {
        const { migrate } = await import('../src/schema.js');
        await migrate(pool);
        assert.equal((await request(`/torcedores/${fanId}`)).status, 200);
        assert.equal((await request(`/equipes/${teamId}`)).body.total_torcedores, 1);
      });
      await t.test('migração converte a série em texto de bancos antigos', async () => {
        const { migrate } = await import('../src/schema.js');
        const oldSchema = `${schema}_antigo`;
        await admin.query(`CREATE SCHEMA ${oldSchema}`);
        const oldUrl = new URL(process.env.TEST_DATABASE_URL);
        oldUrl.searchParams.set('options', `-c search_path=${oldSchema}`);
        const old = new pg.Pool({ connectionString: oldUrl.toString() });
        try {
          await old.query(`
            CREATE TABLE equipe (
              id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
              nome VARCHAR(100) NOT NULL,
              data_fundacao DATE NOT NULL,
              serie VARCHAR(10) NOT NULL CHECK (serie IN ('A', 'B', 'C', 'D', 'Sem série'))
            );
            INSERT INTO equipe (nome, data_fundacao, serie) VALUES
              ('Clube Um', '1950-01-01', 'B'),
              ('Clube Dois', '1950-01-01', 'B'),
              ('Clube Três', '1950-01-01', 'Sem série');
          `);
          await migrate(old);
          await migrate(old);
          const { rows } = await old.query(
            'SELECT e.nome, s.nome AS serie FROM equipe e JOIN serie s ON s.id = e.serie_id ORDER BY e.id'
          );
          assert.deepEqual(rows, [
            { nome: 'Clube Um', serie: 'Série B' },
            { nome: 'Clube Dois', serie: 'Série B' },
            { nome: 'Clube Três', serie: 'Sem série' }
          ]);
          assert.equal((await old.query('SELECT * FROM serie')).rowCount, 2);
          await assert.rejects(old.query('DELETE FROM serie'), { constraint: 'equipe_serie_fk' });
        } finally {
          await old.end();
          await admin.query(`DROP SCHEMA ${oldSchema} CASCADE`);
        }
      });
      await t.test(
        'banco ou tabelas indisponíveis retornam 503 e permitem recuperação',
        async context => {
          const original = pool.query.bind(pool);
          const mock = context.mock.method(pool, 'query', async () => {
            throw Object.assign(new Error('detalhe interno'), { code: 'ECONNREFUSED' });
          });
          for (const path of ['/health', '/series', '/equipes', '/torcedores']) {
            const response = await request(path);
            assert.equal(response.status, 503);
            assert.match(response.body.erro, /Banco de dados indisponível/);
            assert.ok(!JSON.stringify(response).includes('detalhe interno'));
          }
          mock.mock.mockImplementation(async () => {
            throw { code: '42P01' };
          });
          assert.equal((await request('/health')).status, 503);
          mock.mock.mockImplementation(original);
          assert.equal((await request('/health')).status, 200);
        }
      );
      await t.test(
        'exclui torcedor, depois equipe e série, e confirma persistência das exclusões',
        async () => {
          assert.equal((await request(`/torcedores/${fanId}`, 'DELETE')).status, 204);
          assert.equal((await request(`/torcedores/${fanId}`)).status, 404);
          assert.equal((await request(`/equipes/${teamId}`, 'DELETE')).status, 204);
          assert.equal((await request(`/equipes/${teamId}`, 'DELETE')).status, 404);
          for (const id of [serieId, otherSerieId])
            assert.equal((await request(`/series/${id}`, 'DELETE')).status, 204);
          assert.deepEqual((await request('/series')).body, []);
          assert.deepEqual((await request('/equipes')).body, []);
          assert.deepEqual((await request('/torcedores')).body, []);
        }
      );
    } finally {
      if (server) await new Promise(resolve => server.close(resolve));
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    }
  }
);
