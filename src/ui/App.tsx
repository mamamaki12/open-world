import { IconLabel, iconText } from './AppIcon';
import type { IconName } from './AppIcon';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { canPlaceStair } from '../building/rules';
import { sampleHouse } from '../building/sample';
import { emptyHouse } from '../building/types';
import { autosave, loadAutosave, loadSlot, saveSlot, slotInfos } from '../save/storage';
import { useVehicles } from '../state/vehicles';
import { useGame } from '../state/store';
import type { Overlay, Tool } from '../state/store';
import { useInteraction } from '../state/interaction';
import { Scene } from '../world/Scene';
import { Inspector } from './Inspector';
import { EraseSelectionActions, ToolOptions } from './ToolOptions';
import { patchPart } from './edit';
import { WalkHud } from './WalkHud';
import { useLooks } from '../state/looks';
import { WorldActionHud, LandPurchasePanel } from './WorldActionHud';
import { usePhoto } from '../state/photo';
import { GuideCard, TutorialDriver } from './GuideCard';
import { BuildChip, MoneyStatus, useEconomyClock } from './MoneyBar';
import { BuildButton, BuildMenu, EraseButton } from './BuildMenu';
import { DragMeasure } from './DragMeasure';
import { yen } from '../economy/money';
import { useEconomy } from '../state/economy';
import { Sheet, TouchCameraPad, TouchWalkControls } from './TouchControls';
import { useTouchDevice } from './useTouchDevice';
import { walkActions } from '../state/touch';
import { aimActions } from '../state/controls';
import { QuickBar, ControlsPanel, InventoryPanel } from './QuickBar';
import { FurnitureDesigner } from './FurnitureDesigner';
import './game-ui.css';
import { leaveWorld, useSession } from '../session/session';
import { downloadBackup } from '../session/saves';
import { VersionStatus } from './VersionStatus';

// めったに開かない画面は、開くときに読み込む（最初のダウンロードと解析を軽くする）
const DealerPanel = lazy(() => import('./DealerPanel').then((m) => ({ default: m.DealerPanel })));
const BoutiquePanel = lazy(() =>
  import('./BoutiquePanel').then((m) => ({ default: m.BoutiquePanel })),
);
const TunerPanel = lazy(() => import('./TunerPanel').then((m) => ({ default: m.TunerPanel })));
const ExchangePanel = lazy(() =>
  import('./ExchangePanel').then((m) => ({ default: m.ExchangePanel })),
);
const LooksPanel = lazy(() => import('./LooksPanel').then((m) => ({ default: m.LooksPanel })));
const ShopPanel = lazy(() => import('./ShopPanel').then((m) => ({ default: m.ShopPanel })));
const RequestsPanel = lazy(() =>
  import('./RequestsPanel').then((m) => ({ default: m.RequestsPanel })),
);
const QuestPanel = lazy(() => import('./QuestPanel').then((m) => ({ default: m.QuestPanel })));
const BlueprintPanel = lazy(() =>
  import('./BlueprintPanel').then((m) => ({ default: m.BlueprintPanel })),
);
const RankingPanel = lazy(() =>
  import('./RankingPanel').then((m) => ({ default: m.RankingPanel })),
);
const ArcadePanel = lazy(() => import('./ArcadePanel').then((m) => ({ default: m.ArcadePanel })));
const RidePanel = lazy(() => import('./RidePanel').then((m) => ({ default: m.RidePanel })));
const CasinoPanel = lazy(() => import('./CasinoPanel').then((m) => ({ default: m.CasinoPanel })));
const EstatePanel = lazy(() => import('./EstatePanel').then((m) => ({ default: m.EstatePanel })));
const MapPanel = lazy(() => import('./MapPanel').then((m) => ({ default: m.MapPanel })));
const JobsPanel = lazy(() => import('./jobs/JobsPanel').then((m) => ({ default: m.JobsPanel })));
const PhotoMode = lazy(() => import('./PhotoMode').then((m) => ({ default: m.PhotoMode })));

