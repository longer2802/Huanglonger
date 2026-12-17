// 字體庫：全部來自 Google Fonts，授權為 SIL OFL 1.1 或 Apache 2.0，可免費商用。
// 中文字體都實測過常用繁體字（188 個海報常用字）完整；「日系造型」缺少少數字（例如「咖啡」「說」），缺的字自動用黑體補上。
// 字體檔只在選用時才下載，不會一打開就全部載入。
const Fonts = (() => {
  // 粗體造型字缺字時，用「特粗黑體」補（黑體 900 換個名字，讓它在「一般」粗細下也是特粗），才不會一個字特別細
  const HEAVY = 'PH Heavy TC';
  // w：這個字體有的粗細；fb：缺字時的備用字體
  const LIST = [
    // 中文（繁體完整）
    { f: 'Noto Sans TC', name: '黑體', g: 'zh', w: [300, 400, 500, 700, 900] },
    { f: 'Noto Serif TC', name: '明體', g: 'zh', w: [300, 400, 500, 700, 900] },
    { f: 'Chiron Hei HK', name: '昭源黑體', g: 'zh', w: [300, 400, 500, 700, 900] },
    { f: 'Chiron Sung HK', name: '昭源宋體', g: 'zh', w: [300, 400, 500, 700, 900] },
    { f: 'Chiron GoRound TC', name: '昭源圓體', g: 'zh', w: [300, 400, 500, 700, 900] },
    { f: 'Huninn', name: '粉圓體（可愛）', g: 'zh', w: [400] },
    { f: 'LXGW WenKai TC', name: '霞鶩文楷（手寫楷）', g: 'zh', w: [300, 400, 700] },
    { f: 'LXGW WenKai Mono TC', name: '霞鶩文楷 等寬', g: 'zh', w: [300, 400, 700] },
    { f: 'Iansui', name: '芫荽（手寫感）', g: 'zh', w: [400] },
    { f: 'Cactus Classical Serif', name: '仙人掌明體（古典）', g: 'zh', w: [400] },
    { f: 'WDXL Lubrifont TC', name: '潤字體（像素復古）', g: 'zh', w: [400] },
    // 日系造型（漢字缺少少數字，缺字用黑體補）
    { f: 'Mochiy Pop One', name: '圓滾滾 POP', g: 'ja', w: [400], fb: HEAVY },
    { f: 'Dela Gothic One', name: '超粗黑（醒目）', g: 'ja', w: [400], fb: HEAVY },
    { f: 'Shippori Mincho', name: '優雅明朝', g: 'ja', w: [400, 500, 700], fb: 'Noto Serif TC' },
    { f: 'Klee One', name: '鉛筆手寫', g: 'ja', w: [400], fb: 'Noto Sans TC' },
    // 英文、數字
    { f: 'Bebas Neue', name: 'Bebas Neue', g: 'en', w: [400] },
    { f: 'Anton', name: 'Anton', g: 'en', w: [400] },
    { f: 'Oswald', name: 'Oswald', g: 'en', w: [300, 400, 500, 700] },
    { f: 'Montserrat', name: 'Montserrat', g: 'en', w: [300, 400, 500, 700, 900] },
    { f: 'Poppins', name: 'Poppins', g: 'en', w: [300, 400, 500, 700, 900] },
    { f: 'Archivo Black', name: 'Archivo Black', g: 'en', w: [400] },
    { f: 'Bungee', name: 'Bungee', g: 'en', w: [400] },
    { f: 'Righteous', name: 'Righteous', g: 'en', w: [400] },
    { f: 'Lilita One', name: 'Lilita One', g: 'en', w: [400] },
    { f: 'Fredoka', name: 'Fredoka', g: 'en', w: [300, 400, 500, 700] },
    { f: 'Playfair Display', name: 'Playfair Display', g: 'en', w: [400, 500, 700, 900] },
    { f: 'Abril Fatface', name: 'Abril Fatface', g: 'en', w: [400] },
    { f: 'Lobster', name: 'Lobster', g: 'en', w: [400] },
    { f: 'Pacifico', name: 'Pacifico', g: 'en', w: [400] },
    { f: 'Dancing Script', name: 'Dancing Script', g: 'en', w: [400, 500, 700] },
    { f: 'Great Vibes', name: 'Great Vibes', g: 'en', w: [400] },
    { f: 'Caveat', name: 'Caveat', g: 'en', w: [400, 500, 700] },
    { f: 'Permanent Marker', name: 'Permanent Marker', g: 'en', w: [400] },
    { f: 'Amatic SC', name: 'Amatic SC', g: 'en', w: [400, 700] },
  ];
  const GROUPS = [
    { g: 'zh', name: '中文' },
    { g: 'ja', name: '日系造型' },
    { g: 'en', name: '英文數字' },
  ];
  const WEIGHT_NAME = { 300: '細', 400: '一般', 500: '中', 700: '粗', 900: '特粗' };
  const SAMPLE = { zh: '海報字體 優惠中', ja: '海報字體 優惠中', en: 'SALE Poster 123' };

  // Fabric 文字物件的 fontFamily：有備用字體就寫成「"主字體", "備用"」
  const css = x => (x.fb ? `"${x.f}", "${x.fb}"` : x.f);
  const primary = fam => String(fam || '').split(',')[0].replace(/["']/g, '').trim();
  const byFamily = fam => LIST.find(x => x.f === primary(fam)) || null;

  // 已載入（或載入中）的字體 CSS；index.html 已經先載入黑體、明體
  const loaded = new Map([['Noto Sans TC', Promise.resolve()], ['Noto Serif TC', Promise.resolve()]]);
  function link(href) {
    return new Promise(res => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = href;
      l.onload = l.onerror = () => res();
      document.head.appendChild(l);
    });
  }
  // 載入整套字體（選用後才呼叫）；回傳 Promise，CSS 到了才去畫字
  function ensure(fam) {
    const x = byFamily(fam);
    if (!x) return Promise.resolve();
    const all = (x.fb ? [x.f, x.fb] : [x.f]).map(one => {
      if (one === HEAVY && !loaded.has(one)) loaded.set(one, heavy());
      if (!loaded.has(one)) {
        const y = byFamily(one) || x;
        loaded.set(one, link(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(y.f).replace(/%20/g, '+')}:wght@${y.w.join(';')}&display=swap`));
      }
      return loaded.get(one);
    });
    return Promise.all(all);
  }
  async function heavy() {
    try {
      const r = await fetch('https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@900&display=swap');
      if (!r.ok) return;
      const st = document.createElement('style');
      st.textContent = (await r.text()).replace(/font-family:\s*'[^']+'/g, `font-family: '${HEAVY}'`).replace(/font-weight:\s*900/g, 'font-weight: 400');
      document.head.appendChild(st);
    } catch (e) { /* 沒網路就用手機內建字體 */ }
  }
  // 預覽用：只下載範例字的小檔，字體名稱改成 pv-xxx，避免和整套字體混在一起而缺字
  let previewDone = false;
  async function loadPreviews(extra = '') {
    if (previewDone) return;
    previewDone = true;
    const text = [...new Set(Object.values(SAMPLE).join('') + 'Aa' + extra)].join('');
    const fam = LIST.map(x => 'family=' + encodeURIComponent(x.f).replace(/%20/g, '+')).join('&');
    try {
      const r = await fetch(`https://fonts.googleapis.com/css2?${fam}&text=${encodeURIComponent(text)}&display=swap`);
      if (!r.ok) throw new Error(r.status);
      const s = document.createElement('style');
      s.textContent = (await r.text()).replace(/font-family:\s*'([^']+)'/g, (m, n) => `font-family: 'pv-${n}'`);
      document.head.appendChild(s);
    } catch (e) { previewDone = false; }
  }
  // 粗細：選不到就找最接近的
  function nearestWeight(fam, w) {
    const x = byFamily(fam);
    const ws = x ? x.w : [400, 700, 900];
    return ws.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a), ws[0]);
  }

  return { LIST, GROUPS, WEIGHT_NAME, SAMPLE, css, byFamily, primary, ensure, loadPreviews, nearestWeight };
})();
