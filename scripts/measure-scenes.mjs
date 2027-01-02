// 場面ごとの負荷を測る：描画コール・三角形・平均フレーム時間（swiftshader なので相対比較用）
// 使い方: npm run dev のあとに node scripts/measure-scenes.mjs [pc|phone] [high|medium|low]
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
await page.goto(url + (kind === 'phone' ? '?touch=1&play=1' : '?touch=0&play=1'));
await page.waitForFunction(() => !!window.__ow?.gl);
await page.evaluate((q) => {
  const o = window.__ow;
  o.economy.setState({ tick: () => {} });
  o.graphics.getState().setQuality(q);
  o.game.setState({ mode: 'walk', tool: 'select', overlay: null });
}, q);
await page.waitForTimeout(2500);
const measure = () =>
  page.evaluate(async () => {
    const gl = window.__ow.gl;
    gl.info.autoReset = false;
    gl.info.reset();
    const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 3000));
    const f = Math.max(1, gl.info.render.frame);
    let meshes = 0;
    window.__ow.scene.traverse((o) => {
      if (o.isMesh) {
        let v = true;
        for (let n = o; n; n = n.parent) if (!n.visible) v = false;
        if (v) meshes++;
      }
    });
    return {
      calls: Math.round(gl.info.render.calls / f),
      tris: Math.round(gl.info.render.triangles / f),
      ms: Math.round((performance.now() - t0) / f),
      meshes,
      geo: gl.info.memory.geometries,
      tex: gl.info.memory.textures,
    };
  });
const scenes = [];
const run = async (name, setup, arg) => {
  await page.evaluate(setup, arg);
  await page.waitForTimeout(2500);
  scenes.push({ name, ...(await measure()) });
};
await run('自宅の前（歩き）', () => {});
await run('建築（壁ツール）', () => window.__ow.game.setState({ mode: 'build', tool: 'wall' }));
await run('建築（手ぶら）', () => window.__ow.game.setState({ mode: 'build', tool: 'select' }));
await page.evaluate(() => window.__ow.game.setState({ mode: 'walk', tool: 'select' }));
for (const v of ['casino', 'estate', 'dealer', 'exchange', 'salon', 'tuner']) {
  await run(
    '店の前: ' + v,
    async (v) => {
      const P = await import('/src/world/Player.tsx');
      P.warpToVenue(v);
    },
    v,
  );
  await run(
    '店の中: ' + v,
    async (v) => {
      const { useVenue } = await import('/src/state/venue.ts');
      useVenue.setState({ inside: v });
    },
    v,
  );
}
await browser.close();
console.log(JSON.stringify({ kind, q }));
console.table(scenes);
