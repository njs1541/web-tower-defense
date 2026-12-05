# 보정판: 파츠를 '픽셀용 비율'로 다시 조립한다 (날개 축소, 몸 비중 확대, 지팡이 축소, 작은 소품 생략)
# 결과 out/composed_idle.png, out/composed_attack.png -> make_pixel.py의 같은 파이프라인으로 픽셀화
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
P = HERE.parents[1] / "assets/parts"
OUT = HERE / "out"


def part(name):
    return Image.open(P / f"lumina_{name}.png").convert("RGBA")


def clear(im, rects):
    m = Image.new("L", im.size, 255)
    d = ImageDraw.Draw(m)
    for r in rects:
        d.rectangle(r, fill=0)
    a = Image.composite(im.getchannel("A"), Image.new("L", im.size, 0), m)
    im = im.copy()
    im.putalpha(a)
    return im


def scaled(im, k):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


body = part("base_body")
dress = clear(part("dress"), [(0, 0, 12, 60)])
wh = part("wings_halo")
halo = wh.crop((100, 22, 285, 102))
wings = clear(wh, [(0, 0, 399, 14), (80, 22, 290, 102)])
staff = clear(part("staff"), [(0, 120, 130, 160), (150, 205, 275, 414), (230, 0, 275, 60)])


def build(attack=False):
    W, H = 420, 440
    c = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bx, by = (W - body.width) // 2, 50          # 몸 기준점
    w = scaled(wings, 0.70)                       # 날개 70%로 축소
    c.alpha_composite(w, (W // 2 - w.width // 2, by + 78))
    h = scaled(halo, 0.55)
    c.alpha_composite(h, (W // 2 - h.width // 2, by - 2))
    c.alpha_composite(body, (bx, by))
    d = scaled(dress, 0.80)                       # 드레스를 몸 폭에 맞춤
    c.alpha_composite(d, (W // 2 - d.width // 2 - 2, by + 118))
    s = scaled(staff, 0.62)
    if attack:
        s = s.rotate(-28, expand=True, resample=Image.BICUBIC)   # 지팡이를 앞으로 겨눔
        c.alpha_composite(s, (bx - 120, by + 70))
    else:
        c.alpha_composite(s, (bx - 58, by + 92))
    return c


OUT.mkdir(exist_ok=True)
build().save(OUT / "composed_idle.png")
build(attack=True).save(OUT / "composed_attack.png")
print("composed ->", OUT)
