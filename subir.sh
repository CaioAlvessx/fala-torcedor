#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

echo "Subindo os contêineres..."
docker compose up -d --wait

echo "Instalando as dependências..."
npm ci

echo "Preparando o banco..."
npm run setup

echo "Iniciando a aplicação..."
exec npm run dev
