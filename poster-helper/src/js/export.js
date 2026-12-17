// 匯出 JPG／PNG／PDF（jsPDF，MIT 授權）。PDF 為 RGB 螢幕色。
const Exporter = (() => {
  const MAX_PX = 16e6; // iPhone Safari 單張畫布上限約 16.7M 像素

  function plan(dpi) {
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
    } else { outW = d.W; outH = d.H; }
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

  async function make(fmt, dpi) {
    const c = Editor.getCanvas();
    c.discardActiveObject();
    c.renderAll();
    const p = plan(dpi);
    const el = await renderExact(c, p.outW, p.outH, fmt === 'png');
    let blob, ext;
    if (fmt === 'pdf') {
      const jpg = el.toDataURL('image/jpeg', 0.92);
      const { jsPDF } = window.jspdf;
      let pdf;
      if (p.wmm) {
        const w = Math.round(p.wmm * 100) / 100, h = Math.round(p.hmm * 100) / 100;
        pdf = new jsPDF({ orientation: w > h ? 'landscape' : 'portrait', unit: 'mm', format: [w, h], compress: true });
        pdf.addImage(jpg, 'JPEG', 0, 0, w, h);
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
    const name = `${nm}_${sizeText(doc)}${p.dpi ? `_${p.dpi}dpi` : ''}.${ext}`;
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
