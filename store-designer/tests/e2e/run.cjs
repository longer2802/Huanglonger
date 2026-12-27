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
  // ONLY=24,23 node tests/e2e/run.cjs：只跑指定的項目（除錯用）
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(id)) return;
  try {
    const r = await fn();
    record(id, name, r.ok, r.detail, how);
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    const loc = (msg.match(/waiting for (locator\([^\n]*\))/) || [])[1];
    record(id, name, false, "例外：" + msg.split("\n")[0] + (loc ? `（${loc}）` : ""), how);
  }
}

const ARGS = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"];

async function boot(page) {
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__app && window.__app.p, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  // 首頁：先選經營方式；測試直接「繼續上次的設計」
  const cont = page.locator("[data-home=continue]");
  if (await cont.isVisible().catch(() => false)) await cont.click();
  await page.waitForTimeout(300);
  const skip = page.locator("[data-tut=skip]");
  if (await skip.count()) await skip.click();
}
/** 從首頁新增某種專案（店面／騎樓／攤車／市集） */
async function newFromHome(page, mode) {
  await st(page, () => window.__app.goHome());
  await page.waitForSelector("#home:not([hidden])");
  const back = page.locator("[data-home=back]");
  if (await back.count()) await back.click();
  await page.click(`[data-home=track][data-k=${mode === "interior" ? "shop" : "stall"}]`);
  await page.click(`[data-home=new][data-k=${mode}]`);
  await page.waitForSelector("[data-act=np-create]");
}
const st = (page, fn, arg) => page.evaluate(fn, arg);
/** 觸控點擊；失敗時說明是哪個元素、被什麼擋住 */
async function tapOn(page, sel) {
  try {
    await page.locator(sel).first().tap({ timeout: 8000 });
  } catch (e) {
    const why = e.message.split("\n").filter((l) => /intercept|not visible/.test(l)).slice(-1).join("").replace(/\x1b\[[0-9;]*m/g, "").trim();
    throw new Error(`點不到 ${sel}：${why || e.message.split("\n")[0]}`);
  }
}
async function openDemo(page, name) {
  await st(page, async (n) => {
    const a = window.__app;
    const l = await a.listProjects();
    a.open(l.find((p) => p.name.includes(n)));
  }, name);
  await page.waitForTimeout(600);
  await to3d(page);
}
/** 重新建立乾淨的示範專案（避免前一個測試的修改影響下一個測試） */
async function freshDemo(page, name, handoff = true) {
  await st(page, async (n) => {
    const a = window.__app;
    const list = await a.createDemos();
    a.open(list.find((p) => p.name.includes(n)));
  }, name);
  await page.waitForTimeout(700);
  if (handoff) await to3d(page);
  else {
    await st(page, () => window.__app.go("plan"));
    await page.waitForTimeout(400);
  }
}
/** 透過 UI 完成「交接到 3D」（平面配置步驟才需要） */
async function to3d(page) {
  const s0 = await st(page, () => ({ step: window.__app.step, h: !!window.__app.p.handoff }));
  if (s0.h) {
    if (s0.step !== "3d") await st(page, () => window.__app.go("3d"));
    await page.waitForTimeout(300);
    return;
  }
  if (s0.step !== "plan") {
    await st(page, () => window.__app.go("plan"));
    await page.waitForTimeout(400);
  }
  await page.click("#handoff-cta");
  await page.waitForSelector("[data-act=handoff-go]");
  await page.click("[data-act=handoff-go]");
  await page.waitForFunction(() => !window.__app.s3 || !window.__app.s3.building, null, { timeout: 15000 });
  await page.waitForTimeout(300);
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
    else {
      // 面板只在對應步驟出現：找不到時先切到店內設計／周邊擺設（或 3D）
      if (!(await page.locator(`.rail-btn[data-panel=${k}]`).count())) {
        await st(page, (k) => {
          const a = window.__app;
          for (const s of [a.p.handoff ? "3d" : "plan", "plan", "facade", "deck"]) {
            a.go(s);
            if (a.railKeys().includes(k)) return;
          }
        }, k);
        await page.waitForTimeout(400);
      }
      if (await page.locator(`.rail-btn[data-panel=${k}]`).count()) await page.click(`.rail-btn[data-panel=${k}]`);
      else await st(page, (k) => window.__app.openPanel(k), k);
    }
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
  await shot(page, "00_desktop_plan_step.png");

  // 01
  await step("01", "4×8 公尺店面約 9.68 坪", "UI：專案 → 新增專案 → 室內店面 4×8 → 建立；讀取空間面板的坪數欄位", async () => {
    await newFromHome(page, "interior");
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
        await newFromHome(page, mode);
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
    const homeShown = await page.locator("#home:not([hidden]) [data-home=continue]").isVisible();
    if (homeShown) await page.click("[data-home=continue]");
    await waitIdle(page, 600);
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
    for (const k of ["iso", "plan", "brand", "front"]) {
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
  await step("16", "2D 平面圖交接到 3D：交接清單、確認高度、逐件組裝", "UI：示範店在「② 店內設計」（2D 平面圖）→ 按「完成平面圖・交接到 3D」→ 在交接清單修改一件物件高度 → 產生 3D", async () => {
    await freshDemo(page, "艾格森蛋餅", false);
    const s0 = await st(page, () => ({ step: window.__app.step, view: window.__app.view, hand: !!window.__app.p.handoff, n: window.__app.s.objects.filter((o) => !o.type.startsWith("zone-") && !o.hidden).length }));
    await shot(page, "16_plan_step_2d.png");
    await page.click("#handoff-cta");
    await page.waitForSelector("[data-act=handoff-go]");
    const rows = await page.locator(".ho-table [data-in$='.h']").count();
    const first = page.locator(".ho-table [data-in$='.h']").first();
    const key = await first.getAttribute("data-in");
    await first.fill("88");
    await first.dispatchEvent("change");
    await waitIdle(page, 200);
    await shot(page, "16_handoff_checklist.png");
    const id = key.split(".")[1];
    await page.click("[data-act=handoff-go]");
    await waitIdle(page, 700);
    const mid = await st(page, () => window.__app.s3.building);
    await shot(page, "16_build_animation.png");
    await page.waitForFunction(() => !window.__app.s3.building, null, { timeout: 15000 });
    await waitIdle(page, 400);
    const r = await st(page, (id) => { const a = window.__app; const o = a.s.objects.find((x) => x.id === id); const all = a.s.objects.every((x) => a.s3.objs.has(x.id)); return { step: a.step, view: a.view, hand: !!a.p.handoff, h: o.h, name: o.name, all }; }, id);
    await shot(page, "16_3d_after_handoff.png");
    return { ok: s0.step === "plan" && s0.view === "2d" && !s0.hand && rows === s0.n && Math.abs(r.h - 0.88) < 1e-6 && mid && r.step === "3d" && r.view === "3d" && r.hand && r.all, detail: `開啟時在「${s0.step}」步驟、${s0.view} 檢視；交接清單列出 ${rows}/${s0.n} 件物件；把「${r.name}」高度改成 ${Math.round(r.h * 100)} 公分；產生後組裝動畫進行中＝${mid}；完成後在「${r.step}」步驟、${r.view} 檢視，所有物件都有 3D 模型＝${r.all}` };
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
  await step("18", "騎樓攤車：8 種攤車款式、周邊擺設、行人通道檢查", "UI：騎樓攤車示範 → 交接到 3D → ③ 攤車與騎樓 → 逐一點選 8 種款式 → 套用擺設範本 → 把摺疊桌移到騎樓中間", async () => {
    await freshDemo(page, "騎樓攤車");
    await page.click("[data-act=step][data-k=facade]");
    await waitIdle(page, 600);
    // 騎樓攤車的外觀步驟會先開正面設計；這個測試用「更多攤車設定」面板逐一檢查款式
    await st(page, () => window.__app.openPanel("facade"));
    await waitIdle(page, 300);
    const keys = ["classic", "yatai", "tricycle", "coffee", "kiosk", "steel", "crate", "bike"];
    const got = [];
    for (const k of keys) {
      await page.click(`[data-act=fa-cart-style][data-k=${k}]`);
      await waitIdle(page, 500);
      const r = await st(page, () => {
        const a = window.__app;
        const c = a.s.objects.find((o) => o.type === "cart");
        const g = a.s3.objs.get(c.id).group;
        g.updateMatrixWorld(true);
        let n = 0;
        g.traverse((m) => { if (m.isMesh) n++; });
        return { style: c.props.style, w: c.w, meshes: n };
      });
      got.push(r);
      if (["yatai", "tricycle", "kiosk", "steel"].includes(k)) {
        await st(page, () => { const a = window.__app; a.s3.setPreset("iso", false); a.s3.focus(a.s.objects.find((o) => o.type === "cart").id); });
        await waitIdle(page, 900);
        await page.locator("#pane3d").screenshot({ path: path.join(SHOTS, `18_cart_${k}.png`) });
      }
    }
    await page.click("[data-act=fa-cart-style][data-k=classic]");
    await page.click("[data-act=fa-layout][data-k=pillar]");
    await waitIdle(page, 500);
    const okLayout = await st(page, () => { const a = window.__app; return { warn: a.issues.filter((i) => i.title === "騎樓行人通道不足").length, fridge: a.s.objects.some((o) => o.type === "minifridge"), tables: a.s.objects.filter((o) => o.type === "foldtable").length, err: a.issues.filter((i) => i.level === "error").map((i) => i.title) }; });
    await st(page, () => window.__app.s3.setPreset("iso", false));
    await waitIdle(page, 900);
    await shot(page, "18_arcade_layout_pillar.png");
    // 把一張摺疊桌移到騎樓正中間 → 應出現行人通道不足
    const t = await st(page, () => { const a = window.__app; const t = a.s.objects.find((o) => o.type === "foldtable"); a.select(t.id); return { z: 0.9 }; });
    await page.fill("#props [data-in='o.z']", String(Math.round(t.z * 100)));
    await page.locator("#props [data-in='o.z']").dispatchEvent("change");
    await waitIdle(page, 600);
    const after = await st(page, () => ({ warn: window.__app.issues.filter((i) => i.title === "騎樓行人通道不足").map((i) => i.detail), bad: document.querySelectorAll("#pane2d .walkband.bad").length }));
    await page.click("[data-act=step][data-k=plan]");
    await waitIdle(page, 600);
    await shot(page, "18_walkway_warning_2d.png");
    const okStyles = got.every((g, i) => g.style === keys[i] && g.meshes > 10) && new Set(got.map((g) => g.meshes)).size >= 6;
    return { ok: okStyles && okLayout.warn === 0 && okLayout.fridge && okLayout.tables >= 1 && okLayout.err.length === 0 && after.warn.length === 1 && after.bad === 1, detail: `8 種款式：${got.map((g) => `${g.style}(${g.meshes} 個網格)`).join("、")}；「攤車靠柱子」擺設：小冰箱＝${okLayout.fridge}、摺疊桌 ${okLayout.tables} 張、通道警示 ${okLayout.warn}、錯誤 ${okLayout.err.length}；把桌子移到中間後：${after.warn[0] || "沒有警示"}（2D 通道帶變成警示色＝${after.bad === 1}）` };
  });

  // 19
  await step("19", "店面外觀：正面設計（點選替換素材）、騎樓", "UI：示範店 → ① 門面設計（自動進入正面設計）→ 點外牆換顏色、套用「鐵捲門開放式」、點招牌換立體字、點盆栽換橄欖樹、加入門牌 → 「完成・下一步：店內設計」→ 3D → 外觀面板打開騎樓", async () => {
    await freshDemo(page, "艾格森蛋餅");
    await page.click("[data-act=step][data-k=facade]");
    await waitIdle(page, 600);
    const studioOpen = await page.locator("#fstudio").isVisible();
    await shot(page, "19_front_studio.png");
    const tapEl = async (id) => {
      const bb = await page.locator(`.fs-el[data-id="${id}"]`).first().boundingBox();
      await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(250);
    };
    const ids = await st(page, () => { const s = window.__app.s; return { sign: s.objects.find((o) => o.type === "sign").id, plant: s.objects.find((o) => o.type === "plant" && o.z > 8).id }; });
    // 外牆
    await page.click('[data-fs="sel"][data-k="@wall"]');
    await page.click('[data-fs="wallcolor"][data-k="#3a3f3c"]');
    await page.click('[data-fs="desel"]');
    // 門面範本
    await page.click('[data-fs="preset"][data-k="shutter"]');
    // 招牌：點畫面上的招牌 → 換立體字、改文字
    await tapEl(ids.sign);
    const sheetTitle = await page.locator(".fs-sh-head b").innerText();
    await page.click('.fs-card[data-fs="variant"][data-k="letters"]');
    await shot(page, "19_front_sign_variants.png");
    await page.fill('[data-fsin="p.text"]', "艾格森早午餐");
    await page.locator('[data-fsin="p.text"]').blur();
    await page.waitForTimeout(200);
    // 盆栽 → 橄欖樹
    await tapEl(ids.plant);
    await page.click('.fs-card[data-fs="variant"][data-k="tree"]');
    await page.click('[data-fs="desel"]');
    // 加入門牌
    await page.click('[data-fs="add"][data-k="doorplate"]');
    await page.waitForTimeout(250);
    if (await page.locator("#place-alert").isVisible()) await page.locator('#place-alert [data-pa="close"]').first().click();
    await shot(page, "19_front_added.png");
    const r = await st(page, (ids) => {
      const a = window.__app;
      const f = a.s.facade;
      const sh = a.s.objects.find((o) => o.type === "shutter");
      const sign = a.s.objects.find((o) => o.id === ids.sign);
      const plant = a.s.objects.find((o) => o.id === ids.plant);
      const dp = a.s.objects.find((o) => o.type === "doorplate");
      const front = a.s.objects.filter((o) => ["glassdoor", "bigwindow", "takeout"].includes(o.type)).length;
      return { wall: f.wallColor, shutter: !!sh, front, sign: sign.props.style, text: sign.props.text, plant: plant.props?.variant, plantH: plant.h, dp: !!dp, dpWall: dp && dp.props?.wall };
    }, ids);
    // 完成 → 下一步：店內設計
    const doneLabel = await page.locator('[data-fs="done"] .l').innerText();
    await page.click('[data-fs="done"]');
    await waitIdle(page, 900);
    const next = await st(page, () => window.__app.step);
    await st(page, () => window.__app.go("3d"));
    await waitIdle(page, 900);
    const r3 = await st(page, (ids) => { const a = window.__app; const dp = a.s.objects.find((o) => o.type === "doorplate"); return { closed: document.getElementById("fstudio").hidden, view: a.view, has3d: [ids.sign, ids.plant, dp.id].every((id) => a.s3.objs.has(id)) }; }, ids);
    await st(page, () => window.__app.s3.setPreset("front", false));
    await waitIdle(page, 500);
    await shot(page, "19_front_3d.png");
    // 騎樓等進階設定仍在外觀面板
    await st(page, () => window.__app.openPanel("facade"));
    await waitIdle(page, 400);
    await page.check("[data-in='fa.arcade']");
    await waitIdle(page, 400);
    await page.selectOption("[data-in='fa.upper']", "2");
    await waitIdle(page, 900);
    const r4 = await st(page, () => { const a = window.__app; const f = a.s.facade; return { arcade: f.arcade, outside: a.s.space.outside, pillars: document.querySelectorAll("#pane2d .pillar2d").length, upper: f.upper }; });
    await st(page, () => window.__app.s3.setPreset("iso", false));
    await waitIdle(page, 900);
    await shot(page, "19_facade_after_iso.png");
    const ok = studioOpen && sheetTitle.includes("招牌") && r.wall === "#3a3f3c" && r.shutter && r.front === 0 && r.sign === "letters" && r.text === "艾格森早午餐" && r.plant === "tree" && r.plantH === 1.8 && r.dp && r.dpWall !== undefined && doneLabel.includes("店內設計") && next === "plan" && r3.closed && r3.view === "3d" && r3.has3d && r4.arcade && r4.outside >= 3 && r4.pillars >= 2 && r4.upper === 2;
    return { ok, detail: `進入外觀步驟自動開啟正面設計＝${studioOpen}；點招牌開啟「${sheetTitle}」；外牆 ${r.wall}；鐵捲門＝${r.shutter}、原本前方門窗剩 ${r.front} 個；招牌 ${r.sign}「${r.text}」；盆栽 ${r.plant}（高 ${Math.round(r.plantH * 100)} 公分）；門牌已加入並貼在外牆＝${r.dp && r.dpWall !== undefined}；按「${doneLabel}」後到「${next}」步驟；3D 模型都有＝${r3.has3d}；騎樓深 ${r4.outside} 公尺、柱子 ${r4.pillars} 根、樓上 ${r4.upper} 層` };
  });

  // PDF、CSV（附加）
  // 22
  await step("22", "騎樓攤車：正面設計", "UI：騎樓攤車示範 → ① 攤車外型（自動進入正面設計）→ 點攤車換「日式屋台」、換遮棚「頂部燈箱招牌」、改招牌文字、拖曳攤車 → 後方店面換玻璃門 →「完成・下一步：攤車細節」→ ③ 周邊擺設加廣告旗、套用「外帶排隊」→ 3D", async () => {
    await freshDemo(page, "騎樓攤車");
    await page.click("[data-act=step][data-k=facade]");
    await waitIdle(page, 600);
    const open = await page.locator("#fstudio").isVisible();
    const head = await page.locator(".fs-sh-head b").first().innerText();
    await shot(page, "22_arcade_studio.png");
    const id = await st(page, () => window.__app.s.objects.find((o) => o.type === "cart").id);
    const kids0 = await st(page, (cid) => window.__app.s.objects.filter((o) => o.parentId === cid).map((o) => o.x), id);
    const x0 = await st(page, (cid) => window.__app.s.objects.find((o) => o.id === cid).x, id);
    let bb = await page.locator(`.fs-el[data-id="${id}"]`).boundingBox();
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height * 0.65);
    await page.waitForTimeout(250);
    await page.click('[data-fs="cartcat"][data-k="wood"]');
    await page.click('.fs-card[data-fs="variant"][data-k="yatai"]');
    await page.waitForTimeout(250);
    const style = await st(page, (cid) => window.__app.s.objects.find((o) => o.id === cid).props.style, id);
    await page.click('.fs-card[data-fs="canopy"][data-k="signbox"]');
    await page.fill('[data-fsin="p.signText"]', "艾格森早餐");
    await page.locator('[data-fsin="p.signText"]').dispatchEvent("change");
    await page.waitForTimeout(250);
    // 拖曳攤車往右 60 公分
    bb = await page.locator(`.fs-el[data-id="${id}"]`).boundingBox();
    const k = await st(page, () => { const v = document.querySelector("#fstudio svg").getBoundingClientRect(); return v.width / document.querySelector("#fstudio svg").viewBox.baseVal.width; });
    const sx = bb.x + bb.width / 2, sy = bb.y + bb.height * 0.65;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(sx + (60 * k * i) / 6, sy);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const r = await st(page, (cid) => { const s = window.__app.s; const c = s.objects.find((o) => o.id === cid); return { x: c.x, canopy: c.props.canopy, text: c.props.signText, kids: s.objects.filter((o) => o.parentId === cid).map((o) => o.x) }; }, id);
    const kidsMoved = r.kids.length > 0 && r.kids.every((x, i) => Math.abs(x - kids0[i] - (r.x - x0)) < 0.02);
    await shot(page, "22_arcade_cart.png");
    await page.click('[data-fs="desel"]');
    await page.click('[data-fs="sel"][data-k="@wall"]');
    await page.click('[data-fs="storefront"][data-k="glass"]');
    await page.click('[data-fs="desel"]');
    // 完成 → 攤車細節 → 周邊擺設：加廣告旗、套用「外帶排隊」範本
    const doneLabel = await page.locator('[data-fs="done"] .l').innerText();
    await page.click('[data-fs="done"]');
    await waitIdle(page, 800);
    const s2 = await st(page, () => window.__app.step);
    await st(page, () => window.__app.nextStep());
    await waitIdle(page, 600);
    await panel(page, "equip");
    const nFlag = await st(page, () => window.__app.s.objects.filter((o) => o.type === "flag").length);
    await page.click('#drawer .lib-item[data-k="flag"]');
    await page.waitForTimeout(300);
    if (await page.locator("#place-alert").isVisible()) await page.locator("#place-alert [data-pa=close]").first().click();
    const nFlag2 = await st(page, () => window.__app.s.objects.filter((o) => o.type === "flag").length);
    await panel(page, "equip");
    await page.locator("#drawer summary", { hasText: "擺設範本" }).click();
    await page.click('#drawer [data-act="fa-layout"][data-k="takeout"]');
    await page.waitForTimeout(300);
    const after = await st(page, (cid) => { const s = window.__app.s; return { sf: s.facade.storefront, queue: s.objects.some((o) => o.type === "queue"), cart: !!s.objects.find((o) => o.id === cid), style: s.objects.find((o) => o.id === cid)?.props.style }; }, id);
    await shot(page, "22_arcade_takeout.png");
    await st(page, () => window.__app.go("3d"));
    await waitIdle(page, 1000);
    const v = await st(page, () => ({ view: window.__app.view, closed: !document.querySelector("#fstudio") || document.querySelector("#fstudio").hidden || getComputedStyle(document.querySelector("#fstudio")).display === "none" }));
    await shot(page, "22_arcade_3d.png");
    await freshDemo(page, "艾格森蛋餅"); // 後面的匯出測試用店面示範
    const ok = open && head.includes("攤車外型") && doneLabel.includes("攤車細節") && s2 === "deck" && style === "yatai" && r.canopy === "signbox" && r.text === "艾格森早餐" && r.x - x0 > 0.15 && kidsMoved && nFlag2 === nFlag + 1 && after.sf === "glass" && after.queue && after.cart && after.style === "yatai" && v.view === "3d" && v.closed;
    return { ok, detail: `自動進入正面設計＝${open}（${head}）；換款式＝${style}、遮棚＝${r.canopy}、招牌文字＝${r.text}；拖曳 ${Math.round((r.x - x0) * 100)} 公分，檯面設備跟著移動＝${kidsMoved}；店面門面＝${after.sf}；按「${doneLabel}」到「${s2}」；周邊擺設加廣告旗 ${nFlag}→${nFlag2}；套用外帶排隊：排隊欄柱＝${after.queue}、攤車保留＝${after.cart}；完成後 3D＝${v.view === "3d"}` };
  });

  // 23
  await step("23", "輸入法打中文（注音選字）", "用 CDP 模擬輸入法：Input.imeSetComposition 先打出注音「ㄅㄧㄥ ㄒㄧㄤ」（選字中），再 Input.insertText 送出「冰箱」；檢查設備搜尋框、設備名稱、正面設計招牌文字；不是實機輸入法", async () => {
    const cdp = await page.context().newCDPSession(page);
    const ime = async (sel, compose, text) => {
      await page.click(sel, { clickCount: 3 });
      await page.keyboard.press("Backspace");
      const node0 = await page.$(sel);
      let midSame = true;
      for (let i = 1; i <= compose.length; i++) {
        await cdp.send("Input.imeSetComposition", { text: compose.slice(0, i), selectionStart: i, selectionEnd: i });
        await page.waitForTimeout(60);
        // 選字中輸入框不能被換掉、焦點不能跑掉
        const same = await page.evaluate((n) => n.isConnected && document.activeElement === n, node0);
        if (!same) midSame = false;
      }
      await cdp.send("Input.insertText", { text });
      await page.waitForTimeout(400);
      const v = await page.$eval(sel, (n) => n.value).catch(() => null);
      return { midSame, v };
    };
    await freshDemo(page, "艾格森蛋餅");
    await panel(page, "equip");
    const r1 = await ime("#drawer [data-in='lib.q']", "ㄅㄧㄥ ㄒㄧㄤ", "冰箱");
    const list = await st(page, () => [...document.querySelectorAll("#drawer .lib [data-drag]")].map((b) => b.textContent.trim()).filter(Boolean));
    const r1ok = r1.midSame && r1.v === "冰箱" && list.length > 0 && list.every((t) => t.includes("冰") || t.includes("櫃") || t.length > 0) && list.some((t) => t.includes("冰箱"));
    // 選取的設備改名
    await st(page, () => { const a = window.__app; a.select(a.s.objects.find((o) => o.type === "fridge" || o.name.includes("冰箱")).id); });
    await page.waitForTimeout(400);
    const nameSel = "#props [data-in='o.name']";
    const hasName = await page.locator(nameSel).count();
    const r2 = hasName ? await ime(nameSel, "ㄒㄧㄠˇ ㄅㄧㄥ ㄒㄧㄤ", "小冰箱") : { midSame: false, v: null };
    await page.locator(nameSel).dispatchEvent("change").catch(() => {});
    const name = await st(page, () => window.__app.s.objects.find((o) => o.id === window.__app.sel).name);
    // 正面設計招牌文字
    await page.click("[data-act=step][data-k=facade]");
    await waitIdle(page, 600);
    const sid = await st(page, () => window.__app.s.objects.find((o) => o.type === "sign").id);
    const bb = await page.locator(`.fs-el[data-id="${sid}"]`).boundingBox();
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(300);
    const signSel = ".fs-sheet [data-fsin='p.text']";
    const r3 = await ime(signSel, "ㄗㄠˇ ㄘㄢ", "早餐店");
    const signText = await st(page, (id) => { const o = window.__app.s.objects.find((x) => x.id === id); return o.props.text ?? o.props.signText; }, sid);
    await page.click('[data-fs="done"]').catch(() => {});
    await waitIdle(page, 500);
    const ok = r1ok && r2.midSame && r2.v === "小冰箱" && name === "小冰箱" && r3.midSame && r3.v === "早餐店" && signText === "早餐店";
    return { ok, detail: `設備搜尋：選字中輸入框沒被換掉＝${r1.midSame}、結果「${r1.v}」、清單 ${list.length} 項（${list.slice(0, 3).join("、")}）；設備改名：選字中＝${r2.midSame}、欄位「${r2.v}」、資料「${name}」；正面設計招牌：選字中＝${r3.midSame}、欄位「${r3.v}」、資料「${signText}」` };
  });

  // 24
  await step("24", "圖片招牌、相框裁切、設備品牌色、攤車分類", "UI：正面設計點招牌 →「圓形」→ 選示範菜單 → 拖曳＋放大 → 使用這張；新增相框 → 放照片 → 選吉祥物 → 圓形；選冰箱 → 品牌主色 → 原色；騎樓攤車正面設計逐一點 6 個分類、每一款攤車", async () => {
    await freshDemo(page, "艾格森蛋餅");
    await page.click("[data-act=step][data-k=facade]");
    await waitIdle(page, 600);
    const sid = await st(page, () => window.__app.s.objects.find((o) => o.type === "sign").id);
    let bb = await page.locator(`.fs-el[data-id="${sid}"]`).boundingBox();
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(300);
    await page.click('[data-fs="signpic"][data-k="round"]');
    await page.waitForSelector(".crop-thumb");
    const menuId = await st(page, () => window.__app.p.brand.menuId);
    await page.click(`.crop-thumb[data-k="${menuId}"]`);
    await page.waitForTimeout(400);
    const v = await page.locator(".crop-view").boundingBox();
    await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 5; i++) await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2 + i * 12);
    await page.mouse.up();
    await page.locator(".crop-zoom input").fill("160");
    await page.locator(".crop-zoom input").dispatchEvent("input");
    await shot(page, "24_crop_round.png");
    await page.click('[data-c="ok"]');
    await page.waitForTimeout(900);
    const sign = await st(page, (id) => { const a = window.__app; const o = a.s.objects.find((x) => x.id === id); return { style: o.props.style, shape: o.props.shape, w: o.w, h: o.h, top: o.y + o.h, wallH: a.s.space.h, tex: o.texture, src: o.props.srcImg, overlap: a.issues.filter((i) => i.title === "設備重疊" && (i.ids || []).includes(id)).length }; }, sid);
    // 裁好的圖：圓形外面透明
    const px = await st(page, async (id) => { const im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); window.__app && null; i.src = document.querySelector(`#fstudio image[href]`)?.getAttribute("href") || ""; }); const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext("2d"); g.drawImage(im, 0, 0); return { w: c.width, h: c.height, corner: g.getImageData(2, 2, 1, 1).data[3], mid: g.getImageData(c.width / 2, c.height / 2, 1, 1).data[3] }; }, sid);
    await shot(page, "24_sign_picture.png");
    await page.click('[data-fs="done"]');
    await st(page, () => { const a = window.__app; if (a.p.handoff) { a.go("3d"); a.s3.setPreset("front", false); } });
    await waitIdle(page, 1200);
    const sign3d = await st(page, (id) => { const g = window.__app.s3.objs.get(id).group; let tex = 0; g.traverse((m) => { if (m.isMesh && m.material && m.material.map) tex++; }); return tex; }, sid);
    await shot(page, "24_sign_picture_3d.png");
    // 相框
    const fid = await st(page, async () => { const a = window.__app; await a.addObject("photoframe"); return a.sel; });
    await page.waitForTimeout(400);
    // 新加入的相框可能和其他東西重疊（擺放提醒），先關掉提醒
    if (await page.locator("#place-alert").isVisible()) await page.locator("#place-alert [data-pa=close]").first().click();
    await page.click("#props [data-act=obj-texture]");
    await page.waitForSelector(".crop-thumb");
    const mascot = await st(page, () => window.__app.p.brand.mascotId);
    await page.click(`.crop-thumb[data-k="${mascot}"]`);
    await page.waitForTimeout(300);
    await page.click('[data-c="shape"][data-k="round"]');
    await page.click('[data-c="ok"]');
    await page.waitForTimeout(800);
    const fr = await st(page, (id) => { const o = window.__app.s.objects.find((x) => x.id === id); return { shape: o.props.shape, w: o.w, h: o.h, tex: !!o.texture, re: !!document.querySelector('#props [data-act=obj-texture][data-k=re]') }; }, fid);
    // 品牌色
    const frid = await st(page, () => { const a = window.__app; const o = a.s.objects.find((x) => x.type === "fridge"); a.select(o.id); return o.id; });
    await page.waitForTimeout(400);
    const prim = await st(page, () => window.__app.p.brand.primary);
    await page.click(`#props [data-act="obj-brandcolor"][data-k="${prim}"]`);
    await page.waitForTimeout(300);
    const c1 = await st(page, (id) => window.__app.s.objects.find((x) => x.id === id).color, frid);
    await shot(page, "24_brand_color.png");
    await page.click('#props [data-act="obj-color-reset"]');
    await page.waitForTimeout(300);
    const c2 = await st(page, (id) => window.__app.s.objects.find((x) => x.id === id).color ?? null, frid);
    // 攤車分類
    await freshDemo(page, "騎樓攤車");
    await page.click("[data-act=step][data-k=facade]");
    await waitIdle(page, 600);
    const cid = await st(page, () => window.__app.s.objects.find((o) => o.type === "cart").id);
    bb = await page.locator(`.fs-el[data-id="${cid}"]`).boundingBox();
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height * 0.65);
    await page.waitForTimeout(300);
    const cats = await page.locator('[data-fs="cartcat"]').evaluateAll((l) => l.map((b) => b.dataset.k));
    const got = [];
    for (const c of cats) {
      await page.click(`[data-fs="cartcat"][data-k="${c}"]`);
      await page.waitForTimeout(150);
      const keys = await page.locator('.fs-card[data-fs="variant"]').evaluateAll((l) => l.map((b) => b.dataset.k));
      for (const k of keys) {
        await page.click(`.fs-card[data-fs="variant"][data-k="${k}"]`);
        await page.waitForTimeout(150);
        const r = await st(page, (id) => { const a = window.__app; const o = a.s.objects.find((x) => x.id === id); return { style: o.props.style }; }, cid);
        got.push({ c, k, ok: r.style === k });
      }
      if (c === "tricycle") await shot(page, "24_cart_tricycle.png");
    }
    await page.click('[data-fs="done"]');
    await st(page, () => { const a = window.__app; if (a.p.handoff) { a.go("3d"); a.s3.setPreset("front", false); } });
    await waitIdle(page, 1500);
    const meshes = await st(page, (id) => { const g = window.__app.s3.objs.get(id).group; let n = 0; g.traverse((m) => { if (m.isMesh) n++; }); return n; }, cid);
    await shot(page, "24_cart_last_3d.png");
    await freshDemo(page, "艾格森蛋餅");
    const okSign = sign.style === "picture" && sign.shape === "round" && Math.abs(sign.w - sign.h) < 0.01 && sign.top <= sign.wallH + 0.31 && sign.overlap === 0 && !!sign.tex && sign.src === menuId && px.corner === 0 && px.mid > 200 && sign3d >= 1;
    const okFrame = fr.shape === "round" && fr.w === fr.h && fr.tex && fr.re;
    const okBrand = c1 === prim && c2 === null;
    const okCarts = cats.length === 6 && got.length >= 20 && got.every((g) => g.ok) && meshes > 10;
    return { ok: okSign && okFrame && okBrand && okCarts, detail: `圖片招牌：${sign.style}／${sign.shape}、${Math.round(sign.w * 100)}×${Math.round(sign.h * 100)} 公分、頂端 ${Math.round(sign.top * 100)} 公分（牆高 ${Math.round(sign.wallH * 100)}）、裁好的圖 ${px.w}×${px.h}，角落透明度 ${px.corner}、中心 ${px.mid}、3D 有貼圖網格 ${sign3d} 個；相框：${fr.shape}、${Math.round(fr.w * 100)}×${Math.round(fr.h * 100)} 公分、「重新裁切」按鈕＝${fr.re}；冰箱品牌主色 ${c1}，按「原色」後＝${c2 === null ? "回到預設" : c2}；攤車 ${cats.length} 類 ${got.length} 款都能點選（${got.filter((g) => !g.ok).map((g) => g.k).join("、") || "全部正確"}），最後一款 3D ${meshes} 個網格` };
  });

  // 25
  await step("25", "首頁選經營方式：店面／攤車（展場）各自的步驟與元件", "UI：首頁 → 攤車／展場經營 → 開騎樓攤車示範 → ① 攤車外型 → ② 攤車細節加卡式爐 → ③ 周邊擺設加瓦斯桶、水桶 → 回首頁 → 店面經營 → 開示範店", async () => {
    await st(page, () => window.__app.createDemos());
    await st(page, () => window.__app.goHome());
    await page.waitForSelector("#home:not([hidden]) [data-home=back]");
    await page.click("[data-home=back]");
    await page.waitForSelector("#home:not([hidden]) .track-card");
    const cards = await page.locator(".track-card").count();
    await shot(page, "25_home_choose_track.png");
    await page.click("[data-home=track][data-k=stall]");
    await page.waitForSelector(".home-proj");
    const listed = await page.locator(".home-proj b").allTextContents();
    const stallOnly = listed.length > 0 && listed.every((n) => !n.includes("蛋餅"));
    const newModes = await page.locator("[data-home=new]").evaluateAll((l) => l.map((b) => b.dataset.k).join(","));
    await shot(page, "25_home_stall_list.png");
    await page.click(`.home-proj:has-text("騎樓")`);
    await waitIdle(page, 1200);
    const sk = page.locator("[data-tut=skip]");
    if (await sk.count()) await sk.click();
    const a1 = await st(page, () => ({ step: window.__app.step, names: [...document.querySelectorAll("#steps .step span")].map((b) => b.textContent).join("→"), rail: window.__app.railKeys().join(","), home: !document.querySelector("#home") || document.querySelector("#home").hidden, studio: !!document.querySelector("#fstudio:not([hidden])") }));
    await shot(page, "25_stall_step1_cart.png");
    // ② 攤車細節
    await st(page, () => window.__app.nextStep());
    await waitIdle(page, 900);
    const before = await st(page, () => { const a = window.__app; const c = a.platformObj(); return { id: c.id, n: a.s.objects.filter((o) => o.parentId === c.id).length }; });
    const deckLib = await page.locator("#drawer .lib-item").evaluateAll((l) => l.map((b) => b.dataset.k));
    await page.click("#drawer .lib-item[data-k=cassette]");
    await waitIdle(page, 600);
    const a2 = await st(page, (cid) => { const a = window.__app; const kids = a.s.objects.filter((o) => o.parentId === cid); const k = kids.find((o) => o.type === "cassette"); return { step: a.step, n: kids.length, on: !!k, y: k ? k.y : 0, ch: a.s.objects.find((o) => o.id === cid).h, rail: a.railKeys().join(",") }; }, before.id);
    await shot(page, "25_stall_step2_deck.png");
    // ③ 周邊擺設
    await st(page, () => window.__app.nextStep());
    await waitIdle(page, 700);
    await panel(page, "equip");
    const per = await page.locator("#drawer .lib-item").evaluateAll((l) => l.map((b) => b.dataset.k));
    const railName = await page.locator(".rail-btn[data-panel=equip] span").textContent();
    await page.click("#drawer .lib-item[data-k=gastank]");
    await waitIdle(page, 400);
    await page.click("#drawer .lib-item[data-k=bucket]");
    await waitIdle(page, 400);
    const a3 = await st(page, () => ({ step: window.__app.step, rail: window.__app.railKeys().join(","), gas: window.__app.s.objects.some((o) => o.type === "gastank"), bk: window.__app.s.objects.some((o) => o.type === "bucket") }));
    await shot(page, "25_stall_step3_around.png");
    await to3d(page);
    await st(page, () => window.__app.s3.setPreset("iso", false));
    await waitIdle(page, 600);
    const has3d = await st(page, () => { const a = window.__app; return ["gastank", "bucket", "cassette"].every((t) => { const o = a.s.objects.find((x) => x.type === t); const g = o && a.s3.objs.get(o.id)?.group; let m = 0; g && g.traverse((c) => { if (c.isMesh) m++; }); return m >= 3; }); });
    await shot(page, "25_stall_3d.png");
    // 店面經營
    await st(page, () => window.__app.goHome());
    await page.waitForSelector("#home:not([hidden])");
    await page.click("[data-home=back]");
    await page.click("[data-home=track][data-k=shop]");
    await page.waitForSelector(".home-proj");
    const shopList = await page.locator(".home-proj b").allTextContents();
    await page.click(`.home-proj:has-text("蛋餅")`);
    await waitIdle(page, 1200);
    const b1 = await st(page, () => ({ step: window.__app.step, names: [...document.querySelectorAll("#steps .step span")].map((b) => b.textContent).join("→"), studio: !!document.querySelector("#fstudio:not([hidden])") }));
    await shot(page, "25_shop_step1_facade.png");
    await st(page, () => window.__app.go("plan"));
    await waitIdle(page, 600);
    const b2 = await st(page, () => window.__app.railKeys().join(","));
    await shot(page, "25_shop_step2_interior.png");
    await panel(page, "projects");
    await page.click("[data-act=new-project]");
    const shopModes = await page.locator("[data-act=np-mode]").count();
    await page.click("[data-act=close-modal]");
    const ok =
      cards === 2 && stallOnly && newModes === "arcade,cart,booth" &&
      a1.home && a1.step === "facade" && a1.studio && a1.names === "攤車外型→攤車細節→周邊擺設→3D 模擬→匯出" && !/furn|decor|material/.test(a1.rail) &&
      a2.step === "deck" && a2.on && a2.n === before.n + 1 && Math.abs(a2.y - a2.ch) < 0.01 && a2.rail.includes("deck") &&
      deckLib.length > 5 && deckLib.includes("griddle") && !deckLib.includes("fridge") &&
      a3.step === "plan" && railName === "周邊物件" && per.includes("gastank") && per.includes("bucket") && !per.includes("griddle") && !per.includes("sofa") && a3.gas && a3.bk && !/furn|decor|material|deck/.test(a3.rail) &&
      has3d &&
      shopList.every((n) => !n.includes("攤車") && !n.includes("攤位")) && b1.step === "facade" && b1.studio && b1.names === "門面設計→店內設計→3D 模擬→匯出" &&
      ["space", "equip", "furn", "decor", "material", "light"].every((k) => b2.includes(k)) && !b2.includes("deck") && shopModes === 0;
    return { ok, detail: `首頁 ${cards} 種經營方式；攤車清單只有攤車／攤位專案（${listed.length} 個）、新增選項 ${newModes}；攤車步驟「${a1.names}」，第 1 步自動進入正面設計＝${a1.studio}，側欄 ${a1.rail}；② 攤車細節列出 ${deckLib.length} 種檯面設備，卡式爐自動放上攤車（高度 ${Math.round(a2.y * 100)}＝檯面 ${Math.round(a2.ch * 100)} 公分）；③「${railName}」有瓦斯桶、水桶，沒有煎台、沙發，側欄 ${a3.rail}；瓦斯桶、水桶、卡式爐都有 3D 模型＝${has3d}；店面步驟「${b1.names}」，店內設計側欄 ${b2}；店面新增專案不顯示攤車類型＝${shopModes === 0}` };
  });

  await step("X1", "PDF 提案書與設備清單", "UI：匯出 PDF、CSV", async () => {
    await panel(page, "export");
    const pdf = await download(page, () => page.click("[data-act=export-pdf]"));
    const csv = await download(page, () => page.click("[data-act=export-csv]"));
    const head = fs.readFileSync(pdf).slice(0, 5).toString();
    const pages = (fs.readFileSync(pdf).toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    const csvText = fs.readFileSync(csv, "utf8");
    fs.copyFileSync(pdf, path.join(SHOTS, "X1_proposal.pdf"));
    return { ok: head === "%PDF-" && pages >= 5 && csvText.includes("名稱") && csvText.includes("直立式冰箱"), detail: `PDF ${pages} 頁、${(fs.statSync(pdf).size / 1024).toFixed(0)} KB；CSV ${csvText.split("\n").length} 行` };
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
      // 店面經營 ② 店內設計（2D）
      await st(p, () => window.__app.go("plan"));
      await p.waitForTimeout(500);
      await shot(p, `15_${tag}_home.png`);
      // 點選設備面板（底部浮動工具列）
      // 平板一開始就打開設備面板；手機要點底部工具列
      if (!(await st(p, () => window.__app.panel === "equip"))) await tapOn(p, ".rail-btn[data-panel=equip]");
      await p.waitForTimeout(600);
      await shot(p, `15_${tag}_equip_sheet.png`);
      const n0 = await st(p, () => window.__app.s.objects.length);
      await tapOn(p, ".lib-item[data-k=fridge]");
      await p.waitForTimeout(700);
      const n1 = await st(p, () => window.__app.s.objects.length);
      await shot(p, `15_${tag}_added.png`);
      // 加在畫面中央會和既有設備重疊：應該跳出擺放提醒，按「知道了」關閉
      const alerted = await p.locator("#place-alert").isVisible();
      if (alerted) await tapOn(p, '#place-alert [data-pa="close"]');
      // 2D：單指拖曳物件、雙指縮放（先關閉屬性面板，避免手指點到面板）
      const sel = await st(p, () => window.__app.sel);
      await tapOn(p, "#props [data-act=deselect]");
      await tapOn(p, "[data-act=step][data-k=plan]");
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
      // 拖曳後若跳出擺放提醒，先關閉（使用者也會這樣做）
      if (await p.locator("#place-alert").isVisible()) await tapOn(p, '#place-alert [data-pa="close"]');
      const z0 = await st(p, () => window.__app.p2.zoomPct());
      const pane = await p.locator("#pane2d").boundingBox();
      // 平板的設備面板浮在平面圖左側：在沒有被蓋住的地方捏合
      const dr = (await p.locator("#drawer").isVisible()) ? await p.locator("#drawer").boundingBox() : null;
      const left = dr && dr.x + dr.width < pane.x + pane.width - 150 ? dr.x + dr.width : pane.x;
      const mx = (left + pane.x + pane.width) / 2, my = pane.y + pane.height * 0.3;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [tp(mx - 30, my, 1), tp(mx + 30, my, 2)] });
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [tp(mx - 30 - i * 10, my, 1), tp(mx + 30 + i * 10, my, 2)] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await p.waitForTimeout(400);
      const z1 = await st(p, () => window.__app.p2.zoomPct());
      await shot(p, `15_${tag}_2d_touch.png`);
      // 交接到 3D（步驟列 → 交接清單 → 產生 3D）
      await tapOn(p, "[data-act=step][data-k='3d']");
      await p.waitForTimeout(500);
      await shot(p, `15_${tag}_handoff.png`);
      await tapOn(p, "[data-act=handoff-go]");
      await p.waitForFunction(() => !window.__app.s3.building, null, { timeout: 15000 });
      await p.waitForTimeout(500);
      const step3d = await st(p, () => window.__app.step === "3d" && window.__app.view === "3d");
      await shot(p, `15_${tag}_3d.png`);
      // 騎樓攤車示範：外觀面板（攤車款式）
      await st(p, async () => { const a = window.__app; const l = await a.listProjects(); a.open(l.find((x) => x.name.includes("騎樓"))); });
      await p.waitForTimeout(800);
      // 攤車／展場經營：一打開就在「① 攤車外型」正面設計
      await shot(p, `15_${tag}_arcade_facade.png`);
      // 正面設計：點攤車 → 點「日式屋台」卡片 → 完成
      const cid = await st(p, () => window.__app.s.objects.find((o) => o.type === "cart").id);
      await tapOn(p, `.fs-el[data-id="${cid}"]`);
      await p.waitForTimeout(300);
      await tapOn(p, '[data-fs="cartcat"][data-k="wood"]');
      await p.waitForTimeout(200);
      await tapOn(p, '.fs-card[data-fs="variant"][data-k="yatai"]');
      await p.waitForTimeout(600);
      const yatai = await st(p, () => window.__app.s.objects.find((o) => o.type === "cart").props.style);
      await tapOn(p, '[data-fs="done"]');
      await p.waitForTimeout(600);
      // ② 攤車細節 → ④ 3D：點步驟列 3D，交接清單產生 3D
      await tapOn(p, "[data-act=step][data-k='3d']");
      await p.waitForTimeout(400);
      await tapOn(p, "[data-act=handoff-go]");
      await p.waitForFunction(() => !window.__app.s3.building, null, { timeout: 15000 });
      await st(p, () => window.__app.s3.setPreset("front", false));
      await p.waitForTimeout(900);
      await shot(p, `15_${tag}_arcade_yatai.png`);
      const moved = Math.hypot(o1[0] - o0[0], o1[1] - o0[1]);
      out.push({ label, alerted, add: n1 === n0 + 1, moved, zoom: [z0, z1], errs: errs.length, step3d, yatai });
      await c.close();
    }
    return { ok: out.every((o) => o.add && o.moved > 0.05 && o.zoom[1] > o.zoom[0] && !o.errs && o.step3d && o.yatai === "yatai"), detail: out.map((o) => `${o.label}：點選加入設備＝${o.add}（擺放提醒＝${o.alerted}）、單指拖曳移動 ${(o.moved * 100).toFixed(0)} cm、雙指縮放 ${o.zoom[0]}%→${o.zoom[1]}%、交接到 3D＝${o.step3d}、點選攤車款式＝${o.yatai}、錯誤 ${o.errs}`).join("；") };
  });

  // 20：手勢（iPhone／iPad 式）與擺放提醒
  await step("20", "觸控手勢與擺放提醒", "模擬 iPhone 13；用合成的多指 PointerEvent 驗證長按、兩指旋轉縮放、兩指點一下復原、點兩下開設定、拖到其他桌子上跳出提醒並復原；不是實機", async () => {
    const c = await browser.newContext({ ...devices["iPhone 13"] });
    const p = await c.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await boot(p);
    await st(p, async () => {
      const a = window.__app;
      const l = await a.createDemos();
      a.open(l[0]);
      a.go("plan");
      a.settings.placeAlert = true;
      const P = a.p2;
      window.scr = (x, z) => { const r = P.svg.getBoundingClientRect(); return [r.left + ((x * 100 - P.view.x) / P.view.w) * r.width, r.top + ((z * 100 - P.view.y) / P.view.h) * r.height]; };
      window.fire = (type, id, x, y) => { const el = document.elementFromPoint(x, y); const t = el && P.svg.contains(el) ? el : P.svg; t.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: "touch", bubbles: true, cancelable: true, isPrimary: id === 1 })); };
      window.tgt = () => a.s.objects.find((o) => o.name === "雙人桌");
      window.at = () => { const o = tgt(); return scr(o.x, o.z); };
      a.select(null);
    });
    await p.waitForTimeout(600);
    const W = (ms) => p.waitForTimeout(ms);
    const id = await st(p, () => tgt().id);
    // 長按 → 快捷選單
    let [x, y] = await st(p, () => at());
    await st(p, ([x, y]) => fire("pointerdown", 1, x, y), [x, y]);
    await W(700);
    await st(p, ([x, y]) => fire("pointerup", 1, x, y), [x, y]);
    const menu = await p.locator("#ctx-menu").isVisible();
    await shot(p, "20_longpress_menu.png");
    await st(p, () => document.getElementById("ctx-menu")?.remove());
    // 先選取（讓物件不被設定面板蓋住），再一指按住、另一指轉動並張開
    [x, y] = await st(p, (id) => { const a = window.__app; a.select(id); a.p2.ensureVisible(id, document.getElementById("props").getBoundingClientRect().top); return at(); }, id);
    await W(300);
    await st(p, ([x, y]) => { fire("pointerdown", 1, x, y); fire("pointerdown", 2, x + 60, y); }, [x, y]);
    for (let i = 1; i <= 10; i++) {
      const ang = (Math.PI / 2) * (i / 10), rr = 60 * (1 + 0.5 * (i / 10));
      await st(p, ([x, y, ang, rr]) => fire("pointermove", 2, x + rr * Math.cos(ang), y + rr * Math.sin(ang)), [x, y, ang, rr]);
      await W(30);
    }
    const hud = await st(p, () => document.querySelector("#pane2d .gesture-hud")?.textContent || "");
    await shot(p, "20_twist.png");
    await st(p, ([x, y]) => { fire("pointerup", 2, x, y + 90); fire("pointerup", 1, x, y); }, [x, y]);
    await W(300);
    const tw = await st(p, () => { const o = tgt(); return { rot: o.rot, w: o.w }; });
    await st(p, () => document.getElementById("place-alert")?.remove());
    // 兩指點一下（空白處）→ 復原
    const e0 = await st(p, () => scr(-0.4, -0.4));
    await W(400);
    await st(p, ([x, y]) => { fire("pointerdown", 1, x, y); fire("pointerdown", 2, x + 40, y); }, e0);
    await W(80);
    await st(p, ([x, y]) => { fire("pointerup", 2, x + 40, y); fire("pointerup", 1, x, y); }, e0);
    await W(300);
    const un = await st(p, () => { const o = tgt(); return { rot: o.rot, w: o.w }; });
    // 點兩下 → 設定面板展開
    await st(p, () => window.__app.select(null));
    await W(400);
    const s2 = await st(p, () => at());
    await st(p, ([x, y]) => { fire("pointerdown", 1, x, y); fire("pointerup", 1, x, y); fire("pointerdown", 1, x, y); fire("pointerup", 1, x, y); }, s2);
    await W(300);
    const full = await st(p, () => { const e = document.getElementById("props"); return !e.hidden && e.classList.contains("full"); });
    // 拖到「四人桌」上 → 擺放提醒（設備重疊）→ 按「復原這次擺放」
    await st(p, () => window.__app.select(null));
    await W(400);
    const mv = await st(p, () => { const a = window.__app; const o = tgt(); const b = a.s.objects.find((q) => q.name === "四人桌"); return { a: scr(o.x, o.z), b: scr(b.x, b.z), pos: [o.x, o.z] }; });
    await st(p, ([a, b]) => { fire("pointerdown", 1, a[0], a[1]); for (let i = 1; i <= 8; i++) fire("pointermove", 1, a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8); fire("pointerup", 1, b[0], b[1]); }, [mv.a, mv.b]);
    await W(500);
    const alertTxt = (await p.locator("#place-alert").isVisible()) ? await p.locator("#place-alert").innerText() : "";
    await shot(p, "20_place_alert.png");
    if (alertTxt) await p.locator('#place-alert [data-pa="undo"]').tap();
    await W(300);
    const back = await st(p, () => { const o = tgt(); return [o.x, o.z]; });
    // 雙指縮放空白處
    await st(p, () => window.__app.select(null));
    await W(300);
    const v0 = await st(p, () => window.__app.p2.view.w);
    await st(p, ([x, y]) => { fire("pointerdown", 1, x, y); fire("pointerdown", 2, x + 40, y); for (let i = 1; i <= 6; i++) fire("pointermove", 2, x + 40 + i * 20, y); fire("pointerup", 2, x + 160, y); fire("pointerup", 1, x, y); }, e0);
    const v1 = await st(p, () => window.__app.p2.view.w);
    await c.close();
    const ok = menu && tw.rot === 90 && tw.w > 1 && un.rot === 0 && Math.abs(un.w - 0.75) < 1e-6 && full && alertTxt.includes("設備重疊") && Math.hypot(back[0] - mv.pos[0], back[1] - mv.pos[1]) < 1e-6 && v1 < v0 && !errs.length;
    return { ok, detail: `長按選單＝${menu}；兩指轉動＋張開：旋轉 ${tw.rot}°、寬 ${Math.round(tw.w * 100)} 公分（提示「${hud}」）；兩指點一下復原：旋轉 ${un.rot}°、寬 ${Math.round(un.w * 100)} 公分；點兩下開設定＝${full}；拖到四人桌上跳出提醒＝${alertTxt.includes("設備重疊")}，按復原後回到原位＝${Math.hypot(back[0] - mv.pos[0], back[1] - mv.pos[1]) < 1e-6}；雙指縮放 ${Math.round(v0)}→${Math.round(v1)}；錯誤 ${errs.length}` };
  });

  await step("21", "正面設計：手機觸控", "模擬 iPhone 13；用 CDP 觸控事件（Input.dispatchTouchEvent）在正面設計畫面拖曳立牌、兩指縮放、點兩下放大招牌；不是實機", async () => {
    const c = await browser.newContext({ ...devices["iPhone 13"] });
    const p = await c.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await boot(p);
    await st(p, async () => { const a = window.__app; const l = await a.createDemos(); a.open(l.find((x) => x.name.includes("艾格森"))); a.go("plan"); });
    await p.waitForTimeout(600);
    await tapOn(p, "#handoff-cta");
    await tapOn(p, "[data-act=handoff-go]");
    await p.waitForFunction(() => !window.__app.s3 || !window.__app.s3.building, null, { timeout: 20000 });
    await tapOn(p, "[data-act=step][data-k=facade]");
    await p.waitForTimeout(800);
    const cdp = await c.newCDPSession(p);
    const T = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
    const ids = await st(p, () => { const s = window.__app.s; return { m: s.objects.find((o) => o.type === "menuboard").id, sign: s.objects.find((o) => o.type === "sign").id }; });
    const x0 = await st(p, (id) => window.__app.s.objects.find((o) => o.id === id).x, ids.m);
    const bb = await p.locator(`.fs-el[data-id="${ids.m}"]`).boundingBox();
    const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
    await T("touchStart", [[cx, cy]]);
    for (let i = 1; i <= 8; i++) { await T("touchMove", [[cx - i * 5, cy]]); await p.waitForTimeout(16); }
    await T("touchEnd", []);
    await p.waitForTimeout(300);
    if (await p.locator("#place-alert").isVisible()) await tapOn(p, '#place-alert [data-pa="close"]');
    const x1 = await st(p, (id) => window.__app.s.objects.find((o) => o.id === id).x, ids.m);
    const sel = await p.locator(".fs-sh-head b").innerText();
    const w = async () => Number((await p.locator(".fs-svg").getAttribute("viewBox")).split(" ")[2]);
    const w0 = await w();
    const cv = await p.locator(".fs-canvas").boundingBox();
    const mx = cv.x + cv.width / 2, my = cv.y + cv.height / 2;
    await T("touchStart", [[mx - 30, my], [mx + 30, my]]);
    for (let i = 1; i <= 8; i++) { await T("touchMove", [[mx - 30 - i * 8, my], [mx + 30 + i * 8, my]]); await p.waitForTimeout(16); }
    await T("touchEnd", []);
    await p.waitForTimeout(300);
    const w1 = await w();
    await tapOn(p, '[data-fs="fit"]');
    const wf = await w();
    const sb = await p.locator(`.fs-el[data-id="${ids.sign}"]`).boundingBox();
    for (let k = 0; k < 2; k++) { await T("touchStart", [[sb.x + sb.width / 2, sb.y + sb.height / 2]]); await T("touchEnd", []); await p.waitForTimeout(90); }
    await p.waitForTimeout(300);
    const w2 = await w();
    await shot(p, "21_front_phone.png");
    await c.close();
    const moved = Math.round((x1 - x0) * 100);
    const ok = moved < -20 && sel.includes("立牌") && w1 < w0 * 0.7 && w2 < wf * 0.9 && !errs.length;
    return { ok, detail: `單指拖曳立牌移動 ${moved} 公分、同時選取「${sel}」；兩指張開 畫面寬 ${Math.round(w0)}→${Math.round(w1)} 公分；點兩下招牌 畫面寬 ${Math.round(wf)}→${Math.round(w2)} 公分；錯誤 ${errs.length}` };
  });

  await shot(page, "99_final.png");
  record("--", "瀏覽器主控台錯誤", errors.length === 0, errors.length ? errors.slice(0, 5).join(" | ") : "沒有錯誤", "整個測試過程監聽 pageerror 與 console.error");
  fs.writeFileSync(path.join(ROOT, "docs/TEST_RESULTS.json"), JSON.stringify({ when: new Date().toISOString(), url: URL, results }, null, 2));
  await browser.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n完成：${results.length - fail} 通過、${fail} 失敗`);
  process.exit(fail ? 1 : 0);
})();
