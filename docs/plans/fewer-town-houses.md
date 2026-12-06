# 町の家を3分の1に減らす

## 現在の状態

- 状態: 検証待ち
- PR: 未作成
- 残作業: TOWN_HOUSE_PLOTS を減らす → テスト → PR → マージ後に EC2 の relay 更新
- 確認根拠: vitest 750件通過、scripts/check-town-house-edit.mjs と check-building-detail.mjs をローカルで通過（check-build-anywhere・check-vehicle-walls はローカルのブラウザ設定で動かず CI で確認）。テストが前提にしていた区画 2 は 3 に直した
- 最終更新: 2026-12-06

- ブランチ: claude/project-thread-dwnw6y
- 依頼: しんご（2026-12-06）「デフォルトで建てられている家が多すぎるから、今の三分の一に減らして」

## 方針

- src/economy/town.ts の TOWN_HOUSE_PLOTS（いま19軒）を、地区ごとに残して7軒にする。デザインの定義（TOWN_HOUSE_DESIGNS）は消さない。
- 外した区画は空き区画（売地・みんなの土地）になる。
- すでに編集された町の家（Lot id 'town-<plot>'、保存データ・共有ワールドに家ごと入っている）はそのまま残る（土地として描かれる）。
- relay は plotLot（区画→町の家/みんなの土地）を同梱しているので、server/dist/relay.mjs を作り直し、RELAY_VERSION を上げる。マージ後に EC2 更新が必要。
