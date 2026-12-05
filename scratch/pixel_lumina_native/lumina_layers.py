"""
루미나 48px 도트 원본 데이터 (레이어별 문자 격자)

변환이 아니라 48px에 맞춰 처음부터 찍은 도트다. 이 파일이 원본이고,
build_lumina.lua가 Aseprite 안에서 이 데이터로 레이어·프레임이 있는 .aseprite를 만든다.

  python lumina_layers.py          -> out/layers.json (Aseprite 입력), out/preview_x8.png (확인용)

문자 하나가 픽셀 하나다. '.'은 투명. row(y, 문자열)은 가로 가운데(x=24 기준)에 놓고, at(x, y, 문자열)은 지정 위치에 놓는다.
대칭 파츠(날개)는 왼쪽만 그리고 좌우 반전으로 오른쪽을 만든다.
SD 규칙: 성적 강조 없음, 노출 없는 긴 드레스(CLAUDE.md 연령 표현 경계).
"""
import json, math, os
from PIL import Image

W = H = 48
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')

PALETTE = {
    'O': (42, 22, 64),      # 외곽선(짙은 보라, 순검정 대신)
    'H': (246, 166, 196),   # 머리 밝음
    'h': (222, 120, 162),   # 머리 중간
    'd': (168, 74, 128),    # 머리 어두움
    'R': (156, 30, 66),     # 리본
    'S': (255, 226, 212),   # 피부
    's': (236, 184, 174),   # 피부 그늘
    'B': (250, 160, 176),   # 볼 홍조
    'E': (124, 74, 206),    # 눈
    'e': (82, 44, 150),     # 눈 어두움
    'W': (255, 255, 255),   # 흰색(눈 빛, 오브 중심)
    'm': (196, 92, 112),    # 입
    'D': (198, 190, 252),   # 드레스 밝음
    'M': (152, 138, 238),   # 드레스 중간
    'N': (108, 92, 204),    # 드레스 어두움
    'G': (246, 206, 96),    # 금장
    'g': (196, 142, 56),    # 금장 어두움
    'L': (232, 232, 255),   # 날개 밝음
    'l': (178, 172, 244),   # 날개 중간
    'k': (128, 118, 214),   # 날개 어두움
    'A': (255, 238, 170),   # 후광
    'a': (214, 176, 96),    # 후광 어두움
    'T': (214, 204, 238),   # 지팡이 자루
    't': (140, 118, 186),   # 지팡이 자루 어두움
    'P': (246, 236, 255),   # 오브 밝음
    'p': (186, 136, 255),   # 오브
}