// ツールは数字キーで持ち替える（WASD はカメラ・歩く操作に使う）
const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: 'floor', label: '床', key: '2' },
  { id: 'wall', label: '壁', key: '3' },
  { id: 'door', label: 'ドア', key: '4' },
  { id: 'window', label: '窓', key: '5' },
  { id: 'stair', label: '階段', key: '6' },
  { id: 'roof', label: '屋根', key: '7' },
  { id: 'furniture', label: '家具', key: '8' },
  { id: 'erase', label: '削除', key: '9' },
];

// 起動時：前回の自動セーブがあれば続きから、なければサンプルの家
useGame.setState({ house: loadAutosave() ?? sampleHouse() });

export function App() {
  useKeyboard();
  useAutosave();
  useEconomyClock();
  const driving = useVehicles((s) => s.driving !== null || s.riding !== null);
  const overlay = useGame((s) => s.overlay);
  const touch = useTouchDevice();
  const walking = useGame((s) => s.mode === 'walk');
  const bulkErase = useGame((s) => s.tool === 'erase' && s.eraseMulti);
  const editingFurniture = useGame((s) => s.selection?.kind === 'furniture');
  const photo = usePhoto((s) => s.on);
  const app = useRef<HTMLDivElement>(null);
  useTopBarHeight(app, touch, walking, driving);
  useNoPageZoom(touch);
  // 見た目をまだ作っていなければ、最初に作成画面を出す（前からのセーブも一度だけ）。自動テストのブラウザでは出さない
  useEffect(() => {
    if (!useLooks.getState().created && !navigator.webdriver)
      useGame.getState().setOverlay('looks');
  }, []);
  return (
    <div
      ref={app}
      className={`app ${walking ? 'walk' : 'build'}${touch ? ' touch' : ''}${driving ? ' driving' : ''}${overlay ? ' has-overlay' : ''}${photo ? ' photo-mode' : ''}`}
    >
      <Scene />
      <TutorialDriver />
      {!touch && <TopBar walking={walking} />}
      {touch ? (
        <TouchLayout walking={walking} />
      ) : walking ? (
        <>
          <WalkHud />
          <div className="side right">
            <BuildStatus />
            <GuideCard />
          </div>
          <ControlsHelp />
        </>
      ) : (
        <>
          <div className="side left">
            <ToolOptions />
          </div>
          <div className="side right">
            <BuildStatus />
            <GuideCard />
            {editingFurniture && <Inspector />}
          </div>
          <ControlsHelp />
          <DragMeasure />
        </>
      )}
      {walking && <WorldActionHud />}
      {!touch && walking && bulkErase && !overlay && (
        <div className="side left">
          <div className="panel">
            <EraseSelectionActions />
          </div>
        </div>
      )}
      {walking && <QuickBar />}
      {overlay === 'controls' && <ControlsPanel />}
      {overlay === 'inventory' && <InventoryPanel />}
      <Suspense fallback={null}>
        {overlay === 'dealer' && <DealerPanel />}
        {overlay === 'tuner' && <TunerPanel />}
        {overlay === 'exchange' && <ExchangePanel />}
        {overlay === 'boutique' && <BoutiquePanel />}
        {overlay === 'closet' && <BoutiquePanel closetOnly />}
        {overlay === 'looks' && <LooksPanel mode="create" />}
        {overlay === 'looks-edit' && <LooksPanel mode="edit" />}
        {overlay === 'salon' && <LooksPanel mode="salon" />}
        {overlay === 'land' && <LandPurchasePanel />}
        {overlay === 'shop' && <ShopPanel />}
        {overlay === 'requests' && <RequestsPanel />}
        {overlay === 'quests' && <QuestPanel />}
        {overlay === 'blueprints' && <BlueprintPanel />}
        {overlay === 'ranking' && <RankingPanel />}
        {overlay === 'arcade' && <ArcadePanel />}
        {overlay === 'ride' && <RidePanel />}
        {overlay === 'estate' && <EstatePanel />}
        {overlay === 'casino' && <CasinoPanel />}
        {overlay === 'map' && <MapPanel />}
        {overlay === 'jobs' && <JobsPanel />}
        {photo && <PhotoMode />}
      </Suspense>
      <FurnitureDesigner />
      <Toast />
    </div>
  );
}

