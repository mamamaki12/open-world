import { Tenants } from './Tenants';
import { TunerBuilding } from './TunerBuilding';
import { SHOP_PATHS } from '../building/shopPaths';
import { SalonBuilding } from './SalonBuilding';

import { ExchangeBuilding } from './ExchangeBuilding';
import { BuildingDetail } from './BuildingDetail';
import { houseEnvelope } from './buildingLod';
import { DistantHouse } from './DistantHouse';
import { VenueExteriorDetail } from './VenueDetail';
// 町：大通りと、その沿いに並ぶ区画（ほかの持っている土地の家・売り土地の看板）とカジノ。
// いま建てている土地はいつも原点にあるので、ほかのものは区画の番号の差だけ横にずらして描く
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PartRef } from '../building/types';
import { useGame } from '../state/store';
import { useInteraction } from '../state/interaction';
import { activateOwnedHouse, claimTownHouse, editBlocked } from '../state/ownedEditing';
import { playerMemory } from './Player';
import { GRID, LOT_D, LOT_W } from '../building/dimensions';
import { getLocation } from '../economy/market';
import { yen } from '../economy/money';
import {
  TOWN_HOUSE_PLOTS,
  FIRST_PLOT,
  LAST_PLOT,
  PLOT_PITCH,
  TOWN_BOUNDS,
  TOWN_ROADS,
  CIVIC_SITE,
  districtOf,
  plotX,
  plotZ,
} from '../economy/town';
import {
  lotCells,
  lotHouse,
  offerPrice,
  originShift,
  useCurrentPlot,
  useEconomy,
} from '../state/economy';
import { CasinoBuilding } from './CasinoBuilding';
import { Streetscape, centerLines } from './Streetscape';

const CENTER_LINES = centerLines();
import { DealerBuilding } from './DealerBuilding';
import { BoutiqueBuildings } from './BoutiqueBuildings';
import { EstateBuilding } from './EstateBuilding';
import { HouseParts } from './HouseView';
import { TownHouses } from './TownHouses';
import { grassTexture } from './textures';
import type { Shop } from '../economy/shop';
import { sessionGate } from '../session/gate';
import { savedBundle } from '../session/saves';

let grassMat: THREE.MeshStandardMaterial | null = null;
/** 町の草地（冬は Climate が白っぽくする） */
export function grassMaterial(): THREE.MeshStandardMaterial {
  return (grassMat ??= new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }));
}

const lotW = LOT_W * GRID;
const lotD = LOT_D * GRID;
const ROAD_Z = lotD + 3.2;
/** 草地を並べる1枚の幅（草の模様の大きさを変えないよう、同じ大きさの板を並べる） */
const TILE = 240;
const WEST = TOWN_BOUNDS.x0 - 80;
const EAST = TOWN_BOUNDS.x1 + 80;

