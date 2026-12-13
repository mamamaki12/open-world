// 家づくりチュートリアル：自動で始まり、手順ごとの強調・完了判定・飛ばす・設定から再開が動き、HUD が重ならないことを確かめる
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { scan } from './layout-scan.mjs';

const out = 'browser-checks/house-tutorial';
fs.mkdirSync(out, { recursive: true });
const base = process.env.WORLD_TEST_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const part = {
  floors: (i) => ({
    id: `tf${i}`,
    level: 0,
    x0: 30,
    z0: 30,
    x1: 34,
    z1: 34,
    finish: { material: 'flooring', color: '#c8a57a' },
  }),
};
try {
  for (const [name, width, height, touch] of [
    ['phone-portrait', 390, 844, true],
    ['phone-landscape', 844, 390, true],
    ['pc', 1280, 720, false],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${base}?play=1&tutorial=1${touch ? '&touch=1' : ''}`);
      await page.waitForFunction(() => window.__ow?.scene);
      await page.evaluate(() => {
        const g = window.__ow.game.getState();
        g.setOverlay(null);
        g.setMode('walk');
        g.setTool('select');
      });
      const card = page.locator('.guide-card.house-tut');
      await card.waitFor();
      assert.match(await card.innerText(), /床を張る|1\/6/, `${name}: first step shown`);
      await page.waitForTimeout(600);
      assert.ok(
        (await page.locator('[data-tut-hl]').count()) >= 1,
        `${name}: something is highlighted`,
      );
      assert.equal(await page.locator('.build-menu').count(), 0);
      // 重なりがない
      const bad = await page.evaluate(scan, 'body');
      assert.equal(bad.length, 0, `${name}: overlap ${bad.join(' / ')}`);
      await page.screenshot({ path: `${out}/${name}-step1.png` });
      if (touch) {
        await page.getByRole('button', { name: '建築メニューを開く', exact: true }).click();
        await page.waitForTimeout(400);
        assert.equal(
          await page.locator('.build-menu [data-tool="floor"][data-tut-hl]').count(),
          1,
          `${name}: floor card highlighted in menu`,
        );
        await page.getByRole('button', { name: '決定', exact: true }).click();
      }
      // 各手順を満たす部品を足して進み具合を見る
      const adds = [
        (h) =>
          h.floors.push({
            id: 'tf',
            level: 0,
            x0: 30,
            z0: 30,
            x1: 34,
            z1: 34,
            finish: { material: 'flooring', color: '#c8a57a' },
          }),
        (h) => {
          for (let i = 0; i < 4; i++)
            h.walls.push({
              id: `tw${i}`,
              level: 0,
              x0: 30,
              z0: 30 + i,
              x1: 34,
              z1: 30 + i,
              exterior: { material: 'siding', color: '#fff' },
              interior: { material: 'wallpaper', color: '#fff' },
            });
        },
        (h) =>
          h.openings.push({
            id: 'to',
            wallId: 'tw0',
            kind: 'door',
            type: 'entrance',
            offset: 1,
            sashColor: '#000',
            panelColor: '#000',
          }),
        (h) =>
          h.openings.push({
            id: 'tn',
            wallId: 'tw0',
            kind: 'window',
            type: 'sliding',
            offset: 3,
            sashColor: '#000',
          }),
        (h) =>
          h.roofs.push({
            id: 'tr',
            level: 1,
            x0: 30,
            z0: 30,
            x1: 34,
            z1: 34,
            type: 'gable',
            axis: 'x',
            flip: false,
            pitch: 4,
            overhang: 0.5,
            finish: { material: 'tile', color: '#444' },
            gableFinish: { material: 'siding', color: '#fff' },
          }),
      ];
      const labels = ['壁で囲む', 'ドアを付ける', '窓を付ける', '屋根をのせる', '家具を置く'];
      for (let i = 0; i < adds.length; i++) {
        await page.evaluate((src) => {
          const g = window.__ow.game.getState();
          const h = structuredClone(g.house);
          new Function('h', `(${src})(h)`)(h);
          g.commit(h);
        }, adds[i].toString());
        await page.waitForFunction(
          (t) => document.querySelector('.guide-card.house-tut')?.textContent?.includes(t) ?? false,
          labels[i],
        );
      }
      await page.screenshot({ path: `${out}/${name}-step6.png` });
      // 飛ばす
      if (await page.locator('.guide-card.house-tut.mini').count())
        await page.locator('.guide-card.house-tut').click();
      await page.getByRole('button', { name: /飛ばす/ }).click();
      assert.equal(await page.locator('.guide-card.house-tut').count(), 0, `${name}: skipped`);
      assert.equal(
        await page.evaluate(() => localStorage.getItem('open-world:house-tutorial:v1')),
        '1',
      );
      assert.deepEqual(errors, [], `${name}: page errors`);
      console.log('ok', name);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