/** スマホ・タブレットの画面：上のバーの代わりに小さなボタンを四隅に置き、建築は「建てる」ボタンから大きなメニューで選ぶ */
function TouchLayout({ walking }: { walking: boolean }) {
  const overlay = useGame((s) => s.overlay);
  const tool = useGame((s) => s.tool);
  const setTool = useGame((s) => s.setTool);
  const selected = useGame((s) => s.selection?.kind === 'furniture');
  const bulkErase = useGame((s) => s.tool === 'erase' && s.eraseMulti);
  const label = TOOLS.find((t) => t.id === tool)?.label ?? '';
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  // 歩いているとき（何も持っていない）は、画面には歩く操作と建てるボタンだけを出し、ほかはメニューにしまう。
  // 歩きながら道具を持っているときは、右下のボタンで手ぶらに戻る
  const bare = walking && tool === 'select';
  return (
    <>
      {walking ? <WalkMenu /> : <TouchHud />}
      {!walking && (
        <div className="touch-right">
          <EraseButton />
          <BuildButton
            label={label}
            onOpen={() => setMenu(true)}
            onPutAway={() => {
              useGame.getState().select(null);
              setTool('select');
            }}
          />
          <TouchCameraPad />
        </div>
      )}
      {walking ? (
        <>
          <WalkHud />
          <MapButton />
          {!overlay && !menu && (
            <TouchWalkControls
              build={
                <>
                  <EraseButton />
                  <BuildButton
                    label={label}
                    onOpen={() => (tool === 'select' ? setMenu(true) : setTool('select'))}
                  />
                </>
              }
            />
          )}
        </>
      ) : (
        <div className="touch-dock">
          {selected && (
            <Sheet key="inspector" title="家具の編集" defaultOpen>
              <Inspector />
            </Sheet>
          )}
        </div>
      )}
      {!bare && <ControlsHelp />}
      {!walking && <DragMeasure />}
      {bulkErase && !overlay && !menu && (
        <div className={`touch-dock bulk-erase-dock${walking ? ' walking' : ''}`}>
          <div className="panel">
            <EraseSelectionActions />
          </div>
        </div>
      )}
      {menu && (
        <BuildMenu
          tools={TOOLS.filter((t) => t.id !== 'erase')}
          walking={walking}
          onClose={closeMenu}
        />
      )}
    </>
  );
}

/** 歩いているときの右上の丸い地図ボタン */
function MapButton() {
  const setOverlay = useGame((s) => s.setOverlay);
  const undo = useGame((s) => s.undo),
    redo = useGame((s) => s.redo);
  const canUndo = useGame((s) => s.past.length > 0),
    canRedo = useGame((s) => s.future.length > 0);
  const holding = useGame((s) => s.tool !== 'select');
  return (
    <>
      {/* 道具を持っている間だけ、地図ボタンの左に小さなアイコンで取り消し・やり直し（画面の中央には出さない） */}
      {holding && (
        <div className="touch-history" role="group" aria-label="建築の取り消し・やり直し">
          <button
            disabled={!canUndo}
            onClick={() => {
              aimActions.cancel();
              undo();
            }}
            aria-label="取り消し"
          >
            {iconText('↶')}
          </button>
          <button
            disabled={!canRedo}
            onClick={() => {
              aimActions.cancel();
              redo();
            }}
            aria-label="やり直し"
          >
            {iconText('↷')}
          </button>
        </div>
      )}
      <button className="touch-map" onClick={() => setOverlay('map')} aria-label="町の地図">
        {iconText('🗺️')}
      </button>
    </>
  );
}

