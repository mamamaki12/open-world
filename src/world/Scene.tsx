import { BuildingDetailProvider } from './BuildingDetail';
import { RemotePlayers } from '../session/RemotePlayers';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { Environment, Grid, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GRID, LOT_D, LOT_W, floorY } from '../building/dimensions';
import { useGame } from '../state/store';
import { autoMinFps, useGraphics, useGraphicsSettings } from '../state/graphics';
import { useInteraction } from '../state/interaction';
import { BuildCamera } from './BuildCamera';
import { DebugBridge } from './DebugBridge';
import { HouseView } from './HouseView';
import { FurnitureLighting } from './FurnitureLighting';
import { PlacementController } from './PlacementController';
import { AimBuilder } from './AimBuilder';
import { TouchFurnitureEdit } from './TouchFurnitureEdit';
import { Player } from './Player';
import { VenueInteriors } from './VenueInteriors';
import { CarFleet } from './CarFleet';
import { Town } from './Town';
import { ClimateLights } from './Climate.tsx';
import { useLotCells } from '../state/economy';
import { isTouchDevice } from '../ui/useTouchDevice';
import { captureHook } from './captureHook';

const CENTER: [number, number, number] = [(LOT_W * GRID) / 2, 0, (LOT_D * GRID) / 2];

/** 最初のカメラ位置。縦長の画面（スマホ縦）は横が狭く家がはみ出すので、画面の縦横比に応じて引く */
function startCameraPosition(): [number, number, number] {
  const aspect =
    typeof window === 'undefined' ? 1.6 : window.innerWidth / Math.max(1, window.innerHeight);
  const pull = Math.min(1.8, Math.max(1, 0.85 / aspect));
  return [CENTER[0] + 13 * pull, 15 * pull, CENTER[2] + 19 * pull];
}

