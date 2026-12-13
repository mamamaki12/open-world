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
