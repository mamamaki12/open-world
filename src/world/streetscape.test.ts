import { describe, expect, it } from 'vitest';
import { signalState, streetLayout } from './Streetscape';
import { TOWN_ROADS } from '../economy/town';

describe('町並み', () => {
  const L = streetLayout();
  it('歩道・街灯・信号が道路の中にある', () => {
    expect(L.walks.length).toBeGreaterThan(20);
    expect(L.lamps.length).toBeGreaterThan(20);
    expect(L.signals.length % 4).toBe(0);
    const inRoad = (x: number, z: number) =>
      TOWN_ROADS.some(
        (r) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && z >= r.z0 - 1e-6 && z <= r.z1 + 1e-6,
      );
    expect(L.lamps.every((l) => inRoad(l.x, l.z))).toBe(true);
    expect(L.signals.every((s) => inRoad(s.x, s.z))).toBe(true);
  });
  it('すべての交差点に横断歩道があり、道路からはみ出さない', () => {
    const inRect = (x: number, z: number) =>
      TOWN_ROADS.some(
        (r) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && z >= r.z0 - 1e-6 && z <= r.z1 + 1e-6,
      );
    expect(L.stripes.every((s) => inRect(s.x0, s.z0) && inRect(s.x1, s.z1))).toBe(true);
    const h = TOWN_ROADS.filter((r) => r.x1 - r.x0 > r.z1 - r.z0),
      v = TOWN_ROADS.filter((r) => r.x1 - r.x0 <= r.z1 - r.z0);
    for (const a of h)
      for (const b of v) {
        const near = L.stripes.some(
          (s) => s.x0 > b.x0 - 4 && s.x1 < b.x1 + 4 && s.z0 > a.z0 - 4 && s.z1 < a.z1 + 4,
        );
        expect(near).toBe(true);
      }
  });
  it('縦と横の信号が同時に青にならない', () => {
    for (let t = 0; t < 60; t += 0.25)
      expect(signalState(t, 0) === 0 && signalState(t, 1) === 0).toBe(false);
  });
});

describe('中央線', () => {
  it('交差点と横断歩道の上には引かない', async () => {
    const { centerLines } = await import('./Streetscape');
    const lines = centerLines();
    expect(lines.length).toBeGreaterThan(TOWN_ROADS.length);
    const h = TOWN_ROADS.filter((r) => r.x1 - r.x0 > r.z1 - r.z0),
      v = TOWN_ROADS.filter((r) => r.x1 - r.x0 <= r.z1 - r.z0);
    for (const a of h)
      for (const b of v) {
        if (!(a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1)) continue;
        const box = { x0: b.x0 - 3.2, x1: b.x1 + 3.2, z0: a.z0 - 3.2, z1: a.z1 + 3.2 };
        expect(
          lines.some(
            (l) =>
              l.x0 < box.x1 &&
              box.x0 < l.x1 &&
              l.z0 < box.z1 &&
              box.z0 < l.z1 &&
              l.x0 < b.x1 &&
              b.x0 < l.x1 &&
              l.z0 < a.z1 &&
              a.z0 < l.z1,
          ),
        ).toBe(false);
      }
  });
});
