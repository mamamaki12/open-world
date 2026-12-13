import { getFurniture, getOpening } from '../catalog';
import { designOf } from '../catalog/designs';
import { BASE_HEIGHT, GRID, lotSize, MAX_LEVEL, STORY_HEIGHT } from './dimensions';
import {
  canPlaceOpening,
  canPlaceRoof,
  canPlaceStair,
  canPlaceWall,
  newId,
  removePart,
  snapOpeningOffset,
  wallDir,
  wallLength,
} from './rules';
import { floorPlacementPlan } from './floorPlacement';
import { mountedTransform, nameplateMount } from './mounts';
import { snapFurniturePlacement } from './furnitureSnap';
import { hasRoomCeiling } from './roomLighting';
import { blockCell, blockWallSegment } from './singleBlock';
import type { Defaults, Tool } from '../state/store';
import type { House, PartRef } from './types';
import type { Preview } from '../state/interaction';

export interface AimPoint {
  x: number;
  y: number;
  z: number;
  ref?: PartRef;
}
/** 歩く画面の照準で置く。床・屋根は1マス、壁は1マス分の辺1本を1回で置く（範囲はなし） */
export function aimPlan(
  h: House,
  tool: Tool,
  d: Defaults,
  p: AimPoint,
  viewer: { x: number; z: number },
  rot: 0 | 1 | 2 | 3,
) {
  const level = Math.max(
    0,
    Math.min(
      tool === 'roof' ? MAX_LEVEL + 1 : MAX_LEVEL,
      Math.floor((p.y - BASE_HEIGHT + 0.15) / STORY_HEIGHT),
    ),
  );
  const point = { ...blockCell(p.x, p.z), level };
  if (p.x < 0 || p.z < 0 || p.x > lotSize.w * GRID || p.z > lotSize.d * GRID)
    return { error: '自分の土地の中を狙ってください' };
  const l = level;
  let next = h,
    error: string | null = null,
    preview: Preview | null = null;
  if (tool === 'floor' || tool === 'roof') {
    const rect = { x0: point.x, z0: point.z, x1: point.x + 1, z1: point.z + 1 };
    const roofLevel = Math.max(0, l - 1);
    const floorPlan = tool === 'floor' ? floorPlacementPlan(h, l, rect) : null;
    error = floorPlan ? floorPlan.error : canPlaceRoof(h, roofLevel, rect);
    preview = { kind: 'rect', rect, valid: !error, tool };
    if (tool === 'floor')
      next = {
        ...h,
        floors: [
          ...h.floors,
          ...floorPlan!.rects.map((r) => ({
            id: newId('floor'),
            level: l,
            ...r,
            finish: d.floorKind === 'terrace' ? d.terrace : d.floor,
            ...(d.floorKind === 'terrace' ? { kind: 'terrace' as const } : {}),
          })),
        ],
      };
    else
      next = {
        ...h,
        roofs: [
          ...h.roofs,
          {
            id: newId('roof'),
            level: roofLevel,
            ...rect,
            type: d.roofType,
            axis: rect.x1 - rect.x0 >= rect.z1 - rect.z0 ? 'x' : 'z',
            flip: false,
            pitch: d.roofType === 'flat' ? 0 : d.roofPitch,
            overhang: d.roofType === 'flat' ? 0 : d.roofOverhang,
            finish: d.roofType === 'flat' ? { material: 'sheet', color: '#8f9294' } : d.roofFinish,
            gableFinish: d.wallExterior,
          },
        ],
      };
  } else if (tool === 'wall') {
    const seg = blockWallSegment(p.x, p.z),
      base = d.wallHeight === 'fence' || d.wallHeight === 'privacyFence' ? 0 : l;
    error = canPlaceWall(h, { level: base, ...seg });
    preview = { kind: 'wall', ...seg, valid: !error };
    next = {
      ...h,
      walls: [
        ...h.walls,
        {
          id: newId('wall'),
          level: base,
          ...seg,
          exterior: d.wallExterior,
          interior: d.wallInterior,
          height: d.wallHeight,
        },
      ],
    };
  } else if (tool === 'stair') {
    const st = { level, x: point.x, z: point.z, rot, shape: d.stairShape };
    error = canPlaceStair(h, st);
    preview = { kind: 'stair', x: point.x, z: point.z, valid: !error };
    next = {
      ...h,
      stairs: [
        ...h.stairs,
        { id: newId('stair'), ...st, finish: d.stairFinish, rail: d.stairRail },
      ],
    };
  } else if (
    tool === 'door' ||
    tool === 'window' ||
    (tool === 'furniture' && getFurniture(d.furnitureType).mount)
  ) {
    const wall = p.ref?.kind === 'wall' ? h.walls.find((w) => w.id === p.ref!.id) : undefined;
    if (!wall) return { error: '取り付ける壁面を狙ってください' };
    if (tool === 'furniture') {
      const def = getFurniture(d.furnitureType),
        mount = nameplateMount(h, wall, p, viewer, def.id);
      if (!mount) return { error: '窓やドアを避けて壁を狙ってください' };
      const t = mountedTransform(h, mount, def.id)!;
      preview = { kind: 'nameplate', mount, type: def.id };
      next = {
        ...h,
        furniture: [
          ...h.furniture,
          {
            id: newId('furniture'),
            type: def.id,
            level: wall.level,
            x: t.x,
            z: t.z,
            rotation: t.rotation,
            color: def.id === 'nameplate' ? '#f2efe8' : def.colors[0],
            ...(def.label ? { label: d.nameplateText } : {}),
            wallMount: mount,
          },
        ],
      };
    } else {
      const type = tool === 'door' ? d.doorType : d.windowType,
        { dx, dz } = wallDir(wall);
      const offset = snapOpeningOffset(
        wallLength(wall),
        (p.x - wall.x0 * GRID) * dx + (p.z - wall.z0 * GRID) * dz,
        getOpening(type).width,
      );
      error = canPlaceOpening(h, wall.id, type, offset);
      preview = { kind: 'opening', wallId: wall.id, offset, valid: !error };
      next = {
        ...h,
        openings: [
          ...h.openings,
          {
            id: newId('opening'),
            wallId: wall.id,
            kind: tool,
            type,
            offset,
            sashColor: d.sashColor,
            sash: d.sashType,
            panelColor: d.panelColor,
          },
        ],
      };
    }
  } else if (tool === 'furniture') {
    const def = getFurniture(d.furnitureType),
      pos = snapFurniturePlacement(
        h,
        { level, type: def.id, rotation: d.furnitureRotation },
        p.x,
        p.z,
        false,
      );
    if (def.ceiling && !hasRoomCeiling(h, level, pos.x, pos.z))
      return { error: '天井のある部屋の床を狙ってください' };
    preview = { kind: 'furniture', ...pos };
    next = {
      ...h,
      furniture: [
        ...h.furniture,
        {
          id: newId('furniture'),
          level,
          type: def.id,
          ...pos,
          rotation: d.furnitureRotation,
          color: def.colors[0],
          ...(def.label ? { label: d.nameplateText } : {}),
          ...designOf(def.id),
        },
      ],
    };
  } else if (tool === 'erase') {
    if (!p.ref) return { error: '消すパーツを狙ってください' };
    next = removePart(h, p.ref);
  }
  return { error, next, preview, point };
}
