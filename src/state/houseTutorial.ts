// 家づくりチュートリアル：床→壁→ドア→窓→屋根→家具を、ガイドを見ながら建てる。
// 開始時の部品数を覚え、増えた分で各手順の完了を判定する。保存するのは「もう見た」だけ
import { create } from 'zustand';
import { useGame } from './store';
import type { Tool } from './store';
import type { House } from '../building/types';

const KEY = 'open-world:house-tutorial:v1';
const GUIDE_KEY = 'open-world:guide:v1';

export interface Counts {
  floors: number;
  walls: number;
  doors: number;
  windows: number;
  roofs: number;
  furniture: number;
}

export function countParts(h: House): Counts {
  return {
    floors: h.floors.length,
    walls: h.walls.length,
    doors: h.openings.filter((o) => o.kind === 'door').length,
    windows: h.openings.filter((o) => o.kind === 'window').length,
    roofs: h.roofs.length,
    furniture: h.furniture.length,
  };
}

export interface TutorialStep {
  id: string;
  tool: Tool;
  label: string;
  touch: string;
  pc: string;
  done: (d: Counts) => boolean;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'floor',
    tool: 'floor',
    label: '床を張る',
    touch: '「建てる」→「床」。地面を指でなぞって床を張ろう',
    pc: '「床」（2キー）を選び、地面をドラッグして床を張ろう',
    done: (d) => d.floors >= 1,
  },
  {
    id: 'wall',
    tool: 'wall',
    label: '壁で囲む',
    touch: '「壁」を選び、床のまわりをなぞって壁を4枚立てよう',
    pc: '「壁」（3キー）で、床のまわりに壁を4枚立てよう',
    done: (d) => d.walls >= 4,
  },
  {
    id: 'door',
    tool: 'door',
    label: 'ドアを付ける',
    touch: '「ドア」を選び、壁をタップして玄関を付けよう',
    pc: '「ドア」で、壁をクリックして玄関を付けよう',
    done: (d) => d.doors >= 1,
  },
  {
    id: 'window',
    tool: 'window',
    label: '窓を付ける',
    touch: '「窓」を選び、壁をタップして窓を付けよう',
    pc: '「窓」で、壁をクリックして窓を付けよう',
    done: (d) => d.windows >= 1,
  },
  {
    id: 'roof',
    tool: 'roof',
    label: '屋根をのせる',
    touch: '「屋根」を選び、壁の上をなぞって屋根をのせよう',
    pc: '「屋根」で、壁の上をドラッグして屋根をのせよう',
    done: (d) => d.roofs >= 1,
  },
  {
    id: 'furniture',
    tool: 'furniture',
    label: '家具を置く',
    touch: '「家具」を選び、部屋の中をタップして家具を置こう',
    pc: '「家具」で、部屋の中をクリックして家具を置こう',
    done: (d) => d.furniture >= 1,
  },
];

interface TutorialState {
  status: 'off' | 'active' | 'done' | 'skipped';
  /** 開始時の部品数 */
  base: Counts | null;
  start: () => void;
  skip: () => void;
  finish: () => void;
}

function loadSeen(): boolean {
  try {
    if (localStorage.getItem(KEY)) return true;
    // 前から遊んでいる人（旧ガイドの保存がある）には自動では出さない
    return !!localStorage.getItem(GUIDE_KEY);
  } catch {
    return true;
  }
}
let seen = loadSeen();
export const tutorialSeen = () => seen;
function markSeen() {
  seen = true;
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* 保存できなくても遊べる */
  }
}

export const useHouseTutorial = create<TutorialState>((set) => ({
  status: 'off',
  base: null,
  start: () => {
    markSeen();
    set({ status: 'active', base: countParts(useGame.getState().house) });
  },
  skip: () => {
    markSeen();
    set({ status: 'skipped', base: null });
  },
  finish: () => {
    markSeen();
    set({ status: 'done', base: null });
  },
}));

/** いまの手順の番号（全部終わったら steps.length） */
export function currentStep(house: House, base: Counts | null): number {
  if (!base) return 0;
  const c = countParts(house);
  const d: Counts = {
    floors: c.floors - base.floors,
    walls: c.walls - base.walls,
    doors: c.doors - base.doors,
    windows: c.windows - base.windows,
    roofs: c.roofs - base.roofs,
    furniture: c.furniture - base.furniture,
  };
  const i = TUTORIAL_STEPS.findIndex((s) => !s.done(d));
  return i < 0 ? TUTORIAL_STEPS.length : i;
}
