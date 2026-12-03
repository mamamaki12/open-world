#!/bin/sh
# 中継サーバーを Docker で用意・更新する（Ubuntu など Linux 用）。
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/mamamaki12/open-world/main/server/setup-docker.sh)"
# 1 回目：Docker を入れて起動。2 回目以降：中継を main の最新にする（保存データと .env はそのまま）。
set -e
DIR=/opt/open-world-relay
RAW=${RAW:-https://raw.githubusercontent.com/mamamaki12/open-world/main}
DOMAIN=${DOMAIN:-shingo-open-world.duckdns.org}
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo

if ! command -v docker >/dev/null 2>&1; then
  echo "== Docker を入れます（数分かかります）"
  curl -fsSL https://get.docker.com | $SUDO sh
fi
$SUDO docker compose version >/dev/null 2>&1 || { echo "docker compose が使えません。Docker を入れ直してください"; exit 1; }

echo "== 設定と中継を取ってきます"
$SUDO mkdir -p "$DIR/data"
cd "$DIR"
for f in docker/compose.yml docker/Caddyfile dist/relay.mjs; do
  $SUDO curl -fsSLo "$(basename "$f").new" "$RAW/server/$f"
done
[ -f relay.mjs ] && $SUDO cp relay.mjs relay.mjs.bak
for f in compose.yml Caddyfile relay.mjs; do $SUDO mv "$f.new" "$f"; done
if [ ! -f .env ]; then
  printf 'DOMAIN=%s\nALLOWED_ORIGINS=https://mamamaki12.github.io\n' "$DOMAIN" | $SUDO tee .env >/dev/null
fi

echo "== 起動します"
$SUDO docker compose up -d --force-recreate relay
$SUDO docker compose up -d caddy
i=0; until curl -fsS http://127.0.0.1:8787/health >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 30 ] && break; sleep 1; done
echo "health: $(curl -fsS http://127.0.0.1:8787/health || echo 失敗)"
echo "version: $(curl -fsS http://127.0.0.1:8787/version || echo 失敗)"
echo "このサーバーの IP: $(curl -fsS https://api.ipify.org 2>/dev/null || echo 不明)"
echo "できました（中継を戻すとき: cd $DIR && sudo cp relay.mjs.bak relay.mjs && sudo docker compose restart relay）"
