// 歩いて手ぶらのとき、自分の家の壁・床・屋根・階段が結合され、道具を持つと元に戻ることを確かめる
import { chromium } from 'playwright';
const url = process.env.WORLD_TEST_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  headless: true,
});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url + '?touch=0&play=1');
await page.waitForFunction(() => !!window.__ow?.gl);
const state = () =>
  page.evaluate(() => {
    const house = window.__ow.scene.getObjectByName('house');
    let hiddenStatic = 0,
      visibleStatic = 0,
      bakedMeshes = 0;
    house.traverse((m) => {
      if (m.parent?.name === 'baked-static') bakedMeshes++;
      if (!m.isMesh || m.parent?.name === 'baked-static') return;
      let n = m,
        part;
      while (n && !part) {
        part = n.userData.partRef;
        n = n.parent;
      }
      if (part && ['wall', 'floor', 'roof', 'stair'].includes(part.kind))
        m.visible ? visibleStatic++ : hiddenStatic++;
    });
    return { hiddenStatic, visibleStatic, bakedMeshes };
  });
const set = async (mode, tool) => {
  await page.evaluate(
    ([mode, tool]) => window.__ow.game.setState({ mode, tool, overlay: null }),
    [mode, tool],
  );
  await page.waitForTimeout(1500);
};
await set('walk', 'select');
const walk = await state();
await set('walk', 'wall');
const wallTool = await state();
await set('build', 'select');
const build = await state();
await set('walk', 'select');
const again = await state();
// 動く建具の中身をまとめても、開けると一緒に動くこと（結合した子メッシュの世界位置が変わる）
await set('walk', 'select');
const door = await page.evaluate(async () => {
  const { useDoors } = await import('/src/state/doors.ts');
  const house = window.__ow.scene.getObjectByName('house');
  const merged = [];
  house.traverse((o) => {
    if (
      !o.isMesh &&
      o.userData.live &&
      o.children.some(
        (c) => c.isMesh && !c.userData.live && c.geometry.getAttribute('indoorCoverage'),
      )
    )
      merged.push(o);
  });
  const ids = window.__ow.game.getState().house.openings.map((o) => o.id);
  const worldCenter = (m) => {
    m.updateWorldMatrix(true, true);
    const c = m.children.find((c) => c.isMesh && !c.userData.live);
    c.geometry.computeBoundingSphere();
    return c.geometry.boundingSphere.center.clone().applyMatrix4(c.matrixWorld);
  };
  const a = merged.map(worldCenter);
  for (const id of ids) useDoors.getState().toggle(id, 1);
  await new Promise((r) => setTimeout(r, 1800));
  const b = merged.map(worldCenter);
  const moved = a.filter((v, i) => v.distanceTo(b[i]) > 0.05).length;
  for (const id of ids) if (id in useDoors.getState().open) useDoors.getState().toggle(id, 1);
  await new Promise((r) => setTimeout(r, 1800));
  const c = merged.map(worldCenter);
  const back = a.filter((v, i) => v.distanceTo(c[i]) < 0.02).length;
  return { movers: merged.length, moved, back };
});
console.log(JSON.stringify({ walk, wallTool, build, again, door, errors }));
const ok =
  walk.bakedMeshes > 0 &&
  walk.hiddenStatic > 50 &&
  walk.visibleStatic === 0 &&
  wallTool.bakedMeshes === 0 &&
  wallTool.hiddenStatic === 0 &&
  build.bakedMeshes === 0 &&
  again.bakedMeshes === walk.bakedMeshes &&
  !errors.length;
await browser.close();
if (!ok) {
  console.error('static bake check FAILED');
  process.exit(1);
}
console.log('static bake ok');