export function Town() {
  const { camera, controls } = useThree();
  const showRoofs = useGame(
    (s) => s.mode === 'walk' || ['select', 'erase', 'roof'].includes(s.tool),
  );
  const here = useCurrentPlot();
  const lots = useEconomy((s) => s.lots);
  const currentLotId = useEconomy((s) => s.currentLotId);
  const offers = useEconomy((s) => s.offers);
  const market = useEconomy((s) => s.market);
  const today = useEconomy((s) => s.day);
  const shift = -plotX(here),
    shiftZ = -plotZ(here);
  const taken = useMemo(
    () =>
      new Set(
        [...lots.flatMap((l) => [l.plot, l.joined]), ...offers.map((o) => o.plot)].filter(
          (p): p is number => typeof p === 'number',
        ),
      ),
    [lots, offers],
  );
  const tiles = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    for (let x = WEST; x < EAST; x += TILE)
      for (let z = TOWN_BOUNDS.z0 - 80; z < TOWN_BOUNDS.z1 + 80; z += TILE)
        out.push({ x: x + TILE / 2, z: z + TILE / 2 });
    return out;
  }, []);

  // 土地をつなげて原点が西の区画に移ったら、見えている場所が変わらないようカメラと人をずらす
  useLayoutEffect(() => {
    originShift.listener = (dx, dz) => {
      camera.position.x += dx;
      camera.position.z += dz;
      const orbit = controls as unknown as OrbitControlsImpl | undefined;
      if (orbit) {
        orbit.target.x += dx;
        orbit.target.z += dz;
        orbit.update();
      }
      camera.updateMatrixWorld();
      playerMemory.x += dx;
      playerMemory.z += dz;
    };
    return () => {
      originShift.listener = null;
    };
  }, [camera, controls]);

  const activate = (id: string, e: ThreeEvent<PointerEvent>, ref?: PartRef) => {
    if (useGame.getState().mode !== 'build' || e.button !== 0) return;
    e.stopPropagation();
    const blocked = editBlocked(id);
    if (blocked) {
      useGame.getState().notify(blocked);
      return;
    }
    if (!focus(id)) return;
    useInteraction.setState({ ignorePartClickUntil: Date.now() + 100 });
    if (!ref) return;
    const game = useGame.getState();
    if (game.tool === 'erase') {
      useInteraction.setState({ pendingErase: { ref, x: e.clientX, y: e.clientY } });
    }
  };
  /** その土地を編集先にして、見えている場所が変わらないようカメラと人をずらす */
  const focus = (id: string) => {
    const offset = activateOwnedHouse(id);
    if (offset === null) return false;
    camera.position.x -= offset.x;
    camera.position.z -= offset.z;
    const orbit = controls as unknown as OrbitControlsImpl | undefined;
    if (orbit) {
      orbit.target.x -= offset.x;
      orbit.target.z -= offset.z;
      orbit.update();
    }
    camera.updateMatrixWorld();
    playerMemory.x -= offset.x;
    playerMemory.z -= offset.z;
    return true;
  };
  /** 町に最初から建っている家をクリック：その家を編集できる土地にして編集先にする */
  const editTown = (plot: number, e: ThreeEvent<PointerEvent>) => {
    // 床・壁などを置いているときは、カメラの手前や奥の町の家を拾わない（手ぶらと削除のときだけ）
    const { mode, tool } = useGame.getState();
    if (mode !== 'build' || (tool !== 'select' && tool !== 'erase') || e.button !== 0) return;
    // 手前の自分の家や地面を押したときに、奥に見えている町の家を拾わない
    const ground = e.ray.direction.y < 0 ? -e.ray.origin.y / e.ray.direction.y : Infinity;
    if (e.intersections[0]?.object !== e.object || e.distance > ground + 0.05) return;
    e.stopPropagation();
    useInteraction.setState({ ignorePartClickUntil: Date.now() + 300 });
    const err = claimTownHouse(plot, focus);
    if (err) useGame.getState().notify(err);
  };

  return (
    <group>
      {/* 地面と大通りは町の座標で描き、いまの区画のぶんだけずらす */}
      <group position={[shift, 0, shiftZ]}>
        {tiles.map(({ x, z }) => (
          <mesh key={`${x},${z}`} rotation-x={-Math.PI / 2} position={[x, -0.02, z]} receiveShadow>
            <planeGeometry args={[TILE, TILE]} />
            <primitive object={grassMaterial()} attach="material" />
          </mesh>
        ))}
        {TOWN_ROADS.map((road, i) => {
          const width = road.x1 - road.x0,
            depth = road.z1 - road.z0;
          return (
            <group key={i}>
              <mesh
                rotation-x={-Math.PI / 2}
                position={[(road.x0 + road.x1) / 2, -0.008, (road.z0 + road.z1) / 2]}
                receiveShadow
              >
                <planeGeometry args={[width, depth]} />
                <meshStandardMaterial color="#555b60" roughness={0.95} />
              </mesh>
            </group>
          );
        })}
        {/* 中央線（交差点と横断歩道の手前で切る） */}
        {CENTER_LINES.map((l, i) => (
          <mesh
            key={'cl-' + i}
            rotation-x={-Math.PI / 2}
            position={[(l.x0 + l.x1) / 2, -0.003, (l.z0 + l.z1) / 2]}
          >
            <planeGeometry args={[l.x1 - l.x0, l.z1 - l.z0]} />
            <meshStandardMaterial color="#d6cfac" />
          </mesh>
        ))}
        <Streetscape />
        {SHOP_PATHS.map((p, i) => (
          <mesh
            key={'shop-path-' + i}
            rotation-x={-Math.PI / 2}
            position={[(p.x0 + p.x1) / 2, 0.002, (p.z0 + p.z1) / 2]}
            receiveShadow
          >
            <planeGeometry args={[p.x1 - p.x0, p.z1 - p.z0]} />
            <meshStandardMaterial color="#c9c3b7" roughness={0.95} />
          </mesh>
        ))}
        <group position={[CIVIC_SITE.x, 0, CIVIC_SITE.z]}>
          <VenueExteriorDetail kind="casino">
            <CasinoBuilding />
          </VenueExteriorDetail>
          <VenueExteriorDetail kind="estate">
            <EstateBuilding />
          </VenueExteriorDetail>
          <VenueExteriorDetail kind="dealer">
            <DealerBuilding />
          </VenueExteriorDetail>
          <VenueExteriorDetail kind="tuner">
            <TunerBuilding />
          </VenueExteriorDetail>
          <VenueExteriorDetail kind="exchange">
            <ExchangeBuilding />
          </VenueExteriorDetail>
          <VenueExteriorDetail kind="salon">
            <SalonBuilding />
          </VenueExteriorDetail>
          <BoutiqueBuildings />
        </group>

        {/* 地区の境目の看板 */}
        {[FIRST_PLOT, ...[3, 9].filter((p) => p <= LAST_PLOT)].map((p) => (
          <DistrictSign key={p} plot={p} />
        ))}
      </group>

      <group name="neighbors">
        <TownHouses shiftX={shift} shiftZ={shiftZ} skip={taken} onEdit={editTown} />
        {lots.map((l) => {
          if (typeof l.plot !== 'number') return null;
          const house = lotHouse(l);
          const padW = lotCells(l).w * GRID;
          const x = plotX(l.plot) + shift;
          const current = l.id === currentLotId;
          return (
            <group key={l.id} position={[x, 0, plotZ(l.plot) + shiftZ]}>
              {!current && (
                <mesh
                  rotation-x={-Math.PI / 2}
                  position={[padW / 2, 0.002, lotD / 2]}
                  receiveShadow
                  onPointerDown={(e) => activate(l.id, e)}
                >
                  <planeGeometry args={[padW, lotD]} />
                  <meshStandardMaterial color="#b9b2a3" roughness={1} />
                </mesh>
              )}
              {!current && house && (
                <BuildingDetail bounds={houseEnvelope(house).bounds}>
                  {(tier) =>
                    tier === 'distant' ? (
                      <group onPointerDown={(e) => activate(l.id, e)}>
                        <DistantHouse house={house} />
                      </group>
                    ) : (
                      <HouseParts
                        house={house}
                        showRoofs={showRoofs}
                        exteriorOnly={tier === 'exterior'}
                        activate={(e, ref) => activate(l.id, e, ref)}
                      />
                    )
                  }
                </BuildingDetail>
              )}
              {l.rented && l.built && !l.construction && !sessionGate.shared && (
                <Tenants house={l.built} lotId={l.id} />
              )}
              {l.shop ? (
                <Signboard lines={shopSign(l.shop, today)} tone="shop" />
              ) : (
                <Signboard
                  lines={[
                    l.town
                      ? TOWN_HOUSE_PLOTS[l.plot]
                        ? '町の家'
                        : 'みんなの土地'
                      : !sessionGate.shared || l.owner === savedBundle().profile.id
                        ? 'あなたの土地'
                        : l.owner
                          ? `${l.ownerName || 'ほかの人'}の土地`
                          : '共有の土地',
                    l.name.replace(/（.*）$/, ''),
                    l.construction
                      ? '工事中'
                      : l.rented
                        ? '貸し出し中'
                        : typeof l.joined === 'number'
                          ? '2区画つなげた土地'
                          : '',
                  ]}
                  tone="owned"
                />
              )}
            </group>
          );
        })}
        {offers.map((o) => {
          if (typeof o.plot !== 'number') return null;
          return (
            <group key={o.id} position={[plotX(o.plot) + shift, 0, plotZ(o.plot) + shiftZ]}>
              <SaleRope />
              <Signboard lines={['売地', o.name, yen(offerPrice(o, market))]} tone="sale" />
            </group>
          );
        })}
      </group>
    </group>
  );
}

