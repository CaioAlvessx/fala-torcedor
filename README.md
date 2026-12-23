# Fala Torcedor ⚽

Aplicação de cadastro e gestão de **torcedores, equipes e séries**, com frontend em **React**, API em **Node.js / Express** e persistência em **PostgreSQL**.

Desenvolvida a partir do exercício de CRUD: a interface conversa com o backend e o backend consulta três tabelas relacionadas no banco. O projeto prioriza código legível, SQL explícito e uma estrutura pequena, adequada para estudo e apresentação em um processo de estágio.

## Funcionalidades

- Cadastrar, listar, consultar, editar e excluir torcedores e equipes.
- Cadastrar, renomear e excluir séries. Nenhuma vem pronta: o cadastro de equipes só é liberado depois da primeira série.
- Vincular cada equipe a uma série cadastrada e cada torcedor a uma equipe existente.
- Buscar torcedores por nome ou CPF, buscar equipes por nome e filtrar as listas.
- Mostrar contagem de cadastros e de torcedores por equipe.
- Ver, no botão **Séries**, o total de equipes e torcedores de cada série e abrir as equipes daquela série.
- Validar CPF (incluindo dígitos verificadores), datas, nomes e série.
- Impedir CPF, nomes de equipe e nomes de série duplicados e exclusão de equipes ou séries vinculadas.
- Exibir estados de carregamento, listas vazias, erros e confirmação de exclusão.
- Usar interface responsiva com formulários acessíveis por teclado.
- Consultar os detalhes de um cadastro, acessar a torcida de uma equipe e confirmar o descarte de alterações não salvas.
- Interface com o logo da G4Flex e sua paleta azul-marinho, magenta e branco, com listas adaptadas para celular.

## Como executar

**Requisitos:** Node.js **22.12 ou superior** (incluindo Node 24), npm e Docker com Docker Compose (ou PostgreSQL já instalado).

Na pasta extraída do projeto corrigido:

```bash
cd fala-torcedor
npm ci
npm run setup
npm run dev
```

Abra **http://localhost:5173**. API: **http://localhost:3001/api/health**.

`npm run setup` cria o `.env` na raiz quando ele não existe, verifica a conexão, inicia o banco com Docker Compose se estiver usando a conexão local padrão e aplica a migração. Um `.env` existente é preservado. Se você já fornece `DATABASE_URL` pelo terminal, ela tem prioridade e nenhum `.env` é criado automaticamente.

`npm run dev` também prepara o banco antes de abrir os servidores, verifica se as portas estão livres e interrompe a inicialização com uma mensagem útil se houver erro. Assim, o frontend não abre com a API indisponível por configuração ou migração pendente.

Para executar cada etapa manualmente, copie `.env.example` para `.env` (`cp .env.example .env` no Linux/macOS ou `Copy-Item .env.example .env` no PowerShell), depois:

```bash
docker compose up -d --wait
npm run db:migrate
npm run dev
```

Cadastre primeiro uma série, depois uma equipe e, por fim, um torcedor. O banco começa vazio: não há dados pessoais ou cadastros fictícios automáticos. Os dados permanecem no volume `postgres_data` entre reinicializações. `docker compose stop` interrompe o banco sem remover os dados.

### Ver as tabelas no pgAdmin

```bash
npm run pgadmin
```

Abra **http://localhost:5050**. O servidor **Fala Torcedor** já vem configurado, sem login. As tabelas ficam em `Databases > fala_torcedor > Schemas > public > Tables`; clique com o botão direito em uma tabela e escolha `View/Edit Data > All Rows` para ver os registros. O pgAdmin acessa o PostgreSQL do Docker Compose e só aceita conexões do próprio computador.

### Sem Docker

Crie um banco chamado `fala_torcedor` no seu PostgreSQL e ajuste `DATABASE_URL` no `.env` com usuário, senha, host e porta. Execute `npm run setup` e `npm run dev` normalmente. Se o PostgreSQL já responde, a preparação usa essa conexão sem executar Docker. Não é preciso executar o SQL manualmente: a migração lê `database/schema.sql` e cria as tabelas. A migração pode ser repetida sem apagar cadastros, mas não modifica tabelas já existentes se você alterar o esquema no futuro. A exceção é a série das equipes: bancos antigos, que a guardavam como texto (`A`, `B`...), são convertidos automaticamente, criando somente as séries em uso (`Série A`, `Série B`...).

O Docker só é iniciado automaticamente para `postgresql://postgres:postgres@localhost:5432/fala_torcedor` (também aceita os endereços de loopback equivalentes). Conexões personalizadas devem apontar para um banco já criado e em execução.

### Erros de inicialização

