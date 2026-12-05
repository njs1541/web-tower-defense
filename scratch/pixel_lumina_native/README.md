# 루미나 48px 도트 (처음부터 도트로 만든 판, 2026-12-06)

기존 일러스트를 줄이는 방식(`scratch/pixel_lumina_test/`)과 달리, 48px에 맞춰 레이어별로 도트를 찍고 Aseprite에서 레이어·프레임·태그가 있는 파일로 만든다. 게임 코드는 바꾸지 않았다.

## 파일

- `lumina_layers.py`: 원본 데이터. 팔레트(26색, 외곽선은 짙은 보라 `(42,22,64)`), 레이어 10개(아래부터 `wings, tails, foot_l, foot_r, body, head, face, halo, staff, flash`), 프레임 23개의 레이어 이동값.
- `build_lumina.lua`: Aseprite 스크립트. `out/layers.json`을 읽어 `out/lumina_native_48.aseprite`를 만든다.
- `out/`: `lumina_native_48.aseprite`, `anim_{idle,attack,walk,turn}_x6.gif`(태그별 움직임 확인용, 6배), `_sheet.png`/`_sheet.json`(가로 시트, json-array, 태그 포함, 약 4KB), `preview_x8.png`, `sheet_x5.png`, `compare_side_z1x3.png`(실제 게임 화면 1배를 3배로 키워 왼쪽부터 현재 유닛, 변환판, 이 판).
- `ref/ref_lumina.png`: 디자인 참고(SD 원화와 변환판).

## 다시 만들기 (Git Bash, 이 폴더에서)

```bash
python lumina_layers.py
ASE="/c/Program Files (x86)/Steam/steamapps/common/Aseprite/Aseprite.exe"
"$ASE" -b --script-param dir="$(cygpath -m "$PWD/out")" --script build_lumina.lua
"$ASE" -b out/lumina_native_48.aseprite --sheet out/lumina_native_48_sheet.png --sheet-type horizontal --data out/lumina_native_48_sheet.json --format json-array --list-tags --list-layers
```

게임 화면 비교: web-tower-defense 폴더에서
`node scratch/pixel_lumina_test/ingame_preview.mjs --idle scratch/pixel_lumina_native/out/lumina_native_48_idle_0.png --attack scratch/pixel_lumina_native/out/lumina_native_48_attack_2.png --prefix native`
(결과는 `scratch/pixel_lumina_test/out/native_*.png`)

주의: Aseprite에서 `.aseprite`를 직접 손본 뒤 위 명령으로 다시 만들면 손본 내용이 덮어쓰인다. 손으로 고치기 시작하면 그 파일을 원본으로 삼고 시트 내보내기만 다시 한다.

## 디자인

- 2.5등신 SD, 성인 여성. 노출 없는 긴 드레스(SD 규칙). 분홍 트윈테일과 붉은 리본, 보라 눈(3x2, 빛 1px), 볼 홍조, 금장 벨트·목걸이, 떠 있는 후광, 라벤더 날개, 화면 왼쪽 손의 오브 지팡이. 마도서와 오브 장신구는 48px에서 노이즈라 뺐다.
- 프레임: idle 0-3(220ms씩, 머리 1px 호흡과 날개·후광의 엇갈린 떠오름), attack 4-7(110/130/140/160ms, 지팡이 들어 올림 → 섬광 → 복귀), hit 8(160ms, 머리 2px·몸 1px 뒤로 밀림). 피격 번쩍임은 게임에서 CSS 필터로 주는 것을 전제로 했다.
- walk 9-12(140ms씩, 화면 오른쪽으로 걷기. 왼쪽은 게임에서 좌우 반전), turn 13-22(정면 → 오른쪽 → 정면 → 왼쪽 → 정면, 끝 각도에서 260ms 멈춤).

## 깊이 레이어 동작 (스프라이트 스태킹의 원리를 빌림)

레이어마다 깊이를 준다(`DEPTH`: 날개 -2, 트윈테일 -1, 발·몸 0, 머리·지팡이 +1, 얼굴 +1.5, 후광 +2). 몸이 도는 정도 a(+는 화면 오른쪽)에 대해 각 레이어를 `깊이 × a`(대칭 반올림)만큼 가로로 민다. 앞 레이어는 도는 쪽으로, 뒤 레이어는 반대로 가서 평면 그림이 살짝 회전하는 것처럼 보인다. 얼굴(눈·볼·입)은 머리보다 1px 더 움직여 시선이 도는 쪽으로 간다.
- 걷기: 몸을 진행 방향으로 반쯤 돌린 상태(a=0.5)에서 발을 번갈아 1px 들고(발은 몸보다 아래 레이어라 들리면 치맛단에 가려진다), 두 발이 닿는 순간 윗몸이 1px 내려앉는다. 날개와 트윈테일은 한 박자 늦게 출렁인다.
- 진짜 스프라이트 스태킹(가로 단면을 쌓아 회전)은 캐릭터에는 쓰지 않았다. 단면 30-40장이 필요하고 얼굴 표정이 뭉개진다. 타워처럼 돌며 조준하는 물체에 맞다.

- 한계: 레이어를 통째로 옮기는 방식이라 팔이 굽는 동작은 없다. 공격 때 지팡이를 쥔 팔도 함께 움직인다(최대 2px).
