# 루미나 SD 일러스트 -> 전투용 픽셀 스프라이트 실험 (게임 코드와 무관한 scratch 실험)
# 사용: python make_pixel.py  (web-tower-defense 루트 기준 경로를 자동 계산)
import sys
from pathlib import Path
from PIL import Image, ImageEnhance

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VARIANT = sys.argv[1] if len(sys.argv) > 1 else "auto"   # auto: 원본 일러스트 그대로 / simple: compose_simplified.py 결과
if VARIANT == "simple":
    SRC = {"idle": HERE / "out/composed_idle.png", "attack": HERE / "out/composed_attack.png"}
else:
    SRC = {"idle": ROOT / "assets/sd_lumina_idle.png", "attack": ROOT / "assets/sd_lumina_attack.png"}
OUT = HERE / "out"
OUT.mkdir(exist_ok=True)

ALPHA_CUT = 110          # 이보다 옅은 반투명(번개, 반짝이, 얇은 베일 끝)은 버린다
OUTLINE = (42, 22, 64, 255)   # 순검정 대신 짙은 보라 외곽선
SIZES = {32: 16, 48: 24}      # 스프라이트 크기: 팔레트 색 수


def load_union():
    ims = {k: Image.open(p).convert("RGBA") for k, p in SRC.items()}
    # 대기 실루엣 기준으로 자른다(공격 이펙트가 넓게 퍼져 몸이 작아지는 것을 막음). 공격도 같은 상자로 잘라 위치를 맞춘다.
    box = ims["idle"].getchannel("A").point(lambda a: 255 if a >= ALPHA_CUT else 0).getbbox()
    l, t, r, b = box
    side = max(r - l, b - t)
    cx, cy = (l + r) // 2, (t + b) // 2
    sq = (cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side)
    return {k: im.crop(sq) for k, im in ims.items()}


def downscale(im, inner):
    # 알파를 곱한 상태로 면적 평균 축소 -> 흰 테두리 번짐 방지
    small = im.convert("RGBa").resize((inner, inner), Image.BOX).convert("RGBA")
    rgb = ImageEnhance.Contrast(ImageEnhance.Color(small.convert("RGB")).enhance(1.2)).enhance(1.1)
    a = small.getchannel("A").point(lambda v: 255 if v >= ALPHA_CUT else 0)
    out = rgb.convert("RGBA")
    out.putalpha(a)
    return out


def shared_palette(frames, colors):
    # 모든 프레임의 불투명 픽셀을 한 장에 모아 팔레트를 만들고 같은 팔레트를 적용한다
    w = sum(f.width for f in frames)
    strip = Image.new("RGB", (w, frames[0].height), (0, 0, 0))
    x = 0
    for f in frames:
        strip.paste(f.convert("RGB"), (x, 0), f.getchannel("A"))
        x += f.width
    pal = strip.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    res = []
    for f in frames:
        q = f.convert("RGB").quantize(palette=pal, dither=Image.Dither.NONE).convert("RGBA")
        q.putalpha(f.getchannel("A"))
        res.append(q)
    return res


def add_outline(im, size):
    # 4방향 1px 바깥 외곽선. 캔버스 중앙 하단(발) 기준으로 배치
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - im.width) // 2
    oy = size - im.height - 1
    a = im.getchannel("A")
    ring = Image.new("L", (size, size), 0)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ring.paste(255, (ox + dx, oy + dy), a)
    canvas.paste(Image.new("RGBA", (size, size), OUTLINE), (0, 0), ring)
    canvas.paste(im, (ox, oy), a)
    return canvas


def shift(im, dy):
    c = Image.new("RGBA", im.size, (0, 0, 0, 0))
    c.paste(im, (0, dy), im)
    return c


def hit_flash(im):
    # 피격 프레임: 실루엣을 흰색으로 (픽셀 게임에서 흔한 연출, 손으로 그릴 필요 없음)
    white = Image.new("RGBA", im.size, (255, 255, 255, 255))
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(white, (0, 0), im.getchannel("A"))
    return out


src = load_union()
for size, colors in SIZES.items():
    inner = size - 2  # 외곽선 여백
    idle, attack = shared_palette([downscale(src["idle"], inner), downscale(src["attack"], inner)], colors)
    idle_o, attack_o = add_outline(idle, size), add_outline(attack, size)
    frames = {
        "idle_0": idle_o,
        "idle_1": shift(idle_o, -1),   # 1px 들썩임 (실제 제작 시 숨쉬기 프레임으로 교체)
        "attack_0": attack_o,
        "hit_0": hit_flash(idle_o),
    }
    for name, f in frames.items():
        f.save(OUT / f"lumina_{VARIANT}_{size}_{name}.png")
    # 비교용: 픽셀화 없이 그대로 줄인 SD (현재 일러스트를 전투에 그대로 쓰면 이렇게 보임)
    plain = src["idle"].resize((size, size), Image.LANCZOS)
    plain.save(OUT / f"lumina_{VARIANT}_{size}_plain_sd.png")
    print(size, "px:", len(frames), "frames, palette", colors)
print("done ->", OUT)