/** 売り土地の四隅の杭とロープ */
function SaleRope() {
  const posts: [number, number][] = [
    [0, 0],
    [lotW, 0],
    [lotW, lotD],
    [0, lotD],
  ];
  const sides: { x: number; z: number; len: number; rot: number }[] = [
    { x: lotW / 2, z: 0, len: lotW, rot: 0 },
    { x: lotW / 2, z: lotD, len: lotW, rot: 0 },
    { x: 0, z: lotD / 2, len: lotD, rot: Math.PI / 2 },
    { x: lotW, z: lotD / 2, len: lotD, rot: Math.PI / 2 },
  ];
  return (
    <group>
      {posts.map(([x, z]) => (
        <mesh key={`${x},${z}`} position={[x, 0.35, z]} castShadow>
          <boxGeometry args={[0.08, 0.7, 0.08]} />
          <meshStandardMaterial color="#d9cbb0" roughness={0.9} />
        </mesh>
      ))}
      {sides.map((s) => (
        <mesh key={`${s.x},${s.z}`} position={[s.x, 0.6, s.z]} rotation-y={s.rot}>
          <boxGeometry args={[s.len, 0.025, 0.025]} />
          <meshStandardMaterial color="#f4f1e8" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/** お店の看板：看板の文字（なければ店名）と、これからのイベント */
function shopSign(shop: Shop, today: number) {
  const e = shop.event && shop.event.day >= today ? shop.event : undefined;
  return [
    shop.sign || shop.name,
    e ? `${e.day === today ? '今日' : `${e.day}日目`} ${e.title}` : 'OPEN',
  ];
}

function boardTexture(lines: string[], tone: 'owned' | 'sale' | 'district' | 'shop') {
  const w = 512;
  const h = 288;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const bg =
    tone === 'sale'
      ? '#fffdf6'
      : tone === 'owned'
        ? '#1f4e8c'
        : tone === 'shop'
          ? '#c4561d'
          : '#3d5a3a';
  const fg = tone === 'sale' ? '#b3261e' : '#ffffff';
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = tone === 'sale' ? '#b3261e' : 'rgba(255,255,255,0.75)';
  g.lineWidth = 12;
  g.strokeRect(6, 6, w - 12, h - 12);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const shown = lines.filter(Boolean);
  const sizes = shown.map((_, i) => (i === 0 ? 76 : 50));
  const total = sizes.reduce((a, b) => a + b * 1.2, 0);
  let y = h / 2 - total / 2;
  shown.forEach((t, i) => {
    const size = sizes[i];
    g.font = `bold ${size}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
    g.fillStyle = i === 0 ? fg : tone === 'sale' ? '#333' : '#ffffff';
    y += (size * 1.2) / 2;
    g.fillText(t, w / 2, y, w - 40);
    y += (size * 1.2) / 2;
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 区画の前（道路側・左の角の外）に立てる看板。道路から読めるよう +Z を向く */
function Signboard({ lines, tone }: { lines: string[]; tone: 'owned' | 'sale' | 'shop' }) {
  const key = lines.join('\n');
  const tex = useMemo(() => boardTexture(lines, tone), [key, tone]);
  useLayoutEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[-1.1, 0, lotD - 0.4]}>
      <mesh position={[0, 0.8, -0.03]} castShadow>
        <boxGeometry args={[0.07, 1.6, 0.07]} />
        <meshStandardMaterial color="#6b6b6b" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.65, 0.01]} castShadow>
        <boxGeometry args={[1.5, 0.84, 0.03]} />
        <meshStandardMaterial color="#888" />
      </mesh>
      <mesh position={[0, 1.65, 0.027]}>
        <planeGeometry args={[1.44, 0.8]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 地区の入口の看板（道路の向かい側に立つ） */
function DistrictSign({ plot }: { plot: number }) {
  const d = districtOf(plot);
  const name = d ? getLocation(d.location).name : '';
  const tex = useMemo(() => boardTexture([name, 'ここから'], 'district'), [name]);
  return (
    <group
      position={[plotX(plot) - (PLOT_PITCH - lotW) / 2, 0, plotZ(plot) + ROAD_Z + 4]}
      rotation-y={Math.PI}
    >
      <mesh position={[0, 1.1, 0.03]} castShadow>
        <boxGeometry args={[0.1, 2.2, 0.1]} />
        <meshStandardMaterial color="#5b5b5b" />
      </mesh>
      <mesh position={[0, 2.3, 0]}>
        <planeGeometry args={[1.9, 1.07]} />
        <meshBasicMaterial map={tex} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
