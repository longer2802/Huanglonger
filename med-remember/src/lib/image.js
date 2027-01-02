// 照片壓縮：縮成最長邊 960px 的 JPEG，控制在約 150KB 以內（存在私人資料表，不使用付費上傳）
export async function compressImage(file, max = 960, limit = 170000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error("無法讀取這張照片"));
      i.src = url;
    });
    let size = max;
    for (let q = 0.72; ; ) {
      const s = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * s);
      c.height = Math.round(img.naturalHeight * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL("image/jpeg", q);
      if (data.length <= limit || size < 400) return { data, canvas: c };
      if (q > 0.5) q -= 0.1;
      else size = Math.round(size * 0.8);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 給 OCR 用的較大灰階圖（不上傳，只在本機辨識） */
export async function ocrCanvas(file, max = 1800) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    const g = c.getContext("2d");
    g.filter = "grayscale(1) contrast(1.35)";
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
