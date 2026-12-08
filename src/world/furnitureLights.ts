import type { Object3D } from 'three';
import type { FurnitureDef } from '../catalog';
export type FurnitureLight = NonNullable<FurnitureDef['light']>;
/** Only placed furniture registers. Preview/designer/catalog models never consume a light slot. */
export const furnitureLightSources = new Map<Object3D, FurnitureLight>();
export interface LightCandidate { x: number; y: number; z: number; light: FurnitureLight }
/** 明かりが届かないほど遠いライトは枠を使わせない（届くライトに枠を回す）。 */
export function nearestFurnitureLights(candidates: LightCandidate[], camera: {x:number;y:number;z:number}, budget: number) {
  return candidates.map(c => ({ ...c, distance2: (c.x-camera.x)**2+(c.y-camera.y)**2+(c.z-camera.z)**2 }))
    .filter(c => c.distance2 < Math.min(30, c.light.distance + 4)**2).sort((a,b) => a.distance2-b.distance2).slice(0, budget);
}
