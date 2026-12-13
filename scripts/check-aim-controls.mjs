import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { waitForCondition } from './wait-condition.mjs';

await mkdir('control-checks', { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const errors = [];
let page;
const open = async (touch, viewport) => {
  const context = await browser.newContext({
    viewport,
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: 1,
  });
  page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:5173/?play=1&touch=${touch ? 1 : 0}`);
  await page.waitForFunction(() => window.__ow);
  if (touch) {
    await page.getByRole('button', { name: 'メニュー', exact: true }).click();
    await page.getByRole('button', { name: '歩いてみる' }).click();
  } else await page.locator('.tool.mode').click();
  await setup();
  return context;
};
const setup = async (wall = false) => {
  await page.evaluate(async (wall) => {
    const { emptyHouse } = await import('/src/building/types.ts');
    const { INITIAL_DEFAULTS } = await import('/src/state/store.ts');
    const g = window.__ow,
      h = emptyHouse();
    if (wall)
      h.walls.push({
        id: 'test-wall',
        level: 0,
        x0: 4,
        z0: 8,
        x1: 14,
        z1: 8,
        exterior: INITIAL_DEFAULTS.wallExterior,
        interior: INITIAL_DEFAULTS.wallInterior,
      });
    g.game.getState().replaceHouse(h);
    g.game.getState().setTool('select');
    Object.assign(g.player, { x: 8, y: 0, z: 12, yaw: 0, bodyYaw: 0, pitch: wall ? 0 : -0.7 });
  }, wall);
  await page.waitForTimeout(600);
};
// スマホではホットバーを出さないので、右下の「建てる」から建築メニューを開いて選ぶ。
// 道具を持っているときの右下ボタンは手ぶらに戻すので、先に一度押して手ぶらにする
const openBuildMenu = async (id) => {
  const fab = page.locator('.touch-build .build-fab');
  if (await fab.evaluate((e) => e.classList.contains('holding'))) await fab.tap();
  await fab.tap();
  await page.locator(`.tool-card[data-tool="${id}"]`).tap();
};
const tool = async (n) => {
  const hot = page.getByRole('button', { name: new RegExp(`^${n}: `) });
  if (await hot.count()) return hot.tap();
  const id = await page.evaluate(
    async (n) => (await import('/src/state/controls.ts')).QUICK_TOOLS[n - 1],
    n,
  );
  // 削除は建築メニューではなく「建てる」の上の小さなボタンから選ぶ
  if (id === 'erase') return page.getByRole('button', { name: '1つ削除する', exact: true }).tap();
  await openBuildMenu(id);
  await page.getByRole('button', { name: '決定' }).tap();
};
const swipe = async (dx, dy) => {
  const cdp = await page.context().newCDPSession(page),
    v = page.viewportSize(),
    x = v.width / 2,
    y = v.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }],
    });
    await page.waitForTimeout(45);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
// 配置ボタンは無い：画面中央の十字をタップして置く
const place = async () => {
  await page.locator('.aim-reticle').waitFor();
  await page.waitForTimeout(200);
  const r = await page.locator('canvas').first().boundingBox();
  await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForTimeout(400);
};
try {
  const mobile = await open(true, { width: 390, height: 844 });
  // 歩く画面は1回で1ブロック（始点・終点はない）
  await tool(2);
  await place();
  const floor = await page.evaluate(() => window.__ow.game.getState().house.floors);
  assert.equal(floor.length, 1, 'one tap places a floor');
  assert.equal(
    (floor[0].x1 - floor[0].x0) * (floor[0].z1 - floor[0].z0),
    1,
    'walk mode floor is one block',
  );
  assert.equal(
    await page.locator('.aim-place').count(),
    0,
    'no place button while holding a block tool',
  );
  const yaw = await page.evaluate(() => window.__ow.player.yaw);
  await swipe(115, 0);
  assert.ok(
    Math.abs((await page.evaluate(() => window.__ow.player.yaw)) - yaw) > 0.2,
    'one-finger look while holding a block tool',
  );
  await page.getByRole('button', { name: '取り消し', exact: true }).tap();
  assert.equal(await page.evaluate(() => window.__ow.game.getState().house.floors.length), 0);
  await page.getByRole('button', { name: 'やり直し', exact: true }).tap();
  assert.equal(await page.evaluate(() => window.__ow.game.getState().house.floors.length), 1);
  await page.screenshot({ path: 'control-checks/mobile-floor.png' });
  // 照準（画面中央）をタップしても1ブロック置ける
  const tapReticle = async () => {
    await page.locator('.aim-reticle.tappable').waitFor();
    await page.waitForTimeout(200);
    const v = page.viewportSize();
    await page.touchscreen.tap(v.width / 2, v.height / 2);
  };
  await setup();
  await tool(3);
  await tapReticle();
  const walls = await page.evaluate(() => window.__ow.game.getState().house.walls);
  assert.equal(walls.length, 1, 'tapping the reticle places a wall');
  assert.equal(
    Math.abs(walls[0].x1 - walls[0].x0) + Math.abs(walls[0].z1 - walls[0].z0),
    1,
    'walk mode wall is one block long',
  );
  await setup(true);
  await tool(4);
  await place();
  assert.equal(await page.evaluate(() => window.__ow.game.getState().house.openings.length), 1);
  await page.evaluate(() => {
    window.__ow.player.x = 5.2;
  });
  await openBuildMenu('furniture');
  await page.getByRole('button', { name: '表札（壁付け）', exact: true }).tap();
  await page.getByRole('textbox', { name: '表札に表示する文字' }).fill('MY HOME');
  await page.getByRole('button', { name: '決定', exact: true }).tap();
  await place();
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().house.furniture[0]?.label),
    'MY HOME',
  );
  assert.equal(await page.evaluate(() => window.__ow.game.getState().tool), 'select');
  const platePoint = await page.evaluate(async () => {
    const { mountedTransform } = await import('/src/building/mounts.ts');
    const g = window.__ow.game.getState(),
      f = g.house.furniture[0],
      t = mountedTransform(g.house, f.wallMount);
    return window.__ow.project(t.x, t.y + 1.6, t.z);
  });
  const plateRotation = await page.evaluate(
    () => window.__ow.game.getState().house.furniture[0].rotation,
  );
  await page.touchscreen.tap(platePoint.x, platePoint.y);
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().house.furniture[0].rotation),
    (plateRotation + 45) % 360,
    'mounted sign tap rotates 45 degrees',
  );
  await setup();
  await openBuildMenu('furniture');
  await page.getByRole('button', { name: 'チェア', exact: true }).tap(); // 家具は選んだだけで決定（メニューが閉じる）
  await page.locator('.build-menu').waitFor({ state: 'detached' });
  await place();
  assert.equal(await page.evaluate(() => window.__ow.game.getState().house.furniture.length), 1);
  const chairBefore = await page.evaluate(() => ({
    ...window.__ow.game.getState().house.furniture[0],
  }));
  const chairPoint = await page.evaluate(async () => {
    const { furnitureBaseY } = await import('/src/building/rules.ts');
    const g = window.__ow.game.getState(),
      f = g.house.furniture[0];
    return window.__ow.project(f.x, furnitureBaseY(g.house, f) + 0.45, f.z);
  });
  const editYaw = await page.evaluate(() => window.__ow.player.yaw);
  await page.touchscreen.tap(chairPoint.x, chairPoint.y);
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().house.furniture[0].rotation),
    (chairBefore.rotation + 45) % 360,
    'selected chair tap rotates 45 degrees',
  );
  const editCdp = await page.context().newCDPSession(page);
  await editCdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ ...chairPoint, id: 1 }],
  });
  for (let i = 1; i <= 8; i++) {
    await editCdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: chairPoint.x + (45 * i) / 8, y: chairPoint.y, id: 1 }],
    });
    await page.waitForTimeout(45);
  }
  await editCdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await editCdp.detach();
  const chairAfter = await page.evaluate(() => window.__ow.game.getState().house.furniture[0]);
  assert.ok(
    Math.hypot(chairAfter.x - chairBefore.x, chairAfter.z - chairBefore.z) > 0.08,
    'selected chair drag moves it',
  );
  assert.equal(chairAfter.rotation, (chairBefore.rotation + 45) % 360, 'drag does not also rotate');
  assert.ok(
    Math.abs((await page.evaluate(() => window.__ow.player.yaw)) - editYaw) < 0.001,
    'furniture drag leaves camera still',
  );
  await page.screenshot({ path: 'control-checks/furniture-edit.png' });
  await page.evaluate(() => window.__ow.game.getState().undo());
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().house.furniture[0].x),
    chairBefore.x,
    'one undo restores drag',
  );
  await tool(9);
  for (let i = 0; i < 12 && !(await page.locator('.aim-place').isEnabled()); i++) {
    await swipe(0, -8);
    await page.waitForTimeout(150);
  }
  await page.locator('.aim-place').tap();
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().house.furniture.length),
    1,
    'brief tap must not delete',
  );
  const box = await page.locator('.aim-place').boundingBox(),
    cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
  });
  await page.waitForTimeout(550);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().house.furniture.length),
    0,
    'hold deletes aimed item',
  );
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(250);
    assert.equal(
      await page.locator('body').evaluate((e) => e.scrollWidth),
      viewport.width,
      'no horizontal page overflow',
    );
    const action = await page.locator('.aim-place').boundingBox(),
      bar = await page.locator('.quick-tools').boundingBox();
    assert.ok(!bar || bar.y + bar.height < viewport.height / 2, 'hotbar leaves central view clear');
    assert.ok(action.x >= 0 && action.x + action.width <= viewport.width, 'action stays on screen');
    await page.screenshot({ path: `control-checks/mobile-${viewport.width}.png` });
  }
  console.log(
    'PASS mobile: floor/wall/opening/nameplate/furniture, hold removal, one-finger look, 320/390/844px layouts.',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await setup();
  await page.evaluate(async () => {
    const { useVehicles } = await import('/src/state/vehicles.ts');
    const { driveButtons } = await import('/src/world/vehicleLogic.ts');
    const { CARS } = await import('/src/catalog/cars.ts');
    const { currentPlotOf } = await import('/src/state/economy.ts');
    const { plotX, plotZ } = await import('/src/economy/town.ts');
    const plot = currentPlotOf(window.__ow.economy.getState());
    window.__ow.game.setState({ view: 'third' });
    useVehicles.setState({
      cars: [
        {
          id: 'test-drive',
          model: CARS[0].id,
          color: '#334455',
          x: 8 + plotX(plot),
          z: 12 + plotZ(plot),
          yaw: 0,
          speed: 0,
          steer: 0,
          wheelSpin: 0,
          braking: false,
          lights: false,
        },
      ],
      driving: 'test-drive',
      target: null,
    });
    window.__driveTest = { useVehicles, driveButtons };
  });
  await page.locator('.drive-pedals').waitFor();
  assert.equal(await page.locator('.joystick').count(), 0, 'no driving joystick');
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(200);
    const boxes = await page
      .locator('.drive-steering button,.drive-pedals button,.drive-handbrake')
      .evaluateAll((bs) =>
        bs.map((b) => {
          const r = b.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
    assert.equal(boxes.length, 5);
    for (const b of boxes)
      assert.ok(
        b.x >= 0 &&
          b.y >= 0 &&
          b.x + b.w <= viewport.width &&
          b.y + b.h <= viewport.height &&
          b.w >= 44 &&
          b.h >= 44,
        'driving buttons fit and remain tappable',
      );
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i],
          b = boxes[j];
        assert.ok(
          a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
          'driving buttons do not overlap',
        );
      }
    await page.screenshot({ path: `control-checks/driving-${viewport.width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const driveCdp = await page.context().newCDPSession(page);
  const center = async (label) => {
    const r = await page.getByRole('button', { name: label, exact: true }).boundingBox();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const accel = await center('アクセル'),
    left = await center('左にハンドルを切る'),
    right = await center('右にハンドルを切る'),
    brake = await center('ブレーキ');
  await driveCdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { ...accel, id: 1 },
      { ...left, id: 2 },
    ],
  });
  await page.waitForFunction(() => {
    const d = window.__driveTest,
      c = d.useVehicles.getState().cars[0];
    return d.driveButtons.accelerator && d.driveButtons.left && c.speed > 0.3 && c.steer < -0.02;
  });
  await waitForCondition(page, async () => {
    const { maxSteer } = await import('/src/building/driving.ts');
    const c = window.__driveTest.useVehicles.getState().cars[0];
    return c.steer < -maxSteer(c.speed) * 1.05;
  });
  await driveCdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(
    () => !window.__driveTest.driveButtons.accelerator && !window.__driveTest.driveButtons.left,
  );
  await driveCdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { ...accel, id: 1 },
      { ...right, id: 2 },
    ],
  });
  await page.waitForFunction(() => {
    const d = window.__driveTest;
    return d.driveButtons.right && d.useVehicles.getState().cars[0].steer > 0.02;
  });
  await waitForCondition(page, async () => {
    const { maxSteer } = await import('/src/building/driving.ts');
    const c = window.__driveTest.useVehicles.getState().cars[0];
    return c.steer > maxSteer(c.speed) * 1.05;
  });
  await driveCdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.waitForFunction(() => !Object.values(window.__driveTest.driveButtons).some(Boolean));
  await driveCdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ ...brake, id: 1 }],
  });
  await page.waitForFunction(() => {
    const c = window.__driveTest.useVehicles.getState().cars[0];
    return c.braking && Math.abs(c.speed) < 0.05;
  });
  await page.evaluate(() => window.__ow.game.getState().setOverlay('controls'));
  await page.waitForFunction(() => !Object.values(window.__driveTest.driveButtons).some(Boolean));
  await driveCdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await driveCdp.detach();
  console.log(
    'PASS mobile driving: four buttons, simultaneous accelerator/left/right, brake, cancellation and menu cleanup; undo/redo verified.',
  );
  await mobile.close();
  const desktop = await open(false, { width: 1280, height: 720 });
  await page.mouse.click(640, 360);
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.keyboard.press('Digit2');
  await page.keyboard.press('Digit2');
  assert.equal(await page.evaluate(() => window.__ow.game.getState().tool), 'floor');
  // ソフトウェア描画のフレーム間隔に依存させず、既知のカメラ姿勢で固定中の配置入力を検証する。
  await page.evaluate(() => {
    const g = window.__ow,
      c = g.camera,
      canvas = document.querySelector('canvas');
    // Initial React mounts can precede the first software-rendered world-matrix update.
    // Synchronize objects as well as the camera before dispatching synthetic input.
    g.scene.updateMatrixWorld(true);
    c.position.set(8, 1.6, 12);
    c.lookAt(8, 0, 10);
    c.updateMatrixWorld(true);
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        button: 2,
        pointerType: 'mouse',
        isPrimary: true,
        bubbles: true,
      }),
    );
  });
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().house.floors.length),
    1,
    'one click places one block at central aim',
  );
  assert.ok(
    await page.evaluate(() => !!document.pointerLockElement),
    'switching tools keeps pointer lock',
  );
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(200);
  assert.equal(
    await page.evaluate(() => window.__ow.game.getState().tool),
    'wall',
    'wheel switches hotbar',
  );
  await page.keyboard.press('Escape');
  for (const sprint of [false, true]) {
    await setup();
    await page.bringToFront();
    await page.mouse.click(640, 360);
    await page.waitForFunction(() => document.pointerLockElement !== null);
    const start = await page.evaluate(() => ({ x: window.__ow.player.x, z: window.__ow.player.z }));
    if (sprint) {
      // 描画待ちの往復を挟まず、短いキー入力列をそのままゲームへ届ける。
      await page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
      });
    } else await page.keyboard.down('KeyW');
    await page.waitForFunction(
      ({ sprint, start }) =>
        window.__ow.motion.running === sprint &&
        Math.hypot(window.__ow.player.x - start.x, window.__ow.player.z - start.z) > 0.4,
      { sprint, start },
    );
    console.log('Movement confirmed:', {
      sprint,
      position: await page.evaluate(() => ({ x: window.__ow.player.x, z: window.__ow.player.z })),
    });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.pointerLockElement === null);
  }
  await setup();
  await page.mouse.click(640, 360);
  await page.waitForFunction(() => document.pointerLockElement !== null);
  const jumps = await page.evaluate(() => window.__ow.motion.jumps);
  await page.keyboard.down('Space');
  await page.waitForFunction(
    (jumps) => window.__ow.motion.jumps >= jumps + 2 && window.__ow.player.y > 0.1,
    jumps,
  );
  await page.keyboard.up('Space');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.pointerLockElement === null);
  console.log('Held jump confirmed across two takeoffs.');
  await page.getByRole('button', { name: 'メニュー', exact: true }).click();
  await page.getByRole('button', { name: '操作設定', exact: true }).first().click();
  const slider = page.getByRole('slider', { name: '視点感度' });
  await slider.focus();
  await slider.press('Home');
  for (let i = 0; i < 12; i++) await slider.press('ArrowRight');
  await page.getByRole('checkbox', { name: '上下の視点操作を反転' }).check();
  await page.getByRole('button', { name: '閉じる', exact: true }).click();
  await page.reload();
  await page.waitForFunction(() => window.__ow);
  const prefs = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('open-world:controls:v1')),
  );
  assert.equal(prefs.sensitivity, 1.5);
  assert.equal(prefs.invertY, true);
  await page.locator('.tool.mode').click();
  await page.screenshot({ path: 'control-checks/desktop.png' });
  await desktop.close();
  assert.deepEqual(errors, [], 'no browser runtime errors');
  console.log(
    'PASS: mobile aim floor/wall/opening/nameplate/furniture, hold-to-delete, one-finger look, 3 viewport layouts, desktop pointer-lock, right-click, wheel, double-W sprint, held jump and saved controls.',
  );
} catch (error) {
  console.error('Browser errors:', errors);
  console.error(
    'Player/house:',
    await page
      ?.evaluate(() => ({ p: window.__ow?.player, h: window.__ow?.game.getState().house }))
      .catch(() => null),
  );
  console.error(
    'Visible UI:',
    await page
      ?.locator('body')
      .innerText()
      .catch(() => 'unavailable'),
  );
  await page?.screenshot({ path: 'control-checks/failure.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
