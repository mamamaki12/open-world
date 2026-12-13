import { iconText } from './AppIcon';
// 左のパネル：いま持っているツールで置くパーツの種類・素材・色を選ぶ
import { FURNITURE, PANEL_COLORS, SASH_COLORS, getFurniture, openingsOf } from '../catalog';
import { useDesigns } from '../catalog/designs';
import { openDesigner } from './designer';
import { ROOF_TYPE_NAMES } from '../building/roof';
import type { FloorKind, RoofType, StairRail, WallHeight } from '../building/types';
import { useGame } from '../state/store';
import type { Tool } from '../state/store';
import { useInteraction } from '../state/interaction';
import { FinishPicker, NamedSwatches, SashPicker } from './FinishPicker';
import { furnitureThumb } from './thumbnails';
import { useState } from 'react';
import type { FurnitureDef } from '../catalog';
import { useTouchDevice } from './useTouchDevice';

export const TOOL_HELP: Record<Tool, string> = {
  select:
    '道具をしまっています。ドラッグで視点を操作し、上の道具から床・壁などを選んで建ててください。',
  floor:
    'ドラッグで床を張ります（1マス = 910mm）。床の上から外へなぞると、同じ階の床を延長します。重なる部分はそのまま残り、まだ床のない部分だけを追加します。壁の上からは一つ上の階に張れます。',
  wall: 'マス目の線に沿ってドラッグして壁を立てます。床のない側が外壁になります。高さは腰壁・地面から建つ塀・目隠し塀も選べます。',
  door: '壁の上にマウスを当てて、クリックでドアを付けます。',
  window: '壁の上にマウスを当てて、クリックで窓を付けます。',
  stair:
    '1階でクリックすると2階へ上がる階段を置きます（幅1マス × 長さ4マス）。R キーで向きを変えます。手すりは なし・左・右・両側 から選べます。',
  roof: '屋根を載せる範囲をドラッグします。範囲の下にあるいちばん上の階の壁に載ります。',
  furniture:
    'クリックで家具を置きます。10cm刻みで動き、近くの家具の中心・端に自動で揃います。Shift を押すと5cmで微調整。R キーで90度回します。',
  erase:
    'クリックしたパーツを消します。ドラッグで範囲を囲むと、その中のものをまとめて選んで一度に消せます（視点の回転は右ドラッグ）。',
};

/** 指で操作するときの説明 */
const TOUCH_TOOL_HELP: Record<Tool, string> = {
  select: '道具をしまっています。なぞって視点を回し、建築メニューから道具を選んで建ててください。',
  floor:
    '床の上から外へなぞると、同じ階で床を延長します。重なる部分は残し、まだ床のない部分だけを追加します（1マス = 910mm）。壁の上からは一つ上の階に張れます。',
  wall: 'マス目の線に沿って指でなぞって壁を立てます。床のない側が外壁になります。「塀」は地面から立ち上がります。',
  door: '壁をタップするとドアを付けます。',
  window: '壁をタップすると窓を付けます。',
  stair:
    '1階をタップすると2階へ上がる階段を置きます（幅1マス × 長さ4マス）。下のボタンで向きを変えます。',
  roof: '屋根を載せる範囲を指でなぞります。範囲の下にあるいちばん上の階の壁に載ります。',
  furniture:
    'タップで家具を置きます。10cm刻みで動き、近くの家具の中心・端に自動で揃います。配置後は5cm移動ボタンで微調整できます。',
  erase:
    'タップしたパーツを消します。なぞって範囲を囲むと、その中のものをまとめて選んで一度に消せます（視点は2本指）。',
};

/**
 * onPicked：スマホの建築メニューで、選んだだけで決まるもの（家具）を選んだときに呼ぶ。メニューを閉じて決定にする。
 * 床・壁・屋根・階段・ドア・窓は色や素材も選ぶので呼ばない（決定ボタンで閉じる）。
 */
