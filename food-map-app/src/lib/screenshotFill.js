// "截圖補資料": one Google Maps screenshot → address, phone number and shop
// photo. Nothing else is read: shop name, description, reviews, opening hours,
// the small map and the text inside photos are ignored on purpose, so a wrong
// guess never lands in the form. Runs entirely in the browser: the image is
// decoded into a canvas, the photo is cropped locally and the text is read by
// the bundled tesseract worker. Nothing is uploaded.
import { canvasFromImage, cropCanvas, loadImageFile, preprocessCanvas, releaseCanvas } from "@/lib/ocrImage";
import { coverBlobFromCanvas } from "@/lib/autoCrop";
import { createOcrJob } from "@/lib/ocr";
import { normalizeOcrLine } from "@/lib/ocrText";
import { looksLikeAddress, splitAddressAndName } from "@/lib/mapsLink";

// ---------- photo ----------
// The screenshot is cut into small cells. Google Maps draws its UI on white or
// very light panels (and on near-black in dark mode); a photo has almost no
// such pixels. The largest solid block of photo cells is the shop photo.
// A block touching the top edge is either the photo header of a place page
// (photo behind the status bar) or the map behind a bottom sheet; map tiles are
// flat colour, so such a block must also have real texture to count.
const PROBE_WIDTH = 120;
const CELL = 4;
const LIGHT = 228;
const DARK = 24;
const MAX_FLAT = 0.25;
const MIN_TOP_TEXTURE = 12;
const STATUS_BAR = 0.06;

function findBlocks(filled, cols, rows) {
  const seen = new Uint8Array(cols * rows);
  const blocks = [];
  const stack = [];
  for (let start = 0; start < filled.length; start += 1) {
    if (!filled[start] || seen[start]) continue;
    const block = { area: 0, cells: [], minC: cols, maxC: 0, minR: rows, maxR: 0 };
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      const row = (i / cols) | 0;
      const col = i - row * cols;
      block.area += 1;
      block.cells.push(i);
      if (col < block.minC) block.minC = col;
      if (col > block.maxC) block.maxC = col;
      if (row < block.minR) block.minR = row;
      if (row > block.maxR) block.maxR = row;
      const next = [
        col > 0 ? i - 1 : -1,
        col < cols - 1 ? i + 1 : -1,
        row > 0 ? i - cols : -1,
        row < rows - 1 ? i + cols : -1,
      ];
      for (const n of next) {
        if (n >= 0 && filled[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    blocks.push(block);
  }
  return blocks;
}

// Two photos side by side (Google shows a big one and a narrow one) merge into
// one block; split at the emptiest column and keep the wider part.
function widestPart(block, busy, cols) {
  const width = block.maxC - block.minC + 1;
  const height = block.maxR - block.minR + 1;
  let gap = -1;
  let gapFill = 1;
  for (let col = block.minC + Math.ceil(width * 0.2); col <= block.maxC - Math.ceil(width * 0.2); col += 1) {
    let count = 0;
    for (let row = block.minR; row <= block.maxR; row += 1) count += busy[row * cols + col];
    const fill = count / height;
    if (fill < gapFill) {
      gapFill = fill;
      gap = col;
    }
  }
  if (gap < 0 || gapFill > 0.4) return { minC: block.minC, maxC: block.maxC };
  return gap - block.minC >= block.maxC - gap
    ? { minC: block.minC, maxC: gap - 1 }
    : { minC: gap + 1, maxC: block.maxC };
}

export function detectPhotoRect(canvas) {
  if (!canvas?.width || !canvas?.height) return null;
  const width = PROBE_WIDTH;
  const height = Math.max(CELL, Math.round((canvas.height * width) / canvas.width));
  const probe = document.createElement("canvas");
  probe.width = width;
  probe.height = height;
  const context = probe.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(canvas, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);

  const cols = Math.floor(width / CELL);
  const rows = Math.floor(height / CELL);
  const busy = new Uint8Array(cols * rows);
  const texture = new Float32Array(cols * rows);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let flat = 0;
      let sum = 0;
      let sumSq = 0;
      for (let dy = 0; dy < CELL; dy += 1) {
        for (let dx = 0; dx < CELL; dx += 1) {
          const index = ((row * CELL + dy) * width + col * CELL + dx) * 4;
          const lum = data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114;
          if (lum >= LIGHT || lum <= DARK) flat += 1;
          sum += lum;
          sumSq += lum * lum;
        }
      }
      const n = CELL * CELL;
      const i = row * cols + col;
      busy[i] = flat / n < MAX_FLAT ? 1 : 0;
      texture[i] = Math.sqrt(Math.max(0, sumSq / n - (sum / n) ** 2));
    }
  }

  // Close one-cell holes (flat patches inside a photo, like a plain wall).
  const filled = busy.slice();
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      const i = row * cols + col;
      if (busy[i]) continue;
      const around =
        busy[i - 1] + busy[i + 1] + busy[i - cols] + busy[i + cols] +
        busy[i - cols - 1] + busy[i - cols + 1] + busy[i + cols - 1] + busy[i + cols + 1];
      if (around >= 5) filled[i] = 1;
    }
  }

  let best = null;
  for (const block of findBlocks(filled, cols, rows)) {
    const boxW = block.maxC - block.minC + 1;
    const boxH = block.maxR - block.minR + 1;
    // A photo fills most of its own box; a scatter of text cells does not.
    const density = block.area / (boxW * boxH);
    if (density < 0.6 || boxW < cols * 0.25 || boxH < 6) continue;
    if (block.minR === 0) {
      let total = 0;
      for (const i of block.cells) total += texture[i];
      if (total / block.area < MIN_TOP_TEXTURE) continue; // map behind the sheet
    }
    if (!best || block.area > best.area) best = block;
  }

  if (!best || best.area < cols * rows * 0.02) return null;
  const { minC, maxC } = widestPart(best, busy, cols);
  let top = best.minR / rows;
  const bottom = (best.maxR + 1) / rows;
  // Drop the phone's status bar (clock, battery) drawn over a top photo.
  if (best.minR === 0 && bottom - STATUS_BAR >= (bottom - top) * 0.6) top = STATUS_BAR;
  return {
    x: minC / cols,
    y: top,
    w: (maxC - minC + 1) / cols,
    h: bottom - top,
  };
}

