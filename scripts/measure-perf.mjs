// 負荷の計測：歩きモードで数秒描き、1フレームあたりの描画コール・三角形数・平均フレーム時間を出す。
// 使い方: npm run dev のあとに node scripts/measure-perf.mjs [pc|phone] [high|medium|low]
import { chromium } from 'playwright';
const [kind = 'pc', q = 'medium'] = process.argv.slice(2);
const url = process.env.WORLD_TEST_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  headless: true,
});
const ctx = await browser.newContext(
  kind === 'phone'
    ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 }
    : { viewport: { width: 1280, height: 800 } },
);
const page = await ctx.newPage();
page.setDefaultTimeout(120000);
const t0 = Date.now();
await page.goto(url + (kind === 'phone' ? '?touch=1&play=1' : '?touch=0&play=1'));
await page.waitForFunction(() => !!window.__ow?.gl);
const load = Date.now() - t0;
await page.evaluate((q) => {
  const o = window.__ow;
  o.economy.setState({ tick: () => {} });
  o.graphics.getState().setQuality(q);
  o.game.setState({ mode: 'walk', overlay: null });
}, q);
await page.waitForTimeout(3000);
const r = await page.evaluate(async () => {
  const gl = window.__ow.gl,
    info = gl.info;
  info.autoReset = false;
  info.reset(); // 影の描画も数えるため、5秒ぶんをまとめて数える
  await new Promise((res) => setTimeout(res, 5000));
  const frames = info.render.frame;
  let lights = 0,
    meshes = 0;
  window.__ow.scene.traverse((o) => {
    if (o.isLight) lights++;
    if (o.isMesh && o.visible) meshes++;
  });
  return {
    frames5s: frames,
    callsPerFrame: Math.round(info.render.calls / Math.max(1, frames)),
    trisPerFrame: Math.round(info.render.triangles / Math.max(1, frames)),
    geometries: info.memory.geometries,
    textures: info.memory.textures,
    lights,
    meshes,
    heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null,
  };
});
console.log(JSON.stringify({ kind, q, loadMs: load, ...r }));
await browser.close();