export function ToolOptions({
  showHelp = true,
  onPicked,
}: { showHelp?: boolean; onPicked?: () => void } = {}) {
  const touch = useTouchDevice();
  const tool = useGame((s) => s.tool);
  const d = useGame((s) => s.defaults);
  const set = useGame((s) => s.setDefaults);
  const eraseMulti = useGame((s) => s.eraseMulti);
  const stairRot = useInteraction((s) => s.stairRot);

  // 家具を選んだらすぐ決定。表札は文字を入れるので閉じない
  const pickFurniture = (furnitureType: string) => {
    set({ furnitureType });
    if (!getFurniture(furnitureType).label) onPicked?.();
  };

  let body = null;
  switch (tool) {
    case 'select':
      break;
    case 'floor':
      body = (
        <>
          <FloorKindButtons value={d.floorKind} onChange={(floorKind) => set({ floorKind })} />
          {d.floorKind === 'terrace' ? (
            <FinishPicker
              label="テラスの床材"
              category="floor"
              value={d.terrace}
              onChange={(terrace) => set({ terrace })}
            />
          ) : (
            <FinishPicker
              label="床材"
              category="floor"
              value={d.floor}
              onChange={(floor) => set({ floor })}
            />
          )}
        </>
      );
      break;
    case 'wall':
      body = (
        <>
          <WallHeightButtons value={d.wallHeight} onChange={(wallHeight) => set({ wallHeight })} />
          <FinishPicker
            label="外壁材"
            category="exterior"
            value={d.wallExterior}
            onChange={(wallExterior) => set({ wallExterior })}
          />
          <FinishPicker
            label="内装"
            category="interior"
            value={d.wallInterior}
            onChange={(wallInterior) => set({ wallInterior })}
          />
        </>
      );
      break;
    case 'door':
    case 'window': {
      const kind = tool;
      const current = kind === 'door' ? d.doorType : d.windowType;
      body = (
        <>
          <div className="field">
            <div className="field-label">{kind === 'door' ? 'ドアの種類' : '窓の種類'}</div>
            <div className="choice-list">
              {openingsOf(kind).map((o) => (
                <button
                  key={o.id}
                  className={`choice${o.id === current ? ' on' : ''}`}
                  onClick={() => set(kind === 'door' ? { doorType: o.id } : { windowType: o.id })}
                >
                  <span>{o.name}</span>
                  <small>
                    幅{Math.round(o.width * 1000)}
                    {iconText(' × 高さ')}
                    {Math.round(o.height * 1000)}
                  </small>
                </button>
              ))}
            </div>
          </div>
          {kind === 'window' && (
            <SashPicker
              value={d.sashType}
              color={d.sashColor}
              onChange={(sashType) => set({ sashType })}
            />
          )}
          <NamedSwatches
            label="サッシ・枠の色"
            colors={SASH_COLORS}
            value={d.sashColor}
            onChange={(sashColor) => set({ sashColor })}
          />
          {kind === 'door' && (
            <NamedSwatches
              label="扉の色"
              colors={PANEL_COLORS}
              value={d.panelColor}
              onChange={(panelColor) => set({ panelColor })}
            />
          )}
        </>
      );
      break;
    }
    case 'stair':
      body = (
        <>
          <StairShapeButtons value={d.stairShape} onChange={(stairShape) => set({ stairShape })} />
          <StairRailButtons value={d.stairRail} onChange={(stairRail) => set({ stairRail })} />
          <FinishPicker
            label="踏み板"
            category="wood"
            value={d.stairFinish}
            onChange={(stairFinish) => set({ stairFinish })}
          />
          <button
            className="btn"
            onClick={() =>
              useInteraction.getState().setStairRot(((stairRot + 1) % 4) as 0 | 1 | 2 | 3)
            }
          >
            向きを変える<span className="kbd-hint">（R）</span>
          </button>
        </>
      );
      break;
    case 'roof':
      body = (
        <>
          <RoofTypeButtons value={d.roofType} onChange={(roofType) => set({ roofType })} />
          {d.roofType !== 'flat' && (
            <>
              <Slider
                label="勾配"
                unit="寸"
                min={1}
                max={8}
                step={0.5}
                value={d.roofPitch}
                onChange={(roofPitch) => set({ roofPitch })}
              />
              <Slider
                label="軒の出"
                unit="mm"
                min={0}
                max={0.9}
                step={0.05}
                scale={1000}
                value={d.roofOverhang}
                onChange={(roofOverhang) => set({ roofOverhang })}
              />
              <FinishPicker
                label="屋根材"
                category="roof"
                value={d.roofFinish}
                onChange={(roofFinish) => set({ roofFinish })}
              />
            </>
          )}
        </>
      );
      break;
    case 'erase':
      body = <EraseOptions />;
      break;
    case 'furniture':
      body = (
        <div className="field">
          {getFurniture(d.furnitureType).label && (
            <NameplateInput
              value={d.nameplateText}
              onChange={(nameplateText) => set({ nameplateText })}
            />
          )}
          <FurnitureCatalog current={d.furnitureType} onPick={pickFurniture} />
          <button
            className="btn"
            onClick={() => set({ furnitureRotation: (d.furnitureRotation + 90) % 360 })}
          >
            向きを変える<span className="kbd-hint">（R）</span>：{d.furnitureRotation}°
          </button>
        </div>
      );
      break;
  }

  return (
    <div className="panel tool-options">
      {showHelp && (
        <>
          <p className="help">
            {touch && tool === 'erase' && !eraseMulti
              ? 'タップしたパーツを1つずつ消します。削除ボタンをもう一度押すと元に戻ります。1本指でなぞると視点を回せます。'
              : (touch ? TOUCH_TOOL_HELP : TOOL_HELP)[tool]}
          </p>
          {touch && (tool === 'wall' || tool === 'floor') && (
            <p className="info">
              真上から指の位置に合わせて配置します。2本指で移動・ズームできます。
            </p>
          )}
          {tool === 'furniture' && d.furnitureType === 'nameplate' && (
            <p className="info">
              表示する文字を入力し、取り付けたい壁面をタップしてください。壁の手前側に固定します。
            </p>
          )}
          {tool === 'furniture' && getFurniture(d.furnitureType).light && (
            <p className="info">
              {getFurniture(d.furnitureType).mount
                ? '取り付けたい壁面をタップしてください。窓・ドアを避けて壁に固定し、配置後に高さを調整できます。'
                : getFurniture(d.furnitureType).ceiling
                  ? '天井のある部屋の床を選ぶと、その真上の天井に取り付けます。上階でも使えます。'
                  : '地面や床をタップして置けます。夜や室内を暖かい光で照らします。'}
            </p>
          )}
          {tool === 'furniture' && getFurniture(d.furnitureType).grounded && (
            <p className="info">
              地面基準のガレージ建材です。Rまたは向き変更で回転。車庫の入口は+Z側です。柱・壁・屋根・舗装を組み合わせて広げられます。
            </p>
          )}
        </>
      )}
      {body}
    </div>
  );
}

