/**
 * Enter construction near the current walking position, keeping its heading.
 * `blocked`: その場所の上空が高い建物の中になるか。なるならカメラを注視点の真上へ寄せて、建物の外に出す。
 */
export function buildCameraPose(
  player: { x: number; y: number; z: number; yaw: number },
  blocked: (x: number, z: number) => boolean = () => false,
) {
  const fx = -Math.sin(player.yaw),
    fz = -Math.cos(player.yaw);
  const target = [player.x + fx * 4, player.y, player.z + fz * 4] as const;
  const back = [10, 7, 4, 2].find((d) => !blocked(target[0] - fx * d, target[2] - fz * d)) ?? 10;
  const position = [target[0] - fx * back, target[1] + 12, target[2] - fz * back] as const;
  return { target, position };
}
