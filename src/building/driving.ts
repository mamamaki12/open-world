import type { CarDef } from '../catalog/cars';

export interface DrivePose {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  wheelSpin: number;
  braking: boolean;
  slipAngle?: number;
  handbraking?: boolean;
  drifting?: boolean;
  reverseHold?: number;
}
export interface DriveInput {
  throttle: number;
  steering: number;
  brake: boolean;
  buttonSteering?: boolean;
  handbrake?: boolean;
  reverseOnBrake?: boolean;
}
export function carSamples(p: Pick<DrivePose, 'x' | 'z' | 'yaw'>, def: CarDef) {
  return [-1, 0, 1].map((end) => ({
    x: p.x - (Math.sin(p.yaw) * end * (def.length - def.width)) / 2,
    z: p.z - (Math.cos(p.yaw) * end * (def.length - def.width)) / 2,
  }));
}
/** 切れ角の上限(rad)。止まっているときは0.5、時速50kmで約0.15。grip はカスタム（足回り・ウィング）での高速の曲がりやすさ。 */
export function maxSteer(speed: number, grip = 1) {
  return 0.5 / (1 + Math.abs(speed) / (6 * grip));
}
/** 自転車モデル。短い刻みで車幅を含む当たり判定を行い、壁のすり抜けを防ぐ。 */
export function integrateDrive(
  p: DrivePose,
  input: DriveInput,
  elapsed: number,
  def: CarDef & { grip?: number },
  blocked: (pose: DrivePose) => boolean,
) {
  const steps = Math.max(1, Math.ceil(Math.min(elapsed, 0.25) / 0.008));
  const dt = Math.min(elapsed, 0.25) / steps;
  for (let i = 0; i < steps; i++) {
    // 速いほど切れ角を小さくし、ハンドルはゆっくり切る・戻す（効きすぎないように）
    const loose = !!input.handbrake && p.speed > 3;
    // サイドブレーキで後輪を滑らせている間は、ハンドルを大きく切れる（ドリフトのきっかけ）
    const lock = Math.min(
      0.7,
      maxSteer(p.speed, def.grip) * (input.buttonSteering ? 1.6 : 1) * (loose ? 1.4 : 1),
    );
    const rate = input.steering ? (input.buttonSteering ? 3.6 : 2.2) : 4;
    p.steer += (input.steering * lock - p.steer) * Math.min(1, dt * rate);
    p.handbraking = !!input.handbrake;
    const reversePedal =
      !!input.reverseOnBrake && input.brake && !input.handbrake && input.throttle === 0;
    p.reverseHold = reversePedal && p.speed <= 0 ? (p.reverseHold ?? 0) + dt : 0;
    const reversing = reversePedal && p.reverseHold >= 0.35;
    p.braking =
      (input.brake && !reversing) || !!input.handbrake || input.throttle * p.speed < -0.05;
    if (reversing) {
      p.speed -= def.power * dt;
    } else if (input.brake || input.handbrake) {
      // 通常ブレーキは穏やかに。高速のサイドブレーキは後輪を滑らせ、低速では停車用に効く。
      p.speed *= Math.exp(-dt * (input.brake ? 3 : loose ? 0.7 : 6));
      if (Math.abs(p.speed) < 0.06) p.speed = 0;
    } else if (input.throttle) {
      p.speed += input.throttle * (p.braking ? 9 : def.power) * dt;
    } else {
      const drag = (0.7 + Math.abs(p.speed) * 0.13) * dt;
      p.speed = Math.sign(p.speed) * Math.max(0, Math.abs(p.speed) - drag);
    }
    p.speed = Math.max(-def.reverseSpeed, Math.min(def.maxSpeed, p.speed));
    const turn = (-p.speed / def.wheelbase) * Math.tan(p.steer) * dt * (loose ? 1.9 : 1);
    const yaw = p.yaw + turn;
    // 車体は先に向きを変え、移動方向は遅れて追いつく。解放するとタイヤのグリップが戻る。
    // サイドブレーキを離してもアクセルとハンドルを続ければ、滑りは少しずつしか戻らない（ドリフトを続けられる）
    const holding = input.throttle > 0 && input.steering !== 0 && Math.abs(p.slipAngle ?? 0) > 0.08;
    const slip = Math.max(
      -0.85,
      Math.min(
        0.85,
        ((p.slipAngle ?? 0) + (loose ? turn : 0)) *
          Math.exp(-dt * (loose ? 0.45 : (holding ? 1.2 : 4) * (def.grip ?? 1))),
      ),
    );
    const travelYaw = yaw - slip;
    const next = {
      ...p,
      yaw,
      x: p.x - Math.sin(travelYaw) * p.speed * dt,
      z: p.z - Math.cos(travelYaw) * p.speed * dt,
    };
    if (blocked(next)) {
      p.speed = 0;
      p.slipAngle = 0;
      p.drifting = false;
      p.reverseHold = 0;
      continue;
    }
    p.x = next.x;
    p.z = next.z;
    p.yaw = next.yaw;
    p.slipAngle = p.speed === 0 ? 0 : slip;
    p.drifting = Math.abs(p.slipAngle) > 0.08 && Math.abs(p.speed) > 1;
    p.wheelSpin += (p.speed * dt) / def.wheel;
  }
}
