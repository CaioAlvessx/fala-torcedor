# Correções e verificações

## Executar a versão corrigida

Requisitos: Node.js 22.12 ou superior, npm e Docker com Compose instalado e em execução. Também é possível usar PostgreSQL instalado separadamente.

Na pasta do projeto:

```bash
npm ci
npm run setup
npm run dev
```

Abra http://localhost:5173. O comando de preparação cria `.env` a partir de `.env.example` quando necessário, inicia o PostgreSQL local pelo Compose e aplica o esquema. O comando de desenvolvimento repete a preparação de forma idempotente antes de abrir API e frontend.

Para um banco próprio, copie `.env.example` para `.env`, configure `DATABASE_URL` e crie/inicie esse banco antes de executar a preparação. Credenciais existentes no `.env` são preservadas e variáveis fornecidas pelo terminal têm prioridade. Em produção, a configuração deve ser fornecida explicitamente.

## Problemas tratados

| Problema                                                            | Correção                                                                                                                    |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Inicialização interrompida pela ausência de `.env`                  | Criação automática da configuração local em desenvolvimento, leitura pela localização do projeto e validação das variáveis. |
| Frontend aberto enquanto a API não consegue acessar o banco         | Preparação do banco e verificação das portas antes de iniciar os servidores em `npm run dev`.                               |
| Ausência das tabelas descoberta somente na primeira consulta        | Migração na preparação e verificação das colunas usadas pelo CRUD na inicialização e no health check.                       |
| Proxy sempre apontando para 3001                                    | Vite lê `PORT` do `.env` da raiz; `FRONTEND_PORT` também configura frontend e testes de navegador.                          |
| Conexões recusadas sem orientação de recuperação                    | Diagnósticos específicos para banco parado, autenticação, banco inexistente, esquema e porta ocupada.                       |
| API fora do ar resulta em erro genérico do proxy                    | Resposta JSON com status 503 e orientação para iniciar a aplicação.                                                         |
| Queda de conexão ociosa do pool pode encerrar a API                 | Tratamento do evento de erro do pool e recuperação em novas conexões.                                                       |
| Espera indefinida por conexão ou resposta                           | Limites de espera no pool, nas consultas SQL e nas requisições do frontend.                                                 |
| Requisições antigas podem sobrescrever uma atualização mais recente | Cancelamento das consultas anteriores e descarte de resultados cancelados.                                                  |
| Resposta JSON de listagem com formato incorreto pode quebrar a tela | Validação das listas e apresentação de erro com possibilidade de tentar novamente.                                          |
| Endereço malformado ou caractere nulo gerando erro interno          | Rejeição com HTTP 400; requisições acima do limite retornam 413.                                                            |
| Versão mínima de Node incompatível com Vite                         | Requisito ajustado para Node 22.12 ou superior.                                                                             |

## Verificação realizada

| Verificação                                                                 | Resultado                                                                              |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `npm test`, com `TEST_DATABASE_URL` e PostgreSQL 17 real                    | 22 verificações do backend e 6 do frontend passaram; nenhuma ignorada.                 |
| `npm run test:e2e`, em Chromium headless                                    | 10 testes passaram: 5 cenários em desktop e os mesmos 5 em celular.                    |
| `npm run build`                                                             | Build de produção concluído.                                                           |
| `npm run format:check` e `git diff --check`                                 | Sem problemas.                                                                         |
| Migração repetida com cadastros existentes                                  | Cadastros preservados.                                                                 |
| Inicialização com configuração inválida, senha incorreta ou esquema ausente | Falha com orientação específica.                                                       |
| Porta da API ocupada                                                        | Falha controlada; a preparação interrompe o desenvolvimento antes de abrir o frontend. |
| API em 3107 e frontend em 5277                                              | Proxy e health check funcionaram com as portas personalizadas.                         |
| PostgreSQL realmente interrompido durante o uso                             | HTTP 503; a API continuou em execução.                                                 |
| PostgreSQL reiniciado                                                       | Conexão e health check se recuperaram.                                                 |
| API interrompida com frontend em execução                                   | Proxy retornou HTTP 503 em JSON.                                                       |

Os testes de navegador incluem criação, consulta, edição, transferência e exclusão; CPF e nomes duplicados; busca e filtros; acessibilidade; proteção de alterações; recuperação de falhas e respostas inválidas.

Docker Compose não está instalado no executor usado na revisão, portanto o provisionamento do contêiner não foi executado aqui. Migrações, integração HTTP, navegador e interrupção/reinício do banco foram verificados usando PostgreSQL real. Para executar os testes de navegador no seu computador, instale o Chromium com `npx playwright install chromium`.

O arquivo `.env` local e as dependências instaladas são gerados na preparação e não são distribuídos neste pacote.