function WalkMenu() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const money = useEconomy((s) => s.money);
  const ref = useRef<HTMLDivElement>(null);
  useCloseOutside(open, close, ref);
  return (
    <div className={`touch-hud walk-menu${open ? ' menu-open' : ''}`} ref={ref}>
      <div className="touch-hud-row">
        <button
          className={`tool icon${open ? ' on' : ''}`}
          onClick={() => setOpen(!open)}
          aria-label="メニュー"
          aria-expanded={open}
        >
          {iconText('☰')}
        </button>
        <span className={`touch-cash plain${money < 0 ? ' minus' : ''}`}>{yen(money)}</span>
      </div>
      {!open && <GuideCard />}
      {open && <GameMenu walking close={close} />}
    </div>
  );
}

/** スマホ建築画面の左上：メニューボタン・所持金・取り消し/やり直しだけ。ほかはメニューの中（歩き画面と同じ並び） */
function TouchHud() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const holding = useGame((s) => s.tool !== 'select');
  const undo = useGame((s) => s.undo);
  const redo = useGame((s) => s.redo);
  const canUndo = useGame((s) => s.past.length > 0);
  const canRedo = useGame((s) => s.future.length > 0);
  const money = useEconomy((s) => s.money);
  const ref = useRef<HTMLDivElement>(null);
  useCloseOutside(open, close, ref);
  return (
    <div className={`touch-hud walk-menu build-hud${open ? ' menu-open' : ''}`} ref={ref}>
      <div className="touch-hud-row">
        <button
          className={`tool icon${open ? ' on' : ''}`}
          onClick={() => setOpen(!open)}
          aria-label="メニュー"
          aria-expanded={open}
        >
          {iconText('☰')}
        </button>
        <span className={`touch-cash plain${money < 0 ? ' minus' : ''}`}>{yen(money)}</span>
        <button
          className={`tool icon${holding ? ' history-label' : ''}`}
          disabled={!canUndo}
          onClick={undo}
          aria-label="取り消し"
        >
          {iconText('↶')}
          {holding && <span className="history-text"> 取り消す</span>}
        </button>
        <button
          className={`tool icon${holding ? ' history-label' : ''}`}
          disabled={!canRedo}
          onClick={redo}
          aria-label="やり直し"
        >
          {iconText('↷')}
          {holding && <span className="history-text"> やり直す</span>}
        </button>
      </div>
      {!open && <GuideCard />}
      {open && <GameMenu walking={false} close={close} />}
    </div>
  );
}

/** 開いたメニューは、外を押すか Esc でも閉じる */
function useCloseOutside(open: boolean, close: () => void, ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
    };
  }, [open, close, ref]);
}

/**
 * メニューの中身（スマホの ☰ と PC の「メニュー ▾」で共通）。建築と歩きで同じ見出し・同じ並びにする。
 * 画面にボタンが出ているもの（PC のモード切り替え・建築の取り消し・スマホの歩く画面の地図・PC の視点）は重ねて出さない。画質は操作設定の中、最新版にするはセーブの中だけ。
 */
