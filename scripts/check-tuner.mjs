import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const vp = process.argv[2] === 'phone' ? { width: 844, height: 390 } : { width: 1280, height: 800 };
const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.setDefaultTimeout(90000);
const tag = process.argv[2] ?? 'pc';
await page.goto('http://127.0.0.1:5173/' + (tag === 'phone' ? '?play=1&touch=1' : '?play=1'));
await page.waitForFunction(() => window.__ow);
const place = async (kind, dx, dz, yaw) => {
  await page.evaluate(
    async ({ kind, dx, dz, yaw }) => {
      const { VENUES } = await import('/src/building/venues.ts');
      const { civicOffset } = await import('/src/state/economy.ts');
      const g = window.__ow;
      g.game.getState().setOverlay(null);
      g.game.getState().setMode('walk');
      const b = VENUES[kind],
        o = civicOffset();
      Object.assign(g.player, {
        x: o.x + (b.x0 + b.x1) / 2 + dx,
        z: o.z + (b.z0 + b.z1) / 2 + dz,
        y: 0,
        yaw,
        bodyYaw: yaw,
        pitch: -0.15,
      });
    },
    { kind, dx, dz, yaw },
  );
  await page.waitForTimeout(1500);
};
await page.evaluate(async () => {
  const { buyCar, useVehicles } = await import('/src/state/vehicles.ts');
  window.__ow.economy.setState({ money: 30000000 });
  useVehicles.setState({ cars: [] });
  buyCar('raven', '#b52734', true);
  buyCar('moco', '#eceeea', true);
});
await place('tuner', 4, -16, Math.PI + 0.25);
await page.screenshot({ path: `browser-checks/tuner-${tag}-outside.png` });
await place('tuner', 2.5, -4.5, Math.PI + 0.6);
await page.screenshot({ path: `browser-checks/tuner-${tag}-inside.png` });
await place('tuner', 1.5, -2.5, Math.PI / 2 + 0.35);
await page.screenshot({ path: `browser-checks/tuner-${tag}-lift.png` });
await place('tuner', 0, 3.2, Math.PI);
await page.getByRole('button', { name: /カスタムの相談をする/ }).click();
await page.getByText('最高出力').waitFor();
await page.waitForTimeout(800);
await page.screenshot({ path: `browser-checks/tuner-${tag}-panel.png` });
await page.getByRole('button', { name: /^マット/ }).click();
await page.getByRole('button', { name: /^レーシング/ }).click();
await page.getByRole('button', { name: 'エンジン', exact: true }).click();
await page.getByRole('button', { name: /^V12 6.5L/ }).click();
await page.getByRole('button', { name: 'ホイール', exact: true }).click();
await page.getByRole('button', { name: /^深リム/ }).click();
await page.locator('.tuner-slider input').first().fill('2');
await page.getByRole('button', { name: '足回り', exact: true }).click();
await page.locator('.tuner-slider input').nth(0).fill('-7');
await page.locator('.tuner-slider input').nth(1).fill('7');
await page.getByRole('button', { name: 'エアロ', exact: true }).click();
await page.getByRole('button', { name: /^GTウィング/ }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `browser-checks/tuner-${tag}-custom.png` });
const before = await page.evaluate(() => window.__ow.economy.getState().money);
await page.getByRole('button', { name: /施工する/ }).click();
await page.getByRole('button', { name: '変更なし' }).waitFor();
const res = await page.evaluate(async () => {
  const { useVehicles } = await import('/src/state/vehicles.ts');
  return { mods: useVehicles.getState().cars[0].mods, money: window.__ow.economy.getState().money };
});
assert.equal(res.mods.engine, 'v12');
assert.equal(res.mods.wing, 'gt');
assert.ok(res.money < before);
console.log('paid', before - res.money, JSON.stringify(res.mods));
// 外に出して実車を見る
await page.evaluate(async () => {
  const { useVehicles } = await import('/src/state/vehicles.ts');
  const { VENUES } = await import('/src/building/venues.ts');
  const { civicOffset, currentPlotOf } = await import('/src/state/economy.ts');
  const { plotX, plotZ } = await import('/src/economy/town.ts');
  const o = civicOffset(),
    b = VENUES.tuner,
    s = window.__ow.economy.getState(),
    p = currentPlotOf(s);
  const c = useVehicles.getState().cars[0];
  c.x = o.x + plotX(p) + (b.x0 + b.x1) / 2 - 3;
  c.z = o.z + plotZ(p) + b.z0 - 4;
  c.yaw = -Math.PI / 2 + 0.5;
  useVehicles.setState({ cars: [...useVehicles.getState().cars] });
});
await place('tuner', 1.5, -14, Math.PI - 0.15);
await page.screenshot({ path: `browser-checks/tuner-${tag}-car.png` });
await page.evaluate(async () => {
  const { useVehicles } = await import('/src/state/vehicles.ts');
  const s = useVehicles.getState();
  useVehicles.setState({ driving: s.cars[0].id });
});
await page.mouse.click(640, 400);
await page.keyboard.down('KeyW');
await page.waitForTimeout(1500);
await page.keyboard.up('KeyW');
const sp = await page.evaluate(async () => {
  const { useVehicles } = await import('/src/state/vehicles.ts');
  return useVehicles.getState().cars[0].speed;
});
console.log('speed', sp);
await page.screenshot({ path: `browser-checks/tuner-${tag}-drive.png` });
console.log('errors', errors.slice(0, 5));
await browser.close();
