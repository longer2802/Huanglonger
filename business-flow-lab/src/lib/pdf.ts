/**
 * 把畫面上的報告排成 A4 PDF：每個標了 data-pdf 的區塊各自轉成圖片，
 * 同一列（並排）的區塊放在同一列，放不下就換頁；比一頁還高的區塊會切開接到下一頁。
 * 中文字以圖片呈現，所以任何裝置打開都不會缺字。
 */
const PAGE_W = 210;
const PAGE_H = 297;
const MX = 10;
const MY = 12;
const GAP = 3;

export async function buildPdf(root: HTMLElement): Promise<Blob> {
  const [{ jsPDF }, html2canvas] = await Promise.all([import("jspdf"), import("html2canvas-pro").then((m) => m.default)]);
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const rootRect = root.getBoundingClientRect();
  const mmPerPx = (PAGE_W - MX * 2) / rootRect.width;
  // 只取最外層的區塊
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-pdf]")).filter((el) => !el.parentElement?.closest("[data-pdf]"));
  const rects = blocks.map((el) => el.getBoundingClientRect());
  // 依位置分成「列」：上緣差不多的區塊並排
  const order = blocks.map((_, i) => i).sort((a, b) => rects[a].top - rects[b].top || rects[a].left - rects[b].left);
  const rows: number[][] = [];
  for (const i of order) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(rects[row[0]].top - rects[i].top) < 4) row.push(i);
    else rows.push([i]);
  }
  // 整份報告只轉一次圖（每轉一次都要複製整份文件，很慢），再從大圖裁出每個區塊
  // 手機瀏覽器的畫布上限約 1600 萬像素，太長時自動降低解析度
  const scale = Math.max(0.8, Math.min(2, Math.sqrt(15_000_000 / (rootRect.width * rootRect.height))));
  const full = await html2canvas(root, { scale, backgroundColor: "#ffffff", logging: false, useCORS: true, ignoreElements: (el) => el.id === "root" });
  const crop = (r: DOMRect) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(r.width * scale));
    c.height = Math.max(1, Math.round(r.height * scale));
    c.getContext("2d")!.drawImage(full, Math.round((r.left - rootRect.left) * scale), Math.round((r.top - rootRect.top) * scale), c.width, c.height, 0, 0, c.width, c.height);
    return c;
  };
  let y = MY;
  const bottom = PAGE_H - MY;
  for (const row of rows) {
    const canvases = row.map((i) => crop(rects[i]));
    const rowH = Math.max(...row.map((i) => rects[i].height)) * mmPerPx;
    if (rowH <= bottom - MY) {
      if (y + rowH > bottom) {
        pdf.addPage();
        y = MY;
      }
      row.forEach((i, k) => {
        const r = rects[i];
        pdf.addImage(canvases[k].toDataURL("image/jpeg", 0.9), "JPEG", MX + (r.left - rootRect.left) * mmPerPx, y, r.width * mmPerPx, r.height * mmPerPx);
      });
      y += rowH + GAP;
      continue;
    }
    // 比一頁還高：切開
    const r = rects[row[0]];
    const c = canvases[0];
    const wMm = r.width * mmPerPx;
    const pxPerMm = c.width / wMm;
    let srcY = 0;
    while (srcY < c.height) {
      let avail = bottom - y;
      if (avail < 40) {
        pdf.addPage();
        y = MY;
        avail = bottom - y;
      }
      const slicePx = Math.min(c.height - srcY, Math.floor(avail * pxPerMm));
      const part = document.createElement("canvas");
      part.width = c.width;
      part.height = slicePx;
      part.getContext("2d")!.drawImage(c, 0, srcY, c.width, slicePx, 0, 0, c.width, slicePx);
      pdf.addImage(part.toDataURL("image/jpeg", 0.9), "JPEG", MX + (r.left - rootRect.left) * mmPerPx, y, wMm, slicePx / pxPerMm);
      srcY += slicePx;
      y += slicePx / pxPerMm + GAP;
      if (srcY < c.height) {
        pdf.addPage();
        y = MY;
      }
    }
  }
  // 頁碼（只用英數字，PDF 內建字型沒有中文）
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.setTextColor(120);
    pdf.text(`${i} / ${n}`, PAGE_W / 2, PAGE_H - 5, { align: "center" });
  }
  return pdf.output("blob");
}