// ---------- text ----------
// Tesseract joins everything on one row into a line, so the address picks up
// the street names printed on the small map beside it. Lines are split into
// pieces wherever the gap between words is wider than one character.
const PUNCT_ONLY_RE = /^[^0-9A-Za-z㐀-鿿]+$/;

export function segmentsFromResult(data) {
  const segments = [];
  const blocks = Array.isArray(data?.blocks) ? data.blocks : [];
  for (const block of blocks) {
    for (const paragraph of block?.paragraphs ?? []) {
      for (const line of paragraph?.lines ?? []) {
        // Stray low-confidence punctuation ("。", ".") in a gap would glue the
        // pieces back together.
        const words = (line?.words ?? []).filter((word) => {
          const text = String(word?.text ?? "").trim();
          if (!word?.bbox || !text) return false;
          return !(PUNCT_ONLY_RE.test(text) && (Number(word.confidence) || 0) < 60);
        });
        if (!words.length) {
          const text = normalizeOcrLine(line?.text);
          if (text && line?.bbox) segments.push({ text, bbox: line.bbox, confidence: Number(line.confidence) || 0 });
          continue;
        }
        words.sort((a, b) => a.bbox.x0 - b.bbox.x0);
        const heights = words.map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
        const charHeight = Math.max(1, heights[Math.floor(heights.length / 2)]);
        let group = [];
        const flush = () => {
          if (!group.length) return;
          const text = normalizeOcrLine(group.map((word) => word.text).join(" "));
          if (text) {
            segments.push({
              text,
              bbox: {
                x0: Math.min(...group.map((w) => w.bbox.x0)),
                y0: Math.min(...group.map((w) => w.bbox.y0)),
                x1: Math.max(...group.map((w) => w.bbox.x1)),
                y1: Math.max(...group.map((w) => w.bbox.y1)),
              },
              confidence: group.reduce((sum, w) => sum + (Number(w.confidence) || 0), 0) / group.length,
            });
          }
          group = [];
        };
        for (const word of words) {
          const last = group[group.length - 1];
          if (last && word.bbox.x0 - last.bbox.x1 > charHeight) flush();
          group.push(word);
        }
        flush();
      }
    }
  }
  return segments;
}

// Taiwan numbers: mobiles 09xx-xxx-xxx, landlines 0X(X)-XXX(X)-XXXX, with or
// without brackets, spaces and dashes. OCR often reads the dash as a space.
// (No lookbehind: older iPhone Safari cannot parse it.)
const PHONE_RES = [
  /(?:^|\D)(09\d{2})[\s-]?(\d{3})[\s-]?(\d{3})(?!\d)/,
  /(?:^|[^\d])\(?(0[2-8]\d?)\)?[\s-]?(\d{3,4})[\s-]?(\d{4})(?!\d)/,
];

export function findPhone(text) {
  const value = String(text ?? "")
    .normalize("NFKC")
    .replace(/[OoＯ](?=\d)/g, "0");
  for (const re of PHONE_RES) {
    const match = value.match(re);
    if (match) return `${match[1]} ${match[2]} ${match[3]}`.trim();
  }
  return "";
}

const ADDRESS_START_RE =
  /(\d{3,6}\s*)?(臺北市|台北市|新北市|桃園市|臺中市|台中市|臺南市|台南市|高雄市|基隆市|新竹市|嘉義市|新竹縣|苗栗縣|彰化縣|南投縣|雲林縣|嘉義縣|屏東縣|宜蘭縣|花蓮縣|臺東縣|台東縣|澎湖縣|金門縣|連江縣)/;

// Drops the map-pin icon OCR reads as "Q", "9" or "©" and the spaces it adds.
export function cleanAddress(line) {
  const value = String(line ?? "").normalize("NFKC");
  const match = value.match(ADDRESS_START_RE);
  const from = match ? value.slice(match.index) : value;
  return splitAddressAndName(from.replace(/\s+/g, "")).address;
}

