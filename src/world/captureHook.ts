// 写真を撮る直前に 3D を描き直すための窓口（描画の保存 preserveDrawingBuffer をやめたため、描いた直後でないと canvas が空になる）
export const captureHook: { render: () => void } = { render: () => {} };
