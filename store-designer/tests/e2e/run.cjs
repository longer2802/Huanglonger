/**
 * 驗收測試（瀏覽器自動化）：node tests/e2e/run.cjs [網址]
 * 需要先啟動 npm run dev 或 npm run preview。
 * 截圖輸出到 docs/screenshots，結果輸出到 docs/TEST_RESULTS.json。
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const URL = process.argv[2] || "http://localhost:5180/";
const ROOT = path.resolve(__dirname, "../..");
const SHOTS = path.join(ROOT, "docs/screenshots");
const DL = path.join(ROOT, "tests/e2e/.downloads");
const ASSETS = path.join(__dirname, "assets");
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });

const results = [];
function record(id, name, ok, detail, how) {
  results.push({ id, name, ok, detail, how });
  console.log(`${ok ? "PASS" : "FAIL"} 測試${id} ${name}：${detail}`);
}
async function step(id, name, how, fn) {
  try {
    const r = await fn();
    record(id, name, r.ok, r.detail, how);
  } catch (e) {
    record(id, name, false, "例外：" + (e && e.message ? e.message.split("\n")[0] : String(e)), how);
  }
}

const ARGS = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"];

async function boot(page) {
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__app && window.__app.p, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const skip = page.locator("[data-tut=skip]");
  if (await skip.count()) await skip.click();
}
const st = (page, fn, arg) => page.evaluate(fn, arg);
async function openDemo(page, name) {
  await st(page, async (n) => {
    const a = window.__app;
    const l = await a.listProjects();
    a.open(l.find((p) => p.name.includes(n)));
  }, name);
  await page.waitForTimeout(600);
}
/** 重新建立乾淨的示範專案（避免前一個測試的修改影響下一個測試） */
async function freshDemo(page, name) {
  await st(page, async (n) => {
    const a = window.__app;
    const list = await a.createDemos();
    a.open(list.find((p) => p.name.includes(n)));
  }, name);
  await page.waitForTimeout(700);
}
async function screenOf(page, x, y, z) {
  return st(page, ([x, y, z]) => {
    const s3 = window.__app.s3;
    const v = s3.cam.position.clone().set(x, y, z);
    v.project(s3.cam);
    const r = s3.renderer.domElement.getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }, [x, y, z]);
}
async function panel(page, k) {
  const open = await st(page, (k) => window.__app.panel === k, k);
  if (!open) {
    if (k === "export") await page.click("button.tbtn.primary");
    else if (k === "projects") await page.click("button.proj");
    else await page.click(`.rail-btn[data-panel=${k}]`);
  }
  await page.waitForTimeout(250);
}
async function waitIdle(page, ms = 500) {
  await page.waitForTimeout(ms);
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name) });
}
async function download(page, click) {
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), click()]);
  const file = path.join(DL, d.suggestedFilename());
  await d.saveAs(file);
  return file;
}
function imgStats(file) {
  const out = execFileSync("python3", ["-I", "-c", `
import sys, json
from PIL import Image, ImageStat
im = Image.open(sys.argv[1]).convert("RGB")
st = ImageStat.Stat(im)
small = im.resize((64, 64))
data = list(small.get_flattened_data() if hasattr(small, "get_flattened_data") else small.getdata())
colors = len(set(data))
big = im.resize((480, 270))
bd = list(big.get_flattened_data() if hasattr(big, "get_flattened_data") else big.getdata())
logo = sum(1 for p in bd if abs(p[0]-196) < 40 and abs(p[1]-64) < 40 and abs(p[2]-44) < 40)
print(json.dumps({"w": im.width, "h": im.height, "mean": st.mean, "std": st.stddev, "colors": colors, "logo": logo}))
`, file]).toString();
  return JSON.parse(out);
}
const notBlank = (s) => s.std.some((v) => v > 10) && s.colors > 40 && s.mean.some((v) => v > 25);

