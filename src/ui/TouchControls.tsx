import { AppIcon, iconText } from './AppIcon';
// スマホ・タブレット用の画面ボタン：歩きモードのスティックと動作ボタン、建築モードのカメラボタン
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { useVehicles } from '../state/vehicles';
import { driveButtons, resetDriveButtons } from '../world/vehicleLogic';
import { useDoors } from '../state/doors';
import { RUN_THRESHOLD, touchCamera, touchMove, walkActions } from '../state/touch';

/** スティックを倒せる半径（px） */
const STICK_RADIUS = 46;
/** スティックの2回タップでジャンプ：1回目は短く触れて離し、この時間（ms）以内にもう一度触れる */
const TAP_MS = 250;
const DOUBLE_TAP_MS = 350;

function Joystick({ driving }: { driving: boolean }) {
  const base = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });
  const downAt = useRef(0);
  const tapAt = useRef(-Infinity);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [jumped, setJumped] = useState(false);
  // ジャンプの案内は最初の6秒だけ（ずっと文字が浮いていると邪魔なので）
  useEffect(() => {
    const t = setTimeout(() => setJumped(true), 6000);
    return () => clearTimeout(t);
  }, []);
  const running = !driving && Math.hypot(knob.x, knob.y) / STICK_RADIUS >= RUN_THRESHOLD;

  const release = () => {
    pointer.current = null;
    touchMove.x = 0;
    touchMove.y = 0;
    setKnob({ x: 0, y: 0 });
  };
  // 指を離した：短く触れて離したなら2回タップの1回目として覚える。
  // window でも受けるので、先に呼ばれた方だけが判定する（どちらから呼ばれてもジャンプが効くように）
  // 時刻はイベントの発生時刻（e.timeStamp）で比べる。画面が重くて処理が遅れてもタップの判定がずれない
  const endRef = useRef<(id: number, at: number) => void>(() => undefined);
  endRef.current = (id: number, now: number) => {
    if (id !== pointer.current) return;
    if (now - downAt.current < TAP_MS) tapAt.current = now;
    release();
  };
  useEffect(() => {
    const reset = () => release();
    const hidden = () => {
      if (document.hidden) release();
    };
    // 指を離したイベントがスティックの要素に届かないことがある（別の指と同時に触ったときなど）。
    // window でも受けて、追っている指が離れたら必ず戻す。
    const pointerEnd = (e: PointerEvent) => endRef.current(e.pointerId, e.timeStamp);
    // タッチイベントは確実に届くので、スティックの上で始まった指が残っていなければ戻す
    const touchEnd = (e: TouchEvent) => {
      if (pointer.current === null) return;
      const el = base.current;
      const stillOn = Array.from(e.touches).some(
        (t) => el && t.target instanceof Node && el.contains(t.target),
      );
      if (!stillOn) endRef.current(pointer.current, e.timeStamp);
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pointerup', pointerEnd, true);
    window.addEventListener('pointercancel', pointerEnd, true);
    window.addEventListener('touchend', touchEnd, true);
    window.addEventListener('touchcancel', touchEnd, true);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pointerup', pointerEnd, true);
      window.removeEventListener('pointercancel', pointerEnd, true);
      window.removeEventListener('touchend', touchEnd, true);
      window.removeEventListener('touchcancel', touchEnd, true);
      release();
    };
  }, []);

  const move = (e: ReactPointerEvent) => {
    let dx = e.clientX - center.current.x;
    let dy = e.clientY - center.current.y;
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) {
      dx = (dx / len) * STICK_RADIUS;
      dy = (dy / len) * STICK_RADIUS;
    }
    touchMove.x = dx / STICK_RADIUS;
    touchMove.y = -dy / STICK_RADIUS;
    setKnob({ x: dx, y: dy });
  };

  return (
    <div
      ref={base}
      className={`joystick${running ? ' running' : ''}`}
      onPointerDown={(e) => {
        // 前の指が離れたことに気づけていなくても、新しくスティックに触った指に切り替える
        if (
          pointer.current !== null &&
          pointer.current !== e.pointerId &&
          e.pointerType !== 'touch'
        )
          return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const r = base.current!.getBoundingClientRect();
        center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        const now = e.timeStamp;
        if (!driving && now - tapAt.current < DOUBLE_TAP_MS) {
          tapAt.current = -Infinity;
          walkActions.jump();
          setJumped(true);
        }
        downAt.current = now;
        move(e);
      }}
      onPointerMove={(e) => e.pointerId === pointer.current && move(e)}
      onPointerUp={(e) => endRef.current(e.pointerId, e.timeStamp)}
      onPointerCancel={(e) => e.pointerId === pointer.current && release()}
      onLostPointerCapture={(e) => e.pointerId === pointer.current && release()}
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      <span className="joystick-hint">
        {driving ? '前後・ハンドル' : running ? '走る' : jumped ? '' : '2回タップでジャンプ'}
      </span>
    </div>
  );
}

