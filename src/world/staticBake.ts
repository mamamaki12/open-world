import * as THREE from 'three';
import type { House, PartRef } from '../building/types';
import { furnitureDef, hasMovingParts } from '../catalog';

/** 動かない部品（壁・床・屋根・階段）は常に結合してよい */
const ALWAYS = new Set(['wall', 'floor', 'roof', 'stair']);

/**
 * 歩いて手ぶらのときに結合してよいメッシュか。
 * - 壁・床・屋根・階段：よい
 * - 建具：動く扉・すべり出し（userData.live の子）と、足もとの光の輪は結合しない。枠や固定の窓はよい
 * - 家具：動く部分があるもの（開く戸棚・シャッター）は結合しない
 * - 透明（ガラスなど）は結合しない。結合すると前後の並べ替えができず重なりが崩れるため
 */
export function canBakeStatic(mesh: THREE.Mesh, part: PartRef | undefined, house: House): boolean {
  if (!part) return false;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  if (mats.some((m) => m.transparent || m.opacity < 1)) return false;
  if (part.kind === 'furniture') {
    const item = house.furniture.find((f) => f.id === part.id);
    if (!item || item.type === 'garage-shutter' || hasMovingParts(furnitureDef(item))) return false;
  } else if (!ALWAYS.has(part.kind) && part.kind !== 'opening') return false;
  for (let n: THREE.Object3D | null = mesh; n; n = n.parent) if (n.userData.live) return false;
  return true;
}