(async () => {
  const browser = await chromium.launch({ args: ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await boot(page);
  await shot(page, "00_desktop_demo_split.png");

  // 01
  await step("01", "4×8 公尺店面約 9.68 坪", "UI：專案 → 新增專案 → 室內店面 4×8 → 建立；讀取空間面板的坪數欄位", async () => {
    await panel(page, "projects");
    await page.click("[data-act=new-project]");
    await page.click("[data-act=np-mode][data-k=interior]");
    await page.fill("#np-w", "4");
    await page.fill("#np-d", "8");
    await page.fill("#np-name", "驗收測試店");
    await page.click("[data-act=np-create]");
    await waitIdle(page);
    await panel(page, "space");
    const v = await page.inputValue("[data-in='sp.ping']");
    await shot(page, "01_new_4x8_space.png");
    return { ok: Math.abs(parseFloat(v) - 9.68) < 0.01, detail: `坪數欄位顯示 ${v} 坪` };
  });

  // 02
  let fridgeId = null;
  await step("02", "2D 新增 120×70×190 冰箱，3D 尺寸位置正確", "UI：設備面板點「直立式冰箱」；讀取 3D 物件的包圍盒", async () => {
    await panel(page, "equip");
    await page.fill("[data-in='lib.q']", "冰箱");
    await waitIdle(page, 300);
    await page.click(".lib-item[data-k=fridge]");
    await waitIdle(page, 700);
    const r = await st(page, () => {
      const a = window.__app;
      const o = a.s.objects.find((x) => x.type === "fridge");
      const g = a.s3.objs.get(o.id).group;
      const THREE_Box = g.children[0].constructor;
      void THREE_Box;
      g.updateMatrixWorld(true);
      const box = new (Object.getPrototypeOf(a.s3.scene).constructor === undefined ? Object : Object)();
      void box;
      // 以頂點計算世界座標包圍盒
      let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
      g.traverse((m) => {
        if (!m.isMesh || !m.geometry || m.userData.helper) return;
        const pos = m.geometry.attributes.position;
        const v = m.position.clone();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          min = [Math.min(min[0], v.x), Math.min(min[1], v.y), Math.min(min[2], v.z)];
          max = [Math.max(max[0], v.x), Math.max(max[1], v.y), Math.max(max[2], v.z)];
        }
      });
      return { id: o.id, data: [o.x, o.z, o.w, o.d, o.h], size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(max[0] + min[0]) / 2, (max[2] + min[2]) / 2] };
    });
    fridgeId = r.id;
    await shot(page, "02_fridge_added_2d_3d.png");
    const okSize = Math.abs(r.size[0] - 1.2) < 0.08 && Math.abs(r.size[1] - 1.9) < 0.08 && Math.abs(r.size[2] - 0.7) < 0.12;
    const okPos = Math.abs(r.center[0] - r.data[0]) < 0.08 && Math.abs(r.center[1] - r.data[1]) < 0.12;
    return { ok: okSize && okPos && r.data[2] === 1.2 && r.data[3] === 0.7 && r.data[4] === 1.9, detail: `資料 ${r.data[2]}×${r.data[3]}×${r.data[4]} m；3D 模型外框 ${r.size.map((v) => v.toFixed(2)).join("×")}（寬×高×深，含把手）；中心差 ${(Math.hypot(r.center[0] - r.data[0], r.center[1] - r.data[1]) * 100).toFixed(1)} cm` };
  });

  // 03
  await step("03", "3D 移動冰箱，2D 同步", "UI：在 3D 畫面用滑鼠拖曳冰箱；比對資料與 2D 圖形位置", async () => {
    await page.click("[data-act=view][data-k=split]");
    await st(page, () => window.__app.s3.setPreset("top", false));
    await waitIdle(page, 400);
    const before = await st(page, (id) => { const o = window.__app.s.objects.find((x) => x.id === id); const r = document.querySelector(`[data-id="${id}"] polygon`).getBoundingClientRect(); return { x: o.x, z: o.z, sx: r.x, sy: r.y }; }, fridgeId);
    const [sx, sy] = await screenOf(page, before.x, 1.9, before.z);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(sx - i * 9, sy - i * 7);
    await page.mouse.up();
    await waitIdle(page, 600);
    const after = await st(page, (id) => { const o = window.__app.s.objects.find((x) => x.id === id); const r = document.querySelector(`[data-id="${id}"] polygon`).getBoundingClientRect(); return { x: o.x, z: o.z, sx: r.x, sy: r.y }; }, fridgeId);
    await shot(page, "03_fridge_dragged_in_3d.png");
    const moved = Math.hypot(after.x - before.x, after.z - before.z);
    const moved2d = Math.hypot(after.sx - before.sx, after.sy - before.sy);
    return { ok: moved > 0.2 && moved2d > 5, detail: `資料移動 ${(moved * 100).toFixed(0)} cm，2D 圖形移動 ${moved2d.toFixed(0)} px` };
  });

  // 04
  await step("04", "旋轉 90 度，碰撞範圍同步", "UI：屬性面板「順時針 90°」；讀取 2D 外框與碰撞檢查", async () => {
    await st(page, (id) => window.__app.select(id), fridgeId);
    await waitIdle(page, 200);
    const box = async () => st(page, (id) => { const r = document.querySelector(`[data-id="${id}"] polygon`).getBoundingClientRect(); return [r.width, r.height]; }, fridgeId);
    const b0 = await box();
    await page.click("#props [data-act='rot+']");
    await waitIdle(page, 500);
    const b1 = await box();
    const rot = await st(page, (id) => window.__app.s.objects.find((x) => x.id === id).rot, fridgeId);
    await shot(page, "04_fridge_rotated.png");
    const swapped = Math.abs(b0[0] / b0[1] - b1[1] / b1[0]) < 0.08;
    return { ok: rot === 90 && swapped, detail: `旋轉後角度 ${rot}°；2D 外框 ${b0.map(Math.round).join("×")} → ${b1.map(Math.round).join("×")} px（碰撞判定使用同一組角點，另有單元測試驗證旋轉後才會碰撞）` };
  });

  // 05
  await step("05", "透明 PNG Logo 貼在招牌，旋轉攝影機後仍附著", "UI：品牌面板上傳 PNG、快速張貼到店面招牌與櫃台；切換多個視角截圖", async () => {
    await freshDemo(page, "艾格森蛋餅");
    await panel(page, "brand");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("[data-act=brand-upload][data-k=logo]")]);
    await fc.setFiles(path.join(ASSETS, "logo-transparent.png"));
    await waitIdle(page, 1200);
    const info = await st(page, async () => {
      const a = window.__app;
      const id = a.p.brand.logoId;
      const req = indexedDB.open("store-designer");
      const db = await new Promise((r) => (req.onsuccess = () => r(req.result)));
      const rec = await new Promise((r) => { const q = db.transaction("images").objectStore("images").get(id); q.onsuccess = () => r(q.result); });
      const bmp = await createImageBitmap(rec.blob);
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext("2d");
      g.drawImage(bmp, 0, 0);
      const px = g.getImageData(2, 2, 1, 1).data;
      return { type: rec.type, corner: Array.from(px), w: rec.w, h: rec.h };
    });
    await page.click("[data-act=quick-logo][data-k=counter]");
    await waitIdle(page, 400);
    await panel(page, "brand");
    await page.click("[data-act=quick-logo][data-k=sign]");
    await waitIdle(page, 800);
    const views = ["front", "iso", "right", "customer"];
    for (const v of views) {
      await page.click(`#cam-bar [data-act=cam][data-k=${v}]`).catch(async () => st(page, (k) => window.__app.s3.setPreset(k, false), v));
      await waitIdle(page, 900);
      await shot(page, `05_logo_${v}.png`);
    }
    const att = await st(page, () => {
      const a = window.__app;
      const d = a.s.decals.find((x) => x.imageId === a.p.brand.logoId);
      const entry = a.s3.objs.get(d.targetId);
      let found = false;
      entry.group.traverse((m) => { if (m.userData.decalId === d.id) found = true; });
      const sign = a.s.objects.find((o) => o.type === "sign");
      return { target: a.s.objects.find((o) => o.id === d.targetId).name, attached: found, signLogo: sign.props.logo };
    });
    return { ok: info.type === "image/png" && info.corner[3] === 0 && att.attached && att.signLogo === "left", detail: `上傳後仍為 PNG、角落透明度 ${info.corner[3]}；Logo 貼圖是「${att.target}」3D 群組的子物件（隨物件移動）＝${att.attached}；招牌 Logo 位置 ${att.signLogo}；已切換 ${views.length} 個視角截圖` };
  });

  // 06
  await step("06", "繁體中文菜單貼在牆壁與攤車側面", "UI：品牌面板上傳菜單 → 「貼到 3D」→ 在 3D 點牆面；攤車示範同樣點車身左側", async () => {
    await panel(page, "brand");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("[data-act=brand-upload][data-k=menu]")]);
    await fc.setFiles(path.join(ASSETS, "menu-zh.jpg"));
    await waitIdle(page, 1200);
    await st(page, () => window.__app.s3.setPreset("iso", false));
    await panel(page, "brand");
    const menuId = await st(page, () => window.__app.p.brand.menuId);
    await page.click(`[data-act=pick-img][data-k="${menuId}"]`);
    await waitIdle(page, 400);
    const n0 = await st(page, () => window.__app.s.decals.length);
    const [wx, wy] = await screenOf(page, 3.99, 2.35, 2.3);
    await page.mouse.click(wx, wy);
    await waitIdle(page, 900);
    const wall = await st(page, (id) => window.__app.s.decals.filter((d) => d.imageId === id).map((d) => d.targetId.startsWith("wall:") ? d.targetId : (window.__app.s.objects.find((o) => o.id === d.targetId) || {}).name), menuId);
    await shot(page, "06_menu_on_wall.png");
    // 攤車
    await freshDemo(page, "行動攤車");
    await panel(page, "brand");
    const [fc2] = await Promise.all([page.waitForEvent("filechooser"), page.click("[data-act=brand-upload][data-k=menu]")]);
    await fc2.setFiles(path.join(ASSETS, "menu-zh.jpg"));
    await waitIdle(page, 1200);
    const cart = await st(page, () => { const a = window.__app; a.s3.setPreset("iso", false); const c = a.s.objects.find((o) => o.type === "cart"); return { id: c.id, x: c.x, z: c.z, w: c.w, d: c.d, h: c.h, rot: c.rot, menuId: a.p.brand.menuId }; });
    await panel(page, "brand");
    await page.click(`[data-act=pick-img][data-k="${cart.menuId}"]`);
    const r = (cart.rot * Math.PI) / 180;
    const lx = cart.x - Math.cos(r) * (cart.w / 2 + 0.005) + Math.sin(r) * cart.d * 0.25;
    const lz = cart.z - Math.sin(r) * (cart.w / 2 + 0.005) - Math.cos(r) * cart.d * 0.25;
    const nLeft0 = await st(page, (id) => window.__app.s.decals.filter((d) => d.targetId === id && d.face === "left").length, cart.id);
    const [cx, cy] = await screenOf(page, lx, cart.h * 0.42, lz);
    await page.mouse.click(cx, cy);
    await waitIdle(page, 900);
    const side = await st(page, (m) => window.__app.s.decals.filter((d) => d.imageId === m).map((d) => `${d.targetId}:${d.face}`), cart.menuId);
    await st(page, () => window.__app.s3.setPreset("left", false));
    await waitIdle(page, 800);
    await shot(page, "06_menu_on_cart_side.png");
    const okWall = wall.some((t) => t.startsWith("wall:"));
    const nLeft1 = await st(page, (id) => window.__app.s.decals.filter((d) => d.targetId === id && d.face === "left").length, cart.id);
    const okCart = nLeft1 === nLeft0 + 1;
    return { ok: okWall && okCart, detail: `店內菜單貼圖目標：${wall.join("、") || "無"}（新增前共 ${n0} 張貼圖）；攤車左側貼圖 ${nLeft0} → ${nLeft1} 張（${side.join("、")}）` };
  });

  // 07
  await step("07", "修改品牌顏色，選定物件同步更新", "UI：品牌面板改主要顏色 → 一鍵品牌套用（勾選項目）", async () => {
    await freshDemo(page, "艾格森蛋餅");
    await panel(page, "brand");
    await st(page, () => window.__app.s3.setPreset("front", false));
    await waitIdle(page, 600);
    await shot(page, "07_brand_before.png");
    await page.$eval("[data-in='b.primary']", (el) => { el.value = "#8e2f4c"; el.dispatchEvent(new Event("change", { bubbles: true })); });
    await waitIdle(page, 400);
    await page.click("[data-act=brand-apply]");
    await page.click("[data-act=brand-apply-go]");
    await waitIdle(page, 1000);
    const r = await st(page, () => { const a = window.__app; const c = a.s.objects.find((o) => o.type === "counter"); const s = a.s.objects.find((o) => o.type === "sign"); const aw = a.s.objects.find((o) => o.type === "awning"); return { brand: a.p.brand.primary, counter: c.color, sign: s.props.bg, awning: aw.color }; });
    await shot(page, "07_brand_after.png");
    // 復原
    await page.click("#btn-undo");
    await waitIdle(page, 400);
    const undone = await st(page, () => window.__app.s.objects.find((o) => o.type === "counter").color);
    return { ok: r.counter === "#8e2f4c" && r.sign === "#8e2f4c" && r.awning === "#8e2f4c" && undone !== "#8e2f4c", detail: `品牌色 ${r.brand} → 櫃台 ${r.counter}、招牌底色 ${r.sign}、遮雨棚 ${r.awning}；按復原後櫃台回到 ${undone}` };
  });

  // 08
  await step("08", "煎台放在工作檯上，移動工作檯時同步", "UI：在 2D 平面圖用滑鼠拖曳「煎台工作檯」", async () => {
    await freshDemo(page, "艾格森蛋餅");
    await page.click("[data-act=view][data-k=split]");
    await waitIdle(page, 300);
    const ids = await st(page, () => { const a = window.__app; const g = a.s.objects.find((o) => o.type === "griddle"); return { g: g.id, p: g.parentId, gx: g.x, gz: g.z }; });
    const box = await page.locator(`#pane2d [data-id="${ids.p}"] polygon`).boundingBox();
    const sx = box.x + box.width / 2;
    const sy = box.y + box.height * 0.85;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(sx + i * 6, sy + i * 4);
    await page.mouse.up();
    await waitIdle(page, 500);
    const r = await st(page, (ids) => { const a = window.__app; const g = a.s.objects.find((o) => o.id === ids.g); const p = a.s.objects.find((o) => o.id === ids.p); return { gx: g.x, gz: g.z, px: p.x, pz: p.z, gy: g.y, ph: p.h + p.y, parent: g.parentId === p.id }; }, ids);
    await shot(page, "08_griddle_follows_bench.png");
    const dg = Math.hypot(r.gx - ids.gx, r.gz - ids.gz);
    return { ok: r.parent && dg > 0.05 && Math.abs(r.gy - r.ph) < 0.01, detail: `煎台跟著移動 ${(dg * 100).toFixed(0)} cm，仍在工作檯上（高度 ${r.gy.toFixed(2)} m＝檯面 ${r.ph.toFixed(2)} m）` };
  });

  // 09
  await step("09", "行動攤車與市集攤位，所有物件可編輯", "UI：新增專案（攤車、市集）；逐一選取每個物件，在屬性面板修改寬度並檢查", async () => {
    const out = [];
    for (const mode of ["cart", "booth", "行動攤車", "市集攤位"]) {
      if (mode === "cart" || mode === "booth") {
        await panel(page, "projects");
        await page.click("[data-act=new-project]");
        await page.click(`[data-act=np-mode][data-k=${mode}]`);
        await page.click("[data-act=np-create]");
      } else await openDemo(page, mode);
      await waitIdle(page, 700);
      const ids = await st(page, () => window.__app.s.objects.map((o) => o.id));
      let ok = 0;
      for (const id of ids) {
        await st(page, (i) => window.__app.select(i), id);
        const w0 = await st(page, (i) => window.__app.s.objects.find((o) => o.id === i).w, id);
        const target = Math.round(w0 * 100 + 10);
        await page.fill("#props [data-in='o.w']", String(target));
        await page.press("#props [data-in='o.w']", "Enter");
        await page.locator("#props [data-in='o.w']").dispatchEvent("change");
        const w1 = await st(page, (i) => window.__app.s.objects.find((o) => o.id === i).w, id);
        if (Math.abs(w1 * 100 - target) < 0.6) ok++;
      }
      await st(page, () => window.__app.select(null));
      await waitIdle(page, 500);
      await shot(page, `09_${encodeURIComponent(mode).replace(/%/g, "")}.png`);
      out.push({ mode: { cart: "新攤車", booth: "新市集", 行動攤車: "攤車示範", 市集攤位: "市集示範" }[mode], n: ids.length, ok });
    }
    return { ok: out.every((o) => o.n >= 1 && o.ok === o.n), detail: out.map((o) => `${o.mode}：${o.ok}/${o.n} 個物件可修改尺寸`).join("；") };
  });

  // 10
  await step("10", "設備重疊、堵住出入口顯示警示", "UI：設備面板加入置物架與木椅，用屬性面板把位置移到冰箱上、門口前", async () => {
    await freshDemo(page, "艾格森蛋餅");
    const e0 = await st(page, () => window.__app.issues.filter((i) => i.level === "error").length);
    const f = await st(page, () => { const o = window.__app.s.objects.find((x) => x.type === "fridge"); return { x: o.x, z: o.z }; });
    const door = await st(page, () => { const o = window.__app.s.objects.find((x) => x.type === "glassdoor"); return { x: o.x, z: o.z }; });
    await panel(page, "equip");
    await page.fill("[data-in='lib.q']", "置物架");
    await waitIdle(page, 300);
    await page.click(".lib-item[data-k=rack]");
    await page.fill("#props [data-in='o.x']", String(Math.round(f.x * 100)));
    await page.locator("#props [data-in='o.x']").dispatchEvent("change");
    await page.fill("#props [data-in='o.z']", String(Math.round(f.z * 100 + 20)));
    await page.locator("#props [data-in='o.z']").dispatchEvent("change");
    await panel(page, "furn");
    await page.click(".lib-item[data-k=chair]");
    await page.fill("#props [data-in='o.x']", String(Math.round(door.x * 100)));
    await page.locator("#props [data-in='o.x']").dispatchEvent("change");
    await page.fill("#props [data-in='o.z']", String(Math.round(door.z * 100 - 50)));
    await page.locator("#props [data-in='o.z']").dispatchEvent("change");
    await waitIdle(page, 700);
    const titles = await st(page, () => window.__app.issues.filter((i) => i.level === "error").map((i) => i.title));
    const dbg = await st(page, () => { const a = window.__app; const c = a.s.objects.find((o) => o.id === a.sel); const d = a.s.objects.find((x) => x.type === "glassdoor"); return `椅子 (${c.x.toFixed(2)}, ${c.z.toFixed(2)})、門 (${d.x.toFixed(2)}, ${d.z.toFixed(2)}, rot ${d.rot})`; });
    await page.click(".st-warn");
    await waitIdle(page, 300);
    await shot(page, "10_overlap_door_warning.png");
    return { ok: e0 === 0 && titles.includes("設備重疊") && titles.includes("出入口被擋住"), detail: `原本 ${e0} 個錯誤；加入後：${[...new Set(titles)].join("、")}（${dbg}）` };
  });

  // 11
  await step("11", "儲存後重新整理，設備、Logo、菜單、材質都保留", "UI：按儲存 → 重新整理頁面 → 比對專案資料並確認圖片仍在 IndexedDB", async () => {
    await freshDemo(page, "艾格森蛋餅");
    await panel(page, "brand");
    for (const [k, f] of [["logo", "logo-transparent.png"], ["menu", "menu-zh.jpg"]]) {
      const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click(`[data-act=brand-upload][data-k=${k}]`)]);
      await fc.setFiles(path.join(ASSETS, f));
      await waitIdle(page, 1000);
    }
    await page.click("[data-act=quick-logo][data-k=counter]");
    await waitIdle(page, 400);
    await panel(page, "material");
    await page.click("[data-act=style][data-k=industrial]");
    await page.selectOption("[data-in='st.floorMat']", "tile-retro");
    await waitIdle(page, 300);
    await page.click("[data-act=save]");
    await waitIdle(page, 900);
    const before = await st(page, () => JSON.stringify({ ...window.__app.p, updatedAt: 0 }));
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__app && window.__app.p);
    await waitIdle(page, 1500);
    const r = await st(page, async () => {
      const a = window.__app;
      const req = indexedDB.open("store-designer");
      const db = await new Promise((res) => (req.onsuccess = () => res(req.result)));
      const ids = [a.p.brand.logoId, a.p.brand.menuId, ...a.s.decals.map((d) => d.imageId)].filter(Boolean);
      let found = 0;
      for (const id of ids) {
        const rec = await new Promise((res) => { const q = db.transaction("images").objectStore("images").get(id); q.onsuccess = () => res(q.result); });
        if (rec && rec.blob && rec.blob.size > 0) found++;
      }
      return { json: JSON.stringify({ ...a.p, updatedAt: 0 }), ids: ids.length, found, floor: a.s.style.floorMat, style: a.s.style.key, objs: a.s.objects.length };
    });
    await shot(page, "11_after_reload.png");
    return { ok: r.json === before && r.found === r.ids, detail: `重新整理後專案資料完全相同＝${r.json === before}；${r.objs} 個物件、風格 ${r.style}、地板 ${r.floor}；${r.found}/${r.ids} 張圖片（Logo、菜單、貼圖）仍在` };
  });

  // 12
  await step("12", "匯出 PNG 不是黑畫面、空白，且有品牌素材", "UI：匯出面板下載 3D 鳥瞰、2D 平面、品牌配置、店面正面 PNG；用 Python 檢查像素", async () => {
    const skip = page.locator("[data-tut=skip]");
    if (await skip.count()) await skip.click();
    await panel(page, "export");
    const files = [];
    for (const k of ["iso", "plan", "brand", "front", "flow"]) {
      files.push(await download(page, () => page.click(`[data-act=export-png][data-k=${k}]`)));
      await waitIdle(page, 300);
    }
    const stats = files.map((f) => ({ f: path.basename(f), ...imgStats(f) }));
    for (const f of files) fs.copyFileSync(f, path.join(SHOTS, "12_export_" + path.basename(f).replace(/^.*?_/, "")));
    // 品牌素材：Logo 圖片確實出現在品牌配置圖中（比對主色像素）
    const brand = stats.find((s) => s.f.includes("_brand_"));
    return { ok: stats.every(notBlank) && brand.logo > 30, detail: stats.map((s) => `${s.f}（${s.w}×${s.h}，標準差 ${Math.max(...s.std).toFixed(0)}，色數 ${s.colors}，Logo 紅色像素 ${s.logo}）`).join("；") };
  });

  // 13
  await step("13", "匯出、匯入 JSON 完整還原", "UI：匯出 JSON 備份 → 專案面板「匯入 JSON 專案備份」選同一檔案 → 比對", async () => {
    await panel(page, "export");
    const file = await download(page, () => page.click("[data-act=export-json]"));
    const before = await st(page, () => { const a = window.__app; return JSON.stringify({ schemes: a.p.schemes, brand: a.p.brand, mode: a.p.mode }); });
    await panel(page, "projects");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("[data-act=import-json]")]);
    await fc.setFiles(file);
    await waitIdle(page, 1500);
    const after = await st(page, () => { const a = window.__app; return { j: JSON.stringify({ schemes: a.p.schemes, brand: a.p.brand, mode: a.p.mode }), id: a.p.id, name: a.p.name }; });
    await shot(page, "13_imported_json.png");
    const size = fs.statSync(file).size;
    return { ok: after.j === before, detail: `備份檔 ${(size / 1024).toFixed(0)} KB（含圖片）；匯入成新專案「${after.name}」，方案、物件、貼圖、品牌資料完全相同＝${after.j === before}` };
  });

  // 16
  await step("16", "移動路徑不穿牆、不穿大型設備", "UI：動線面板開啟顯示；路徑取樣檢查（另有單元測試）", async () => {
    await freshDemo(page, "艾格森蛋餅");
    await panel(page, "flow");
    await page.check("[data-in='flow.show']");
    await waitIdle(page, 800);
    const r = await st(page, () => {
      const a = window.__app;
      const f = a.flow;
      const legs = [...f.staffLegs, f.customerOrder, f.customerPickup, f.supply].filter((l) => l && l.pts && l.len !== null);
      const solids = a.s.objects.filter((o) => !o.parentId && ["fridge", "rack", "bench", "prep", "sink2", "handsink", "counter", "pass", "underfridge", "fryer", "table4", "table2"].includes(o.type));
      let bad = [];
      for (const l of legs)
        for (let i = 1; i < l.pts.length; i++) {
          const [p0, p1] = [l.pts[i - 1], l.pts[i]];
          const n = Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 0.05);
          for (let k = 0; k <= n; k++) {
            const x = p0[0] + ((p1[0] - p0[0]) * k) / Math.max(n, 1);
            const z = p0[1] + ((p1[1] - p0[1]) * k) / Math.max(n, 1);
            if (x < 0 || x > a.s.space.w || z < 0 || z > a.s.space.d + a.s.space.outside) bad.push("牆外");
            for (const o of solids) {
              const r = (o.rot * Math.PI) / 180;
              const dx = x - o.x, dz = z - o.z;
              const u = dx * Math.cos(r) + dz * Math.sin(r);
              const v = -dx * Math.sin(r) + dz * Math.cos(r);
              if (Math.abs(u) < o.w / 2 - 0.03 && Math.abs(v) < o.d / 2 - 0.03) bad.push(o.name);
            }
          }
        }
      return { legs: legs.length, bad: [...new Set(bad)], unreachable: f.unreachable };
    });
    await shot(page, "16_flow_paths.png");
    await st(page, () => window.__app.s3.setPreset("top", false));
    await waitIdle(page, 600);
    await shot(page, "16_flow_paths_top3d.png");
    return { ok: r.legs > 3 && r.bad.length === 0 && r.unreachable.length === 0, detail: `${r.legs} 段路徑（員工、顧客、補貨），穿越牆或設備：${r.bad.length ? r.bad.join("、") : "無"}；無法抵達：${r.unreachable.length ? r.unreachable.join("、") : "無"}` };
  });

  // 17
  await step("17", "多方案資料相互獨立", "UI：方案面板「複製目前方案」→ 在新方案刪除冰箱、改尺寸 → 切回原方案比對", async () => {
    await panel(page, "schemes");
    const orig = await st(page, () => { const a = window.__app; return { id: a.s.id, n: a.s.objects.length, w: a.s.space.w, j: JSON.stringify(a.s.objects) }; });
    await page.click("[data-act=scheme-copy]");
    await waitIdle(page, 500);
    const fid = await st(page, () => window.__app.s.objects.find((o) => o.type === "fridge").id);
    await st(page, (id) => window.__app.select(id), fid);
    await page.click("#props [data-act=del]");
    await waitIdle(page, 300);
    const copy = await st(page, () => ({ id: window.__app.s.id, n: window.__app.s.objects.length }));
    await panel(page, "schemes");
    await waitIdle(page, 300);
    await shot(page, "17_scheme_compare.png");
    await page.click(`[data-act=scheme][data-k="${orig.id}"]`);
    await waitIdle(page, 400);
    const back = await st(page, () => ({ n: window.__app.s.objects.length, j: JSON.stringify(window.__app.s.objects) }));
    return { ok: copy.id !== orig.id && copy.n < orig.n && back.j === orig.j, detail: `原方案 ${orig.n} 個物件；複製方案刪除冰箱後 ${copy.n} 個；切回原方案仍是 ${back.n} 個且內容相同` };
  });

  // 18
  await step("18", "關閉移動時間後，原有營運結果不受影響", "UI：動線面板取消「移動時間納入營運模擬」→ 移動設備 → 比對出餐時間與產能", async () => {
    await panel(page, "flow");
    const on = await st(page, () => ({ lead: window.__app.flow.leadSec, cap: window.__app.flow.capacityPerHour }));
    await page.uncheck("[data-in='ops.includeMove']");
    await waitIdle(page, 600);
    const off1 = await st(page, () => { const a = window.__app; const sum = a.s.ops.sequence.reduce((n, id) => n + (a.s.stations.find((x) => x.id === id).sec || 0), 0); return { lead: a.flow.leadSec, cap: a.flow.capacityPerHour, sum }; });
    await st(page, () => { const a = window.__app; const c = a.s.objects.find((o) => o.type === "counter"); a.select(c.id); });
    await page.fill("#props [data-in='o.x']", "250");
    await page.locator("#props [data-in='o.x']").dispatchEvent("change");
    await waitIdle(page, 700);
    const off2 = await st(page, () => ({ lead: window.__app.flow.leadSec, cap: window.__app.flow.capacityPerHour }));
    await shot(page, "18_move_time_off.png");
    return { ok: off1.lead === off1.sum && off2.lead === off1.lead && off2.cap === off1.cap && on.lead > off1.lead, detail: `開啟時出餐 ${on.lead.toFixed(0)} 秒；關閉後 ${off1.lead} 秒＝各站秒數加總 ${off1.sum}；移動櫃台後仍為 ${off2.lead} 秒、產能 ${off2.cap} 單/時不變` };
  });

  // PDF、CSV（附加）
  await step("X1", "PDF 提案書與設備清單", "UI：匯出 PDF、CSV", async () => {
    await panel(page, "export");
    const pdf = await download(page, () => page.click("[data-act=export-pdf]"));
    const csv = await download(page, () => page.click("[data-act=export-csv]"));
    const head = fs.readFileSync(pdf).slice(0, 5).toString();
    const pages = (fs.readFileSync(pdf).toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    const csvText = fs.readFileSync(csv, "utf8");
    fs.copyFileSync(pdf, path.join(SHOTS, "X1_proposal.pdf"));
    return { ok: head === "%PDF-" && pages >= 6 && csvText.includes("名稱") && csvText.includes("直立式冰箱"), detail: `PDF ${pages} 頁、${(fs.statSync(pdf).size / 1024).toFixed(0)} KB；CSV ${csvText.split("\n").length} 行` };
  });

  // 15：手機、平板
  await step("15", "手機與平板尺寸、觸控操作", "Playwright 模擬 iPhone 13 與 iPad（觸控事件）；不是實機", async () => {
    const out = [];
    for (const [label, dev] of [["iPhone 13", devices["iPhone 13"]], ["iPad (gen 7)", devices["iPad (gen 7)"]]]) {
      const c = await browser.newContext({ ...dev, acceptDownloads: true });
      const p = await c.newPage();
      const errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      await boot(p);
      const tag = label.startsWith("iPhone") ? "phone" : "tablet";
      await shot(p, `15_${tag}_home.png`);
      // 點選設備面板（底部浮動工具列）
      await p.locator(".rail-btn[data-panel=equip]").tap();
      await p.waitForTimeout(600);
      await shot(p, `15_${tag}_equip_sheet.png`);
      const n0 = await st(p, () => window.__app.s.objects.length);
      await p.locator(".lib-item[data-k=fridge]").tap();
      await p.waitForTimeout(700);
      const n1 = await st(p, () => window.__app.s.objects.length);
      await shot(p, `15_${tag}_added.png`);
      // 2D：單指拖曳物件、雙指縮放（先關閉屬性面板，避免手指點到面板）
      const sel = await st(p, () => window.__app.sel);
      await p.locator("#props [data-act=deselect]").tap();
      await p.locator("[data-act=view][data-k='2d']").tap();
      await p.waitForTimeout(500);
      const cdp = await c.newCDPSession(p);
      const box = await p.locator(`#pane2d [data-id="${sel}"] polygon`).boundingBox();
      const o0 = await st(p, (id) => { const o = window.__app.s.objects.find((x) => x.id === id); return [o.x, o.z]; }, sel);
      const tp = (x, y, id = 1) => ({ x, y, id, radiusX: 2, radiusY: 2, force: 1 });
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [tp(cx, cy)] });
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [tp(cx - i * 5, cy + i * 4)] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await p.waitForTimeout(500);
      const o1 = await st(p, (id) => { const o = window.__app.s.objects.find((x) => x.id === id); return [o.x, o.z]; }, sel);
      const z0 = await st(p, () => window.__app.p2.zoomPct());
      const pane = await p.locator("#pane2d").boundingBox();
      const mx = pane.x + pane.width / 2, my = pane.y + pane.height * 0.3;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [tp(mx - 30, my, 1), tp(mx + 30, my, 2)] });
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [tp(mx - 30 - i * 10, my, 1), tp(mx + 30 + i * 10, my, 2)] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await p.waitForTimeout(400);
      const z1 = await st(p, () => window.__app.p2.zoomPct());
      await shot(p, `15_${tag}_2d_touch.png`);
      await p.locator("[data-act=view][data-k='3d']").tap();
      await p.waitForTimeout(800);
      await shot(p, `15_${tag}_3d.png`);
      const moved = Math.hypot(o1[0] - o0[0], o1[1] - o0[1]);
      out.push({ label, add: n1 === n0 + 1, moved, zoom: [z0, z1], errs: errs.length });
      await c.close();
    }
    return { ok: out.every((o) => o.add && o.moved > 0.05 && o.zoom[1] > o.zoom[0] && !o.errs), detail: out.map((o) => `${o.label}：點選加入設備＝${o.add}、單指拖曳移動 ${(o.moved * 100).toFixed(0)} cm、雙指縮放 ${o.zoom[0]}%→${o.zoom[1]}%、錯誤 ${o.errs}`).join("；") };
  });

  await shot(page, "99_final.png");
  record("--", "瀏覽器主控台錯誤", errors.length === 0, errors.length ? errors.slice(0, 5).join(" | ") : "沒有錯誤", "整個測試過程監聽 pageerror 與 console.error");
  fs.writeFileSync(path.join(ROOT, "docs/TEST_RESULTS.json"), JSON.stringify({ when: new Date().toISOString(), url: URL, results }, null, 2));
  await browser.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n完成：${results.length - fail} 通過、${fail} 失敗`);
  process.exit(fail ? 1 : 0);
})();
