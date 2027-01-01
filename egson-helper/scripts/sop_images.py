# 產生每個工作站的重點圖卡（1080x1440，3:4）。在 egson-helper 資料夾執行：python3 scripts/sop_images.py <字型資料夾>
import json, sys
from PIL import Image, ImageDraw, ImageFont
F = sys.argv[1] if len(sys.argv) > 1 else "./fonts/"  # Noto Sans TC ttf 所在資料夾（chine500/700/900、latin500/700/900）
OUT = "public/sop/"
import re
src=open("api/_lib/sop-data.ts").read()
_a=src.index("SopStation[] } = ")+len("SopStation[] } = "); d=json.loads(src[_a:src.index("\n};",_a)+2])
GREEN=(43,74,54); GREEN2=(92,138,104); ORANGE=(198,106,72); CREAM=(251,248,241); INK=(40,48,42); MUTE=(110,110,104); PALE=(236,242,236); RED=(196,72,60); REDBG=(252,236,232)
from fontTools.ttLib import TTFont
cmaps={}
def fonts(w,size):
    paths=[F+f"chine{w}.ttf",F+f"latin{w}.ttf","/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]
    out=[]
    for p in paths:
        if p not in cmaps: cmaps[p]=TTFont(p,fontNumber=0).getBestCmap()
        out.append((ImageFont.truetype(p,size),cmaps[p]))
    return out
def pick(fs,c):
    for f,cm in fs:
        if ord(c) in cm: return f
    return fs[-1][0]
def tw(fs,s): return sum(pick(fs,c).getlength(c) for c in s)
def text(dr,xy,s,fs,fill):
    x,y=xy
    for c in s:
        f=pick(fs,c); dr.text((x,y),c,font=f,fill=fill); x+=f.getlength(c)
    return x
def wrap(fs,s,maxw):
    lines=[];cur=""
    for c in s:
        if tw(fs,cur+c)>maxw and cur: lines.append(cur); cur=c
        else: cur+=c
    if cur: lines.append(cur)
    return lines
CN="一二三四五六七八九"
W,H=1080,1440; M=64
for s in d["stations"]:
    im=Image.new("RGB",(W,H),CREAM); dr=ImageDraw.Draw(im)
    # header
    dr.rectangle((0,0,W,280),fill=GREEN)
    dr.rounded_rectangle((M,58,M+230,112),radius=27,fill=ORANGE)
    f=fonts(700,34); lab=f"第{CN[s['no']-1]}工作站"; text(dr,(M+115-tw(f,lab)/2,63),lab,f,(255,255,255))
    text(dr,(M,128),s["name"],fonts(900,104),(255,255,255))
    # big number
    fn=fonts(900,190); n=str(s["no"]).zfill(2); text(dr,(W-M-tw(fn,n),22),n,fn,(255,255,255,))
    y=312
    # goal
    fb=fonts(500,36); gl=wrap(fb,s["goal"],W-2*M-60)
    gh=70+len(gl)*52
    dr.rounded_rectangle((M,y,W-M,y+gh),radius=24,fill=PALE)
    text(dr,(M+30,y+22),"工作站目標",fonts(700,30),GREEN2)
    for i,l in enumerate(gl): text(dr,(M+30,y+62+i*52),l,fb,INK)
    y+=gh+18
    # 培訓項目數、建議實習
    fc=fonts(700,28); x=M
    for t,bg,fg in ((f"培訓項目 {len(s['items'])} 項"+("（待補）" if s.get("incomplete") else ""),(230,236,230),GREEN),("建議實習 "+(s["days"] or "待補"),(250,228,218),ORANGE)):
        w=tw(fc,t)+40; dr.rounded_rectangle((x,y,x+w,y+48),radius=24,fill=bg); text(dr,(x+20,y+7),t,fc,fg); x+=w+14
    y+=48+30
    fh=fonts(700,40); fi=fonts(500,34)
    rows=(len(s["checks"])+1)//2+(len(s["errors"])+1)//2
    P,B,O,G=(76,62,0,30) if rows<7 else (64,54,-4,16)   # 項目多時行距縮小
    if s["checks"]:
        text(dr,(M,y),"考核重點",fh,GREEN); y+=62
        colw=(W-2*M-24)//2
        for i,c in enumerate(s["checks"]):
            cx=M+(i%2)*(colw+24); cy=y+(i//2)*P
            dr.rounded_rectangle((cx,cy,cx+colw,cy+B),radius=16,fill=(255,255,255),outline=(220,228,220),width=2)
            dr.ellipse((cx+18,cy+17+O,cx+46,cy+45+O),fill=GREEN2)
            dr.line((cx+25,cy+31+O,cx+30,cy+37+O,cx+39,cy+25+O),fill=(255,255,255),width=4)
            ff=fi if tw(fi,c)<colw-80 else fonts(500,28)
            text(dr,(cx+60,(cy+11 if ff is fi else cy+15)+O),c,ff,INK)
        y+=((len(s["checks"])+1)//2)*P+G
        text(dr,(M,y),"常見錯誤",fh,RED); y+=62
        errs=s["errors"]; colw=(W-2*M-24)//2
        for i,c in enumerate(errs):
            cx=M+(i%2)*(colw+24); cy=y+(i//2)*P
            dr.rounded_rectangle((cx,cy,cx+colw,cy+B),radius=16,fill=REDBG)
            dr.line((cx+22,cy+21+O,cx+40,cy+39+O),fill=RED,width=5); dr.line((cx+40,cy+21+O,cx+22,cy+39+O),fill=RED,width=5)
            ff=fi
            for sz in (34,30,27,24):
                ff=fonts(500,sz)
                if tw(ff,c)<colw-72: break
            text(dr,(cx+58,cy+31+O-ff[0][0].size*0.62),c,ff,INK)
        y+=((len(errs)+1)//2)*P
    else:
        text(dr,(M,y),"培訓項目（節錄）",fh,GREEN); y+=66
        for i,c in enumerate(s["items"][:10]):
            text(dr,(M,y+i*54),f"{str(i+1).zfill(2)}  {c}",fi,INK)
        y+=10*54+20
        dr.rounded_rectangle((M,y,W-M,y+70),radius=16,fill=(255,244,214))
        text(dr,(M+24,y+16),"常見錯誤、考核重點、實習時間：內容待補",fonts(500,32),(140,90,20))
    # footer
    FH=150
    dr.rectangle((0,H-FH,W,H),fill=GREEN)
    fcta=fonts(900,60); cta="進入學習進度"
    cw=tw(fcta,cta); ax=W/2-(cw+70)/2
    text(dr,(ax,H-FH+36),cta,fcta,(255,255,255))
    # 箭頭圓圈
    cx0=ax+cw+20; cy0=H-FH/2
    dr.ellipse((cx0,cy0-25,cx0+50,cy0+25),fill=ORANGE)
    dr.line((cx0+19,cy0-11,cx0+31,cy0,cx0+19,cy0+11),fill=(255,255,255),width=6)
    if y>H-FH-16: print("OVERFLOW",s["no"],y)
    im.save(OUT+f"s{s['no']}.jpg",quality=88,optimize=True)
print("done")