function GameMenu({ walking, close }: { walking: boolean; close: () => void }) {
  const touch = useTouchDevice();
  const setMode = useGame((s) => s.setMode);
  const setOverlay = useGame((s) => s.setOverlay);
  const undo = useGame((s) => s.undo);
  const canUndo = useGame((s) => s.past.length > 0);
  const item = (icon: IconName, text: string, short: string, run: () => void, disabled = false) => (
    <button
      key={text}
      className="walk-menu-item"
      disabled={disabled}
      onClick={() => {
        close();
        run();
      }}
    >
      <IconLabel icon={icon} text={text} short={short} />
    </button>
  );
  const show = (o: Overlay) => () => setOverlay(o);
  // スマホでセーブの中身を開いたら、ほかの組を隠してメニューの中に出す（後ろのメニューが透けて見えないように）
  const [saving, setSaving] = useState(false);
  const section = (title: string, children: React.ReactNode, status?: React.ReactNode) => (
    <section className="menu-sec" aria-label={title}>
      <div className="menu-head" aria-hidden="true">
        {title}
      </div>
      {status}
      <div className="menu-items">{children}</div>
    </section>
  );
  return (
    <div className={`walk-menu-list game-menu${touch && saving ? ' saving' : ''}`}>
      {section(
        '町へ行く',
        <>
          {touch &&
            (walking
              ? item('hammer', '建築に戻る', '建築', () => setMode('build'))
              : item('walk', '歩いてみる', '歩く', () => setMode('walk')))}
          {!(touch && walking) && item('map', '地図', '地図', show('map'))}
          {touch &&
            walking &&
            item('eye', '視点を切り替え', '視点', () => walkActions.toggleView())}
        </>,
      )}
      {section(
        'かせぐ',
        <>
          {item('briefcase', 'バイト', 'バイト', show('jobs'))}
          {item('book', '建築の依頼', '依頼', show('quests'))}
        </>,
      )}
      {section(
        '家づくり',
        <>
          {item('house', '設計図・階のコピー', '設計図', show('blueprints'))}
          {item('crown', '家のランキング', '順位', show('ranking'))}
          {walking && item('undo', '取り消し', '戻す', undo, !canUndo)}
        </>,
        touch && (
          <div className="walk-menu-status">
            <BuildChip />
          </div>
        ),
      )}
      {section(
        'わたし',
        <>
          {item('camera', '写真を撮る', '写真', () => usePhoto.getState().set({ on: true }))}
          {item('shirt', 'クローゼット', '服', show('closet'))}
          {item('face', '見た目を変える', '見た目', show('looks-edit'))}
        </>,
      )}
      {section(
        '設定・セーブ',
        <>
          {item('settings', '操作設定', '設定', show('controls'))}
          <SaveMenu onOpenChange={setSaving} />
        </>,
      )}
    </div>
  );
}

/** iPhone の Safari はページの拡大を止める指定を無視するので、2本指のつまみで画面ごと拡大されないようにする */
function useNoPageZoom(touch: boolean) {
  useEffect(() => {
    if (!touch) return;
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', stop);
    document.addEventListener('gesturechange', stop);
    return () => {
      document.removeEventListener('gesturestart', stop);
      document.removeEventListener('gesturechange', stop);
    };
  }, [touch]);
}

