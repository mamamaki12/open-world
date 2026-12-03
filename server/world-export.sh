#!/bin/sh
# みんなのワールドの保存ファイルを「貼り付けられる文字」にして画面に出す。
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/mamamaki12/open-world/main/server/world-export.sh)"
# 旧 EC2 でも Docker 版でも動く。出てきた BEGIN〜END を全部コピーして、新サーバーの world-import.sh に貼る。
set -e
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
FILE=${1:-}
if [ -z "$FILE" ]; then
  for f in /var/lib/open-world/shared-world.json /opt/open-world-relay/data/shared-world.json; do
    $SUDO test -f "$f" && FILE=$f && break
  done
fi
[ -n "$FILE" ] && $SUDO test -f "$FILE" || { echo "保存ファイルが見つかりません（場所を指定: sh world-export.sh /path/shared-world.json）"; exit 1; }
SUM=$($SUDO sha256sum "$FILE" | cut -c1-64)
echo "== $FILE（$($SUDO wc -c <"$FILE") バイト）"
echo "-----BEGIN OPEN-WORLD $SUM-----"
$SUDO gzip -9c "$FILE" | base64 | fold -w 76
echo "-----END OPEN-WORLD-----"
