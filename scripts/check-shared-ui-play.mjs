import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createRelay } from '../server/dist/relay.mjs';
const relay = createRelay();
await relay.ready;
if (process.argv.includes('--finish')) {
  const w = relay.world(),
    offer = w.economy.offers.shift();
  w.accounts.other = { name: '別の住人', money: 1000, cars: [], ledger: [] };
  w.economy.lots.push({
    id: 'foreign',
    name: '別の住人の家',
    location: offer.location,
    variance: 1,
    built: null,
    design: null,
    construction: null,
    rented: false,
    invested: 0,
    plot: offer.plot,
    owner: 'other',
    ownerName: '別の住人',
  });
}
let pauseConnections = false;
relay.wss.on('connection', (s) => {
  if (pauseConnections) s.terminate();
});
await new Promise((r) => relay.http.listen(0, '127.0.0.1', r));
const out = 'browser-checks/shared-ui';
fs.mkdirSync(out, { recursive: true });
const browsers = [],
  pages = [],
  errors = [];
async function until(p, fn, arg) {
  for (const end = Date.now() + 120000; Date.now() < end; await p.waitForTimeout(100))
    if (await p.evaluate(fn, arg)) return;
  throw Error('Timeout ' + fn);
}
async function shot(p, name) {
  await p.screenshot({ path: out + '/' + name + '.png' });
  console.log('screen', name);
}
async function open(name, touch) {
  console.log('opening', name);
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
    headless: true,
  });
  browsers.push(browser);
  const c = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
    isMobile: touch,
  });
  const p = await c.newPage();
  pages.push(p);
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(
    `http://127.0.0.1:${process.env.QA_PORT || 5186}/?touch=${+touch}&relay=${encodeURIComponent('ws://127.0.0.1:' + relay.http.address().port)}`,
  );
  await p.getByLabel('あなたの名前').fill(name);
  await p.getByRole('button', { name: 'みんなのワールドで遊ぶ', exact: false }).click();
  await until(
    p,
    async () =>
      !!window.__ow &&
      (await import('/src/session/session.ts')).useSession.getState().status === 'connected',
  );
  await p.evaluate(() => window.__ow.economy.setState({ tick: () => {} }));
  console.log('connected', name);
  return p;
}
async function overlay(p, id) {
  await p.evaluate((id) => window.__ow.game.getState().setOverlay(id), id);
  await p.getByRole('dialog').first().waitFor();
}
async function close(p) {
  await p.getByRole('button', { name: '閉じる', exact: true }).click();
}
async function settled(p) {
  try {
    await until(
      p,
      async () =>
        !(await import('/src/session/saves.ts')).savedBundle().wallet?.pending.length &&
        !(await import('/src/session/session.ts')).useSession.getState().busy,
    );
  } catch (e) {
    console.log(
      'wallet diagnostic',
      await p.evaluate(async () => {
        const s = (await import('/src/session/session.ts')).useSession.getState();
        return {
          status: s.status,
          busy: s.busy,
          message: s.message,
          wallet: (await import('/src/session/saves.ts')).savedBundle().wallet,
          money: window.__ow.economy.getState().money,
        };
      }),
      Object.fromEntries(Object.entries(relay.world().accounts).map(([id, a]) => [id, a.money])),
    );
    throw e;
  }
}
async function enter(p, kind) {
  await p.evaluate(async (k) => {
    const { VENUES, VENUE_DOORS } = await import('/src/building/venues.ts');
    const o = (await import('/src/state/economy.ts')).civicOffset();
    window.__ow.game.setState({ mode: 'walk', overlay: null, tool: 'select' });
    Object.assign(window.__ow.player, {
      x: o.x + VENUE_DOORS[k].x,
      y: 0,
      z: o.z + VENUES[k].z0 - 1.8,
      yaw: Math.PI,
      bodyYaw: Math.PI,
    });
  }, kind);
  await until(
    p,
    async (k) => !!(await import('/src/state/doors.ts')).useDoors.getState().open['venue:' + k],
    kind,
  );
  await p.keyboard.down('KeyW');
  let entered = false;
  try {
    for (let i = 0, end = Date.now() + 120000; Date.now() < end; await p.waitForTimeout(100)) {
      if (
        await p.evaluate(
          async (k) => (await import('/src/state/venue.ts')).useVenue.getState().inside === k,
          kind,
        )
      ) {
        entered = true;
        break;
      }
      if (++i % 10 === 0) {
        await p.keyboard.up('KeyW');
        await p.keyboard.down('KeyW');
      }
    }
  } finally {
    await p.keyboard.up('KeyW');
  }
  assert.ok(entered, 'Could not enter ' + kind);
  console.log('entered', kind);
}
async function action(p, kind, label) {
  await p.evaluate(async (k) => {
    const { VENUES, VENUE_ACTIONS } = await import('/src/building/venues.ts');
    const o = (await import('/src/state/economy.ts')).civicOffset(),
      b = VENUES[k],
      a = VENUE_ACTIONS[k][0];
    Object.assign(window.__ow.player, {
      x: o.x + (b.x0 + b.x1) / 2 + a.x,
      z: o.z + (b.z0 + b.z1) / 2 + a.z,
    });
  }, kind);
  await p.getByRole('button', { name: label, exact: false }).click();
  await p.getByRole('dialog').first().waitFor();
}
try {
  const pc = await open('UI-PC', false),
    mobile = await open('UI-Mobile', true);
  for (const p of pages)
    await until(
      p,
      async () =>
        (await import('/src/session/session.ts')).useSession.getState().members.length === 2,
    );
  if (!process.argv.includes('--finish')) {
    // Actual keyboard movement is visible in the other client's received pose.
    const start = await pc.evaluate(() => ({ ...window.__ow.player }));
    await pc.keyboard.down('KeyA');
    await until(
      pc,
      (z) => Math.hypot(window.__ow.player.x - z.x, window.__ow.player.z - z.z) > 1,
      start,
    );
    await pc.keyboard.up('KeyA');
    await until(
      mobile,
      async (z) =>
        Object.values((await import('/src/session/session.ts')).useSession.getState().poses).some(
          (p) => Math.hypot(p.x - z.x, p.z - z.z) > 1,
        ),
      start,
    );
    console.log('movement replicated');
    await mobile.getByRole('button', { name: '建築メニューを開く' }).click();
    await mobile.locator('.build-menu-prefabs .tool-card').first().click();
    assert.match(
      await mobile.evaluate(() => window.__ow.game.getState().message.text),
      /土地を購入/,
    );
    await shot(mobile, 'no-land-build');
    await mobile.evaluate(() => window.__ow.economy.getState().receive(100000000, 'UI QA funding'));
    await settled(mobile);
    await enter(mobile, 'estate');
    await action(mobile, 'estate', '土地を見る');
    await mobile.getByRole('button', { name: '買う', exact: true }).first().click();
    await mobile.getByRole('button', { name: '土地の購入を確定する', exact: true }).click();
    await until(pc, () => window.__ow.economy.getState().lots.length === 1);
    await settled(mobile);
    await close(mobile);
    console.log('land purchased via UI');
    await mobile.getByRole('button', { name: 'メニュー', exact: true }).click();
    await mobile.getByRole('button', { name: '建築に戻る', exact: false }).click();
    await mobile.getByRole('button', { name: '建築メニューを開く' }).click();
    await mobile.locator('.build-menu-prefabs .tool-card').first().click();
    await until(pc, () => window.__ow.game.getState().house.walls.length > 0);
    await settled(mobile);
    await shot(mobile, 'owned-build');
    console.log('prefab replicated');
    await pc.getByRole('button', { name: '建築に戻る', exact: false }).click();
    await pc.getByRole('button', { name: 'メニュー', exact: true }).click();
    await pc.getByRole('button', { name: 'セーブ', exact: false }).click();
    await pc.getByRole('button', { name: 'サンプルの家', exact: true }).click();
    await until(pc, () => !!window.__ow.game.getState().message);
    await settled(pc);
    await shot(pc, 'denied-build');
    console.log('denied message', await pc.evaluate(() => window.__ow.game.getState().message));
  } else {
    console.log('preparing ownership');
    await overlay(pc, 'map');
    await mobile.evaluate(() => window.__ow.economy.getState().receive(100000000, 'UI QA funding'));
    await settled(mobile);
    await mobile.evaluate(() =>
      window.__ow.economy.getState().buyLand(window.__ow.economy.getState().offers[0].id),
    );
    await until(pc, () => window.__ow.economy.getState().lots.length === 2);
    await settled(mobile);
    for (const [p, n] of [
      [pc, 0],
      [mobile, 1],
    ]) {
      await overlay(p, 'map');
      await p.getByText(`あなたの家・土地（${n}）`, { exact: true }).waitFor();
      await p.getByRole('button', { name: '別の住人の家', exact: true }).click();
      await p.getByText('所有者：別の住人', { exact: true }).waitFor();
      await shot(p, 'ownership-' + n);
      await close(p);
    }
    console.log('map ownership passed');
  }
  console.log('starting clothes visit');
  await enter(mobile, 'daily');
  await action(mobile, 'daily', '服を見る・買う');
  await mobile
    .locator('.garment')
    .filter({ hasNot: mobile.locator('.garment-tag') })
    .first()
    .click();
  const buy = mobile.getByRole('button', { name: '購入して着る', exact: false });
  await buy.click();
  await settled(mobile);
  await shot(mobile, 'bought-clothes');
  await close(mobile);
  console.log('clothes purchased');
  await mobile.getByRole('button', { name: 'メニュー', exact: true }).click();
  await mobile.getByRole('button', { name: '建築に戻る', exact: false }).click();
  await mobile.getByRole('button', { name: 'メニュー', exact: true }).click();
  await mobile.getByRole('button', { name: 'セーブ', exact: false }).click();
  await shot(mobile, 'shared-build-save');
  console.log(
    'exit buttons',
    await mobile.getByRole('button', { name: '保存して開始画面へ', exact: true }).count(),
  );
  assert.equal(
    await mobile.getByRole('button', { name: '保存して開始画面へ', exact: true }).count(),
    1,
  );
  await mobile.getByRole('button', { name: '保存して開始画面へ', exact: true }).click();
  await mobile.getByLabel('あなたの名前').waitFor();
  await until(
    pc,
    async () =>
      (await import('/src/session/session.ts')).useSession.getState().members.length === 1,
  );
  await mobile.getByRole('button', { name: 'みんなのワールドで遊ぶ', exact: false }).click();
  await until(
    mobile,
    async () =>
      !!window.__ow &&
      (await import('/src/session/session.ts')).useSession.getState().members.length === 2,
  );
  console.log('leave/rejoin via UI passed');
  // Force reconnect while a dialog is open; record the warning position.
  await overlay(mobile, 'map');
  pauseConnections = true;
  for (const socket of relay.wss.clients) socket.terminate();
  await until(
    mobile,
    async () =>
      (await import('/src/session/session.ts')).useSession.getState().status === 'reconnecting',
  );
  await shot(mobile, 'reconnecting-map');
  pauseConnections = false;
  await until(
    mobile,
    async () =>
      (await import('/src/session/session.ts')).useSession.getState().status === 'connected',
  );
  await close(mobile);
  for (const [width, height] of [
    [320, 568],
    [844, 390],
  ]) {
    await mobile.setViewportSize({ width, height });
    for (const id of ['map', 'estate', 'casino', 'closet']) {
      await overlay(mobile, id);
      await shot(mobile, `${width}-${id}`);
      const bounds = await mobile
        .getByRole('dialog')
        .first()
        .evaluate((e) => ({ w: e.clientWidth, s: e.scrollWidth, x: e.getBoundingClientRect().x }));
      assert.ok(bounds.s <= bounds.w + 1 && bounds.x >= 0, JSON.stringify({ width, id, bounds }));
      await close(mobile);
    }
  }
  assert.deepEqual(errors, []);
  console.log('UI play errors', errors);
} catch (e) {
  console.error(e);
  for (const [i, p] of pages.entries())
    try {
      console.log(
        'state',
        i,
        await p.evaluate(async () => ({
          player: window.__ow?.player,
          venue: (await import('/src/state/venue.ts')).useVenue.getState(),
          mode: window.__ow?.game.getState().mode,
          target: (await import('/src/state/vehicles.ts')).useVehicles.getState().target,
          offset: (await import('/src/state/economy.ts')).civicOffset(),
        })),
      );
      console.log('failure', i, await p.locator('body').innerText());
      await shot(p, 'play-failure-' + i);
    } catch {}
  process.exitCode = 1;
} finally {
  for (const b of browsers) await b.close();
  relay.close();
}
