#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

# Reaproveita a imagem, o projeto e o volume do contêiner já existente.
fala_container='fala-torcedor-db-1'
fala_project=$(docker inspect --type container --format '{{index .Config.Labels "com.docker.compose.project"}}' "$fala_container")
export FALA_TORCEDOR_IMAGE
FALA_TORCEDOR_IMAGE=$(docker inspect --type container --format '{{.Config.Image}}' "$fala_container")
export FALA_TORCEDOR_VOLUME
FALA_TORCEDOR_VOLUME=$(docker inspect --type container --format '{{range .Mounts}}{{if and (eq .Type "volume") (eq .Destination "/var/lib/postgresql/data")}}{{.Name}}{{end}}{{end}}' "$fala_container")

if [[ -z "$fala_project" || "$fala_project" == '<no value>' || -z "$FALA_TORCEDOR_VOLUME" ]]; then
  echo 'Não consegui identificar o projeto e o volume atuais. Inicialização interrompida.' >&2
  exit 1
fi

# Arquivo separado para usar uma publicação de porta explícita.
cat > compose.start.yaml <<'YAML'
services:
  db:
    image: "${FALA_TORCEDOR_IMAGE}"
    environment:
      POSTGRES_DB: fala_torcedor
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - '127.0.0.1:55432:5432'
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres -d fala_torcedor']
      interval: 3s
      timeout: 3s
      retries: 20
volumes:
  postgres_data:
    external: true
    name: "${FALA_TORCEDOR_VOLUME}"
YAML

fala_compose=(docker compose -p "$fala_project" -f compose.start.yaml)
echo 'Iniciando o banco do projeto em 127.0.0.1:55432...'
"${fala_compose[@]}" up -d --wait --force-recreate db
"${fala_compose[@]}" port db 5432

export DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:55432/fala_torcedor'

if [[ ! -d node_modules ]]; then
  npm ci
fi

# npm run dev já executa a preparação do banco pelo predev.
echo 'Preparando o banco e iniciando a aplicação...'
exec npm run dev