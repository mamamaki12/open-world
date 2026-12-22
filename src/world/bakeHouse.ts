import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { House, PartRef } from '../building/types';
import { isInteriorPart } from './buildingLod';
export interface BakedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  cast: boolean;
}
export interface BakedHouse {
  full: BakedPart[];
  exterior: BakedPart[];
}
const KEEP = ['position', 'normal', 'uv', 'indoorCoverage'];
/** Bake full and exterior-only variants from one assembly, without mounting a second house. */
export interface BakeOptions {
  /** 結合する部品だけを選ぶ（省略は全部）。選んだメッシュは onBaked に渡す */
  accept?: (mesh: THREE.Mesh, part: PartRef | undefined) => boolean;
  onBaked?: (mesh: THREE.Mesh) => void;
  /** 影を落とす・落とさないで分けて結合する（省略は全部影を落とす） */
  splitCast?: boolean;
  /** この物から見た座標で結合する（動く建具の中身用） */
  localTo?: THREE.Object3D;
}
export function bakeHouse(
  root: THREE.Object3D,
  house: House,
  includeExterior = true,
  options: BakeOptions = {},
): BakedHouse {
  root.updateMatrixWorld(true);
  // 指定があれば、その物の座標系（逆行列をかけた形）で結合する。動く建具の中を、建具について動く形でまとめるのに使う
  const local = options.localTo ? options.localTo.matrixWorld.clone().invert() : null;
  type Bucket = Map<
    string,
    { material: THREE.Material; cast: boolean; list: THREE.BufferGeometry[] }
  >;
  const full: Bucket = new Map(),
    exterior: Bucket = new Map();
  const put = (b: Bucket, mat: THREE.Material, cast: boolean, g: THREE.BufferGeometry) => {
    const k = mat.uuid + (cast ? 'c' : 'n');
    const e = b.get(k) ?? { material: mat, cast, list: [] };
    e.list.push(g);
    b.set(k, e);
  };
  const classification = new Map<string, boolean>();
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    let part: PartRef | undefined,
      parent: THREE.Object3D | null = o;
    while (parent && !part) {
      part = parent.userData.partRef;
      parent = parent.parent;
    }
    if (options.accept && !options.accept(mesh, part)) return;
    options.onBaked?.(mesh);
    const cast = options.splitCast ? mesh.castShadow : true;
    const key = part ? part.kind + ':' + part.id : '';
    let inside = classification.get(key);
    if (inside === undefined) {
      inside = includeExterior && isInteriorPart(house, part);
      classification.set(key, inside);
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(local ? local.clone().multiply(mesh.matrixWorld) : mesh.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    if (!g.attributes.uv)
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    if (!g.attributes.indoorCoverage)
      g.setAttribute(
        'indoorCoverage',
        new THREE.Float32BufferAttribute(new Float32Array(count), 1),
      );
    const groups =
      Array.isArray(mesh.material) && g.groups.length
        ? g.groups
        : [{ start: 0, count, materialIndex: 0 }];
    for (const grp of groups) {
      const mat = mats[grp.materialIndex ?? 0];
      if (!mat || !mat.visible) continue;
      const piece = new THREE.BufferGeometry();
      for (const name of KEEP) {
        const a = g.attributes[name] as THREE.BufferAttribute;
        piece.setAttribute(
          name,
          new THREE.BufferAttribute(
            (a.array as Float32Array).slice(
              grp.start * a.itemSize,
              (grp.start + Math.min(grp.count, count - grp.start)) * a.itemSize,
            ),
            a.itemSize,
          ),
        );
      }
      put(full, mat, cast, piece);
      if (includeExterior && !inside) put(exterior, mat, cast, piece.clone());
    }
    g.dispose();
  });
  const merge = (buckets: Bucket): BakedPart[] =>
    [...buckets.values()].flatMap(({ material, cast, list }) => {
      const geometry = mergeGeometries(list, false);
      list.forEach((p) => p.dispose());
      if (!geometry) return [];
      geometry.computeBoundingSphere();
      return [{ geometry, material, cast }];
    });
  return { full: merge(full), exterior: merge(exterior) };
}
