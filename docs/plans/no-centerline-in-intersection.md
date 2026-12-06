# 交差点の中に中央線を引かない

- 状態: 完了（PR 待ち）
- ブランチ: claude/project-thread-6pjjzh
- 目的: 町の道路の中央線が交差点の中まで続いて交差している（しんご 2026-12-06）。交差点と横断歩道の手前で線を止める。
- やり方: `src/world/Streetscape.tsx` に中央線の区間を作る `centerLines()` を足し、交差する道路の幅＋横断歩道ぶん（3.5m）を除く。`src/world/Town.tsx` の1本の線をその区間で描く。地図（MapPanel）は前から切ってある。
- 残作業: なし
- 確認根拠: `npx vitest run src/world/streetscape.test.ts`（4件成功）、`tsc --noEmit` 成功、交差点の画面を撮って中央線が交差点・横断歩道の手前で切れているのを確認
