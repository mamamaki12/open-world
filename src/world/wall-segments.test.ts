import { expect, it } from 'vitest';
import { wallGeometry } from './geometry';

it('preserves a window opening that crosses the ends of wall segments', () => {
  const geo = wallGeometry(1, 3, 0.15, [{ lo: 0, hi: 0.6, bottom: 1, top: 2 }], 0);
  const p = geo.getAttribute('position');
  const front = geo.groups.find((g) => g.materialIndex === 0)!;
  let area = 0;
  for (let i = front.start; i < front.start + front.count; i += 3) {
    const ax = p.getX(i),
      ay = p.getY(i);
    area +=
      Math.abs(
        (p.getX(i + 1) - ax) * (p.getY(i + 2) - ay) - (p.getY(i + 1) - ay) * (p.getX(i + 2) - ax),
      ) / 2;
  }
  expect(area).toBeCloseTo(2.4);
  geo.dispose();
});

it('does not leave a zero-width sliver (a pillar) where a door/patio hole touches a segment end', () => {
  for (const [lo, hi] of [
    [0, 0.5],
    [0.4, 0.91],
    [0, 0.91],
  ]) {
    const geo = wallGeometry(0.91, 2.4, 0.15, [{ lo, hi, bottom: 0, top: 2.03 }], 0);
    const p = geo.getAttribute('position');
    const cap = geo.groups.find((g) => g.materialIndex === 2)!;
    for (let i = cap.start; i < cap.start + cap.count; i += 3) {
      const xs = [0, 1, 2].map((k) => p.getX(i + k));
      const ys = [0, 1, 2].map((k) => p.getY(i + k));
      const onEnd =
        (lo === 0 && xs.every((x) => Math.abs(x) < 1e-6)) ||
        (hi === 0.91 && xs.every((x) => Math.abs(x - 0.91) < 1e-6));
      // 端の小口は穴の上（高さ 2.03 以上）にしかできない
      if (onEnd) expect(Math.min(...ys)).toBeGreaterThanOrEqual(2.03 - 1e-6);
    }
    geo.dispose();
  }
});
