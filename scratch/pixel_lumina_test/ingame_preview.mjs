/*
 * 실제 게임 화면에 루미나 픽셀 스프라이트를 얹어 보는 실험 (다음 작업 후보 E)
 *
 * 게임(index.html)을 Edge 헤드리스로 띄우고 밸런스 시뮬레이터의 봇(scratch/balance_sim/sim_page.js)을 주입해
 * 최강 덱(루미나 U 포함)으로 몇 라운드를 진행한 뒤, 전투 도중 화면을 찍는다.
 * 그다음 루미나가 서 있는 칸의 현재 유닛을 숨기고 그 자리에 48px 픽셀 스프라이트를 발 기준으로 얹어 다시 찍는다.
 * 게임 코드(js/, index.html, style.css)는 바꾸지 않는다. 스프라이트는 페이지에 실행 중에만 끼워 넣는다.
 *
 * 사용법 (web-tower-defense 폴더에서): node scratch/pixel_lumina_test/ingame_preview.mjs [--idle <png>] [--attack <png>] [--prefix ingame] [--round 8] [--combat-ms 40000] [--seed 7]
 * 결과: scratch/pixel_lumina_test/out/ingame_{before,after}_z1.png, ingame_{before,after}_z3.png, ingame_side_z3.png
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const OUT = path.join(HERE, 'out');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const OPT = {
  idle: arg('idle', path.join(OUT, 'lumina_simple_48_idle_0.png')), attack: arg('attack', path.join(OUT, 'lumina_simple_48_attack_0.png')),
  prefix: arg('prefix', 'ingame'),
  round: +arg('round', 8), combatMs: +arg('combat-ms', 40000), seed: +arg('seed', 7),
  port: 8085, cdpPort: 9334,
  edge: process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 루미나 + 신규 덱(리아나, 엘레나). 최강 덱은 적이 루미나 근처에 오기 전에 모두 죽어서 화면에 적과 이펙트가 잘 안 잡힌다
const ch = (id, star, sockets, runes) => ({ id, star, starExp: 0, sockets, equippedRunes: runes });
const PRESET = {
  deck: ['char_lumina', 'char_liana', 'char_elena'],
  characters: {
    char_lumina: ch('char_lumina', 1, 1, ['rune_chain_lightning']),
    char_liana: ch('char_liana', 1, 1, ['rune_flame']),
    char_elena: ch('char_elena', 1, 1, ['rune_spell_gold']),
  },
  talents: {},
};
PRESET.runes = Object.values(PRESET.characters).flatMap(c => c.equippedRunes);
const BOT = { mazeShareEarly: 0.4, mazeShareLate: 0.3, roundTimeoutMs: 240000 };

async function isUp(url) { try { return (await fetch(url)).ok; } catch { return false; } }
async function ensureServer() {
  const url = `http://localhost:${OPT.port}/index.html`;
  if (await isUp(url)) return null;
  const child = spawn(process.execPath, [path.join(ROOT, 'scratch', 'serve.js')], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { if (await isUp(url)) return child; await sleep(200); }
  child.kill(); throw new Error('게임 서버를 띄우지 못했다');
}
async function launchEdge() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'td-pix-'));
  const child = spawn(OPT.edge, ['--headless=new', `--remote-debugging-port=${OPT.cdpPort}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--disable-background-timer-throttling', '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { const tabs = await (await fetch(`http://127.0.0.1:${OPT.cdpPort}/json`)).json(); const p = tabs.find(t => t.type === 'page'); if (p) return { child, profile, page: p }; } catch { /* 대기 */ }
    await sleep(250);
  }
  throw new Error('Edge CDP에 연결하지 못했다');
}
function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let id = 0; const pend = new Map(); const events = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === 'Page.loadEventFired') events.push('load'); };
    ws.onerror = reject;
    ws.onopen = () => {
      const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
      const evaluate = async expr => {
        const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
        if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
        return r.result.result.value;
      };
      resolve({ ws, send, evaluate, events });
    };
  });
}

async function shot(cdp, file, clip) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true });
  fs.writeFileSync(path.join(OUT, file), Buffer.from(r.result.data, 'base64'));
  console.log('저장:', path.join('out', file));
}

const dataUrl = f => 'data:image/png;base64,' + fs.readFileSync(path.resolve(f)).toString('base64');

