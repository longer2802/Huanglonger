"""
產生艾格森小幫手 LINE 圖文選單 public/richmenu.png（2500x1686）
品牌元素：艾格森熊吉祥物、橘色夕陽、深綠山林與松樹（參考艾格森蛋餅官方帳號選單）。

用法：python3 scripts/richmenu.py <吉祥物圖> <Logo 圖> <字型資料夾>
字型：Noto Serif TC / Noto Sans TC（SIL Open Font License），可由 npm 套件
@expo-google-fonts/noto-serif-tc、@expo-google-fonts/noto-sans-tc 取得。
版面要和 api/_lib/richmenu.ts 的點擊區域一致：上方橫幅 0–560，下方兩排各 563 高、三欄。
"""
import sys, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

MASCOT, LOGO, FONTDIR = sys.argv[1], sys.argv[2], sys.argv[3]
K = 2  # 以 2 倍解析度繪製再縮小，線條比較平滑
W, H = 2500 * K, 1686 * K
BANNER = 560 * K

GREEN = (39, 85, 48)
GREEN2 = (58, 112, 60)
GREEN3 = (84, 140, 74)
ORANGE = (220, 114, 64)
ORANGE_L = (240, 160, 90)
CREAM = (252, 245, 230)
CREAM2 = (246, 233, 207)
INK = (40, 30, 24)

serif = lambda s: ImageFont.truetype(f"{FONTDIR}/NotoSerifTC_900Black.ttf", s * K)
sans = lambda s: ImageFont.truetype(f"{FONTDIR}/NotoSansTC_700Bold.ttf", s * K)

img = Image.new("RGB", (W, H), GREEN)
d = ImageDraw.Draw(img)

# ---------- 上方橫幅：天空漸層、夕陽、山、松樹 ----------
for y in range(BANNER):
    t = y / BANNER
    c = tuple(int(CREAM[i] * (1 - t) + (247, 214, 168)[i] * t) for i in range(3))
    d.line([(0, y), (W, y)], fill=c)
sun_c, sun_r = (1640 * K, 470 * K), 330 * K
d.ellipse([sun_c[0] - sun_r, sun_c[1] - sun_r, sun_c[0] + sun_r, sun_c[1] + sun_r], fill=ORANGE)
# 陽光線條
for a in range(200, 341, 14):
    r1, r2 = sun_r + 30 * K, sun_r + 70 * K
    rad = math.radians(a)
    d.line([(sun_c[0] + r1 * math.cos(rad), sun_c[1] + r1 * math.sin(rad)), (sun_c[0] + r2 * math.cos(rad), sun_c[1] + r2 * math.sin(rad))], fill=ORANGE_L, width=10 * K)

def mountain(points, color):
    d.polygon([(x * K, y * K) for x, y in points], fill=color)

mountain([(0, 400), (260, 250), (430, 330), (700, 190), (980, 380), (1250, 300), (1500, 420), (1800, 280), (2100, 360), (2500, 230), (2500, 560), (0, 560)], GREEN3)
mountain([(0, 470), (350, 360), (650, 440), (950, 340), (1300, 470), (1650, 380), (2000, 470), (2300, 400), (2500, 450), (2500, 560), (0, 560)], GREEN2)

def pine(cx, base, h, color):
    w = h * 0.42
    for i, (top, wid) in enumerate([(0.0, 0.55), (0.25, 0.8), (0.5, 1.0)]):
        ty = base - h + top * h
        by = ty + h * 0.48
        d.polygon([(cx, ty), (cx - w * wid, by), (cx + w * wid, by)], fill=color)
    d.rectangle([cx - h * 0.05, base - h * 0.05, cx + h * 0.05, base + h * 0.04], fill=color)

random.seed(7)
for x, h in [(90, 210), (210, 150), (1180, 170), (1290, 240), (1420, 160), (2050, 200), (2170, 270), (2300, 180), (2430, 230)]:
    pine(x * K, 545 * K, h * K, GREEN)
d.rectangle([0, 530 * K, W, BANNER], fill=GREEN)
# 草地波浪分隔
d.pieslice([-200 * K, 500 * K, 1400 * K, 640 * K], 180, 360, fill=GREEN)
d.pieslice([1100 * K, 490 * K, 2700 * K, 650 * K], 180, 360, fill=GREEN)

# Logo 標誌（取上半部的夕陽圖，去掉白底）
logo = Image.open(LOGO).convert("RGBA")
mark = logo.crop((40, 10, 566, 390))
px = mark.load()
for yy in range(mark.height):
    for xx in range(mark.width):
        r, g, b, _ = px[xx, yy]
        if r > 235 and g > 235 and b > 235:
            px[xx, yy] = (255, 255, 255, 0)
mark = mark.resize((int(mark.width * 0.62 * K), int(mark.height * 0.62 * K)), Image.LANCZOS)
img.paste(mark, (90 * K, 70 * K), mark)

