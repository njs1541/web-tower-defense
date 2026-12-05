# 비교 페이지 생성: 실제 게임과 같은 30px 칸 보드 위에 현재 토큰 / SD 축소 / 픽셀 스프라이트를 나란히 배치
# 이미지와 시트 JSON을 base64로 넣어 file://로 열어도 동작하는 단일 HTML을 만든다
import base64
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"


def b64(p):
    return "data:image/png;base64," + base64.b64encode((OUT / p).read_bytes()).decode()


def sheet(name):
    meta = json.loads((OUT / f"{name}_sheet.json").read_text(encoding="utf-8"))
    return {
        "img": b64(f"{name}_sheet.png"),
        "frames": [{"x": f["frame"]["x"], "d": f["duration"]} for f in meta["frames"]],
        "tags": {t["name"]: [t["from"], t["to"]] for t in meta["meta"]["frameTags"]},
        "size": meta["frames"][0]["frame"]["w"],
    }


data = {
    "plain32": b64("lumina_simple_32_plain_sd.png"),
    "plain48": b64("lumina_auto_48_plain_sd.png"),
    "sheets": {n: sheet(n) for n in ["lumina_auto_48", "lumina_simple_32", "lumina_simple_48"]},
}

html = r"""<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>루미나 픽셀 실험</title>
<style>
body{margin:0;background:#0f172a;color:#e2e8f0;font:15px/1.5 "Malgun Gothic",system-ui,sans-serif;padding:20px}
h1{font-size:22px;margin:0 0 4px}
p{margin:0 0 12px;color:#94a3b8;max-width:70ch}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}
.bar button{min-height:40px;padding:0 14px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer}
.bar button[aria-pressed=true]{background:#e2e8f0;color:#0f172a}
.stage{overflow:auto;padding:8px 0}
.zoomer{transform-origin:0 0;display:inline-block}
.board{display:grid;grid-template-columns:repeat(13,30px);grid-auto-rows:30px;background:#e2e8f0;padding:6px;border-radius:6px}
.cell{width:30px;height:30px;background:#f8fafc;border:1px solid #cbd5e1;box-sizing:border-box;position:relative}
.cell.path{background:#e7e5e4}
.slot{position:absolute;left:50%;bottom:4px;transform:translateX(-50%);z-index:3;pointer-events:none}
.slot img,.slot .spr{display:block;image-rendering:pixelated}
.slot img.smooth{image-rendering:auto}
.token{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);border:2px solid #fbbf24;box-shadow:0 0 15px rgba(251,191,36,.95),inset 0 0 8px rgba(192,132,252,.6);background:linear-gradient(135deg,#1e1b4b 0%,#312e81 100%);z-index:5;font-size:16px;box-sizing:border-box}
.labels{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-top:14px;max-width:760px}
.labels div{background:#1e293b;border-radius:8px;padding:8px 10px;font-size:13px}
.labels b{display:block;color:#f8fafc;font-size:14px}
</style></head><body>
<h1>루미나 전투 표시 비교 (30px 칸 보드)</h1>
<p>왼쪽부터 ① 현재 토큰 ② SD 일러스트를 그대로 축소(48px) ③ 자동 픽셀화(48px) ④ 보정판 픽셀(32px) ⑤ 보정판 픽셀(48px). 픽셀 스프라이트는 Aseprite로 내보낸 시트와 JSON으로 재생합니다.</p>
<div class="bar" id="zoomBar"><button data-z="1">1배 (실제 크기)</button><button data-z="2">2배</button><button data-z="3">3배</button></div>
<div class="bar" id="stateBar"><button data-s="cycle">자동 순환</button><button data-s="idle">대기</button><button data-s="attack">공격</button><button data-s="hit">피격</button></div>
<div class="stage"><div class="zoomer" id="zoomer"><div class="board" id="board"></div></div></div>
<div class="labels">
 <div><b>① 현재 토큰</b>32px 원형 + 🌌</div>
 <div><b>② SD 그대로 축소</b>부드럽지만 흐릿함</div>
 <div><b>③ 자동 픽셀화</b>날개·베일이 덩어리로</div>
 <div><b>④ 보정판 32px</b>칸 크기와 비슷</div>
 <div><b>⑤ 보정판 48px</b>칸보다 크게, 발 기준</div>
</div>
<script>
{
const D=__DATA__;
const board=document.getElementById("board");
const COLS=13,ROWS=5,spots={2:"token",4:"plain48",6:"lumina_auto_48",8:"lumina_simple_32",10:"lumina_simple_48"};
const sprites=[];
for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
  const cell=document.createElement("div");cell.className="cell"+(r===4?" path":"");
  if(r===3&&spots[c]){
    const k=spots[c];
    if(k==="token"){const t=document.createElement("div");t.className="token";t.textContent="🌌";cell.appendChild(t)}
    else{
      const slot=document.createElement("div");slot.className="slot";
      if(k==="plain48"){const i=document.createElement("img");i.src=D.plain48;i.width=48;i.height=48;i.className="smooth";i.alt="";slot.appendChild(i)}
      else{const s=D.sheets[k];const e=document.createElement("div");e.className="spr";e.style.width=e.style.height=s.size+"px";e.style.backgroundImage=`url(${s.img})`;slot.appendChild(e);sprites.push({s,e,f:s.tags.idle[0],t:0})}
      cell.appendChild(slot);
    }
  }
  board.appendChild(cell);
}
let mode="cycle",cycleTag="idle",cycleT=0;
const seq=[["idle",2400],["attack",600],["idle",1200],["hit",300]];let seqI=0;
function setPressed(bar,attr,val){for(const b of document.getElementById(bar).children)b.setAttribute("aria-pressed",String(b.dataset[attr]===String(val)))}
let last=performance.now();
function tick(now){
  const dt=now-last;last=now;
  let tag=mode;
  if(mode==="cycle"){cycleT+=dt;if(cycleT>seq[seqI][1]){cycleT=0;seqI=(seqI+1)%seq.length}tag=seq[seqI][0]}
  for(const sp of sprites){
    const [a,b]=sp.s.tags[tag];
    if(sp.f<a||sp.f>b){sp.f=a;sp.t=0}
    sp.t+=dt;if(sp.t>=sp.s.frames[sp.f].d){sp.t=0;sp.f=sp.f>=b?a:sp.f+1}
    sp.e.style.backgroundPosition=`-${sp.s.frames[sp.f].x}px 0`;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
function setZoom(z){document.getElementById("zoomer").style.transform=`scale(${z})`;document.getElementById("zoomer").parentElement.style.height=(board.offsetHeight*z+16)+"px";setPressed("zoomBar","z",z)}
document.getElementById("zoomBar").addEventListener("click",e=>{const b=e.target.closest("button");if(b)setZoom(+b.dataset.z)});
document.getElementById("stateBar").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;mode=b.dataset.s;seqI=0;cycleT=0;setPressed("stateBar","s",mode)});
const hz=+(location.hash.match(/z(\d)/)||[,1])[1];
setZoom(hz);setPressed("stateBar","s","cycle");
}
</script></body></html>"""
(HERE / "compare.html").write_text(html.replace("__DATA__", json.dumps(data)), encoding="utf-8")
print("compare.html written")
