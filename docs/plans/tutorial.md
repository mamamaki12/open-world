# 家づくりのチュートリアル

## 現在の状態

- 状態: 公開待ち（PR 作成済み）
- ブランチ: claude/project-thread-t1w0md
- PR: 未作成
- 残作業: CI 緑の確認とマージ、公開後に初回起動と設定ボタンの確認。
- 確認根拠: tsc・vitest（houseTutorial）・scripts/check-house-tutorial.mjs（スマホ縦横・PC：自動開始・強調・手順の進行・重なり0・飛ばす）がローカルで通過
- 最終更新: 2026-12-06

## 目標

ひとりで初めて遊ぶとき、または 操作設定（☰ メニュー →「設定」）の「家づくりチュートリアル」ボタンから、小さなサンプルの家（床 → 壁 → ドア → 窓 → 屋根 → 家具）をガイドされながら建てる。スキップでき、1回見たら保存して二度と自動では出さない。PC・スマホ両対応。

## 方針

- 既存のガイド（`GuideCard` / `src/state/guide.ts`、PR #145）の場所に出す。チュートリアル中は GuideCard が家づくりの手順を出す（重なり対策は既存の置き場を使う）。
- 状態は `src/state/houseTutorial.ts`（zustand、localStorage `open-world:house-tutorial:v1` に `seen` だけ保存）。開始時の家の部品数を覚え、増えた分で各手順の完了を判定する（床1・壁4・ドア・窓・屋根・家具）。
- 押すところの強調は `[data-tut-hl]`（点滅する枠）。スマホは「建てる」→メニュー内の道具カード、PC はホットバー。MutationObserver で付け外し。
- 自動開始はひとりで遊ぶ・初回のみ。すでに遊んでいる人（旧ガイドの保存あり）は自動では出さない。
- 共有ワールドでは出さない。
- 新機能なので package.json（と lock 先頭2か所）の MINOR を上げる。

## 経過記録

- 2026-12-06: plan 作成。
- 2026-12-06: 実装（houseTutorial.ts・GuideCard の家づくりカード・TutorialDriver・操作設定のボタン・CI 追加・1.12.0）。