class Layer:
    def __init__(self, name):
        self.name = name
        self.g = [['.'] * W for _ in range(H)]

    def at(self, x, y, s):
        for i, c in enumerate(s):
            if c != '.' and 0 <= x + i < W and 0 <= y < H:
                self.g[y][x + i] = c

    def row(self, y, s):
        self.at(24 - len(s) // 2, y, s)

    def block(self, x, y, rows):
        for j, s in enumerate(rows):
            self.at(x, y + j, s)

    def mirror_into(self, rows, x, y):
        """왼쪽 그림(rows, 왼쪽 위 x,y)을 그리고 좌우 반전해 오른쪽에도 그린다."""
        self.block(x, y, rows)
        w = max(len(r) for r in rows)
        for j, s in enumerate(rows):
            s = s.ljust(w, '.')
            self.at(W - x - w, y + j, s[::-1])

    def rows(self):
        return [''.join(r) for r in self.g]


# ---------------- 날개 (몸 뒤) ----------------
wings = Layer('wings')
wings.mirror_into([
    "OO...............",
    "OLO..............",
    "OLLO.............",
    "OLLLOO...........",
    "OLLLLLO..........",
    ".OLLLLLOO........",
    ".OLLLLLLLO.......",
    ".OLlLLLLLLO......",
    "..OLlLLLLLLOO....",
    "..OLllLLLLLLLO...",
    "..OLlllLLLLLLLO..",
    "...OLlllLLLLLLLO.",
    "...OLkllLLLLLLLLO",
    "...OLkklllLLLLLLO",
    "....OLkklllLLLLLO",
    "....OLkkkllllLLLO",
    "....OLOkkkllllLLO",
    ".....OLOkkklllLLO",
    ".....OLlOkkkllLO.",
    "......OLlOkkklLO.",
    "......OLLlOkklO..",
    ".......OLLOkkO...",
    ".......OLLOOO....",
    "........OLO......",
    ".........O.......",
], 4, 12)

# ---------------- 트윈테일 (몸 뒤, 얼굴 옆으로 내려옴) ----------------
tails = Layer('tails')
TAIL = [
    "..OO.",
    ".OhdO",
    ".ORRO",   # 리본
    "ORRRO",
    ".OhhO",
    "OHhhO",
    "OHhdO",
    "OHhdO",
    "OhhdO",
    ".OhdO",
    ".OhdO",
    "..OdO",
    "..OO.",
]
tails.block(10, 19, TAIL)
tails.block(W - 12 - 5, 19, [r[::-1] for r in TAIL])

# ---------------- 몸 (드레스, 손, 다리) ----------------
body = Layer('body')
for y, s in [
    (26, "OODDGGDDOO"),
    (27, "OODDDDGGDDDDOO"),
    (28, "ODDMDDDDDDDDMDDO"),
    (29, "ODDMODDDDDDDDOMDDO"),
    (30, "ODDMOMDDDDDDMOMDDO"),
    (31, "ODDMOgGGGGGGgOMDDO"),
    (32, "ODMMONDDGGDDNOMMDO"),
    (33, "OMMOMNDDDDDDNMOSSO"),
    (34, "OOOOMNDDDDDDNMOssO"),
    (35, ".OOMNDDDDDDDDDNMOO."[:18]),
    (36, "OMNDDDDDDDDDDDDNMO"),
    (37, "OMNNDDDDDDDDDDDDNNMO"),
    (38, "OMNDDDDMDDDDMDDDDNMO"),
    (39, "OMMNDDDDDDDDDDDDDDNMMO"),
    (40, "OMNDDDDDDGDDGDDDDDDNMO"),
    (41, "ONNMMDDDDDDDDDDDDMMNNO"),
    (42, "OOOONNMMMMMMMMMMNNOOOO"),
    # 다리와 신발은 걷기에서 따로 들리도록 foot_l, foot_r 레이어로 뺐다(몸보다 아래 레이어라 들리면 치맛단에 가려진다)
]:
    body.row(y, s)

foot_l = Layer('foot_l')
foot_l.block(18, 43, [".OSSO", ".OsSO", "OMMMO", "OOOOO"])
foot_r = Layer('foot_r')
foot_r.block(25, 43, ["OSSO.", "OSsO.", "OMMMO", "OOOOO"])

# ---------------- 머리 (얼굴 + 앞머리) ----------------
head = Layer('head')
head.block(14, 8, [
    "......OOOOOOOO......",
    "....OOHHHHHHHHOO....",
    "...OHHHHHHHHHHHHO...",
    "..OHHHHHHHHHHHHHhO..",
    "..OHHHHhHHHHhHHHhO..",
    ".OHHHHhHHHHHHhHHhhO.",
    ".OHHHhSHhHHhHShHhhO.",
    ".OHHhSSShSShSSShhdO.",
    ".OHhSSSSSSSSSSSShdO.",
    ".OHhSSSSSSSSSSSShdO.",
    ".OhdSSSSSSSSSSSShdO.",
    ".OhdSSSSSSSSSSSShdO.",
    ".OhdSSSSSSSSSSSShdO.",
    ".OdOSSSSSSSSSSSSOdO.",
    "..OOsSSSSSSSSSSsOO..",
    "....OssSSSSSSssO....",
    ".....OOsSSSSsOO.....",
    ".......OOSSOO.......",
])

# ---------------- 얼굴 (눈, 볼, 입) ----------------
# 머리와 따로 둬서 돌아볼 때 머리보다 1px 더 움직인다(시선이 도는 쪽으로 감)
face = Layer('face')
face.block(14, 17, [
    ".....OOO....OOO",
    ".....EWE....EWE",
    ".....eEe....eEe",
    "....B..........B",
    ".........mm",
])

# ---------------- 후광 (머리 위에 떠 있음) ----------------
halo = Layer('halo')
for y, s in [
    (3, "...OOOOOOOOOO..."),
    (4, ".OOAAAAAAAAAAOO."),
    (5, "OAaOO......OOaAO"),
    (6, ".OOAAAAAAAAAAOO."),
    (7, "...OOOOOOOOOO..."),
]:
    halo.row(y, s)

# ---------------- 지팡이 (화면 왼쪽 손에 쥠) ----------------
staff = Layer('staff')
staff.block(6, 10, [
    "...OOO...",
    "..OpPpO..",
    ".OpPPPpO.",
    ".OpPWPpO.",
    ".OpPPPpO.",
    "..OpppO..",
    "..OgGgO..",
    "...OTO...",
])
for y in range(18, 45):
    staff.at(9, y, "OTO" if y % 6 else "OtO")
staff.at(9, 45, "OOO")
# 지팡이를 쥔 팔(소매에서 손까지)
staff.block(8, 31, [
    "...OOMMO",
    "..OSSOOO",
    "..OSSO..",
    "...OO...",
])

# ---------------- 마법 섬광 (공격 발사 프레임에만 보임) ----------------
flash = Layer('flash')
flash.block(1, 4, [
    "........O........",
    ".......OWO.......",
    "..O....OPO....O..",
    "..OEO..OPO..OEO..",
    "...OpEOPWPOEpO...",
    "....OppPWPppO....",
    ".OOOOPPWWWPPOOOO.",
    "OWPPPWWWWWWWPPPWO",
    ".OOOOPPWWWPPOOOO.",
    "....OppPWPppO....",
    "...OpEOPWPOEpO...",
    "..OEO..OPO..OEO..",
    "..O....OPO....O..",
    ".......OWO.......",
    "........O........",
])

LAYERS = [wings, tails, foot_l, foot_r, body, head, face, halo, staff, flash]   # 아래에서 위 순서

# ---------------- 프레임 ----------------
# offsets: 레이어별 (dx, dy) 이동. show: 평소 숨긴 효과 레이어(flash) 중 그 프레임에 보일 것. 시간은 ms.
# 대기는 호흡(머리·머리카락이 1px 내려갔다 올라옴)과 날개·후광의 엇갈린 떠오름, 공격은 지팡이를 들어 올렸다 내밀며 섬광.
EFFECT_LAYERS = ['flash']
UP = (0, -1); DN = (0, 1)
FRAMES = [
    {'tag': 'idle', 'ms': 220, 'offsets': {}},
    {'tag': 'idle', 'ms': 220, 'offsets': {'wings': UP, 'halo': UP}},
    {'tag': 'idle', 'ms': 220, 'offsets': {'head': DN, 'tails': DN, 'wings': UP}},
    {'tag': 'idle', 'ms': 220, 'offsets': {'head': DN, 'tails': DN, 'halo': DN}},
    {'tag': 'attack', 'ms': 110, 'offsets': {'staff': (0, -1), 'wings': UP}},
    {'tag': 'attack', 'ms': 130, 'offsets': {'staff': (0, -2), 'wings': (0, -2), 'halo': UP}},
    {'tag': 'attack', 'ms': 140, 'offsets': {'staff': (1, -2), 'wings': UP, 'flash': (1, -2)}, 'show': ['flash']},
    {'tag': 'attack', 'ms': 160, 'offsets': {'staff': (1, 0)}},
    {'tag': 'hit', 'ms': 160, 'offsets': {**{n: (-1, 0) for n in ['wings', 'tails', 'foot_l', 'foot_r', 'body', 'staff']}, 'head': (-2, 0), 'halo': (-2, 1)}},
]

# 얼굴은 따로 적지 않은 프레임에서 머리를 그대로 따라간다
for f in FRAMES:
    if 'head' in f['offsets'] and 'face' not in f['offsets']:
        f['offsets']['face'] = f['offsets']['head']

# ---------------- 깊이 레이어 동작 (스프라이트 스태킹의 원리를 빌림) ----------------
# 레이어마다 깊이를 준다(음수는 몸 뒤, 양수는 앞). 몸이 돌거나 기울 때 각 레이어는 깊이에 비례해 가로로 밀린다.
# 앞 레이어는 도는 방향으로, 뒤 레이어는 반대로 움직여 평면 그림이 살짝 회전하는 것처럼 보인다.
DEPTH = {'wings': -2, 'tails': -1, 'foot_l': 0, 'foot_r': 0, 'body': 0, 'head': 1, 'face': 1.5, 'staff': 1, 'halo': 2, 'flash': 1}
UPPER = ['wings', 'tails', 'body', 'head', 'face', 'halo', 'staff']   # 걸을 때 위아래로 들썩이는 부분(발 제외)


def rnd(x):
    """0.5를 바깥쪽으로 올리는 대칭 반올림(파이썬 round는 0.5를 짝수 쪽으로 보내 좌우가 어긋난다)."""
    return int(math.copysign(math.floor(abs(x) + 0.5), x))


def turned(amount, extra=None):
    """amount: 도는 정도(+는 화면 오른쪽을 봄). 깊이 x amount를 반올림한 만큼 가로로 민다."""
    off = {n: (rnd(d * amount), 0) for n, d in DEPTH.items() if rnd(d * amount)}
    for n, (dx, dy) in (extra or {}).items():
        ox, oy = off.get(n, (0, 0))
        off[n] = (ox + dx, oy + dy)
    return off


def bob(dy, names=UPPER):
    return {n: (0, dy) for n in names}


# 걷기(화면 오른쪽으로): 몸이 진행 방향으로 반쯤 돌아 있고(0.5), 발을 번갈아 1px 들며,
# 두 발이 땅에 닿는 순간 윗몸이 1px 내려앉는다. 날개와 머리카락은 한 박자 늦게 따라와 출렁인다.
# 왼쪽으로 걸을 때는 게임에서 좌우 반전해 쓴다.
FRAMES += [
    {'tag': 'walk', 'ms': 140, 'offsets': turned(0.5, {'foot_r': (0, -1), 'wings': (0, 1)})},
    {'tag': 'walk', 'ms': 140, 'offsets': turned(0.5, {**bob(1), 'wings': (0, 0), 'tails': (-1, 1)})},
    {'tag': 'walk', 'ms': 140, 'offsets': turned(0.5, {'foot_l': (0, -1), 'wings': (0, 1)})},
    {'tag': 'walk', 'ms': 140, 'offsets': turned(0.5, {**bob(1), 'wings': (0, 0), 'tails': (-1, 1)})},
]

# 돌아보기: 정면 → 오른쪽 → 정면 → 왼쪽 → 정면. 깊이 차이로 입체감을 낸다(후광 ±2px, 날개 ∓2px).
for a in [0.5, 1, 1, 0.5, 0, -0.5, -1, -1, -0.5, 0]:
    FRAMES.append({'tag': 'turn', 'ms': 120 if abs(a) < 1 else 260, 'offsets': turned(a)})
for f in FRAMES:
    f['hidden'] = [n for n in EFFECT_LAYERS if n not in f.get('show', [])]


def compose(layers, offsets=None):
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px = img.load()
    for L in layers:
        dx, dy = (offsets or {}).get(L.name, (0, 0))
        for y, r in enumerate(L.rows()):
            for x, c in enumerate(r):
                if c != '.' and 0 <= x + dx < W and 0 <= y + dy < H:
                    px[x + dx, y + dy] = PALETTE[c] + (255,)
    return img


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    data = {
        'width': W, 'height': H,
        'palette': {k: list(v) for k, v in PALETTE.items()},
        'layers': [{'name': L.name, 'rows': L.rows()} for L in LAYERS],
        'frames': FRAMES,
    }
    with open(os.path.join(OUT, 'layers.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    img = compose([L for L in LAYERS if L.name != 'flash'])
    bg = Image.new('RGBA', (W, H), (248, 250, 252, 255))
    bg.alpha_composite(img)
    bg.resize((W * 8, H * 8), Image.NEAREST).save(os.path.join(OUT, 'preview_x8.png'))
    print('저장: out/layers.json, out/preview_x8.png')
