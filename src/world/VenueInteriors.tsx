import { VenueInteriorDetail } from './VenueDetail';
import { VenueFixtures } from './VenueFixtures';
import { useEffect, useMemo } from 'react';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { VENUES, VENUE_ACTIONS, VENUE_DOORS, VENUE_KINDS, venueRotation } from '../building/venues';
import type { Venue } from '../building/venues';
import { useCurrentPlot } from '../state/economy';
import { CIVIC_SITE, plotX, plotZ } from '../economy/town';
import { isBoutique } from '../building/boutiques';
import { SALON_CHAIRS } from '../building/salon';
import { BoutiqueInterior } from './BoutiqueBuildings';
import { CasinoDecor, EstateDecor } from './CasinoDecor';
import { CarModel, Wheel } from './CarModel';
import { CARS } from '../catalog/cars';
import { ExchangeInterior } from './ExchangeBuilding';
import { isTouchDevice } from '../ui/useTouchDevice';
import { STOCK_MODS } from '../catalog/carMods';
import type { CarMods } from '../catalog/carMods';
function Box({
  p,
  s,
  c,
  metal = 0,
}: {
  p: [number, number, number];
  s: [number, number, number];
  c: string;
  metal?: number;
}) {
  return (
    <mesh position={p} castShadow receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={metal ? 0.28 : 0.65} metalness={metal} />
    </mesh>
  );
}
function Round({ p, r, h, c }: { p: [number, number, number]; r: number; h: number; c: string }) {
  return (
    <mesh position={p} castShadow>
      <cylinderGeometry args={[r, r, h, 36]} />
      <meshStandardMaterial color={c} roughness={0.45} metalness={0.25} />
    </mesh>
  );
}
function Label({
  text,
  p,
  w = 3,
  h = 0.55,
  color = '#edd8a3',
  fixed = false,
}: {
  text: string;
  p: [number, number, number];
  w?: number;
  h?: number;
  color?: string;
  fixed?: boolean;
}) {
  // スマホにはキーが無いので「F · 」を省く
  const shown = isTouchDevice() ? text.replace(/^F · /, '') : text;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    // 板と同じ縦横比で描く（違うと文字が横に伸びる）
    canvas.width = Math.min(2048, Math.round((256 * w) / h));
    canvas.height = Math.round((canvas.width * h) / w);
    const g = canvas.getContext('2d')!;
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.round(canvas.height * 0.45)}px sans-serif`;
    g.fillText(shown, canvas.width / 2, canvas.height / 2, canvas.width * 0.96);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [shown, color, w, h]);
  useEffect(() => () => texture.dispose(), [texture]);
  const plane = (
    <mesh rotation-y={fixed ? Math.PI : 0}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} />
    </mesh>
  );
  return fixed ? <group position={p}>{plane}</group> : <Billboard position={p}>{plane}</Billboard>;
}
function Chair({ x, z, rot = 0 }: { x: number; z: number; rot?: number }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <Box p={[0, 0.47, 0]} s={[0.52, 0.12, 0.52]} c="#5b3534" />
      <Box p={[0, 0.85, 0.22]} s={[0.52, 0.65, 0.1]} c="#5b3534" />
      {[-1, 1].flatMap((a) =>
        [-1, 1].map((b) => (
          <Box
            key={a + ',' + b}
            p={[a * 0.2, 0.23, b * 0.2]}
            s={[0.035, 0.46, 0.035]}
            c="#a69264"
            metal={0.65}
          />
        )),
      )}
    </group>
  );
}
function RouletteTable({ x }: { x: number }) {
  return (
    <group position={[x, 0, 1]}>
      <Box p={[0, 0.65, 0]} s={[3.3, 1.3, 2.1]} c="#4c3024" />
      <Box p={[0, 1.32, 0]} s={[3.3, 0.08, 2.1]} c="#155442" />
      <Round p={[-0.9, 1.4, 0]} r={0.6} h={0.12} c="#bfa16a" />
      <Round p={[-0.9, 1.48, 0]} r={0.45} h={0.05} c="#272323" />
      {Array.from({ length: 24 }, (_, i) => (
        <mesh
          key={i}
          position={[
            -0.9 + Math.sin((i * Math.PI) / 12) * 0.34,
            1.51,
            Math.cos((i * Math.PI) / 12) * 0.34,
          ]}
          rotation-y={(i * Math.PI) / 12}
        >
          <boxGeometry args={[0.07, 0.02, 0.15]} />
          <meshStandardMaterial color={i % 2 ? '#a82432' : '#eee3bb'} />
        </mesh>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <Box
          key={i}
          p={[0.1 + (i % 4) * 0.31, 1.375, -0.45 + Math.floor(i / 4) * 0.31]}
          s={[0.29, 0.018, 0.29]}
          c={i % 2 ? '#9c2331' : '#202a28'}
        />
      ))}
      {[-1, 0, 1].map((i) => (
        <Chair key={i} x={i * 0.85} z={-1.6} />
      ))}
    </group>
  );
}
function CasinoInterior() {
  return (
    <>
      <Box p={[0, 0.025, 0]} s={[3, 0.04, 12]} c="#662534" />
      {[-1, 1].flatMap((side) =>
        [-3, 3].map((z) => (
          <group key={side + ',' + z}>
            <Round p={[side * 10, 2.7, z]} r={0.24} h={5.4} c="#bda065" />
            <Round p={[side * 10, 0.12, z]} r={0.38} h={0.24} c="#e1cf9e" />
          </group>
        )),
      )}
      {[-3, 3].map((z) => (
        <group key={z}>
          <Round p={[0, 4.9, z]} r={0.035} h={1.8} c="#c2a369" />
          <mesh position={[0, 4.1, z]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[1.1, 0.06, 10, 48]} />
            <meshStandardMaterial color="#d1b777" metalness={0.85} roughness={0.2} />
          </mesh>
          {Array.from({ length: 14 }, (_, i) => (
            <group
              key={i}
              position={[Math.cos((i * Math.PI) / 7), 3.9, z + Math.sin((i * Math.PI) / 7)]}
            >
              <mesh>
                <octahedronGeometry args={[0.14]} />
                <meshPhysicalMaterial
                  color="#f9e8bb"
                  metalness={0.3}
                  roughness={0.08}
                  clearcoat={1}
                />
              </mesh>
              <mesh position={[0, 0.22, 0]}>
                <sphereGeometry args={[0.065, 10, 8]} />
                <meshBasicMaterial color="#ffe4a0" />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      <RouletteTable x={-6} />
      <group position={[6, 0, 1]}>
        <Box p={[0, 0.65, 0]} s={[3.3, 1.3, 2.1]} c="#4c3024" />
        <Box p={[0, 1.32, 0]} s={[3.3, 0.08, 2.1]} c="#124d3c" />
        {[-1, 1].map((side) => (
          <Box key={side} p={[side * 0.6, 1.38, 0]} s={[0.43, 0.025, 0.62]} c="#f4eee0" />
        ))}
        <Label text="A♠  HIGH / LOW  K♥" p={[0, 1.6, 0]} w={2.6} h={0.4} />
        {[-1, 0, 1].map((i) => (
          <Chair key={i} x={i * 0.85} z={-1.6} />
        ))}
      </group>
      {[-8, -6, -4].map((x) => (
        <group key={x} position={[x, 0, -4.7]}>
          <Box p={[0, 0.9, 0]} s={[1.15, 1.8, 1.1]} c="#552031" />
          <Box p={[0, 1.3, 0.57]} s={[0.93, 0.65, 0.04]} c="#172128" />
          {[-1, 0, 1].map((i) => (
            <Box key={i} p={[i * 0.25, 1.3, 0.6]} s={[0.22, 0.45, 0.02]} c="#e9dba4" />
          ))}
          <Label text="777" p={[0, 1.32, 0.63]} w={0.8} h={0.35} />
          <Label text="GRAND" p={[0, 1.85, 0.57]} w={1} h={0.3} />
        </group>
      ))}
      {[4, 6, 8].map((x, i) => (
        <group key={x} position={[x, 0, -4.7]}>
          <Box p={[0, 0.65, 0]} s={[1.4, 1.3, 1.1]} c="#273b47" />
          <Box p={[0, 1.72, 0]} s={[1.55, 0.9, 0.16]} c="#182126" />
          <Box p={[0, 1.72, 0.09]} s={[1.4, 0.7, 0.025]} c={i === 2 ? '#1d758e' : '#36654a'} />
          <mesh position={[0, 1.72, 0.12]} scale={[1, 0.45, 1]}>
            <torusGeometry args={[0.48, 0.035, 8, 36]} />
            <meshStandardMaterial color="#d3c7a8" />
          </mesh>
          <Label
            text={['競馬 HORSE', '競輪 KEIRIN', 'ボート BOAT'][i]}
            p={[0, 2.35, 0.12]}
            w={1.8}
            h={0.3}
          />
          <Box p={[0, 1.04, 0.45]} s={[1.2, 0.06, 0.55]} c="#b9c7cb" />
        </group>
      ))}
      <Box p={[0, 0.63, 4]} s={[6, 1.25, 1.2]} c="#443028" />
      <Box p={[0, 1.29, 4]} s={[6.2, 0.12, 1.35]} c="#dac8a2" />
      <Label text="GRAND STRIP · BAR & LOUNGE" p={[0, 3.6, 6.7]} w={8} h={0.7} />
      {Array.from({ length: 17 }, (_, i) => (
        <Round
          key={i}
          p={[-2.6 + i * 0.32, 1.63, 4.2]}
          r={0.065}
          h={0.55}
          c={['#365c3b', '#a57434', '#692b37'][i % 3]}
        />
      ))}
    </>
  );
}
function EstateInterior() {
  return (
    <>
      <Box p={[0, 0.55, 1.8]} s={[3.6, 1.1, 0.8]} c="#d2bc91" />
      <Box p={[0, 1.15, 1.8]} s={[3.8, 0.1, 0.95]} c="#faf9f2" />
      <Box p={[0.7, 1.4, 1.9]} s={[0.7, 0.45, 0.06]} c="#273943" />
      <Box p={[0.7, 1.2, 1.9]} s={[0.12, 0.3, 0.14]} c="#899ba3" />
      <Label text="まちの不動産" p={[0, 2.6, 3.7]} w={4} color="#286e6b" />
      <Label text="F · 物件・家計簿の相談" p={[0, 1.7, 1.3]} w={3.5} h={0.4} color="#286e6b" />
      {[-3, 3].map((x) => (
        <group key={x}>
          <Round p={[x, 0.72, -0.3]} r={0.7} h={0.08} c="#e9dbc2" />
          <Round p={[x, 0.35, -0.3]} r={0.08} h={0.7} c="#6c777b" />
          <Chair x={x} z={-1.4} />
          <Chair x={x} z={0.8} rot={Math.PI} />
        </group>
      ))}
      {[-1, 1].flatMap((side) =>
        [-1, 0, 1].map((n) => (
          <group
            key={side + ',' + n}
            position={[side * 4.72, 1.8, n * 0.95]}
            rotation-y={(side * Math.PI) / 2}
          >
            <Box p={[0, 0, 0]} s={[0.75, 1.05, 0.03]} c="#398b84" />
            <Box p={[0, -0.1, -0.03]} s={[0.63, 0.7, 0.015]} c="#faf8e9" />
            {[-1, 0, 1].map((i) => (
              <Box key={i} p={[i * 0.17, -0.1, -0.05]} s={[0.015, 0.45, 0.015]} c="#9da99e" />
            ))}
          </group>
        )),
      )}
      <Box p={[0, 2.5, 0]} s={[3, 0.06, 0.6]} c="#fff8e5" />
    </>
  );
}
function DealerInterior() {
  return (
    <>
      <Box p={[0, 0.62, 4]} s={[4, 1.24, 1]} c="#173b50" />
      <Box p={[0, 1.3, 4]} s={[4.2, 0.09, 1.1]} c="#e6e9e8" />
      <Label text="AVENUE MOTORS" p={[0, 3.6, 5.7]} w={7} fixed />
      {[-5.7, 0, 5.7].map((x) => (
        <group key={x}>
          <Box p={[x, 0.13, 0.3]} s={[2.7, 0.26, 5.5]} c="#3d515d" />
          <Box p={[x, 3.8, 0.3]} s={[2.8, 0.045, 5.5]} c="#f2f4ed" />
        </group>
      ))}
      {[-6, 6].map((x) => (
        <group key={x}>
          <Box p={[x, 0.4, 4.6]} s={[2, 0.65, 0.8]} c="#4a555c" />
          <Box p={[x, 0.85, 4.95]} s={[2, 0.6, 0.15]} c="#4a555c" />
          <Round p={[x, 0.45, 3.5]} r={0.48} h={0.06} c="#eee9dc" />
        </group>
      ))}
    </>
  );
}
const SHOW_CAR: CarMods = {
  ...STOCK_MODS,
  finish: 'pearl',
  livery: 'racing',
  accent: '#111316',
  wheel: 'deep',
  wheelSize: 2,
  wheelColor: '#d4af37',
  camber: 6,
  rideHeight: -6,
  wing: 'gt',
  engine: 'v8',
  tint: 2,
};
const WALL_WHEELS: { style: CarMods['wheel']; color: string }[] = [
  { style: 'mesh', color: '#c1c6ca' },
  { style: 'deep', color: '#1b1d20' },
  { style: 'dish', color: '#e9e9e4' },
  { style: 'spoke6', color: '#d4af37' },
  { style: 'offroad', color: '#1b1d20' },
  { style: 'stock', color: '#b52734' },
];
/** カスタムショップの作業場：リフトに上げたデモカー、ホイールの壁、エンジン、ウィング、塗料の棚、受付カウンター */
function TunerInterior() {
  return (
    <>
      <Box p={[0, 0.62, 4.4]} s={[4, 1.24, 1]} c="#202326" />
      <Box p={[0, 1.3, 4.4]} s={[4.2, 0.09, 1.1]} c="#e0b400" />
      <Label text="STANCE GARAGE" p={[0, 3.6, 5.75]} w={7} color="#f2c200" fixed />
      {/* 2柱リフトとデモカー */}
      <Box p={[-4.5, 0.012, 0.5]} s={[3.4, 0.02, 5.6]} c="#3b3f44" />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box p={[-4.5 + s * 1.45, 1.6, 0.5]} s={[0.22, 3.2, 0.3]} c="#c7281f" />
          {[-1, 1].map((e) => (
            <Box
              key={e}
              p={[-4.5 + s * 0.9, 1.36, 0.5 + e * 0.9]}
              s={[1, 0.07, 0.1]}
              c="#2c3034"
              metal={0.6}
            />
          ))}
        </group>
      ))}
      <Box p={[-4.5, 3.25, 0.5]} s={[3.1, 0.16, 0.2]} c="#c7281f" />
      <group position={[-4.5, 1.43, 0.5]}>
        <CarModel def={CARS[6]} color="#f2c200" mods={SHOW_CAR} />
      </group>
      {/* 塗料の調色台 */}
      <Box p={[-5.5, 0.45, 5.2]} s={[2.4, 0.9, 0.8]} c="#53585e" />
      {['#d81f26', '#2b7fd1', '#f2cf1d', '#3fa65a', '#eceeea', '#101418', '#7b3fa0', '#e27830'].map(
        (c, i) => (
          <Round
            key={c}
            p={[-6.4 + i * 0.26, 1.02, 5.05 + (i % 2) * 0.22]}
            r={0.1}
            h={0.22}
            c={c}
          />
        ),
      )}
      <Box p={[-5.5, 2.2, 5.75]} s={[3.2, 1.6, 0.06]} c="#e9e9e4" />
      {['#d81f26', '#204f7b', '#f2cf1d', '#46624e', '#9ca8b3', '#e46aa3', '#5ec4c9', '#6b4a32'].map(
        (c, i) => (
          <Box
            key={c}
            p={[-6.7 + (i % 4) * 0.8, 2.5 - Math.floor(i / 4) * 0.6, 5.71]}
            s={[0.6, 0.4, 0.03]}
            c={c}
          />
        ),
      )}
      {/* ホイールの壁 */}
      <Box p={[7.6, 2, 0]} s={[0.12, 3.6, 6]} c="#1d2024" />
      {WALL_WHEELS.map((wh, i) => (
        <group key={i} position={[7.35, 1.1 + Math.floor(i / 3) * 1.3, -1.8 + (i % 3) * 1.8]}>
          <Wheel style={wh.style} R={0.36} rim={0.28} color={wh.color} side={-1} />
        </group>
      ))}
      {/* エンジンスタンド */}
      <group position={[4.5, 0, -3.2]}>
        <Box p={[0, 0.3, 0]} s={[1.3, 0.08, 0.9]} c="#c7281f" />
        {[-1, 1].flatMap((a) =>
          [-1, 1].map((b) => (
            <Box
              key={a + ',' + b}
              p={[a * 0.55, 0.15, b * 0.35]}
              s={[0.06, 0.3, 0.06]}
              c="#c7281f"
            />
          )),
        )}
        <Box p={[0, 0.72, 0]} s={[0.8, 0.65, 0.6]} c="#4a4f55" metal={0.6} />
        {[-1, 1].map((s) => (
          <Box key={s} p={[s * 0.33, 1.1, 0]} s={[0.3, 0.22, 0.62]} c="#8a1b16" metal={0.4} />
        ))}
        <Round p={[0, 1.25, 0.05]} r={0.16} h={0.12} c="#b8bfc5" />
        <Box p={[0, 0.62, 0.45]} s={[0.5, 0.4, 0.12]} c="#2f3338" />
      </group>
      {/* ウィングの展示 */}
      <Box p={[4.6, 2.3, 5.75]} s={[3.6, 2.2, 0.06]} c="#9aa0a6" />
      {[0, 1, 2].map((i) => (
        <group key={i} position={[4.6, 1.6 + i * 0.65, 5.55]}>
          <Box
            p={[0, 0, 0]}
            s={[2.4 - i * 0.4, 0.04, 0.3]}
            c={['#111316', '#f2f2ee', '#c7281f'][i]}
          />
          {[-1, 1].map((s) => (
            <Box key={s} p={[s * (1.2 - i * 0.2), -0.04, 0]} s={[0.02, 0.16, 0.34]} c="#111316" />
          ))}
        </group>
      ))}
      <Box p={[4.6, 0.35, 5.5]} s={[3.4, 0.7, 0.6]} c="#c7281f" />
      {/* 工具キャビネットと床のライン */}
      <Box p={[-7.4, 0.55, -3.5]} s={[0.7, 1.1, 1.6]} c="#c7281f" />
      {[-1, 1].map((s) => (
        <Box key={s} p={[-4.5 + s * 1.75, 0.02, 0.5]} s={[0.08, 0.01, 5.8]} c="#e0b400" />
      ))}
    </>
  );
}
/** 美容室：左の壁ぎわに鏡とカット台3つ、奥にシャンプー台、右に受付と待合のソファ */
function SalonInterior() {
  return (
    <>
      {SALON_CHAIRS.map((z) => (
        <group key={z} position={[-3.75, 0, z]}>
          <Box p={[-0.62, 1.55, 0]} s={[0.04, 1.3, 0.9]} c="#dfe8ec" metal={0.9} />
          <Box p={[-0.6, 1.55, 0]} s={[0.06, 1.42, 1.02]} c="#a07850" />
          <Box p={[-0.45, 0.85, 0]} s={[0.3, 0.06, 0.9]} c="#f2efe8" />
          <group position={[0.25, 0, 0]} rotation-y={-Math.PI / 2}>
            <Round p={[0, 0.06, 0]} r={0.28} h={0.08} c="#2c2c2e" />
            <Round p={[0, 0.3, 0]} r={0.05} h={0.42} c="#b8bcc0" />
            <Box p={[0, 0.52, 0]} s={[0.55, 0.14, 0.52]} c="#1e1e20" />
            <Box p={[0, 0.88, 0.24]} s={[0.55, 0.65, 0.1]} c="#1e1e20" />
            {[-1, 1].map((s) => (
              <Box key={s} p={[s * 0.3, 0.68, 0]} s={[0.08, 0.06, 0.45]} c="#1e1e20" />
            ))}
          </group>
        </group>
      ))}
      <Box p={[-1.2, 0.45, 3.85]} s={[3, 0.9, 1]} c="#efe9df" />
      {[-1.95, -0.45].map((x) => (
        <group key={x}>
          <Round p={[x, 0.95, 3.95]} r={0.25} h={0.12} c="#f8f8f6" />
          <Box p={[x, 0.55, 3.25]} s={[0.6, 0.12, 0.9]} c="#1e1e20" />
        </group>
      ))}
      <Box p={[3.1, 0.55, 2.4]} s={[2.4, 1.1, 0.8]} c="#a07850" />
      <Box p={[3.1, 1.13, 2.4]} s={[2.5, 0.06, 0.9]} c="#f6f3ee" />
      <Box p={[3.5, 0.25, -2.4]} s={[1.2, 0.5, 2.2]} c="#8c8f88" />
      <Box p={[4, 0.65, -2.4]} s={[0.3, 0.6, 2.2]} c="#8c8f88" />
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[4.4, 1.9, i * 0.9 - 1]}>
          <boxGeometry args={[0.04, 0.5, 0.4]} />
          <meshStandardMaterial color={['#c46f6a', '#6b4528', '#d8b36a'][i + 1]} />
        </mesh>
      ))}
      <Label text="HAIR SALON LUCE" p={[1.5, 2.6, 4.35]} w={4} color="#5a4130" fixed />
      <Label text="F · 髪を切る・染める" p={[-2.6, 2.3, 0]} w={2.6} h={0.4} color="#5a4130" />
    </>
  );
}
/** 店の中の壁・床・天井。正面の壁は入口の分だけあける（車屋は正面がガラスなので壁なし）。 */
function Shell({ kind }: { kind: Venue }) {
  const b = VENUES[kind],
    w = b.x1 - b.x0,
    d = b.z1 - b.z0,
    h = HEIGHT[kind],
    door = VENUE_DOORS[kind],
    dx = door.x - (b.x0 + b.x1) / 2;
  const fz = -d / 2 + 0.12,
    left = dx - door.width / 2 + w / 2,
    right = w / 2 - (dx + door.width / 2);
  return (
    <>
      <Box p={[0, -0.015, 0]} s={[w, 0.05, d]} c={b.floor} />
      <Box p={[0, h, 0]} s={[w, 0.12, d]} c={kind === 'casino' ? '#26242a' : '#f0f1ed'} />
      {[-1, 1].map((side) => (
        <Box key={side} p={[side * (w / 2 - 0.12), h / 2, 0]} s={[0.15, h, d]} c={b.wall} />
      ))}
      <Box p={[0, h / 2, d / 2 - 0.12]} s={[w, h, 0.15]} c={b.wall} />
      {kind !== 'dealer' && !isBoutique(kind) && (
        <>
          <Box p={[-w / 2 + left / 2, h / 2, fz]} s={[left, h, 0.15]} c={b.wall} />
          <Box p={[w / 2 - right / 2, h / 2, fz]} s={[right, h, 0.15]} c={b.wall} />
          <Box
            p={[dx, (h + door.height) / 2, fz]}
            s={[door.width, h - door.height, 0.15]}
            c={b.wall}
          />
        </>
      )}
      <Box p={[0, 0.15, d / 2 - 0.2]} s={[w, 0.13, 0.07]} c={b.trim} metal={0.5} />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          p={[side * (w / 2 - 0.2), 0.15, 0]}
          s={[0.07, 0.13, d]}
          c={b.trim}
          metal={0.5}
        />
      ))}
    </>
  );
}
const HEIGHT: Record<Venue, number> = {
  casino: 6.4,
  estate: 3.2,
  dealer: 4.5,
  tuner: 4.8,
  exchange: 5,
  salon: 3.4,
  maison: 4.2,
  atelier: 3.6,
  urban: 3.6,
  daily: 3.6,
};
/** 3つの店の売り場はいつも建物の中にある。扉を開ければ外から見え、そのまま歩いて入れる。 */
export function VenueInteriors() {
  const plot = useCurrentPlot();
  return (
    <group
      name="venue-interior"
      position={[CIVIC_SITE.x - plotX(plot), 0, CIVIC_SITE.z - plotZ(plot)]}
    >
      {VENUE_KINDS.map((kind) => {
        const b = VENUES[kind],
          cx = (b.x0 + b.x1) / 2,
          cz = (b.z0 + b.z1) / 2;
        return (
          <group key={kind} position={[cx, 0, cz]} rotation-y={venueRotation(kind)}>
            <VenueInteriorDetail kind={kind} centred>
              <VenueFixtures
                width={b.x1 - b.x0}
                depth={b.z1 - b.z0}
                height={HEIGHT[kind]}
                warm={kind === 'casino' || kind === 'maison' || kind === 'salon'}
              >
                <Shell kind={kind} />
                {(kind === 'casino' || kind === 'estate' || kind === 'exchange') &&
                  VENUE_ACTIONS[kind].map((a) => (
                    <Label
                      key={a.id}
                      text={'F · ' + a.label}
                      p={[
                        a.x,
                        // 取引所は相場ボードに重ならないよう、カウンターの前に出す
                        kind === 'casino' ? 2.2 : kind === 'exchange' ? 0.85 : 2,
                        a.z + 0.25,
                      ]}
                      w={2.5}
                      h={0.4}
                      color={kind === 'estate' ? '#286e6b' : '#ffe5a6'}
                    />
                  ))}
                {kind === 'casino' ? (
                  <>
                    <CasinoInterior />
                    <CasinoDecor />
                  </>
                ) : kind === 'estate' ? (
                  <>
                    <EstateInterior />
                    <EstateDecor />
                  </>
                ) : isBoutique(kind) ? (
                  <BoutiqueInterior id={kind} />
                ) : kind === 'tuner' ? (
                  <TunerInterior />
                ) : kind === 'exchange' ? (
                  <ExchangeInterior />
                ) : kind === 'salon' ? (
                  <SalonInterior />
                ) : (
                  <DealerInterior />
                )}
              </VenueFixtures>
            </VenueInteriorDetail>
          </group>
        );
      })}
    </group>
  );
}