| Sintoma                         | O que fazer                                                                                                                                                  |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.env` não existe               | Execute `npm run setup`; a cópia local é criada automaticamente em desenvolvimento.                                                                          |
| `Defina DATABASE_URL`           | O `.env` existente não tem a conexão. Preencha a variável usando `.env.example` como referência. Em produção, forneça a configuração explicitamente.         |
| Docker não encontrado ou parado | Instale/inicie Docker com Compose, ou configure um PostgreSQL instalado no computador.                                                                       |
| Autenticação recusada           | Confira usuário e senha em `DATABASE_URL`. Alterar `.env` não muda a senha de um volume PostgreSQL já criado.                                                |
| Banco inexistente               | Crie o banco indicado em `DATABASE_URL` ou use o banco local padrão do Compose.                                                                              |
| Porta ocupada                   | Encerre a outra instância ou altere `PORT` (API) / `FRONTEND_PORT` (web) no `.env`.                                                                          |
| Esquema ausente/incompatível    | Execute `npm run db:migrate` no banco correto. Um esquema antigo com colunas diferentes exige migração específica; nenhuma tabela é apagada automaticamente. |

O proxy `/api` do Vite acompanha `PORT` no `.env`. `FRONTEND_PORT` define a porta do frontend, sem mudança automática para outra porta ocupada. `FRONTEND_ORIGIN` controla CORS para chamadas diretas à API. Reinicie `npm run dev` após alterar essas variáveis. No preview do build, a porta é 4173.

Se a API ou o banco cair durante o uso, a interface mostra um erro e permite tentar novamente. O proxy e a API retornam `503` para indisponibilidade; requisições ao banco e à API têm tempo máximo de espera.

### Testes e build

```bash
npm test
npm run build
```

`npm test` executa a validação do backend e os testes das funções do frontend. Sem `TEST_DATABASE_URL`, a integração HTTP é explicitamente marcada como ignorada. Para testar HTTP e persistência, use um banco PostgreSQL de teste e defina a variável antes de executar:

```bash
# Linux/macOS
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/fala_torcedor npm test
```

```powershell
# PowerShell
$env:TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/fala_torcedor"
npm test
```

A integração cria e remove um esquema exclusivo `test_...`, sem apagar as tabelas do aplicativo. A conta do banco precisa de permissão para criar esquemas.

Para testar a interface em Chromium, em tamanhos de desktop e celular:

```bash
npx playwright install chromium
npm run test:e2e
```

Execute `npm run setup` antes de testar. O Playwright inicia `npm run dev` ou utiliza a aplicação já disponível na porta `FRONTEND_PORT` (5173 por padrão). Os testes cobrem criação, consulta, edição, transferência de torcedor, exclusão, duplicidade, busca, filtros, recuperação de erros e proteção de alterações não salvas. Cada teste remove somente os registros que ele próprio criou. As verificações de acessibilidade usam axe, complementadas por testes de teclado e de largura da tela. Para utilizar um Chromium já instalado, defina `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` com o caminho do executável.

O GitHub Actions executa os testes com PostgreSQL, o build e os testes de navegador. Em caso de falha na interface, salva screenshots e traces como artefato da execução.

O build gera `frontend/dist`. Para inspecioná-lo localmente, mantenha a API rodando com `npm start` e use, em outro terminal, `npm run preview -w frontend`. O preview também encaminha `/api` para a API local.

## Modelagem

| Tabela     | Campos                                              |
| ---------- | --------------------------------------------------- |
| `serie`    | `id`, `nome`                                        |
| `equipe`   | `id`, `nome`, `data_fundacao`, `serie_id`           |
| `torcedor` | `id`, `nome`, `cpf`, `data_nascimento`, `equipe_id` |

```mermaid
erDiagram
    SERIE ||--o{ EQUIPE : agrupa
    EQUIPE ||--o{ TORCEDOR : possui
    SERIE {
        int id PK
        varchar nome UK
    }
    EQUIPE {
        int id PK
        varchar nome UK
        date data_fundacao
        int serie_id FK
    }
    TORCEDOR {
        int id PK
        varchar nome
        varchar cpf UK
        date data_nascimento
        int equipe_id FK
    }
```

Os campos foram interpretados da foto do enunciado. Foram adicionados IDs para identificar registros e `equipe_id` para representar a relação. Cada torcedor possui uma equipe; uma equipe pode ter zero ou vários torcedores. Cada equipe pertence a uma série (`serie_id`), e as séries são cadastradas livremente, com nomes de 1 a 50 caracteres. Os nomes de equipe e de série são únicos sem distinguir maiúsculas de minúsculas. O CPF é guardado como texto de 11 dígitos para preservar zeros à esquerda.

## API

Prefixo: `/api`. Requisições e respostas usam JSON, exceto exclusão bem-sucedida (`204`, sem corpo).

| Método | Rota              | Operação                              |
| ------ | ----------------- | ------------------------------------- |
| GET    | `/health`         | Verificar conexão com o banco         |
| GET    | `/series`         | Listar séries e seus totais           |
| GET    | `/series/:id`     | Consultar uma série                   |
| POST   | `/series`         | Cadastrar série                       |
| PUT    | `/series/:id`     | Renomear série                        |
| DELETE | `/series/:id`     | Excluir série sem equipes             |
| GET    | `/equipes`        | Listar equipes e total de torcedores  |
| GET    | `/equipes/:id`    | Consultar uma equipe                  |
| POST   | `/equipes`        | Cadastrar equipe                      |
| PUT    | `/equipes/:id`    | Atualizar todos os campos da equipe   |
| DELETE | `/equipes/:id`    | Excluir equipe sem torcedores         |
| GET    | `/torcedores`     | Listar torcedores com nome da equipe  |
| GET    | `/torcedores/:id` | Consultar um torcedor                 |
| POST   | `/torcedores`     | Cadastrar torcedor                    |
| PUT    | `/torcedores/:id` | Atualizar todos os campos do torcedor |
| DELETE | `/torcedores/:id` | Excluir torcedor                      |

Para série, envie somente `nome`. Exemplo de corpo para equipe, em que `serie_id` é o ID retornado ao cadastrar a série:

```json
{ "nome": "Equipe Exemplo", "data_fundacao": "1950-05-10", "serie_id": 1 }
```

Para torcedor, envie `nome`, `cpf` (um CPF de teste válido), `data_nascimento` (`YYYY-MM-DD`) e `equipe_id` (o ID retornado ao cadastrar a equipe). Não use dados reais para demonstrações.

Status: `200` consulta/edição, `201` criação (retorna `{ "id": ... }`), `204` exclusão, `400` entrada inválida, `404` registro/rota inexistente, `409` duplicidade ou vínculo impeditivo, `413` requisição muito grande, `503` banco/esquema indisponível, `500` falha inesperada. Erros retornam `{ "erro": "mensagem" }`.

## Estrutura

```text
backend/
  src/app.js          Configuração do Express e montagem das rotas
  src/routes/         CRUD de séries, equipes e torcedores
  src/middleware/     Tradução dos erros para respostas HTTP
  src/db.js           Conexão com o PostgreSQL
  src/config.js       Leitura de .env e validação das configurações
  src/diagnostics.js  Mensagens para problemas de configuração e banco
  src/schema.js       Migração e verificação das tabelas usadas pelo CRUD
  src/migrate.js      Criação das tabelas
  src/server.js       Inicialização da API
  src/validation.js   Regras de validação
  test/               Testes unitários e de integração
frontend/
  src/App.jsx         Telas, formulários e estado da interface
  src/api.js          Comunicação HTTP e formatação
  src/style.css       Estilos responsivos
database/schema.sql   Tabelas, índices e restrições
scripts/setup.mjs     Preparação do ambiente e verificação das portas
compose.yaml          PostgreSQL para desenvolvimento
```

## Decisões e limites

SQL parametrizado (`$1`, `$2`...) mantém os valores separados dos comandos SQL. As chaves e restrições do PostgreSQL também protegem a integridade, mesmo se alguém chamar a API diretamente. O frontend nunca se conecta ao banco.

O Vite encaminha `/api` para Node durante o desenvolvimento. A busca e os filtros são locais, apropriados ao volume pequeno deste exercício. Uma aplicação com muitos registros precisaria de paginação e busca na API. A busca por nome ignora acentos; a busca por CPF aceita dígitos com ou sem pontuação. A interface usa fontes do sistema, sem depender de serviços externos.

Este é um exercício local de CRUD, sem login e sem autorização por usuário. O CORS não substitui autenticação. Antes de disponibilizar uma instância com dados reais, implemente autenticação, controle de acesso, HTTPS e configuração de produção. A senha do Compose serve apenas ao ambiente local. A aplicação não é hospedada automaticamente pelo GitHub: o repositório contém o código para executar.

Veja [o guia para entender o projeto](docs/ENTENDENDO_O_PROJETO.md) antes de apresentá-lo.

## Organização do código

As rotas ficam separadas por recurso em `backend/src/routes/`. O arquivo `app.js` monta a API e `middleware/handleError.js` concentra as respostas de erro. Para formatar os arquivos, execute `npm run format`; para apenas conferir o padrão, use `npm run format:check`.
