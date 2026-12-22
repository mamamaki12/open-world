// 建築画面で操作が無いと描画が間引かれ（約12fps）、操作すると元に戻ることを確かめる
import { chromium } from 'playwright';
const url = process.env.WORLD_TEST_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  headless: true,
});
const page = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url + '?touch=0&play=1&gfxIdle=1');
await page.waitForFunction(() => !!window.__ow?.gl);
// 画質を「低」にすると常に30fps上限になるので、中にして比べる
await page.evaluate(() => {
  const o = window.__ow;
  o.economy.setState({ tick: () => {} });
  o.graphics.getState().setQuality('medium');
  o.game.setState({ mode: 'build', tool: 'select', overlay: null });
});
// gl.render の呼び出し回数で数える（info.render.frame は描画の中身で増えるため使わない）
const frames = (ms) =>
  page.evaluate(async (ms) => {
    const gl = window.__ow.gl;
    let n = 0;
    const orig = gl.render.bind(gl);
    gl.render = (...a) => {
      n++;
      return orig(...a);
    };
    await new Promise((r) => setTimeout(r, ms));
    gl.render = orig;
    return n / (ms / 1000);
  }, ms);
await page.mouse.move(100, 100);
const active = await frames(2000); // 操作直後
await page.waitForTimeout(3000); // 操作なし
const idle = await frames(3000);
// CI の機械が一瞬重くなることがあるので、元の速さに戻るまで数回測る（操作は続ける）
let resumed = 0;
for (let i = 0; i < 5 && resumed <= idle * 2; i++) {
  await page.mouse.move(200 + i, 200);
  await page.waitForTimeout(300);
  resumed = await frames(1500);
}
console.log(JSON.stringify({ active, idle, resumed, errors }));
await browser.close();
// swiftshader は遅くて 12fps に届かないので、絶対値ではなく比で確かめる
const ok = idle < active * 0.6 && resumed > idle * 2 && !errors.length;
if (!ok) {
  console.error('idle throttle check FAILED');
  process.exit(1);
}
console.log('idle throttle ok');