/** 押した瞬間に反応するボタン（タップの遅れをなくす） */
function TapButton({
  className,
  onTap,
  children,
  label,
}: {
  className?: string;
  onTap: () => void;
  children: ReactNode;
  label?: string;
}) {
  return (
    <button
      className={`touch-btn ${className ?? ''}`}
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        onTap();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** 押している間だけ効くボタン */
function HoldButton({
  className,
  onHold,
  children,
  label,
}: {
  className?: string;
  onHold: (on: boolean) => void;
  children: ReactNode;
  label: string;
}) {
  const pointer = useRef<number | null>(null);
  const [held, setHeld] = useState(false);
  const release = (e: ReactPointerEvent) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setHeld(false);
    onHold(false);
  };
  return (
    <button
      className={`touch-btn ${className ?? ''}`}
      aria-label={label}
      aria-pressed={held}
      onPointerDown={(e) => {
        e.preventDefault();
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        setHeld(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        onHold(true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** サイドブレーキのレバー */
function HandbrakeIcon() {
  return (
    <svg
      viewBox="0 0 32 32"
      width="26"
      height="26"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    >
      <path d="M6 26h20" />
      <path d="M11 26 L22 8" />
      <rect
        x="18.5"
        y="3.5"
        width="8"
        height="6"
        rx="3"
        transform="rotate(30 22.5 6.5)"
        fill="currentColor"
      />
      <circle cx="11" cy="26" r="2.4" fill="currentColor" />
    </svg>
  );
}

/** 歩きモードの操作：左下のスティック（2回タップでジャンプ）と、右下の建てるボタン（運転中はブレーキ） */
export function TouchWalkControls({ build }: { build: ReactNode }) {
  const driving = useVehicles((s) => s.driving);
  const riding = useVehicles((s) => !!s.riding);
  useEffect(() => {
    resetDriveButtons();
    const hidden = () => {
      if (document.hidden) resetDriveButtons();
    };
    window.addEventListener('blur', resetDriveButtons);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      resetDriveButtons();
      window.removeEventListener('blur', resetDriveButtons);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [driving]);
  const climb = useDoors((s) => s.climb);
  const climbing = useDoors((s) => s.climbing);
  if (riding) return null;
  return (
    <div className="touch-walk">
      {driving ? (
        <>
          <div className="drive-steering" role="group" aria-label="ハンドル">
            <HoldButton
              label="左にハンドルを切る"
              onHold={(on) => {
                driveButtons.left = on;
              }}
            >
              {iconText('←')}
            </HoldButton>
            <HoldButton
              label="右にハンドルを切る"
              onHold={(on) => {
                driveButtons.right = on;
              }}
            >
              {iconText('→')}
            </HoldButton>
          </div>
          <div className="drive-pedals" role="group" aria-label="ペダル">
            <div className="drive-brakes">
              <HoldButton
                label="サイドブレーキ"
                className="drive-handbrake"
                onHold={(on) => {
                  driveButtons.handbrake = on;
                }}
              >
                <HandbrakeIcon />
                <small>サイド</small>
              </HoldButton>
              <HoldButton
                label="ブレーキ"
                className="drive-pedal drive-brake"
                onHold={(on) => {
                  driveButtons.brake = on;
                }}
              >
                <span className="pedal-pad" />
                <span className="pedal-name">
                  ブレーキ<small>長押しでバック</small>
                </span>
              </HoldButton>
            </div>
            <HoldButton
              label="アクセル"
              className="drive-pedal drive-accelerator"
              onHold={(on) => {
                driveButtons.accelerator = on;
              }}
            >
              <span className="pedal-pad" />
              <span className="pedal-name">アクセル</span>
            </HoldButton>
          </div>
        </>
      ) : (
        <Joystick driving={false} />
      )}
      <div className="touch-actions">
        {!driving && (
          <>
            {climb === 'ok' && !climbing && (
              <TapButton className="jump climb" onTap={() => walkActions.jump()}>
                窓から出る
              </TapButton>
            )}
            <div className="touch-build">{build}</div>
          </>
        )}
      </div>
    </div>
  );
}

/** 回転ボタン：1回押すと 30° 回る（短いタップでも向きが分かるように）。押し続けるとそのまま回り続ける */
let turnTimer: ReturnType<typeof setTimeout> | undefined;
function turnHold(dir: 1 | -1, on: boolean) {
  clearTimeout(turnTimer);
  if (!on) {
    touchCamera.turn = 0;
    return;
  }
  touchCamera.turnKick = (dir * Math.PI) / 6;
  turnTimer = setTimeout(() => {
    touchCamera.turn = dir;
  }, 350);
}

export function TouchCameraPad() {
  useEffect(
    () => () => {
      clearTimeout(turnTimer);
      touchCamera.turn = 0;
      touchCamera.turnKick = 0;
      touchCamera.zoom = 0;
    },
    [],
  );
  return (
    <div className="touch-camera">
      <HoldButton label="左に回る" onHold={(on) => turnHold(1, on)}>
        <AppIcon name="orbitLeft" />
      </HoldButton>
      <HoldButton label="右に回る" onHold={(on) => turnHold(-1, on)}>
        <AppIcon name="orbitRight" />
      </HoldButton>
      <HoldButton label="寄る" onHold={(on) => (touchCamera.zoom = on ? 1 : 0)}>
        {iconText('＋')}
      </HoldButton>
      <HoldButton label="離れる" onHold={(on) => (touchCamera.zoom = on ? -1 : 0)}>
        {iconText('－')}
      </HoldButton>
    </div>
  );
}

/** 開け閉めできる下からの引き出し（スマホでは左右のパネルの代わりにこれに入れる） */
export function Sheet({
  title,
  children,
  defaultOpen = false,
  className,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`sheet${open ? ' open' : ''} ${className ?? ''}`}>
      <button className="sheet-head" onClick={() => setOpen(!open)}>
        <span>{iconText(title)}</span>
        <span className="sheet-arrow">{open ? '閉じる' : '開く'}</span>
      </button>
      {open && <div className="sheet-body">{children}</div>}
    </div>
  );
}