export function Scene() {
  const gfx = useGraphicsSettings();
  const tool = useGame((s) => s.tool);
  const mode = useGame((s) => s.mode);
  const select = useGame((s) => s.select);
  const dragging = useInteraction((s) => s.furnitureDrag !== null || s.buildingDrag !== null);
  // カジノ・不動産のメニューを開いている間は、後ろの世界の描画を止めて軽くする
  const paused = useGame((s) => s.overlay !== null);
  const walking = mode === 'walk';
  // 建築画面で操作がしばらく無いときは描画を間引く（電池と発熱を減らす）
  const idle = useIdleBuild(!walking && !paused);
  const fps = gfx.maxFps || (idle ? IDLE_FPS : 0);
  /** 置くツールか削除ツールを持っている（歩きモードでも建てられる）。削除ツールの左ドラッグは範囲選択に使う */
  const placing = tool !== 'select';
  const building = !walking && placing;

  return (
    <Canvas
      shadows={gfx.shadowSize > 0}
      dpr={gfx.dpr}
      frameloop={paused ? 'never' : fps ? 'demand' : 'always'}
      camera={{ position: startCameraPosition(), fov: 45, near: 0.1, far: 700 }}
      // 自動テスト（webdriver）だけは画素を読むので描画を保存する。ふだんは保存しない（スマホで毎フレームのコピーが要らない）。
      // スマホは解像度が高くギザギザが目立たないのでアンチエイリアスを切る
      gl={{
        antialias: !isTouchDevice(),
        powerPreference: 'high-performance',
        preserveDrawingBuffer: typeof navigator !== 'undefined' && !!navigator.webdriver,
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
      }}
      onPointerMissed={(e) => {
        if (
          e.button === 0 &&
          useGame.getState().tool === 'select' &&
          Date.now() >= useInteraction.getState().ignorePartClickUntil
        )
          select(null);
      }}
    >
      <Environment resolution={gfx.envResolution}>
        <Lightformer
          intensity={1.6}
          position={[0, 10, 0]}
          rotation-x={Math.PI / 2}
          scale={[40, 40, 1]}
          color="#dfe9f5"
        />
        <Lightformer
          intensity={0.8}
          position={[-20, 4, 0]}
          rotation-y={Math.PI / 2}
          scale={[40, 8, 1]}
          color="#f7efe2"
        />
        <Lightformer
          intensity={0.6}
          position={[20, 4, 0]}
          rotation-y={-Math.PI / 2}
          scale={[40, 8, 1]}
          color="#e3ecf7"
        />
        <Lightformer
          intensity={0.5}
          position={[0, -2, 0]}
          rotation-x={-Math.PI / 2}
          scale={[40, 40, 1]}
          color="#c9c3b4"
        />
      </Environment>
      <ClimateLights
        center={CENTER}
        shadowSize={gfx.shadowSize}
        precipitation={gfx.precipitation}
      />
      <FurnitureLighting budget={gfx.lights} />
      {fps > 0 && !paused && <FrameCap fps={fps} />}
      {!paused && <AutoQuality />}
      <BuildShadowThrottle />
      <CaptureBridge />

      <BuildingDetailProvider>
        <Ground />
        <Town />
        <CarFleet />
        <RemotePlayers />
        <VenueInteriors />
        {placing && <LevelGrid />}
        <HouseView />
        {walking && <Player />}
        <PlacementController />
        <AimBuilder />
        <TouchFurnitureEdit />
        {import.meta.env.DEV && <DebugBridge />}

        {/* 歩きモード中も消さずに止めておく（戻ったときに見ていた場所を保つ） */}
        <OrbitControls
          makeDefault
          target={CENTER}
          enabled={!walking && !dragging}
          enableDamping={!placing && !dragging}
          dampingFactor={0.12}
          minDistance={1.2}
          maxDistance={320}
          maxPolarAngle={Math.PI / 2 - 0.02}
          // 移動は地面と平行に。ズームはマウスのある場所へ寄る
          screenSpacePanning={false}
          zoomToCursor
          panSpeed={1.2}
          mouseButtons={{
            LEFT: building ? (-1 as THREE.MOUSE) : THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.PAN,
            RIGHT: building ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
          }}
          // 指：1本でなぞると回転（建てるツールを持っているときは1本指が「置く」なので使わない）、2本で移動・つまんでズーム
          touches={{
            ONE: THREE.TOUCH.ROTATE,
            TWO: THREE.TOUCH.DOLLY_PAN,
          }}
        />
        <BuildCamera />
      </BuildingDetailProvider>
    </Canvas>
  );
}

/**
 * 建築画面では太陽の影の描き直しを間引く。影の元（建てた物・車・人）が変わったときと、0.4秒ごとだけ描く。
 * 毎フレーム描くと描画コールが倍近くになる（建築中の自宅は部品ごとのメッシュのため）。歩き画面は今までどおり毎フレーム。
 */
function BuildShadowThrottle() {
  const gl = useThree((s) => s.gl);
  const building = useGame((s) => s.mode === 'build');
  useEffect(() => {
    if (!building) return;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    const unsub = useGame.subscribe((s, prev) => {
      if (s.house !== prev.house) gl.shadowMap.needsUpdate = true;
    });
    const timer = setInterval(() => {
      gl.shadowMap.needsUpdate = true;
    }, 400);
    return () => {
      unsub();
      clearInterval(timer);
      gl.shadowMap.autoUpdate = true;
      gl.shadowMap.needsUpdate = true;
    };
  }, [building, gl]);
  return null;
}

/** 写真モードが撮る直前に呼べるよう、いまの画面を描き直す関数を登録する */
function CaptureBridge() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    captureHook.render = () => gl.render(scene, camera);
    return () => {
      captureHook.render = () => {};
    };
  }, [gl, scene, camera]);
  return null;
}

