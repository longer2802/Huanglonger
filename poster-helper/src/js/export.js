// 匯出 JPG／PNG／PDF（jsPDF，MIT 授權）。PDF 為 RGB 螢幕色。
const Exporter = (() => {
  const MAX_PX = 16e6; // iPhone Safari 單張畫布上限約 16.7M 像素

  function plan(dpi, scale = 1) {
    const d = Editor.dims();
    let outW, outH, realDpi = null, note = '';
    if (d.mm) {
      realDpi = dpi;
      outW = (d.W / MM2PX / 25.4) * dpi;
      outH = (d.H / MM2PX / 25.4) * dpi;
      if (outW * outH > MAX_PX) {
        const r = Math.sqrt(MAX_PX / (outW * outH));
        outW *= r; outH *= r;
        realDpi = Math.floor(dpi * r);
        note = `這個尺寸用 ${dpi} dpi 太大，手機記憶體可能不夠，已自動降到約 ${realDpi} dpi。`;
      }
    } else {
      // 社群尺寸：可選 2 倍輸出（更清晰），太大會自動降
      const sc = Math.min(scale, Math.sqrt(MAX_PX / (d.W * d.H)));
      outW = d.W * sc; outH = d.H * sc;
      if (sc < scale) note = '這個尺寸 2 倍太大，已自動調整。';
    }
    return { outW: Math.round(outW), outH: Math.round(outH), dpi: realDpi, note, wmm: d.mm ? d.W / MM2PX : null, hmm: d.mm ? d.H / MM2PX : null };
  }

  // 用另一張畫布照「精確像素」重畫一次（避免螢幕畫布取整數造成比例誤差）
  // keepAlpha：PNG 保留透明背景；JPG／PDF 不支援透明，墊白底（不然透明處會變黑）
  function renderExact(c, outW, outH, keepAlpha) {
    const d = Editor.dims();
    const el = document.createElement('canvas');
    const sc = new fabric.StaticCanvas(el, { width: outW, height: outH, enableRetinaScaling: false, renderOnAddRemove: false });
    return new Promise(res => sc.loadFromJSON(c.toJSON(['id', 'kind']), () => {
      if (!keepAlpha) sc.backgroundColor = '#ffffff';
      sc.setViewportTransform([outW / d.W, 0, 0, outH / d.H, 0, 0]);
      sc.renderAll();
      res(sc.lowerCanvasEl);
    }));
  }

  // 裁切線：畫在出血外面的留白（四周各多 margin mm），對齊完成尺寸的四個邊，不會碰到印刷內容
  // 圖片（含出血）放在 (m, m)，大小 w×h；完成尺寸 = 往內縮 bleed
  function cropMarks(pdf, m, w, h, bleed) {
    pdf.setDrawColor(0); pdf.setLineWidth(0.2);
    const L = Math.min(5, m - 2), g = 1;
    const xs = [m + bleed, m + w - bleed], ys = [m + bleed, m + h - bleed];
    for (const x of xs) { pdf.line(x, m - g, x, m - g - L); pdf.line(x, m + h + g, x, m + h + g + L); }
    for (const y of ys) { pdf.line(m - g, y, m - g - L, y); pdf.line(m + w + g, y, m + w + g + L, y); }
  }
  async function make(fmt, dpi, opts = {}) {
    const c = Editor.getCanvas();
    c.discardActiveObject();
    c.renderAll();
    const p = plan(dpi, opts.scale || 1);
    const el = await renderExact(c, p.outW, p.outH, fmt === 'png');
    let blob, ext;
    if (fmt === 'pdf') {
      const jpg = el.toDataURL('image/jpeg', 0.92);
      const { jsPDF } = window.jspdf;
      let pdf;
      if (p.wmm) {
        const w = Math.round(p.wmm * 100) / 100, h = Math.round(p.hmm * 100) / 100;
        const bleed = Editor.getDoc().bleed || 0;
        const m = bleed && opts.marks ? 8 : 0; // 有出血才加裁切線
        const pw = w + 2 * m, phh = h + 2 * m;
        pdf = new jsPDF({ orientation: pw > phh ? 'landscape' : 'portrait', unit: 'mm', format: [pw, phh], compress: true });
        pdf.addImage(jpg, 'JPEG', m, m, w, h);
        if (m) cropMarks(pdf, m, w, h, bleed);
        p.marks = !!m;
      } else {
        pdf = new jsPDF({ orientation: p.outW > p.outH ? 'landscape' : 'portrait', unit: 'px', format: [p.outW, p.outH], hotfixes: ['px_scaling'], compress: true });
        pdf.addImage(jpg, 'JPEG', 0, 0, p.outW, p.outH);
      }
      blob = pdf.output('blob');
      ext = 'pdf';
    } else {
      blob = await new Promise(r => el.toBlob(r, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92));
      ext = fmt === 'png' ? 'png' : 'jpg';
    }
    el.width = el.height = 0;
    if (!blob) throw new Error('檔案產生失敗，請改用較低的 dpi 再試一次');
    const doc = Editor.getDoc();
    const nm = (Editor.getName() || '海報').replace(/[\\/:*?"<>|]/g, '_');
    const sc = !p.wmm && opts.scale > 1 && p.outW > Editor.dims().W ? '@2x' : '';
    const name = `${nm}_${sizeText(doc)}${p.dpi ? `_${p.dpi}dpi` : ''}${sc}.${ext}`;
    return Object.assign({ blob, name }, p);
  }

  function download(blob, name) {
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  function canShare(blob, name) {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: blob.type })] })); } catch (e) { return false; }
  }
  function share(blob, name) { return navigator.share({ files: [new File([blob], name, { type: blob.type })], title: name }); }

  return { plan, make, download, canShare, share };
})();