export function NameplateInput({
  value = '',
  onChange,
}: {
  value?: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="field">
      <div className="field-label">表札の文字（自由入力）</div>
      <input
        aria-label="表札に表示する文字"
        type="text"
        value={value}
        maxLength={24}
        placeholder="例：山田 / YAMADA"
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      <output className="info" aria-live="polite">
        表示：{value || '（文字なし）'}
      </output>
      <small className="info">
        日本語・英字・数字など24文字まで。配置後も表札を選ぶと変更できます。
      </small>
    </label>
  );
}

function EraseOptions() {
  return (
    <p className="info">パーツを1つずつ選んで消します。削除ボタンをもう一度押すと元に戻ります。</p>
  );
}

/** 選んだ後も画面に残し、建築メニューを開き直さず確定できる。 */
export function EraseSelectionActions() {
  const count = useGame((s) => s.marked.length);
  const walking = useGame((s) => s.mode === 'walk');
  const touch = useTouchDevice();
  return (
    <section aria-label="まとめて削除の選択" className="erase-selection-actions">
      <p className="info">
        {walking
          ? '狙ったパーツを選ぶ・外す。'
          : touch
            ? 'タップで選ぶ・外す。なぞって範囲で選ぶ（全階）。'
            : 'クリックで選ぶ・外す。ドラッグで範囲選択（全階）。'}
      </p>
      <p className="info" role="status">
        選んだもの：<b>{count}</b> 個
      </p>
      <div className="row">
        <button
          className="btn danger"
          disabled={!count}
          onClick={() => useGame.getState().deleteMarked()}
        >
          まとめて削除{!touch && !walking && <span className="kbd-hint">（Delete）</span>}
        </button>
        <button className="btn" disabled={!count} onClick={() => useGame.getState().clearMarks()}>
          選び直す
        </button>
      </div>
    </section>
  );
}

