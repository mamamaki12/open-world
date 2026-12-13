// 画質（高・中・低）。端末ごとに localStorage に保存する。低は描画の負荷を下げる
import { create } from 'zustand';

export type GraphicsQuality = 'high' | 'medium' | 'low';
export const GRAPHICS_LABEL: Record<GraphicsQuality, string> = {
  high: '高',
  medium: '中',
  low: '低',
};
const KEY = 'open-world:graphics';

export interface GraphicsSettings {
  /** 描画の解像度（画面の画素に対する倍率） */
  dpr: number | [number, number];
  /** 太陽の影の解像度。0 なら影を描かない */
  shadowSize: number;
  /** 映り込みの解像度 */
  envResolution: number;
  /** 細かい建物を描く距離（'pc' が遠く、'low' がいちばん近い） */
  lod: 'pc' | 'mobile' | 'low';
  /** 家具の照明を同時に灯す数 */
  lights: number;
  /** 雨・雪の粒の割合 */
  precipitation: number;
  /** 1秒あたりのフレーム数の上限（0 は上限なし） */
  maxFps: number;
}

export const GRAPHICS: Record<GraphicsQuality, GraphicsSettings> = {
  high: {
    dpr: [1, 2],
    shadowSize: 2048,
    envResolution: 256,
    lod: 'pc',
    lights: 8,
    precipitation: 1,
    maxFps: 0,
  },
  medium: {
    dpr: [1, 1.5],
    shadowSize: 1024,
    envResolution: 128,
    lod: 'mobile',
    lights: 8,
    precipitation: 0.5,
    maxFps: 0,
  },
  low: {
    dpr: 0.75,
    shadowSize: 0,
    envResolution: 64,
    lod: 'low',
    lights: 8,
    precipitation: 0.25,
    maxFps: 30,
  },
};

import { isTouchDevice } from '../ui/useTouchDevice';

/** 自動テスト（Playwright など）では今までどおり（PC＝高・スマホ＝中、自動で下げない）。?gfxAuto=1 で自動を試せる */
function legacyDefaults(): boolean {
  if (typeof navigator === 'undefined' || !navigator.webdriver) return false;
  try {
    return new URLSearchParams(location.search).get('gfxAuto') !== '1';
  } catch {
    return true;
  }
}

/** 自動のときの最初の画質：PC もスマホも中（PC の高は重いため） */
export function defaultQuality(): GraphicsQuality {
  if (legacyDefaults()) return isTouchDevice() ? 'medium' : 'high';
  return 'medium';
}

/** 保存した画質。'auto' か無ければ自動（null） */
function loadSaved(): GraphicsQuality | null {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'high' || v === 'medium' || v === 'low') return v;
  } catch {
    /* 保存できない環境でも遊べる */
  }
  return null;
}

const saved = loadSaved();

interface GraphicsState {
  quality: GraphicsQuality;
  /** 自分で選んでいない：fps が遅ければ自動で下げる */
  auto: boolean;
  setQuality: (q: GraphicsQuality) => void;
  setAuto: () => void;
  /** 自動のときだけ1段下げる（遅いとき） */
  stepDown: () => void;
}

export const useGraphics = create<GraphicsState>((set, get) => ({
  quality: saved ?? defaultQuality(),
  auto: saved === null && !legacyDefaults(),
  setQuality: (quality) => {
    try {
      localStorage.setItem(KEY, quality);
    } catch {
      /* 保存できなくても今回は変える */
    }
    set({ quality, auto: false });
  },
  setAuto: () => {
    try {
      localStorage.setItem(KEY, 'auto');
    } catch {
      /* 同上 */
    }
    set({ quality: defaultQuality(), auto: true });
  },
  stepDown: () => {
    const { auto, quality } = get();
    if (!auto || quality === 'low') return;
    set({ quality: quality === 'high' ? 'medium' : 'low' });
  },
}));

/** 自動で下げる目安：これより遅い（fps）と1段下げる */
export const AUTO_MIN_FPS = 35;

/** 自動で下げる fps の目安。?gfxMinFps=1000 のように指定すると確認用に必ず下がる */
export function autoMinFps(): number {
  try {
    const v = Number(new URLSearchParams(location.search).get('gfxMinFps'));
    if (v > 0) return v;
  } catch {
    /* 既定値を使う */
  }
  return AUTO_MIN_FPS;
}

export function useGraphicsSettings(): GraphicsSettings {
  return GRAPHICS[useGraphics((s) => s.quality)];
}
