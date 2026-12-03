# 中継サーバーを別のサーバー（Ubuntu など）へ引っ越す

## 現在の状態

- 状態: 公開待ち
- PR: 未作成
- 公開: 未公開
- 残作業: PR のマージ（スクリプトは main から取得するため、マージ後に使える）。
- 将来の拡張・追加確認: 実際の移行は しんご さんが新サーバーで行う。
- 確認根拠: クラウドの Docker（DOMAIN=localhost）で setup-docker.sh（初回・2 回目）、/health・/version、world-export→world-import（CRLF 込み、sha256 一致）、壊れた保存ファイルで中継が上書きせず止まること、check-public-relay.mjs（wss://localhost 経由）を確認。
- 最終更新: 2026-12-03

- ブランチ: claude/project-thread-q6r6qq
- 依頼: 今の EC2（2026 年末で期限）から Ubuntu のサーバーへ中継を移す手順を、どの OS でも分かりやすく（しんご 2026-12-03）。

## 方針

- Docker で動かす（OS ごとの差は「Docker を入れる」だけにする）。`server/docker/compose.yml` で relay（node:22-alpine に `server/dist/relay.mjs` を載せる）と caddy（HTTPS/WSS）を起動。保存ファイルは `/opt/open-world-relay/data/shared-world.json`。
- `server/setup-docker.sh`：Docker が無ければ入れ、設定を main から取ってきて起動。2 回目以降は中継の更新として使える（データと .env は残す）。
- `server/world-export.sh` / `server/world-import.sh`：みんなのワールドの保存ファイルを、文字のコピー＆貼り付けで旧サーバーから新サーバーへ移す（sha256 で一致を確認）。
- 接続先 `wss://shingo-open-world.duckdns.org` は変えない（DuckDNS の IP を新サーバーに向けるだけ）。Web 版の変更は不要。
- 手順書 `docs/server-migration.md`（初心者向け、コピペで進める、戻し方つき）。`server/README.md` からリンク。

## 経過記録

- 2026-12-03: 計画を作成。
- 2026-12-03: server/docker/compose.yml・Caddyfile、server/setup-docker.sh・world-export.sh・world-import.sh、docs/server-migration.md を追加。server/README.md からリンク。上の確認根拠のとおり動作確認。