const HOUSE_NUMBER_RE = /\d+號/;
const ROAD_END_RE = /^(.*(?:路|街|大道|段|巷|弄)\d*)/;
// The wrapped second line of an address: "470號", "12巷3號2樓", "二段18號之1".
const ADDRESS_TAIL_RE =
  /^((?:[一二三四五六七八九十\d]+段)?(?:\d+巷)?(?:\d+弄)?\d*號(?:之\d+)?(?:(?:\d+|[一二三四五六七八九十]+|B\d|地下\d*)[樓F](?:之\d+)?)?)/;

function overlapsX(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0;
}

// How much text comes before the city name; a real address row starts with it
// (after the pin icon and the postcode), a description sentence does not.
function addressLead(text) {
  const value = String(text).normalize("NFKC").replace(/\s+/g, "");
  const match = value.match(ADDRESS_START_RE);
  if (!match) return Infinity;
  return (value.slice(0, match.index).match(/[㐀-鿿]/g) || []).length;
}

export function findAddress(segments) {
  const candidates = segments
    .filter((segment) => looksLikeAddress(segment.text))
    .map((segment) => ({ segment, lead: addressLead(segment.text) }))
    .sort((a, b) => a.lead - b.lead);
  const pick = candidates[0]?.segment;
  if (!pick) return "";

  let address = cleanAddress(pick.text);
  if (!HOUSE_NUMBER_RE.test(address)) {
    // The house number wrapped to the next line. Whatever follows the last
    // road word on this line is map text, not address.
    const road = address.match(ROAD_END_RE);
    if (road && road[1].length >= 6) address = road[1];
    const height = pick.bbox.y1 - pick.bbox.y0;
    const below = segments
      .filter(
        (segment) =>
          segment !== pick &&
          segment.bbox.y0 >= pick.bbox.y0 + height * 0.5 &&
          segment.bbox.y0 <= pick.bbox.y1 + height * 1.2 &&
          overlapsX(segment.bbox, pick.bbox),
      )
      .sort((a, b) => a.bbox.y0 - b.bbox.y0);
    for (const segment of below) {
      const text = segment.text.normalize("NFKC").replace(/\s+/g, "").replace(/^[^0-9㐀-鿿]+/, "");
      const tail = text.match(ADDRESS_TAIL_RE);
      if (tail && (/\d/.test(tail[1]) || /\d$/.test(address))) {
        address += tail[1];
        break;
      }
    }
  }
  return address;
}

// The phone row holds the number and nothing else; a number inside a sentence
// (or painted on a sign in a photo) only counts when there is no such row.
export function pickPhone(segments) {
  let best = null;
  for (const segment of segments) {
    const phone = findPhone(segment.text);
    if (!phone) continue;
    const digits = phone.replace(/\D/g, "");
    const rest = segment.text.normalize("NFKC").replace(/\D/g, "").replace(digits, "");
    const extra = (segment.text.match(/[㐀-鿿]/g) || []).length + rest.length;
    if (!best || extra < best.extra) best = { phone, extra };
  }
  return best?.phone ?? "";
}

function insideRect(bbox, rect) {
  if (!rect) return false;
  const cx = (bbox.x0 + bbox.x1) / 2;
  const cy = (bbox.y0 + bbox.y1) / 2;
  return cx >= rect.x0 && cx <= rect.x1 && cy >= rect.y0 && cy <= rect.y1;
}

export function readFields(segments, photoBox = null) {
  const usable = segments.filter((segment) => segment.confidence >= 40 && !insideRect(segment.bbox, photoBox));
  return { phone: pickPhone(usable), address: findAddress(usable) };
}

export function createScreenshotJob({ onProgress } = {}) {
  const ocr = createOcrJob({ onProgress });
  let cancelled = false;

  return {
    async run(file) {
      const source = await loadImageFile(file);
      let canvas = null;
      let crop = null;
      let prepared = null;
      try {
        canvas = canvasFromImage(source.image);

        let photo = null;
        const rect = detectPhotoRect(canvas);
        if (rect) {
          crop = cropCanvas(canvas, rect);
          photo = await coverBlobFromCanvas(crop);
        }
        if (cancelled) throw new Error("cancelled");

        prepared = preprocessCanvas(canvas);
        const data = await ocr.run(prepared);
        // Text painted inside the photo (signboards, menus) is never used.
        // The photo starts at the very top when the status bar was trimmed.
        const photoBox = rect
          ? {
              x0: rect.x * prepared.width,
              x1: (rect.x + rect.w) * prepared.width,
              y0: rect.y <= STATUS_BAR ? 0 : rect.y * prepared.height,
              y1: (rect.y + rect.h) * prepared.height,
            }
          : null;
        const { phone, address } = readFields(segmentsFromResult(data), photoBox);
        return { photo, phone, address };
      } finally {
        releaseCanvas(prepared);
        releaseCanvas(crop);
        releaseCanvas(canvas);
        URL.revokeObjectURL(source.url);
      }
    },

    async cancel() {
      cancelled = true;
      await ocr.cancel();
    },
  };
}