# 標題文字
tx = 90 * K + mark.width + 40 * K
d.text((tx, 64 * K), "EGG GROVE", font=serif(54), fill=ORANGE)
d.text((tx - 6 * K, 118 * K), "艾格森小幫手", font=serif(132), fill=GREEN)
d.text((tx, 300 * K), "員工專區｜打卡・請假・制度・獎勵", font=sans(46), fill=INK)
# 標語膠囊
cap = "小森林的早安，森間的蛋香日常"
cf = sans(36)
cw = d.textlength(cap, font=cf)
d.rounded_rectangle([tx, 385 * K, tx + cw + 70 * K, 450 * K], radius=33 * K, fill=GREEN)
d.text((tx + 35 * K, 393 * K), cap, font=cf, fill=CREAM)

# 艾格森熊徽章
bear = Image.open(MASCOT).convert("RGB").crop((52, 150, 972, 1070))
size = 470 * K
bear = bear.resize((size, size), Image.LANCZOS)
mask = Image.new("L", (size, size), 0)
ImageDraw.Draw(mask).ellipse([0, 0, size, size], fill=255)
bx, by = 1980 * K, 40 * K
shadow = Image.new("L", (size + 60 * K, size + 60 * K), 0)
ImageDraw.Draw(shadow).ellipse([30 * K, 40 * K, size + 30 * K, size + 40 * K], fill=110)
shadow = shadow.filter(ImageFilter.GaussianBlur(18 * K))
img.paste((20, 40, 22), (bx - 30 * K, by - 30 * K), shadow)
d.ellipse([bx - 14 * K, by - 14 * K, bx + size + 14 * K, by + size + 14 * K], fill=CREAM)
img.paste(bear, (bx, by), mask)
# 對話泡泡
bub = "今天也一起加油！"
bf = serif(40)
bw = d.textlength(bub, font=bf)
bx2, by2 = bx - bw - 40 * K, 60 * K
d.rounded_rectangle([bx2 - 30 * K, by2, bx2 + bw + 30 * K, by2 + 80 * K], radius=40 * K, fill=(255, 255, 255), outline=GREEN, width=5 * K)
d.polygon([(bx2 + bw + 10 * K, by2 + 60 * K), (bx2 + bw + 60 * K, by2 + 95 * K), (bx2 + bw - 20 * K, by2 + 78 * K)], fill=(255, 255, 255))
d.text((bx2, by2 + 10 * K), bub, font=bf, fill=GREEN)

# ---------- 下方 6 格按鈕 ----------
# 背景遠山紋理（先蓋掉超出橫幅的夕陽）
d.rectangle([0, BANNER, W, H], fill=GREEN)
for i, (x0, y0, x1, col) in enumerate([(-300, 900, 1300, (46, 96, 55)), (900, 1000, 2900, (46, 96, 55)), (300, 1400, 2200, (44, 92, 52))]):
    d.ellipse([x0 * K, y0 * K, x1 * K, (y0 + 900) * K], fill=col)

ROW = 563
xs, ws = [0, 833, 1667], [833, 834, 833]
G = 22
SW = 18 * K  # 圖示線寬

def line(pts, color=GREEN, w=SW):
    d.line(pts, fill=color, width=w, joint="curve")
    for p in (pts[0], pts[-1]):
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=color)

