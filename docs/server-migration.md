# 中継サーバーを新しいサーバーへ引っ越す手順

今の中継（AWS の EC2、シドニー）から、新しいサーバー（Ubuntu を想定）へ移す手順。
コピーして貼り付けるだけで進むようにしてある。所要時間は 30 分くらい。

- ゲームの接続先 `wss://shingo-open-world.duckdns.org` は**変えない**。DuckDNS の向き先（IP）を新サーバーに切り替えるだけなので、Web 版の作り直しは要らない。
- 新サーバーでは **Docker** で動かす。OS ごとに違うのは「Docker を入れる」所だけ（下の「Ubuntu 以外のとき」）。
- 引っ越すデータは、みんなのワールドの保存ファイル `shared-world.json` だけ（土地・家・お金など）。招待ルームは再起動で終わる一時的なもの。

## 0. 準備するもの

| もの | どこで |
| --- | --- |
| 新しいサーバー（Ubuntu 22.04 / 24.04、メモリ 1GB 以上）と、そのパブリック IP | 借りた会社の管理画面 |
| 新サーバーに入る黒い画面（SSH かブラウザのコンソール） | 借りた会社の管理画面 |
| 新サーバーの**ポート 80 と 443 を開ける**設定（ファイアウォール／セキュリティグループ／セキュリティリスト） | 借りた会社の管理画面 |
| 旧 EC2 に入る黒い画面 | AWS の EC2 →インスタンス→「接続」→「EC2 Instance Connect」 |
| DuckDNS にログインできること | https://www.duckdns.org |

8787 番ポートは開けなくてよい（外からは 443 だけで入る）。

## 1. 新サーバーで中継を用意する（まだ切り替えない）

新サーバーの黒い画面に、次の 1 行を貼って Enter。

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/mamamaki12/open-world/main/server/setup-docker.sh)"
```

- Docker が入っていなければ自動で入れる（数分）。パスワードを聞かれたら、そのサーバーのログインのパスワード。
- 最後に `health: ok` と `version: …` と `このサーバーの IP: …` が出れば OK。**この IP をメモする。**
- 置き場所は `/opt/open-world-relay`（中継・設定・`data/shared-world.json`）。

この時点ではまだ HTTPS は使えない（DuckDNS が旧サーバーを指しているため）。それで正常。

## 2. 旧サーバーを止めて、みんなのワールドを書き出す

ここから切り替えが終わるまで（10 分くらい）、みんなのワールドに入れなくなる。

旧 EC2 の黒い画面（EC2 Instance Connect）で、次の 2 行を 1 行ずつ貼って Enter。

```sh
sudo systemctl stop open-world-relay
sh -c "$(curl -fsSL https://raw.githubusercontent.com/mamamaki12/open-world/main/server/world-export.sh)"
```

1 行目で中継を止める（止めないと、書き出したあとに建てたものが消える）。2 行目で、
`-----BEGIN OPEN-WORLD …-----` から `-----END OPEN-WORLD-----` までの文字が出る。
**BEGIN の行から END の行までを全部選んでコピーする**（マウスでドラッグ。長いときは画面をスクロールしながら）。

## 3. 新サーバーに読み込む

新サーバーの黒い画面で、次の 1 行を貼って Enter。

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/mamamaki12/open-world/main/server/world-import.sh)"
```

「貼り付けてください」と出たら、2 でコピーした文字を貼る。END の行まで入ると自動で進み、
`入れました（… バイト、中身も一致）。health: ok` と出れば OK。

- `中身が一致しません` と出たら、コピーの途中が欠けている。2 の文字をもう一度全部コピーして、3 をやり直す。
- 新サーバーに前の保存ファイルがあったときは `shared-world.json.before-import` に残る。

## 4. DuckDNS を新サーバーに向ける

1. https://www.duckdns.org を開いてログインする。
2. `shingo-open-world` の行の **current ip** を、1 でメモした新サーバーの IP に書き換えて **update ip** を押す。
3. 1〜2 分待つ。新サーバーの Caddy が自動で HTTPS の証明書を取る。

## 5. 確認する

ブラウザで次の 2 つを開く。

- https://shingo-open-world.duckdns.org/health → `ok`
- https://shingo-open-world.duckdns.org/version → 文字（日付と説明）が出る

そのあと https://mamamaki12.github.io/open-world/ で「みんなのワールド」に入り、自分の土地や家が前のまま残っているか見る。