const FLOOR_KIND_NAMES: Record<FloorKind, string> = { room: '部屋の床', terrace: 'テラス' };

export function FloorKindButtons({
  value = 'room',
  onChange,
}: {
  value?: FloorKind;
  onChange: (k: FloorKind) => void;
}) {
  return (
    <div className="field">
      <div className="field-label">床の種類</div>
      <div className="seg">
        {(Object.keys(FLOOR_KIND_NAMES) as FloorKind[]).map((k) => (
          <button key={k} className={k === value ? 'on' : ''} onClick={() => onChange(k)}>
            {iconText(FLOOR_KIND_NAMES[k])}
          </button>
        ))}
      </div>
    </div>
  );
}

const WALL_HEIGHT_NAMES: Record<WallHeight, string> = {
  full: '壁 2,900mm',
  half: '腰壁 1,450mm',
  fence: '塀 1,200mm（地面から）',
  privacyFence: '目隠し塀 1,800mm（地面から）',
};

export function WallHeightButtons({
  value = 'full',
  onChange,
}: {
  value?: WallHeight;
  onChange: (h: WallHeight) => void;
}) {
  return (
    <div className="field">
      <div className="field-label">壁・塀の種類</div>
      <div className="choice-list">
        {(Object.keys(WALL_HEIGHT_NAMES) as WallHeight[]).map((h) => (
          <button
            key={h}
            className={`choice${h === value ? ' on' : ''}`}
            onClick={() => onChange(h)}
          >
            {iconText(WALL_HEIGHT_NAMES[h])}
          </button>
        ))}
      </div>
    </div>
  );
}

const STAIR_RAIL_NAMES: Record<StairRail, string> = {
  none: 'なし',
  left: '左',
  right: '右',
  both: '両側',
};

export function StairShapeButtons({
  value = 'straight',
  onChange,
}: {
  value?: import('../building/types').StairShape;
  onChange: (shape: import('../building/types').StairShape) => void;
}) {
  const shapes = [
    ['straight', '直階段', '1×4マス'],
    ['compact', 'コンパクト', '1×3マス'],
    ['l', 'L字＋踊り場', '3×3マス'],
    ['u', '折り返し＋踊り場', '2×3マス'],
  ] as const;
  return (
    <div className="field">
      <div className="field-label">階段の形・サイズ</div>
      <div className="choice-list">
        {shapes.map(([shape, label, size]) => (
          <button
            key={shape}
            className={`choice${shape === value ? ' on' : ''}`}
            onClick={() => onChange(shape)}
          >
            <span>{iconText(label)}</span>
            <small>{size}</small>
          </button>
        ))}
      </div>
      <p className="info">L字・折り返しは途中に水平な踊り場があり、そこで方向を変えて上れます。</p>
    </div>
  );
}

