import { expect, it } from 'vitest';
import * as THREE from 'three';
import { emptyHouse } from '../building/types';
import { bakeHouse } from './bakeHouse';

it('選んだ種類の部品だけを材質・影ごとに結合し、結合した元メッシュを知らせる', () => {
  const mat = new THREE.MeshStandardMaterial();
  const root = new THREE.Group();
  const wall = (id: string, x: number, cast: boolean) => {
    const g = new THREE.Group();
    g.userData.partRef = { kind: 'wall', id };
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    m.position.x = x;
    m.castShadow = cast;
    g.add(m);
    root.add(g);
    return m;
  };
  const a = wall('a', 0, true),
    b = wall('b', 2, true),
    c = wall('c', 4, false);
  const door = new THREE.Group();
  door.userData.partRef = { kind: 'opening', id: 'd' };
  door.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
  root.add(door);
  const baked: THREE.Mesh[] = [];
  const out = bakeHouse(root, emptyHouse(), false, {
    splitCast: true,
    accept: (_m, p) => p?.kind === 'wall',
    onBaked: (m) => baked.push(m),
  }).full;
  expect(baked).toEqual([a, b, c]);
  expect(out).toHaveLength(2); // 影あり・影なしの2つ
  expect(out.find((p) => p.cast)!.geometry.getAttribute('position').count).toBe(2 * 36);
  expect(out.find((p) => !p.cast)!.geometry.getAttribute('position').count).toBe(36);
});

import { canBakeStatic } from './staticBake';
import type { House } from '../building/types';

it('動く扉・光の輪・透明・開く家具は結合しない', () => {
  const house = {
    ...emptyHouse(),
    furniture: [
      { id: 'c', level: 0, type: 'garage-shutter', x: 0, z: 0, rotation: 0, color: '#fff' },
    ],
  } as House;
  const solid = new THREE.MeshStandardMaterial();
  const mk = (mat: THREE.Material, parentLive = false) => {
    const g = new THREE.Group();
    g.userData.live = parentLive;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    g.add(m);
    return m;
  };
  expect(canBakeStatic(mk(solid), { kind: 'opening', id: 'o' }, house)).toBe(true);
  expect(canBakeStatic(mk(solid, true), { kind: 'opening', id: 'o' }, house)).toBe(false);
  expect(
    canBakeStatic(
      mk(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.4 })),
      { kind: 'opening', id: 'o' },
      house,
    ),
  ).toBe(false);
  expect(canBakeStatic(mk(solid), { kind: 'furniture', id: 'c' }, house)).toBe(false); // シャッター
  expect(canBakeStatic(mk(solid), undefined, house)).toBe(false);
});
