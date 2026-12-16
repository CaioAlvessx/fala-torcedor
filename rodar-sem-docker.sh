#!/usr/bin/env bash
# Fala Torcedor SEM Docker - Ubuntu 24.04
# Uso (um comando só):
#   curl -fsSL https://raw.githubusercontent.com/CaioAlvessx/fala-torcedor/main/rodar-sem-docker.sh | bash
# Pode rodar quantas vezes quiser: o que já estiver instalado é pulado.
set -e

principal() {
  PASTA="$HOME/fala-torcedor"

  echo "==> 1/5 Instalando o PostgreSQL e o git (vai pedir sua senha do Ubuntu)..."
  # Confere o SERVIDOR do PostgreSQL (o programa postgres), nao so o cliente psql.
  if ! ls /usr/lib/postgresql/*/bin/postgres >/dev/null 2>&1 || ! command -v git >/dev/null || ! command -v curl >/dev/null; then
    sudo apt-get update
    sudo apt-get install -y postgresql git curl
  fi
  sudo systemctl enable --now postgresql 2>/dev/null || sudo service postgresql start

  echo "==> 2/5 Preparando o banco (usuario postgres / senha postgres)..."
  sudo -u postgres psql -q -c "ALTER USER postgres PASSWORD 'postgres';"
  sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='fala_torcedor'" | grep -q 1 \
    || sudo -u postgres psql -q -c "CREATE DATABASE fala_torcedor;"

  echo "==> 3/5 Conferindo o Node.js (precisa 22.12 ou mais novo)..."
  precisa_node=1
  if command -v node >/dev/null; then
    v=$(node -v | tr -d v)
    if [ "$(printf '%s\n' 22.12.0 "$v" | sort -V | head -1)" = 22.12.0 ]; then precisa_node=0; fi
  fi
  if [ $precisa_node = 1 ]; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs
  fi
  node -v

  echo "==> 4/5 Baixando o projeto em $PASTA ..."
  if [ ! -f "$PASTA/package.json" ]; then
    git clone https://github.com/CaioAlvessx/fala-torcedor "$PASTA"
  fi
  cd "$PASTA"
  [ -d node_modules ] || npm ci

  echo "==> 5/5 Ligando o projeto. Abra no navegador: http://localhost:5173"
  echo "    (para desligar: Ctrl+C nesta janela)"
  ( sleep 6; xdg-open http://localhost:5173 >/dev/null 2>&1 || true ) &
  npm run dev < /dev/null
}

principal "$@"