うまくいかないとき（新サーバーの黒い画面で）:

```sh
cd /opt/open-world-relay && sudo docker compose ps
sudo docker compose logs --tail 40 caddy   # 証明書が取れない → ポート 80/443 が開いているか、DuckDNS の IP が合っているか
sudo docker compose logs --tail 40 relay   # 「保存データを読めません」→ 3 をやり直す
sudo docker compose restart caddy          # DuckDNS を直したあとに証明書を取り直す
```

Ubuntu の中のファイアウォール（ufw）を使っているときは `sudo ufw allow 80,443/tcp` も行う。

## 6. 旧サーバーを片付ける

新サーバーで 1 週間くらい問題がなければ、旧 EC2 を「インスタンスを停止」→ 必要なら「終了」。
それまでは戻せるように残しておく（停止中は中継は止まったまま）。

## 戻すとき（新サーバーで問題が出たら）

1. DuckDNS の current ip を旧 EC2 の IP に戻す（EC2 の画面の「パブリック IPv4 アドレス」。停止・起動すると IP が変わるので、変わっていたらその IP）。
2. 切り替えたあとに新サーバーで建てたものも持っていくときは、新サーバーで 2 の書き出しの 1 行（`world-export.sh`）を実行してコピーし、旧 EC2 で 3 の読み込みの 1 行（`world-import.sh`）を実行して貼る（旧 EC2 では自動で `/var/lib/open-world/` に入れて再起動する）。
3. 持っていかないときは、旧 EC2 で `sudo systemctl start open-world-relay`。

## 移したあと、中継を新しくするとき

新サーバーで 1 の 1 行をもう一度実行するだけ（保存データと設定はそのまま、中継だけ main の最新になる）。
EC2 用の `server/update-relay.sh` は使わない。

ふだん使うもの:

```sh
cd /opt/open-world-relay
sudo docker compose restart relay                                  # 中継の再起動
sudo cp data/shared-world.json ~/shared-world-$(date +%F).json     # 手もとにバックアップ
```

## Ubuntu 以外のとき

| サーバーの OS | Docker の入れ方 | そのあと |
| --- | --- | --- |
| Ubuntu / Debian / Fedora / CentOS など Linux | 1 の 1 行が自動で入れる | 手順どおり |
| Amazon Linux | `sudo dnf install -y docker && sudo systemctl enable --now docker` と、Docker Compose のプラグイン | 手順どおり |
| Windows / Mac（自分の PC をサーバーにする） | Docker Desktop を入れる | 下の 3 ファイルを 1 つのフォルダーに置き、そこで `docker compose up -d`。ルーターで 80/443 をその PC に転送する必要があり、PC を常につけておくことになるので、おすすめしない |

Windows / Mac で置くファイル（main から）: `server/docker/compose.yml`、`server/docker/Caddyfile`、`server/dist/relay.mjs`、それと次の 2 行を書いた `.env`。

```
DOMAIN=shingo-open-world.duckdns.org
ALLOWED_ORIGINS=https://mamamaki12.github.io
```

## 中身（担当する人向け）

- `server/docker/compose.yml`: `relay`（node:22-alpine で `relay.mjs` を動かす。`WORLD_FILE=/data/shared-world.json`、8787 は 127.0.0.1 だけ）と `caddy`（`{$DOMAIN}` を `relay:8787` へ。証明書は `caddy_data` ボリューム）。
- `server/setup-docker.sh`: Docker を入れる（get.docker.com）→ 上の 3 ファイルを `/opt/open-world-relay` に取得（`.env` は初回だけ作る、`relay.mjs.bak` を残す）→ 起動 → `/health` と `/version` を表示。`RAW`・`DOMAIN` を環境変数で変えられる。
- `server/world-export.sh` / `server/world-import.sh`: 保存ファイルを gzip + base64 の文字にして貼り付けで運ぶ。BEGIN の行の sha256 で中身を確かめる。`/opt/open-world-relay/compose.yml` が無く `/var/lib/open-world` がある所（旧 EC2）では systemd 側に入れる。
- 2026-12-03 に Docker（`DOMAIN=localhost`）で、設定→`/health`・`/version`→書き出しと読み込み（改行コード CRLF でも可）→ `node scripts/check-public-relay.mjs`（`WORLD_RELAY=wss://localhost`）が通ることを確かめた。