/** 上のバー（折り返すと高さが変わる）の下端を CSS 変数にして、その下に他の表示を並べる */
function useTopBarHeight(
  app: React.RefObject<HTMLDivElement>,
  touch: boolean,
  walking: boolean,
  driving: boolean,
) {
  useEffect(() => {
    const root = app.current;
    const bars = root ? [...root.querySelectorAll('.topbar, .touch-hud-row')] : [];
    if (!root || bars.length === 0) return;
    const update = () => {
      const top = root.getBoundingClientRect().top;
      const bottom = (sel: string) =>
        Math.ceil((root.querySelector(sel)?.getBoundingClientRect().bottom ?? top) - top);
      root.style.setProperty('--top-h', `${bottom('.topbar')}px`);
      root.style.setProperty(
        '--hud-top',
        `${Math.max(bottom('.topbar'), ...Array.from(root.querySelectorAll('.touch-hud-row'), (b) => Math.ceil(b.getBoundingClientRect().bottom - top)))}px`,
      );
    };
    update();
    const ro = new ResizeObserver(update);
    bars.forEach((b) => ro.observe(b));
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [app, touch, walking, driving]);
}

function ModeButton() {
  const mode = useGame((s) => s.mode);
  const setMode = useGame((s) => s.setMode);
  return (
    <button
      className="tool mode on"
      onClick={(e) => {
        e.currentTarget.blur(); // Space（ジャンプ）でボタンが押し直されないように
        setMode(mode === 'walk' ? 'build' : 'walk');
      }}
      title="Tab キーでも切り替えられます"
    >
      {mode === 'walk' ? '建築に戻る' : '歩いてみる'}
      <span className="kbd-hint">（Tab）</span>
    </button>
  );
}

/** PC の工事中・設計変更ありの表示。上のバーには入れず、右の列（ガイドの上）に出す */
function BuildStatus() {
  return (
    <div className="build-status">
      <BuildChip />
    </div>
  );
}

/** PC の上のバー（1本）：左に所持金、中央にモードの切り替えと道具、右に「メニュー ▾」 */
function TopBar({ walking }: { walking: boolean }) {
  const tool = useGame((s) => s.tool);
  const setTool = useGame((s) => s.setTool);
  const undo = useGame((s) => s.undo);
  const redo = useGame((s) => s.redo);
  const canUndo = useGame((s) => s.past.length > 0);
  const canRedo = useGame((s) => s.future.length > 0);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const menuRef = useRef<HTMLDivElement>(null);
  useCloseOutside(open, close, menuRef);
  return (
    <div className={`topbar${open ? ' menu-open' : ''}`}>
      <MoneyStatus />
      <div className="topbar-center">
        <ModeButton />
        {!walking && (
          <>
            <div className="tools tool-list">
              <button
                className={`tool${tool === 'select' ? ' on' : ''}`}
                onClick={() => {
                  useGame.getState().select(null);
                  setTool('select');
                }}
                title="1 / Esc"
              >
                視点操作
              </button>
              {TOOLS.map((t) => (
                <button
                  key={t.id}
                  className={`tool${tool === t.id ? ' on' : ''}`}
                  onClick={(e) => {
                    e.currentTarget.blur(); // Space（ジャンプ）でボタンが押し直されないように
                    setTool(tool === t.id ? 'select' : t.id); // もう一度押すと手ぶらに戻る
                  }}
                  title={`ショートカット：${t.key}`}
                >
                  <kbd className="key">{t.key}</kbd>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="tools history">
              <button
                className="tool"
                disabled={!canUndo}
                aria-label="取り消し"
                onClick={(e) => {
                  e.currentTarget.blur();
                  undo();
                }}
                title="Ctrl+Z"
              >
                {iconText('↶')}
              </button>
              <button
                className="tool"
                disabled={!canRedo}
                aria-label="やり直し"
                onClick={(e) => {
                  e.currentTarget.blur();
                  redo();
                }}
                title="Ctrl+Y"
              >
                {iconText('↷')}
              </button>
            </div>
          </>
        )}
      </div>
      <div className="topbar-right" ref={menuRef}>
        <button
          className={`tool menu-button${open ? ' on' : ''}`}
          aria-label="メニュー"
          aria-expanded={open}
          onClick={(e) => {
            e.currentTarget.blur();
            setOpen(!open);
          }}
        >
          {iconText('☰')}
          <span aria-hidden="true"> メニュー</span>
          {iconText(' ▾')}
        </button>
        {open && <GameMenu walking={walking} close={close} />}
      </div>
    </div>
  );
}

function SaveMenu({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const [open, setOpenState] = useState(false);
  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };
  const [confirmClear, setConfirmClear] = useState(false);
  const [, refresh] = useState(0);
  const house = useGame((s) => s.house);
  const replaceHouse = useGame((s) => s.replaceHouse);
  const notify = useGame((s) => s.notify);
  // スマホの共有建築中も、ここから開始画面へ戻れるようにする。
  const busy = useSession((s) => s.busy);
  const sessionMessage = useSession((s) => s.message);
  return (
    <div className="save">
      <button
        className="walk-menu-item"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setConfirmClear(false);
        }}
      >
        <IconLabel icon="save" text="セーブ / ロード" short="セーブ" />
      </button>
      {open && (
        <div className="save-menu">
          <p className="info">
            自動セーブされています。別の家を残したいときはスロットに保存します。
          </p>
          {slotInfos().map(({ slot, savedAt }) => (
            <div key={slot} className="slot">
              <span>
                スロット{slot}
                <small>{savedAt ? new Date(savedAt).toLocaleString('ja-JP') : '空き'}</small>
              </span>
              <button
                className="btn small"
                onClick={() => {
                  notify(
                    saveSlot(slot, house)
                      ? `スロット${slot}に保存しました`
                      : '保存できませんでした',
                  );
                  refresh((n) => n + 1);
                }}
              >
                保存
              </button>
              <button
                className="btn small"
                disabled={!savedAt}
                onClick={() => {
                  const h = loadSlot(slot);
                  if (h) {
                    replaceHouse(h);
                    notify(`スロット${slot}を読み込みました`);
                    setOpen(false);
                  }
                }}
              >
                読込
              </button>
            </div>
          ))}
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                replaceHouse(sampleHouse());
                setOpen(false);
              }}
            >
              <IconLabel icon="house" text="サンプルの家" short="見本の家" />
            </button>
            <button
              className="btn danger"
              title="取り消し（Ctrl+Z）で戻せます"
              onClick={() => {
                // 誤操作防止のため2回押しで実行する
                if (!confirmClear) return setConfirmClear(true);
                replaceHouse(emptyHouse());
                setConfirmClear(false);
                setOpen(false);
              }}
            >
              {confirmClear ? 'もう一度押すと全部消します' : '更地にする'}
            </button>
          </div>
          <div className="row">
            <button
              className="btn"
              onClick={downloadBackup}
              title="バックアップ（ファイルに書き出す）"
            >
              <IconLabel icon="save" text="バックアップ" short="書き出し" />
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => void leaveWorld()}
              title="保存して開始画面へ"
            >
              <IconLabel icon="left" text="保存して開始画面へ" short="開始画面" />
            </button>
          </div>
          {sessionMessage && (
            <p className="info" role="status">
              {sessionMessage}
            </p>
          )}
          <VersionStatus />
        </div>
      )}
    </div>
  );
}