export function StairRailButtons({
  value = 'left',
  onChange,
}: {
  value?: StairRail;
  onChange: (r: StairRail) => void;
}) {
  return (
    <div className="field">
      <div className="field-label">手すり（上る向きに見て）</div>
      <div className="seg">
        {(Object.keys(STAIR_RAIL_NAMES) as StairRail[]).map((r) => (
          <button key={r} className={r === value ? 'on' : ''} onClick={() => onChange(r)}>
            {iconText(STAIR_RAIL_NAMES[r])}
          </button>
        ))}
      </div>
    </div>
  );
}

export function RoofTypeButtons({
  value,
  onChange,
}: {
  value: RoofType;
  onChange: (t: RoofType) => void;
}) {
  return (
    <div className="field">
      <div className="field-label">屋根の形</div>
      <div className="seg">
        {(Object.keys(ROOF_TYPE_NAMES) as RoofType[]).map((t) => (
          <button key={t} className={t === value ? 'on' : ''} onClick={() => onChange(t)}>
            {iconText(ROOF_TYPE_NAMES[t])}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Slider({
  label,
  unit,
  min,
  max,
  step,
  value,
  onChange,
  scale = 1,
}: {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  scale?: number;
}) {
  return (
    <div className="field">
      <div className="field-label">
        {iconText(label)}：{+(value * scale).toFixed(1)}
        {unit}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
    </div>
  );
}

type FurnitureGroup = 'all' | 'mine' | 'indoor' | 'lighting' | 'outdoor';
const FURNITURE_GROUPS: { id: FurnitureGroup; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'indoor', label: '家の中' },
  { id: 'lighting', label: '照明' },
  { id: 'outdoor', label: '外構・庭' },
  { id: 'mine', label: '自分のデザイン' },
];

/** 家具の一覧：分類の札で絞り込み、前から見た小さな絵つきの札を並べる。選んだものは太い枠とチェック */
function FurnitureCatalog({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  const designs = useDesigns((s) => s.designs);
  const [group, setGroup] = useState<FurnitureGroup>('all');
  const sections: [FurnitureGroup, string, FurnitureDef[]][] = [
    ['outdoor', '外構・ガレージ・庭', FURNITURE.filter((f) => f.category === 'outdoor')],
    ['lighting', '照明', FURNITURE.filter((f) => f.category === 'lighting')],
    ['indoor', '家の中', FURNITURE.filter((f) => !f.category)],
  ];
  const item = (f: FurnitureDef, extra?: React.ReactNode) => (
    <button
      key={f.id}
      className={`choice furniture-item${f.id === current ? ' on' : ''}`}
      aria-pressed={f.id === current}
      onClick={() => onPick(f.id)}
    >
      <span className="furniture-name">{f.name}</span>
      <img className="furniture-thumb" src={furnitureThumb(f)} alt="" />
      {extra}
    </button>
  );
  return (
    <>
      <div className="furniture-groups" role="group" aria-label="家具の分類">
        {FURNITURE_GROUPS.map((g) => (
          <button
            key={g.id}
            className={`furniture-group${g.id === group ? ' on' : ''}`}
            aria-pressed={g.id === group}
            onClick={() => setGroup(g.id)}
          >
            {g.label}
          </button>
        ))}
      </div>
      {(group === 'all' || group === 'mine') && (
        <div>
          <div className="field-label">自分でデザインした家具</div>
          <div className="choice-list furniture-grid">
            {designs.map((f) =>
              item(
                f,
                <small
                  className="furniture-edit"
                  onClick={(e) => {
                    e.stopPropagation();
                    openDesigner(f);
                  }}
                >
                  編集
                </small>,
              ),
            )}
            <button className="choice furniture-new" onClick={() => openDesigner()}>
              <span>{iconText('＋ 家具をデザインする')}</span>
            </button>
          </div>
        </div>
      )}
      {sections
        .filter(([id]) => group === 'all' || group === id)
        .map(([id, label, items]) => (
          <div key={id}>
            <div className="field-label">{iconText(label)}</div>
            <div className="choice-list furniture-grid">{items.map((f) => item(f))}</div>
          </div>
        ))}
    </>
  );
}
