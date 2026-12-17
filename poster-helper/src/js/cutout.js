// 去背：在手機瀏覽器裡跑 U²-Netp 模型（Apache-2.0，可商用），照片不上傳
// 邊框、收縮、羽化用自己寫的遮罩運算
const Cutout = (() => {
  const S = 320;
  let session = null, loading = null;

  function load() {
    if (session) return Promise.resolve(session);
    if (!loading) {
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.3/dist/';
      ort.env.wasm.numThreads = 1;
      loading = ort.InferenceSession.create('https://huggingface.co/tomjackson2023/rembg/resolve/main/u2netp.onnx', { executionProviders: ['wasm'] })
        .then(s => (session = s))
        .catch(e => { loading = null; throw e; });
    }
    return loading;
  }

  // 回傳與 src 同尺寸的遮罩（Float32，0~1）
  async function predict(src) {
    const s = await load();
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0, S, S);
    const d = x.getImageData(0, 0, S, S).data;
    let max = 1;
    for (let i = 0; i < d.length; i += 4) max = Math.max(max, d[i], d[i + 1], d[i + 2]);
    const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
    const f = new Float32Array(3 * S * S);
    for (let p = 0; p < S * S; p++)
      for (let ch = 0; ch < 3; ch++) f[ch * S * S + p] = (d[p * 4 + ch] / max - mean[ch]) / std[ch];
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', f, [1, 3, S, S]) });
    const o = out[s.outputNames[0]].data;
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < o.length; i++) { if (o[i] < mn) mn = o[i]; if (o[i] > mx) mx = o[i]; }
    const rng = mx - mn || 1;
    // 放大回原圖尺寸
    const m = document.createElement('canvas');
    m.width = m.height = S;
    const mx2 = m.getContext('2d');
    const id = mx2.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const v = Math.round(((o[i] - mn) / rng) * 255);
      id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v;
      id.data[i * 4 + 3] = 255;
    }
    mx2.putImageData(id, 0, 0);
    const w = src.width, h = src.height;
    const big = document.createElement('canvas');
    big.width = w; big.height = h;
    const bx = big.getContext('2d');
    bx.imageSmoothingEnabled = true;
    bx.imageSmoothingQuality = 'high';
    bx.drawImage(m, 0, 0, w, h);
    const bd = bx.getImageData(0, 0, w, h).data;
    const mask = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = bd[i * 4] / 255;
    return mask;
  }

  // ---- 遮罩運算 ----
  function blurH(src, dst, w, h, r) {
    const n = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let val = (r + 1) * src[row];
      for (let k = 1; k <= r; k++) val += src[row + Math.min(k, w - 1)];
      for (let x = 0; x < w; x++) {
        dst[row + x] = val / n;
        val += src[row + Math.min(x + r + 1, w - 1)] - src[row + Math.max(x - r, 0)];
      }
    }
  }
  function blurV(src, dst, w, h, r) {
    const n = 2 * r + 1;
    for (let x = 0; x < w; x++) {
      let val = (r + 1) * src[x];
      for (let k = 1; k <= r; k++) val += src[Math.min(k, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        dst[y * w + x] = val / n;
        val += src[Math.min(y + r + 1, h - 1) * w + x] - src[Math.max(y - r, 0) * w + x];
      }
    }
  }
  function blur(a, w, h, r) {
    r = Math.max(1, Math.round(r));
    const t = new Float32Array(a.length), o = new Float32Array(a.length);
    blurH(a, t, w, h, r);
    blurV(t, o, w, h, r);
    return o;
  }
  const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  function map(a, fn) { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = fn(a[i]); return o; }
  function pad(a, w, h, p) {
    const W = w + 2 * p, H = h + 2 * p, o = new Float32Array(W * H);
    for (let y = 0; y < h; y++) o.set(a.subarray(y * w, y * w + w), (y + p) * W + p);
    return o;
  }

  // 依設定合成去背結果；opts: {border:'none'|'white'|'color', borderW, borderColor, shrink, feather}（滑桿值 0~40）
  function compose(src, mask, opts) {
    const w = src.width, h = src.height;
    const unit = Math.max(w, h) / 600; // 讓滑桿在不同照片大小下感覺一致
    let a = map(mask, v => smooth(0.3, 0.7, v));
    if (opts.shrink > 0) {
      const r = opts.shrink * unit * 2;
      a = map(blur(a, w, h, r), v => smooth(0.7, 0.8, v));
    }
    if (opts.feather > 0) {
      const r = opts.feather * unit;
      a = blur(blur(a, w, h, r / 2 + 0.5), w, h, r / 2 + 0.5);
    }
    const bw = opts.border === 'none' ? 0 : opts.borderW * unit;
    const p = Math.ceil(bw + 4);
    const W = w + 2 * p, H = h + 2 * p;
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const ox = out.getContext('2d');
    const img = ox.createImageData(W, H);
    const od = img.data;
    // 邊框層
    let border = null;
    if (bw > 0) {
      const hard = pad(map(a, v => (v > 0.5 ? 1 : 0)), w, h, p);
      const r = bw / 2 + 0.5;
      border = map(blur(blur(hard, W, H, r), W, H, r), v => smooth(0.01, 0.12, v));
    }
    const bc = hexToRgb(opts.border === 'white' ? '#ffffff' : opts.borderColor || '#e76f51');
    // 原圖像素
    const sx = document.createElement('canvas');
    sx.width = w; sx.height = h;
    const sctx = sx.getContext('2d');
    sctx.drawImage(src, 0, 0);
    const sd = sctx.getImageData(0, 0, w, h).data;
    let minX = W, minY = H, maxX = -1, maxY = -1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const ix = x - p, iy = y - p;
        let fa = 0, fr = 0, fg = 0, fb = 0;
        if (ix >= 0 && iy >= 0 && ix < w && iy < h) {
          const j = iy * w + ix;
          fa = a[j]; fr = sd[j * 4]; fg = sd[j * 4 + 1]; fb = sd[j * 4 + 2];
        }
        const ba = border ? border[i] : 0;
        // 前景蓋在邊框上（source-over）
        const oa = fa + ba * (1 - fa);
        if (oa > 0.002) {
          od[i * 4] = (fr * fa + bc[0] * ba * (1 - fa)) / oa;
          od[i * 4 + 1] = (fg * fa + bc[1] * ba * (1 - fa)) / oa;
          od[i * 4 + 2] = (fb * fa + bc[2] * ba * (1 - fa)) / oa;
          od[i * 4 + 3] = oa * 255;
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    ox.putImageData(img, 0, 0);
    if (maxX < 0) return out; // 沒抓到主體
    // 裁掉多餘透明區
    const cw = maxX - minX + 1, ch = maxY - minY + 1;
    const crop = document.createElement('canvas');
    crop.width = cw; crop.height = ch;
    crop.getContext('2d').drawImage(out, minX, minY, cw, ch, 0, 0, cw, ch);
    return crop;
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // 載入照片並縮到最長邊 maxSide
  function loadImage(fileOrUrl, maxSide = 1200) {
    return new Promise((res, rej) => {
      const url = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
      const im = new Image();
      if (typeof fileOrUrl === 'string' && !url.startsWith('data:')) im.crossOrigin = 'anonymous';
      im.onload = () => {
        const s = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * s);
        c.height = Math.round(im.naturalHeight * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        if (typeof fileOrUrl !== 'string') URL.revokeObjectURL(url);
        res(c);
      };
      im.onerror = () => rej(new Error('照片讀不到，請換一張（建議 JPG 或 PNG）'));
      im.src = url;
    });
  }

  return { load, predict, compose, loadImage, isLoaded: () => !!session };
})();
