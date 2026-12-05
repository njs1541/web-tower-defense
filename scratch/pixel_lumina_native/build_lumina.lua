-- 루미나 48px 도트를 Aseprite 안에서 만든다 (레이어별 원본 데이터: out/layers.json, lumina_layers.py가 생성)
--
-- 실행 (Git Bash, 이 폴더에서):
--   "$ASE" -b --script-param dir="$(cygpath -m "$PWD/out")" --script build_lumina.lua
-- 결과: out/lumina_native_48.aseprite (레이어 7개, 프레임 9개, 태그 idle/attack/hit)
-- 레이어 이름이 그대로 남으므로 Aseprite에서 레이어별로 손볼 수 있다. 데이터를 고쳐 다시 만들면 손본 내용은 덮어쓰인다.

local dir = app.params["dir"]
if not dir then error("--script-param dir=<out 폴더> 가 필요하다") end

local f = io.open(dir .. "/layers.json", "r")
if not f then error("layers.json을 찾지 못했다: " .. dir) end
local data = json.decode(f:read("a"))
f:close()

local W, H = data.width, data.height
local spr = Sprite(W, H, ColorMode.RGB)
local colors = {}
for k, rgb in pairs(data.palette) do
  colors[k] = app.pixelColor.rgba(rgb[1], rgb[2], rgb[3], 255)
end

-- 팔레트를 실제 쓰는 색으로 맞춘다(Aseprite에서 고칠 때 색 고르기 편하게)
local keys = {}
for k in pairs(data.palette) do keys[#keys + 1] = k end
table.sort(keys)
local pal = Palette(#keys + 1)
pal:setColor(0, Color{ r = 0, g = 0, b = 0, a = 0 })
for i, k in ipairs(keys) do
  local c = data.palette[k]
  pal:setColor(i, Color{ r = c[1], g = c[2], b = c[3], a = 255 })
end
spr:setPalette(pal)

-- 레이어 원본 이미지
local base = {}
for _, L in ipairs(data.layers) do
  local img = Image(W, H, ColorMode.RGB)
  for y, row in ipairs(L.rows) do
    for x = 1, #row do
      local c = row:sub(x, x)
      if c ~= "." then img:drawPixel(x - 1, y - 1, colors[c]) end
    end
  end
  base[L.name] = img
end

-- 레이어 만들기(아래에서 위 순서). 새 스프라이트의 기본 레이어는 첫 레이어로 쓴다
local layers = {}
for i, L in ipairs(data.layers) do
  local layer = (i == 1) and spr.layers[1] or spr:newLayer()
  layer.name = L.name
  layers[L.name] = layer
end

-- 프레임 만들기
for i = 2, #data.frames do spr:newEmptyFrame() end
for fi, fr in ipairs(data.frames) do
  local frame = spr.frames[fi]
  frame.duration = fr.ms / 1000
  local hidden = {}
  for _, n in ipairs(fr.hidden or {}) do hidden[n] = true end
  for _, L in ipairs(data.layers) do
    if not hidden[L.name] then
      local off = fr.offsets[L.name] or { 0, 0 }
      spr:newCel(layers[L.name], frame, base[L.name], Point(off[1], off[2]))
    end
  end
end

-- 태그(같은 tag가 이어진 구간)
local s, cur = 1, data.frames[1].tag
for fi = 2, #data.frames + 1 do
  local t = data.frames[fi] and data.frames[fi].tag
  if t ~= cur then
    local tag = spr:newTag(s, fi - 1)
    tag.name = cur
    s, cur = fi, t
  end
end

spr:saveAs(dir .. "/lumina_native_48.aseprite")
print("저장: " .. dir .. "/lumina_native_48.aseprite")
