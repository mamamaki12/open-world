// 画面のすみの小さなガイド。はじめはチュートリアルの手順、終わったら「次にやること」（引き受けた依頼の足りない条件）を1行で出す
import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { useEconomy, useCurrentLot } from '../state/economy';
import { useGuide } from '../state/guide';
import { checkQuest, missingText } from '../economy/quests';
import { onlineWorld } from '../session/gate';
import { isTouchDevice, useTouchDevice } from './useTouchDevice';
import {
  tutorialSeen,
  TUTORIAL_STEPS,
  currentStep,
  useHouseTutorial,
} from '../state/houseTutorial';
import { AppIcon, IconLabel, iconText } from './AppIcon';
import './guide.css';

export function tutorialSteps(s: {
  floors: number;
  walls: number;
  door: boolean;
  built: boolean;
  sold: boolean;
}) {
  return [
    { label: '床を置く', hint: '「建てる」→「床」で地面をなぞって、床を張ろう', ok: s.floors > 0 },
    { label: '壁で囲む', hint: '「壁」で床のまわりに壁を4枚立てよう', ok: s.walls >= 4 },
    { label: 'ドアを付ける', hint: '「ドア」で壁をタップして、玄関ドアを付けよう', ok: s.door },
    { label: '着工する', hint: '地図から不動産屋へワープして「着工する」（無料）', ok: s.built },
    {
      label: '売ってみる',
      hint: '工事が終わったら不動産屋で売るか、建築の依頼に納品しよう',
      ok: s.sold,
    },
  ];
}

/** チュートリアルを自動で始める（ひとりで・初回のみ）。いまの手順で押すボタンに点滅する枠を付ける */
export function TutorialDriver() {
  const status = useHouseTutorial((s) => s.status);
  const base = useHouseTutorial((s) => s.base);
  const house = useGame((s) => s.house);
  const tool = useGame((s) => s.tool);
  useEffect(() => {
    const auto = !navigator.webdriver || new URLSearchParams(location.search).has('tutorial');
    // 説明のカードを出せない小さい画面では始めない（guide.css と同じ条件。「もう見た」にもしない）
    const tooSmall =
      !isTouchDevice() && matchMedia('(max-width: 899px), (max-height: 559px)').matches;
    if (auto && !tooSmall && !tutorialSeen() && !onlineWorld()) useHouseTutorial.getState().start();
  }, []);
  const k = currentStep(house, base);
  const want = TUTORIAL_STEPS[k]?.tool;
  useEffect(() => {
    if (status !== 'active' || !want) return;
    const mark = () => {
      document.querySelectorAll('[data-tut-hl]').forEach((e) => e.removeAttribute('data-tut-hl'));
      if (tool === want) return;
      const target =
        document.querySelector<HTMLElement>(`.build-menu [data-tool="${want}"]`) ??
        document.querySelector<HTMLElement>(`.quick-slots [aria-label$=": ${TOOL_NAME[want]}"]`) ??
        document.querySelector<HTMLElement>('.build-fab');
      target?.setAttribute('data-tut-hl', '');
    };
    mark();
    const mo = new MutationObserver(mark);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      document.querySelectorAll('[data-tut-hl]').forEach((e) => e.removeAttribute('data-tut-hl'));
    };
  }, [status, want, tool]);
  return null;
}
const TOOL_NAME: Record<string, string> = {
  floor: '床',
  wall: '壁',
  door: 'ドア',
  window: '窓',
  roof: '屋根',
  furniture: '家具',
};

