# 複数のライトを同時に反映する

状態: 作業中
ブランチ: `feat/multi-light-budget`
残作業: テスト・CI・マージ

## 目的
家のライトで、近い1つしか明るくならない問題を直す（しんご 2026-12-08）。

## やり方
- ライトの同時数は固定プール（src/world/FurnitureLighting.tsx）なので、シェーダーの再コンパイルは起きない。数だけ `useGraphicsSettings()` の `lights` に合わせる: 高8 / 中5 / 低2（以前 6/3/1。自動で低に落ちると1つだけになっていた）。
- src/world/furnitureLights.ts: 明かりの届く距離（distance+4m）より遠いライトは枠を使わない。

## 経過記録
- 2026-12-08 上の2点を実装。