/** 画質が自動のとき、描画中の fps を測り、遅ければ1段下げる（最初の3秒は読み込みで遅いので数えない） */
function AutoQuality() {
  const auto = useGraphics((s) => s.auto);
  useEffect(() => {
    if (!auto) return;
    let id = 0,
      start = 0,
      frames = 0,
      prev = 0;
    const WARMUP = 3000,
      WINDOW = 4000;
    const loop = (t: number) => {
      id = requestAnimationFrame(loop);
      // タブが裏に回っていた間などの大きな空き（5秒超）は数え直す。1秒を超える遅いフレームは、まさに下げたい場面なので数える
      if (prev && t - prev > 5000) {
        start = 0;
        frames = 0;
      }
      prev = t;
      if (!start) {
        start = t + WARMUP;
        return;
      }
      if (t < start) return;
      frames++;
      const span = t - start;
      if (span < WINDOW) return;
      const fps = (frames * 1000) / span;
      start = t + WARMUP;
      frames = 0;
      if (fps < autoMinFps()) useGraphics.getState().stepDown();
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [auto]);
  return null;
}

/** 建築画面で操作が無いときの描画の上限（fps） */
const IDLE_FPS = 12;
const IDLE_AFTER_MS = 2000;

/**
 * 建築画面（enabled）で、タッチ・マウス・キー・ホイールの操作が IDLE_AFTER_MS 以上無いと true。
 * 操作が来たら直ちに false に戻る。自動テスト（webdriver）では既定で無効（?gfxIdle=1 で有効）
 */
function useIdleBuild(enabled: boolean): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const off =
      typeof navigator !== 'undefined' &&
      navigator.webdriver &&
      new URLSearchParams(location.search).get('gfxIdle') !== '1';
    if (!enabled || off) {
      setIdle(false);
      return;
    }
    let last = performance.now();
    let isIdle = false;
    const wake = () => {
      last = performance.now();
      if (isIdle) {
        isIdle = false;
        setIdle(false);
      }
    };
    const events = [
      'pointerdown',
      'pointermove',
      'pointerup',
      'wheel',
      'keydown',
      'touchstart',
      'touchmove',
    ];
    for (const e of events) window.addEventListener(e, wake, { passive: true, capture: true });
    const timer = setInterval(() => {
      if (!isIdle && performance.now() - last > IDLE_AFTER_MS) {
        isIdle = true;
        setIdle(true);
      }
    }, 500);
    return () => {
      for (const e of events) window.removeEventListener(e, wake, { capture: true });
      clearInterval(timer);
      setIdle(false);
    };
  }, [enabled]);
  return idle;
}

/** frameloop="demand" のとき、決まった間隔で次の1フレームを描かせる（画質「低」は 30fps まで） */
function FrameCap({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let id = 0,
      last = 0;
    const step = 1000 / fps;
    const loop = (t: number) => {
      id = requestAnimationFrame(loop);
      if (t - last >= step - 2) {
        last = t;
        invalidate();
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [fps, invalidate]);
  return null;
}

/** いま建てている土地（砂利敷き）。草地・道路・ほかの区画は Town が描く */
function Ground() {
  const cells = useLotCells();
  const lotW = cells.w * GRID;
  const lotD = cells.d * GRID;
  return (
    <mesh name="ground" rotation-x={-Math.PI / 2} position={[lotW / 2, 0, lotD / 2]} receiveShadow>
      <planeGeometry args={[lotW, lotD]} />
      <meshStandardMaterial color="#b9b2a3" roughness={1} />
    </mesh>
  );
}

function LevelGrid() {
  const level = useGame((s) => s.activeLevel);
  const cells = useLotCells();
  const lotW = cells.w * GRID;
  const lotD = cells.d * GRID;
  return (
    <Grid
      position={[lotW / 2, floorY(level) + 0.012, lotD / 2]}
      args={[lotW, lotD]}
      cellSize={GRID}
      cellThickness={0.6}
      cellColor="#6f6a60"
      sectionSize={GRID * 2}
      sectionThickness={1.1}
      sectionColor="#3f5f8f"
      fadeDistance={200}
      followCamera={false}
      infiniteGrid={false}
    />
  );
}