function ControlsHelp() {
  const tool = useGame((s) => s.tool);
  const walking = useGame((s) => s.mode === 'walk');
  const building = tool !== 'select' && tool !== 'erase';
  const touch = useTouchDevice();
  let text: string;
  if (tool === 'erase' && !walking) {
    // 削除は1つずつ（範囲では消さない）
    text = touch
      ? 'タップ：1つ消す　なぞる：回す　2本指：移動・ズーム'
      : 'クリック：1つ消す　右ドラッグ：回転';
  } else if (touch) {
    const place =
      tool === 'erase'
        ? 'タップ：消す'
        : tool === 'floor' || tool === 'roof' || tool === 'wall'
          ? 'なぞる：置く'
          : 'タップ：置く';
    if (walking)
      text =
        tool === 'select'
          ? 'スティック：歩く（端まで倒すと走る）　なぞる：見回す'
          : `${place}　${['floor', 'roof', 'wall'].includes(tool) ? '2本指：見回す' : 'なぞる：見回す'}`;
    else
      text =
        building || tool === 'erase'
          ? `${place}　2本指：移動・ズーム`
          : 'タップ：選ぶ　なぞる：回す　2本指：移動・ズーム';
  } else if (walking) {
    text =
      tool === 'select'
        ? '数字キー 2〜9：建てるツールを持つ'
        : `左クリック：${tool === 'erase' ? '消す' : '置く'}　右ドラッグ：見回す　WASD：歩く　1 / Esc：手ぶらに戻る`;
  } else {
    text = `WASD / 矢印：移動　Q / E：回る　${
      building
        ? '右ドラッグ：回転　中ドラッグ / Shift+右ドラッグ：移動'
        : '左ドラッグ：回転　右ドラッグ：移動'
    }　ホイール：ズーム`;
  }
  // スマホでは画面が狭いので、道具やモードを変えたときだけ少しの間出して消す
  const [faded, setFaded] = useState(false);
  useEffect(() => {
    setFaded(false);
    if (!touch) return;
    const t = setTimeout(() => setFaded(true), 6000);
    return () => clearTimeout(t);
  }, [text, touch]);
  // 「　」で区切った操作ごとに折り返す（途中で折れて読みにくくならないように）
  return (
    <div className={`controls-help${faded ? ' faded' : ''}`}>
      {text.split('　').map((t) => (
        <span key={t}>{t}</span>
      ))}
    </div>
  );
}

