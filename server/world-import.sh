#!/bin/sh
# world-export.sh で出した文字を貼ると、新サーバーのみんなのワールドに入れて中継を再起動する。
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/mamamaki12/open-world/main/server/world-import.sh)"
# 貼り付けたあと、END の行まで入っていれば自動で進む。
set -e
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
DIR=${DIR:-/opt/open-world-relay}
# 旧方式（EC2 の systemd）のサーバーに戻すときは、そちらに入れる
OLD=; [ ! -f "$DIR/compose.yml" ] && [ -d /var/lib/open-world ] && OLD=1
TMP=$(mktemp -d)
echo "BEGIN から END までを貼り付けてください（END の行で自動的に進みます）"
SUM=; : >"$TMP/b64"
while IFS= read -r line; do
  line=$(printf '%s' "$line" | tr -d '\r ')
  case "$line" in
    -----BEGINOPEN-WORLD*) SUM=$(printf '%s' "$line" | sed 's/-----BEGINOPEN-WORLD//; s/-----$//') ;;
    -----ENDOPEN-WORLD-----) break ;;
    *) [ -n "$SUM" ] && printf '%s\n' "$line" >>"$TMP/b64" ;;
  esac
done
[ -n "$SUM" ] || { echo "BEGIN の行が見つかりませんでした"; exit 1; }
base64 -d "$TMP/b64" | gunzip >"$TMP/world.json"
GOT=$(sha256sum "$TMP/world.json" | cut -c1-64)
[ "$GOT" = "$SUM" ] || { echo "中身が一致しません。コピーし直して、もう一度やってください"; exit 1; }
if [ -n "$OLD" ]; then DEST=/var/lib/open-world/shared-world.json; else DEST=$DIR/data/shared-world.json; $SUDO mkdir -p "$DIR/data"; fi
[ -f "$DEST" ] && $SUDO cp "$DEST" "$DEST.before-import"
$SUDO cp "$TMP/world.json" "$DEST"
[ -n "$OLD" ] && $SUDO chown ec2-user "$DEST" 2>/dev/null || true
rm -rf "$TMP"
if [ -n "$OLD" ]; then $SUDO systemctl restart open-world-relay; else cd "$DIR" && $SUDO docker compose restart relay; fi
sleep 2
echo "入れました（$(wc -c <"$DEST") バイト、中身も一致）。health: $(curl -fsS http://127.0.0.1:8787/health || echo 失敗)"
echo "元に戻すとき: sudo cp $DEST.before-import $DEST して中継を再起動"
