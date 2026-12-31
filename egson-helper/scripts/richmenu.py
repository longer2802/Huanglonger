"""產生 LINE 圖文選單圖片 public/richmenu.png（2500x1686，6 格）"""
from PIL import Image, ImageDraw, ImageFont
W, H = 2500, 1686
FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
img = Image.new("RGB", (W, H), "#F5F3EF")
d = ImageDraw.Draw(img)
big = ImageFont.truetype(FONT, 118)
small = ImageFont.truetype(FONT, 54)
cells = [
    ("打卡", "上班・下班", "#0F766E", "clock"),
    ("請假", "提前 7 天申請", "#EA580C", "cal"),
    ("我的紀錄", "出勤・假單", "#2563EB", "list"),
    ("制度規範", "員工手冊・SOP", "#7C3AED", "book"),
    ("獎勵活動", "獎金・活動公告", "#DB2777", "gift"),
    ("更多功能", "店長後台・進銷存", "#475569", "grid"),
]
xs, ws = [0, 833, 1667], [833, 834, 833]
G = 18
for i, (title, sub, color, icon) in enumerate(cells):
    x0, y0 = xs[i % 3] + G, (0 if i < 3 else 843) + G
    x1, y1 = xs[i % 3] + ws[i % 3] - G, (843 if i < 3 else 1686) - G
    d.rounded_rectangle([x0, y0, x1, y1], radius=56, fill="#FFFFFF", outline="#E5E1DA", width=4)
    cx, cy = (x0 + x1) // 2, y0 + 270
    r = 150
    tint = Image.new("RGB", (1, 1), color).getpixel((0, 0))
    soft = tuple(int(c * 0.14 + 255 * 0.86) for c in tint)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=soft)
    s = 14
    if icon == "clock":
        d.ellipse([cx - 85, cy - 85, cx + 85, cy + 85], outline=color, width=s)
        d.line([cx, cy, cx, cy - 55], fill=color, width=s); d.line([cx, cy, cx + 42, cy + 25], fill=color, width=s)
    elif icon == "cal":
        d.rounded_rectangle([cx - 85, cy - 70, cx + 85, cy + 80], radius=18, outline=color, width=s)
        d.line([cx - 85, cy - 22, cx + 85, cy - 22], fill=color, width=s)
        for dx in (-45, 45): d.line([cx + dx, cy - 95, cx + dx, cy - 50], fill=color, width=s)
        d.rounded_rectangle([cx - 45, cy + 10, cx - 5, cy + 50], radius=6, fill=color)
    elif icon == "list":
        d.rounded_rectangle([cx - 75, cy - 90, cx + 75, cy + 90], radius=18, outline=color, width=s)
        for k, yy in enumerate((-35, 10, 55)):
            d.line([cx - 40, cy + yy, cx + 40 - (k == 2) * 30, cy + yy], fill=color, width=s)
    elif icon == "book":
        d.polygon([(cx - 95, cy - 70), (cx - 5, cy - 50), (cx - 5, cy + 85), (cx - 95, cy + 65)], outline=color, width=s)
        d.polygon([(cx + 95, cy - 70), (cx + 5, cy - 50), (cx + 5, cy + 85), (cx + 95, cy + 65)], outline=color, width=s)
    elif icon == "gift":
        d.rounded_rectangle([cx - 85, cy - 30, cx + 85, cy + 85], radius=12, outline=color, width=s)
        d.rectangle([cx - 95, cy - 65, cx + 95, cy - 25], fill=color)
        d.line([cx, cy - 65, cx, cy + 85], fill=color, width=s)
        d.ellipse([cx - 60, cy - 115, cx - 5, cy - 65], outline=color, width=12); d.ellipse([cx + 5, cy - 115, cx + 60, cy - 65], outline=color, width=12)
    else:
        for gx in (-48, 48):
            for gy in (-48, 48):
                d.rounded_rectangle([cx + gx - 36, cy + gy - 36, cx + gx + 36, cy + gy + 36], radius=14, fill=color)
    tw = d.textlength(title, font=big)
    d.text((cx - tw / 2, y0 + 470), title, font=big, fill="#1F2937")
    sw = d.textlength(sub, font=small)
    d.text((cx - sw / 2, y0 + 625), sub, font=small, fill="#6B7280")
img.save("public/richmenu.png", optimize=True)
print(img.size)
