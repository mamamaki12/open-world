import { describe, expect, it } from 'vitest';
import { emptyHouse } from '../building/types';
import { countParts, currentStep, TUTORIAL_STEPS } from './houseTutorial';

describe('家づくりチュートリアルの進み具合', () => {
  it('増えた部品の数で手順が進む', () => {
    const h = emptyHouse();
    const base = countParts(h);
    expect(currentStep(h, base)).toBe(0);
    h.floors.push({ id: 'f' } as never);
    expect(currentStep(h, base)).toBe(1);
    for (let i = 0; i < 3; i++) h.walls.push({ id: `w${i}` } as never);
    expect(currentStep(h, base)).toBe(1);
    h.walls.push({ id: 'w3' } as never);
    expect(currentStep(h, base)).toBe(2);
    h.openings.push({ id: 'd', kind: 'door' } as never, { id: 'n', kind: 'window' } as never);
    h.roofs.push({ id: 'r' } as never);
    h.furniture.push({ id: 'x' } as never);
    expect(currentStep(h, base)).toBe(TUTORIAL_STEPS.length);
  });
  it('もとからある部品は数えない', () => {
    const h = emptyHouse();
    h.floors.push({ id: 'old' } as never);
    expect(currentStep(h, countParts(h))).toBe(0);
  });
});