export function GuideCard() {
  const overlay = useGame((s) => s.overlay);
  // スマホで道具を持って置いている間は、指でなぞる場所をふさがないよう隠す
  const holding = useGame((s) => s.tool !== 'select');
  const touch = useTouchDevice();
  const placing = holding && touch;
  const house = useGame((s) => s.house);
  const lot = useCurrentLot();
  const sold = useEconomy((s) => s.ledger.some((t) => t.label.startsWith('売却')));
  const g = useGuide();
  // スマホでは最初は「今やること」の1行にたたみ、押すと開く（保存しない。出し直すと1行に戻る）。PC は保存した folded に従う
  const [touchOpen, setTouchOpen] = useState(() => useHouseTutorial.getState().status === 'active');
  const folded = touch ? !touchOpen : g.folded;
  const setFolded = (v: boolean) => (touch ? setTouchOpen(!v) : g.setFolded(v));
  const quest = g.activeQuest();
  // 見本の家（最初から建っている分）は数えず、チュートリアルを始めてから増えた分で進める
  const lotId = lot?.id ?? null;
  const count = {
    floors: house.floors.length,
    walls: house.walls.length,
    doors: house.openings.filter((o) => o.kind === 'door').length,
  };
  const start = g.start;
  useEffect(() => {
    if (g.tutorial !== 'active') return;
    // 始めたとき・別の土地に移ったときは今の数から数える。部品を消して減ったら、減った数を新しい起点にする
    if (!start || start.lot !== lotId) g.setStart({ lot: lotId, ...count });
    else if (count.floors < start.floors || count.walls < start.walls || count.doors < start.doors)
      g.setStart({
        lot: lotId,
        floors: Math.min(count.floors, start.floors),
        walls: Math.min(count.walls, start.walls),
        doors: Math.min(count.doors, start.doors),
      });
  });
  const base =
    start && start.lot === lotId
      ? start
      : { floors: count.floors, walls: count.walls, doors: count.doors };
  const steps = useMemo(
    () =>
      tutorialSteps({
        floors: count.floors - base.floors,
        walls: count.walls - base.walls,
        door: count.doors > base.doors,
        built: !!lot?.built || !!lot?.construction || sold || g.delivered > 0,
        sold: sold || g.delivered > 0,
      }),
    [house, base.floors, base.walls, base.doors, lot?.built, lot?.construction, sold, g.delivered],
  );
  const checks = useMemo(
    () => (quest ? checkQuest(quest, house, lot?.location ?? null) : []),
    [quest, house, lot?.location],
  );
  const stepIndex = steps.findIndex((s) => !s.ok);
  useEffect(() => {
    if (g.tutorial === 'active' && stepIndex < 0) useGuide.getState().finishTutorial('done');
  }, [g.tutorial, stepIndex]);
  const ht = useHouseTutorial();
  if (ht.status === 'active' && !overlay && !onlineWorld()) {
    const k = currentStep(house, ht.base);
    const all = k >= TUTORIAL_STEPS.length;
    const st = TUTORIAL_STEPS[Math.min(k, TUTORIAL_STEPS.length - 1)];
    // スマホで道具を持って置いている間は、なぞる場所をふさがないよう1行だけにする
    if (touch && (placing || folded) && !all) {
      return (
        <button
          className="guide-card mini house-tut"
          onClick={() => setTouchOpen(true)}
          aria-expanded={false}
          title="ガイドを開く"
        >
          <AppIcon name="star" />
          <span className="guide-vh">家づくりガイド：</span>
          <span className="guide-count">
            {k + 1}/{TUTORIAL_STEPS.length}
          </span>
          <span className="guide-now">{st.label}</span>
        </button>
      );
    }
    return (
      <div className="guide-card open house-tut" role="status">
        <div className="guide-head">
          <b>
            <AppIcon name="star" />{' '}
            {all ? 'できあがり！' : `家づくり体験 ${k + 1}/${TUTORIAL_STEPS.length}`}
          </b>
          {touch && !all && (
            <button
              className="tool guide-fold"
              onClick={() => setTouchOpen(false)}
              aria-label="ガイドをたたむ"
              title="ガイドをたたむ"
            >
              <AppIcon name="less" />
            </button>
          )}
        </div>
        <div className="guide-body">
          <div className="guide-step">{all ? '小さな家が建ちました' : st.label}</div>
          <div className="guide-hint">
            {all
              ? '好きなように家を作り変えて、不動産屋で着工できます。'
              : touch
                ? st.touch
                : st.pc}
          </div>
          <div className="guide-dots">
            {TUTORIAL_STEPS.map((_, n) => (
              <span key={n} className={n < k ? 'on' : n === k ? 'now' : ''} />
            ))}
          </div>
          {all ? (
            <button className="btn small" onClick={() => ht.finish()}>
              おわる
            </button>
          ) : (
            <button className="guide-skip" onClick={() => ht.skip()} title="チュートリアルを飛ばす">
              <IconLabel icon="close" text="飛ばす" short="飛ばす" />
            </button>
          )}
        </div>
      </div>
    );
  }
  if (overlay || placing || onlineWorld()) return null;
  const open = () => useGame.getState().setOverlay('quests');

  if (g.tutorial === 'active') {
    const i = stepIndex;
    if (i < 0) return null;
    if (folded) {
      return (
        <button
          className="guide-card mini"
          onClick={() => setFolded(false)}
          aria-expanded={false}
          title="ガイドを開く"
        >
          <AppIcon name="star" />
          <span className="guide-vh">ガイド：</span>
          <span className="guide-count">
            {i + 1}/{steps.length}
          </span>
          <span className="guide-now">{steps[i].label}</span>
          <AppIcon name="more" className="guide-caret" />
        </button>
      );
    }
    return (
      <div className="guide-card open" role="status">
        <div className="guide-head">
          <b>
            <AppIcon name="star" /> はじめての家づくり {i + 1}/{steps.length}
          </b>
          <button
            className="tool guide-fold"
            onClick={() => setFolded(true)}
            aria-label="ガイドをたたむ"
            aria-expanded
            title="ガイドをたたむ"
          >
            <AppIcon name="less" />
          </button>
        </div>
        <div className="guide-body">
          <div className="guide-step">{steps[i].label}</div>
          <div className="guide-hint">{steps[i].hint}</div>
          <div className="guide-dots">
            {steps.map((s, k) => (
              <span key={k} className={s.ok ? 'on' : k === i ? 'now' : ''} />
            ))}
          </div>
          <button
            className="guide-skip"
            onClick={() => g.finishTutorial('skipped')}
            title="ガイドを終わる"
          >
            <IconLabel icon="close" text="ガイドを終わる" short="終わる" />
          </button>
        </div>
      </div>
    );
  }
  if (g.folded)
    return (
      <button
        className="guide-card folded"
        onClick={() => g.setFolded(false)}
        aria-label="次にやることを開く"
      >
        {iconText('📋')}
      </button>
    );
  return (
    <div className="guide-card line" role="status">
      <button className="guide-line" onClick={open}>
        {quest ? (
          <>
            <b>
              {iconText('📋')} {quest.title}
            </b>
            <span>{missingText(checks)}</span>
          </>
        ) : (
          <>
            <b>{iconText('📋')} 建築の依頼</b>
            <span>依頼を受けて家を建てると、お礼がもらえます</span>
          </>
        )}
      </button>
      <button
        className="guide-x"
        onClick={() => g.setFolded(true)}
        aria-label="依頼をたたむ"
        title="依頼をたたむ"
      >
        <AppIcon name="less" />
      </button>
    </div>
  );
}