def icon(kind, cx, cy):
    s = K
    if kind == "clock":
        d.ellipse([cx - 92 * s, cy - 92 * s, cx + 92 * s, cy + 92 * s], outline=GREEN, width=SW)
        line([(cx, cy), (cx, cy - 55 * s)]); line([(cx, cy), (cx + 40 * s, cy + 28 * s)])
        d.ellipse([cx + 40 * s, cy + 36 * s, cx + 120 * s, cy + 116 * s], fill=ORANGE, outline=CREAM, width=8 * s)
        line([(cx + 58 * s, cy + 76 * s), (cx + 75 * s, cy + 93 * s), (cx + 103 * s, cy + 60 * s)], CREAM, 11 * s)
    elif kind == "cal":
        d.rounded_rectangle([cx - 95 * s, cy - 75 * s, cx + 95 * s, cy + 90 * s], radius=22 * s, outline=GREEN, width=SW)
        d.rectangle([cx - 86 * s, cy - 66 * s, cx + 86 * s, cy - 18 * s], fill=GREEN)
        for dx in (-50, 50):
            line([(cx + dx * s, cy - 105 * s), (cx + dx * s, cy - 55 * s)])
        for i in range(3):
            for j in range(2):
                fx, fy = cx + (-50 + i * 50) * s, cy + (20 + j * 40) * s
                col = ORANGE if (i, j) == (2, 1) else GREEN
                d.ellipse([fx - 11 * s, fy - 11 * s, fx + 11 * s, fy + 11 * s], fill=col)
    elif kind == "list":
        d.rounded_rectangle([cx - 80 * s, cy - 92 * s, cx + 80 * s, cy + 100 * s], radius=20 * s, outline=GREEN, width=SW)
        d.rounded_rectangle([cx - 38 * s, cy - 112 * s, cx + 38 * s, cy - 76 * s], radius=12 * s, fill=GREEN)
        for k, yy in enumerate((-35, 15, 62)):
            line([(cx - 48 * s, cy + yy * s), (cx - 32 * s, cy + (yy + 14) * s), (cx - 8 * s, cy + (yy - 12) * s)], ORANGE, 12 * s)
            line([(cx + 12 * s, cy + yy * s), (cx + 52 * s, cy + yy * s)], GREEN, 14 * s)
    elif kind == "book":
        d.polygon([(cx - 105 * s, cy - 70 * s), (cx - 8 * s, cy - 48 * s), (cx - 8 * s, cy + 92 * s), (cx - 105 * s, cy + 70 * s)], outline=GREEN, width=SW)
        d.polygon([(cx + 105 * s, cy - 70 * s), (cx + 8 * s, cy - 48 * s), (cx + 8 * s, cy + 92 * s), (cx + 105 * s, cy + 70 * s)], outline=GREEN, width=SW)
        for yy in (-15, 20):
            line([(cx - 80 * s, cy + (yy - 12) * s), (cx - 35 * s, cy + yy * s)], GREEN, 10 * s)
        # 書籤緞帶
        d.polygon([(cx + 40 * s, cy - 62 * s), (cx + 76 * s, cy - 54 * s), (cx + 76 * s, cy + 10 * s), (cx + 58 * s, cy - 6 * s), (cx + 40 * s, cy + 2 * s)], fill=ORANGE)
    elif kind == "gift":
        d.rounded_rectangle([cx - 88 * s, cy - 25 * s, cx + 88 * s, cy + 95 * s], radius=14 * s, outline=GREEN, width=SW)
        d.rounded_rectangle([cx - 100 * s, cy - 68 * s, cx + 100 * s, cy - 22 * s], radius=10 * s, fill=GREEN)
        d.rectangle([cx - 14 * s, cy - 68 * s, cx + 14 * s, cy + 95 * s], fill=ORANGE)
        d.ellipse([cx - 78 * s, cy - 125 * s, cx - 8 * s, cy - 68 * s], outline=ORANGE, width=14 * s)
        d.ellipse([cx + 8 * s, cy - 125 * s, cx + 78 * s, cy - 68 * s], outline=ORANGE, width=14 * s)
    else:  # 更多：熊掌印
        d.ellipse([cx - 62 * s, cy - 10 * s, cx + 62 * s, cy + 92 * s], fill=GREEN)
        for ox, oy, r in [(-82, -38, 30), (-34, -88, 32), (34, -88, 32), (82, -38, 30)]:
            d.ellipse([cx + (ox - r) * s, cy + (oy - r) * s, cx + (ox + r) * s, cy + (oy + r) * s], fill=ORANGE if ox > 50 else GREEN)

cells = [
    ("打卡", "上班・下班", "clock"),
    ("請假", "提前 7 天申請", "cal"),
    ("我的紀錄", "出勤・假單", "list"),
    ("制度規範", "員工手冊・SOP", "book"),
    ("獎勵活動", "獎金・活動公告", "gift"),
    ("更多功能", "店長後台・進銷存", "paw"),
]
for i, (title, sub, ic) in enumerate(cells):
    x0 = (xs[i % 3] + G) * K
    y0 = (560 + (0 if i < 3 else ROW) + G) * K
    x1 = (xs[i % 3] + ws[i % 3] - G) * K
    y1 = (560 + (ROW if i < 3 else 2 * ROW) - G) * K
    # 卡片陰影與本體
    d.rounded_rectangle([x0 + 8 * K, y0 + 14 * K, x1 + 8 * K, y1 + 14 * K], radius=48 * K, fill=(24, 56, 30))
    d.rounded_rectangle([x0, y0, x1, y1], radius=48 * K, fill=CREAM, outline=(225, 205, 170), width=4 * K)
    # 底部小草丘裝飾
    d.pieslice([x0 + 20 * K, y1 - 46 * K, x0 + 240 * K, y1 + 46 * K], 180, 360, fill=CREAM2)
    d.pieslice([x1 - 260 * K, y1 - 38 * K, x1 - 30 * K, y1 + 38 * K], 180, 360, fill=CREAM2)
    cx = (x0 + x1) // 2
    # 圖示底圓
    icy = y0 + 175 * K
    d.ellipse([cx - 135 * K, icy - 135 * K, cx + 135 * K, icy + 135 * K], fill=CREAM2)
    icon(ic, cx, icy + 5 * K)
    tf = serif(104)
    tw = d.textlength(title, font=tf)
    d.text((cx - tw / 2, y0 + 315 * K), title, font=tf, fill=GREEN)
    sf = sans(44)
    sw = d.textlength(sub, font=sf)
    d.text((cx - sw / 2, y0 + 448 * K), sub, font=sf, fill=ORANGE)

out = img.resize((2500, 1686), Image.LANCZOS)
out.save("public/richmenu.png", optimize=True)
print("saved", out.size)