async function main() {
  const server = await ensureServer();
  const edge = await launchEdge();
  const cdp = await connect(edge.page.webSocketDebuggerUrl);
  try {
    await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(ROOT, 'scratch', 'balance_sim', 'sim_page.js'), 'utf8') });
    await cdp.send('Page.navigate', { url: `http://localhost:${OPT.port}/index.html?pixtest=1#seed=${OPT.seed}` });
    for (let i = 0; i < 100 && !cdp.events.includes('load'); i++) await sleep(100);
    await cdp.evaluate('window.__bot.advance(500)');
    await cdp.evaluate(`window.__bot.setup(${JSON.stringify(PRESET)}, 1)`);

    // 앞 라운드는 봇이 정비와 전투를 모두 진행한다
    for (let r = 1; r < OPT.round; r++) {
      const res = await cdp.evaluate(`window.__bot.playRound(${JSON.stringify(BOT)})`);
      console.log(`R${res.round}: 처치 ${res.kills}, 타워 ${res.towers}, 경로 ${res.pathLen}, HP ${res.hp} | ${res.actions.slice(0, 80)}`);
    }
    // 이펙트와 적 이동은 실제 시간으로 도는 CSS 애니메이션·전환이라 가상 시계와 따로 논다. 촬영 전후 장면이 같도록 모두 멈춘다
    // (새로 생기는 애니메이션은 첫 프레임에 멈추고, 적은 이동 전환의 시작 칸에 보인다)
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    // 마지막 라운드: 앞 라운드에 깔린 타워·히어로로 바로 전투를 시작해 중간에 멈춘다
    const info = await cdp.evaluate(`(() => {
      const b = window.__bot;
      startRound();
      // 루미나 주변(맨해튼 거리 5 이내)에 살아 있는 적이 있을 때까지(전투 3초 이후) 200ms씩 진행(최대 combat-ms)
      const h = deployedHeroes['char_lumina'];
      const near = () => h ? enemies.filter(e => e.alive && Math.abs(e.x - h.x) + Math.abs(e.y - h.y) <= 5).length : 0;
      let t = 0;
      while (t < ${OPT.combatMs} && (t < 3000 || near() < 1) && gameRunning) { b.advance(200); t += 200; }
      return { round, enemies: enemies.length, near: near(), combatMs: t, hero: h ? { x: h.x, y: h.y } : null };
    })()`);
    console.log('촬영 시점:', JSON.stringify(info));
    if (!info.hero) throw new Error('루미나가 배치되지 않았다');
    // 오프닝 타이틀 화면은 클릭해야 사라지므로 촬영용으로 숨긴다
    await cdp.evaluate(`(() => { const o = document.getElementById('op-screen'); if (o) o.style.display = 'none'; })()`);
    await sleep(300);

    const boardRect = await cdp.evaluate(`(() => { const r = document.getElementById('game-board').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    const clipBoard = { x: boardRect.x - 6, y: boardRect.y - 6, width: boardRect.w + 12, height: boardRect.h + 12, scale: 1 };
    const cell = await cdp.evaluate(`(() => { const d = document.querySelector('#game-board .cell.has-hero') || [...document.querySelectorAll('#game-board .cell')][${info.hero.y} * 20 + ${info.hero.x}]; const r = d.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    const zoomClip = { x: Math.max(0, cell.x - 135), y: Math.max(0, cell.y - 120), width: 300, height: 255, scale: 3 };

    await shot(cdp, OPT.prefix + '_before_z1.png', clipBoard);
    await shot(cdp, OPT.prefix + '_before_z3.png', zoomClip);

    // 현재 유닛을 숨기고 48px 스프라이트를 칸 밖으로 나오게 발 기준으로 얹는다(가로 가운데, 발은 칸 아래에서 3px 위)
    const idle = dataUrl(OPT.idle);
    await cdp.evaluate(`(() => {
      const d = document.querySelector('#game-board .cell.has-hero');
      if (d) [...d.children].forEach(c => c.style.visibility = 'hidden');
      const r = ${JSON.stringify(cell)};
      const img = document.createElement('img');
      img.id = 'pix-lumina'; img.src = ${JSON.stringify(idle)};
      Object.assign(img.style, { position: 'fixed', width: '48px', height: '48px', left: (r.x + r.w / 2 - 24) + 'px', top: (r.y + r.h - 3 - 48) + 'px',
        imageRendering: 'pixelated', zIndex: 50, pointerEvents: 'none' });
      document.body.appendChild(img);
    })()`);
    await sleep(200);
    await shot(cdp, OPT.prefix + '_after_z1.png', clipBoard);
    await shot(cdp, OPT.prefix + '_after_z3.png', zoomClip);

    // 공격 프레임으로 바꿔 한 장 더
    await cdp.evaluate(`document.getElementById('pix-lumina').src = ${JSON.stringify(dataUrl(OPT.attack))}`);
    await sleep(200);
    await shot(cdp, OPT.prefix + '_attack_z3.png', zoomClip);
    const errs = await cdp.evaluate('window.__bot.errors.slice(0, 5)');
    if (errs.length) console.log('페이지 오류:', errs);
  } finally {
    cdp.ws.close(); edge.child.kill(); if (server) server.kill();
    try { fs.rmSync(edge.profile, { recursive: true, force: true }); } catch { /* 무시 */ }
  }
}
main().catch(e => { console.error(e); process.exit(1); });
