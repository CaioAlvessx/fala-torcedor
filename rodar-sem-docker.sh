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

  echo "==> 5/5 Conferindo as portas 3001 (API) e 5173 (tela)..."
  [ -f .env ] || cp .env.example .env
  # Primeiro desliga copias antigas deste projeto (em qualquer pasta)...
  for p in $(printf "%s\n" 3001 5173 $(env_valor PORT) $(env_valor FRONTEND_PORT) | sort -u); do desligar_copia_antiga "$p"; done
  # ...depois escolhe portas livres.
  API_PORT=$(porta_livre 3001); definir_env PORT "$API_PORT"
  WEB_PORT=$(porta_livre 5173); definir_env FRONTEND_PORT "$WEB_PORT"
  definir_env FRONTEND_ORIGIN "http://localhost:$WEB_PORT"
  echo "    API na porta $API_PORT, tela na porta $WEB_PORT"

  echo "==> Ligando o projeto. Abra no navegador: http://localhost:$WEB_PORT"
  echo "    (para desligar: Ctrl+C nesta janela)"
  verificar_depois "$WEB_PORT" &
  npm run dev < /dev/null
}

env_valor() { grep -E "^$1=[0-9]+$" .env 2>/dev/null | cut -d= -f2; }

# Grava CHAVE=valor no .env (substitui se ja existir).
definir_env() {
  if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >> .env; fi
}

# Numeros dos "sockets" ouvindo na porta (IPv4 e IPv6), lidos direto do Linux.
sockets_da_porta() {
  local h; h=$(printf '%04X' "$1")
  cat /proc/net/tcp /proc/net/tcp6 2>/dev/null | awk -v h=":$h" '$4 == "0A" && substr($2, length($2)-4) == h {print $10}'
}

porta_ocupada() { [ -n "$(sockets_da_porta "$1")" ]; }

# Processos (PIDs) que estao ouvindo na porta.
pids_da_porta() {
  local inode fd
  for inode in $(sockets_da_porta "$1"); do
    for fd in /proc/[0-9]*/fd/*; do
      [ "$(readlink "$fd" 2>/dev/null)" = "socket:[$inode]" ] && echo "$fd" | cut -d/ -f3
    done
  done | sort -u
}

# Se a porta estiver com uma copia ANTIGA deste projeto, desliga essa copia.
desligar_copia_antiga() {
  local pid info
  for pid in $(pids_da_porta "$1"); do
    info="$(tr '\0' ' ' < /proc/$pid/cmdline 2>/dev/null) $(readlink /proc/$pid/cwd 2>/dev/null)"
    if echo "$info" | grep -qiE 'fala-torcedor|vite|src/server\.js'; then
      echo "    Desligando uma copia antiga do projeto na porta $1 (processo $pid)..."
      kill "$pid" 2>/dev/null
    else
      echo "    Porta $1 em uso por outro programa: $info"
    fi
  done
  for i in 1 2 3 4 5; do porta_ocupada "$1" || break; sleep 1; done
}

# Primeira porta livre a partir da indicada.
porta_livre() {
  local p=$1
  while porta_ocupada "$p"; do p=$((p + 1)); done
  echo "$p"
}

# Depois de ligar, testa a tela + API de verdade e mostra um resumo claro.
verificar_depois() {
  local url="http://127.0.0.1:$1/api/equipes" resp i
  for i in $(seq 1 30); do
    sleep 2
    resp=$(curl -s -m 3 -w ' [HTTP %{http_code}]' "$url" 2>&1)
    case "$resp" in *"[HTTP 200]"*) break ;; esac
  done
  echo
  if echo "$resp" | grep -q '\[HTTP 200\]'; then
    echo "############################################################"
    echo "#  TUDO CERTO! Abra http://localhost:$1 no navegador.     "
    echo "############################################################"
    xdg-open "http://localhost:$1" >/dev/null 2>&1 || true
  else
    echo "################ ALGO DEU ERRADO - tire um print daqui ################"
    echo "Resposta de $url:"
    echo "$resp" | head -c 400; echo
    echo "Portas 3001-3005 / 5173-5177 em uso:"
    for p in 3001 3002 3003 3004 3005 5173 5174 5175 5176 5177; do
      porta_ocupada "$p" && echo "  $p -> $(for x in $(pids_da_porta "$p"); do tr '\0' ' ' < /proc/$x/cmdline; done)"
    done
    echo "Conteudo do .env:"; cat .env
    echo "#######################################################################"
  fi
}

principal "$@"