function Toast() {
  const message = useGame((s) => s.message);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!message) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 2500);
    return () => clearTimeout(t);
  }, [message]);
  if (!message || !visible) return null;
  return <div className="toast">{iconText(message.text)}</div>;
}

function useAutosave() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = useGame.subscribe((s, prev) => {
      if ((s.house === prev.house && !(prev.dragBase && !s.dragBase)) || s.dragBase) return;
      clearTimeout(timer);
      timer = setTimeout(() => autosave(useGame.getState().house), 400);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);
}

function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'SELECT' ||
        target.tagName === 'TEXTAREA'
      )
        return;
      const s = useGame.getState();
      // 不動産屋・カジノを開いている間はゲームのキー操作を止める（Esc で閉じるのはメニュー側）
      if (s.overlay) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        s.setMode(s.mode === 'walk' ? 'build' : 'walk');
        return;
      }
      // 歩く・カメラを動かすキー（WASD など）はプレイヤー側・カメラ側で受ける
      const walking = s.mode === 'walk';
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
        return;
      }
      if (ctrl) return;
      if (e.code === 'KeyB' && walking) {
        e.preventDefault();
        s.setOverlay('inventory');
        return;
      }
      if (e.code === 'KeyM') {
        s.setOverlay('map');
        return;
      }
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (digit) {
        if (digit[1] === '1') {
          s.select(null);
          s.setTool('select');
          return;
        }
        const t = TOOLS.find((x) => x.key === digit[1]);
        // 持っているツールの数字をもう一度押すと手ぶら（選択）に戻る
        if (t) s.setTool(walking ? t.id : t.id === s.tool ? 'select' : t.id);
        return;
      }
      if (e.key === 'Escape') {
        s.select(null);
        s.setTool('select');
        return;
      }
      if (walking) {
        // 歩きながらでも、置く前の階段・家具の向きは R で変えられる
        if (e.code === 'KeyR') {
          if (s.tool === 'stair') {
            const ui = useInteraction.getState();
            ui.setStairRot(((ui.stairRot + 1) % 4) as 0 | 1 | 2 | 3);
          } else if (s.tool === 'furniture') {
            s.setDefaults({ furnitureRotation: (s.defaults.furnitureRotation + 90) % 360 });
          }
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (s.marked.length) s.deleteMarked();
        else s.deleteSelected();
        return;
      }
      const sel = s.selection;
      if (e.key.toLowerCase() === 'r') {
        if (s.tool === 'stair') {
          const ui = useInteraction.getState();
          ui.setStairRot(((ui.stairRot + 1) % 4) as 0 | 1 | 2 | 3);
        } else if (s.tool === 'furniture') {
          s.setDefaults({ furnitureRotation: (s.defaults.furnitureRotation + 90) % 360 });
        } else if (sel?.kind === 'furniture') {
          const f = s.house.furniture.find((p) => p.id === sel.id);
          if (f && !f.wallMount)
            patchPart('furniture', f.id, { rotation: (f.rotation + 90) % 360 });
        } else if (sel?.kind === 'stair') {
          const st = s.house.stairs.find((p) => p.id === sel.id);
          if (st) {
            const rot = ((st.rot + 1) % 4) as 0 | 1 | 2 | 3;
            const err = canPlaceStair(s.house, { level: st.level, x: st.x, z: st.z, rot }, st.id);
            if (err) s.notify(err);
            else patchPart('stair', st.id, { rot });
          }
        }
        return;
      }
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-0.05, 0],
        ArrowRight: [0.05, 0],
        ArrowUp: [0, -0.05],
        ArrowDown: [0, 0.05],
      };
      if (arrows[e.key] && sel?.kind === 'furniture') {
        e.preventDefault();
        const f = s.house.furniture.find((p) => p.id === sel.id);
        if (f && !f.wallMount) {
          const [dx, dz] = arrows[e.key];
          patchPart('furniture', f.id, { x: +(f.x + dx).toFixed(3), z: +(f.z + dz).toFixed(3) });
        }
        return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
