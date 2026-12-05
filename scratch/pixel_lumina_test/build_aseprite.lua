-- Aseprite 배치 스크립트: 프레임 PNG를 모아 태그가 있는 .aseprite 파일을 만든다
-- 사용: Aseprite.exe -b --script-param dir=<out폴더> --script-param name=lumina_simple_48 --script-param size=48 --script build_aseprite.lua
local dir = app.params["dir"]
local name = app.params["name"]
local size = tonumber(app.params["size"])

local frames = {
  { file = "idle_0", tag = "idle", dur = 0.45 },
  { file = "idle_1", tag = "idle", dur = 0.45 },
  { file = "attack_0", tag = "attack", dur = 0.30 },
  { file = "hit_0", tag = "hit", dur = 0.10 },
}

local spr = Sprite(size, size, ColorMode.RGB)
local layer = spr.layers[1]
layer.name = "lumina"
for i, f in ipairs(frames) do
  if i > 1 then spr:newEmptyFrame() end
  local img = Image { fromFile = dir .. "/" .. name .. "_" .. f.file .. ".png" }
  spr:newCel(layer, spr.frames[i], img, Point(0, 0))
  spr.frames[i].duration = f.dur
end

-- 연속한 같은 태그를 하나의 태그 구간으로 묶는다
local i = 1
while i <= #frames do
  local j = i
  while j < #frames and frames[j + 1].tag == frames[i].tag do j = j + 1 end
  local t = spr:newTag(i, j)
  t.name = frames[i].tag
  i = j + 1
end

spr:saveAs(dir .. "/" .. name .. ".aseprite")
print("saved " .. name .. ".aseprite frames=" .. #spr.frames .. " tags=" .. #spr.tags)
