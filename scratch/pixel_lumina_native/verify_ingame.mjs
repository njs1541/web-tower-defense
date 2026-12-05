/*
 * v0.55.95 전장 픽셀 히어로 시험 연결 확인 (게임에 아무것도 끼워 넣지 않고 실제 렌더링을 본다)
 *
 * 밸런스 봇(scratch/balance_sim/sim_page.js)으로 루미나 덱을 몇 라운드 진행해 루미나를 배치하고,
 * 1) 전장 유닛이 픽셀 히어로로 그려졌는지(클래스, 시트 로드, 키프레임 스타일)
 * 2) 대기 애니메이션이 실제로 칸을 바꾸는지(실제 시간 간격으로 background-position 비교)
 * 3) 공격 때 is-attacking과 공격 애니메이션이 걸리는지
 * 4) 페이지 오류가 없는지 확인하고 화면을 찍는다.
 *
 * 사용법 (web-tower-defense 폴더에서): node scratch/pixel_lumina_native/verify_ingame.mjs
 * 결과: scratch/pixel_lumina_native/out/verify_*.png, 콘솔에 확인 결과
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const OUT = path.join(HERE, 'out');
const PORT = 8085, CDP = 9335;
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

async function isUp(u) { try { return (await fetch(u)).ok; } catch { return false; } }

async function main() {
  let server = null;
  if (!await isUp(`http://localhost:${PORT}/index.html`)) {
    server = spawn(process.execPath, [path.join(ROOT, 'scratch', 'serve.js')], { cwd: ROOT, stdio: 'ignore' });
    for (let i = 0; i < 50 && !await isUp(`http://localhost:${PORT}/index.html`); i++) await sleep(200);
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'td-pxv-'));
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, '--no-first-run',
    '--disable-background-timer-throttling', 'about:blank'], { stdio: 'ignore' });
  let page = null;
  for (let i = 0; i < 60 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).find(t => t.type === 'page'); } catch { /* 대기 */ }
    if (!page) await sleep(250);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(); const exceptions = []; let loaded = false;
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Page.loadEventFired') loaded = true;
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  const shot = async (file, clip) => {
    const r = await send('Page.captureScreenshot', { format: 'png', clip });
    fs.writeFileSync(path.join(OUT, file), Buffer.from(r.result.data, 'base64'));
  };
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? '통과' : '실패'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };

  try {
    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(ROOT, 'scratch', 'balance_sim', 'sim_page.js'), 'utf8') });
    await send('Page.navigate', { url: `http://localhost:${PORT}/index.html?pxverify=1#seed=7` });
    for (let i = 0; i < 100 && !loaded; i++) await sleep(100);
    await ev('window.__bot.advance(500)');
    check('게임 버전', true, await ev('GAME_VERSION'));
    await ev(`window.__bot.setup(${JSON.stringify(PRESET)}, 1)`);
    for (let r = 1; r <= 3; r++) await ev(`window.__bot.playRound(${JSON.stringify(BOT)})`);
    await ev(`(() => { const o = document.getElementById('op-screen'); if (o) o.style.display = 'none'; })()`);
    await sleep(300);

    const unit = await ev(`(() => {
      const el = document.querySelector('#game-board .modular-char-unit[data-char-id="char_lumina"]');
      if (!el) return null;
      const sp = el.querySelector('.px-sprite');
      const r = el.getBoundingClientRect(), cell = el.parentElement.getBoundingClientRect();
      return { cls: el.className.replace(/\\s+/g, ' ').trim(), hasSprite: !!sp, bg: sp && getComputedStyle(sp).backgroundImage,
        anim: sp && getComputedStyle(sp).animationName, w: r.width, h: r.height,
        footGap: Math.round(cell.bottom - r.bottom), cellX: cell.left, cellY: cell.top,
        aura: !!el.querySelector('.mod-ground-aura'), crown: !!el.querySelector('.mod-leader-crown'),
        style: !!document.getElementById('pxh-style-char_lumina') };
    })()`);
    check('루미나 전장 유닛 존재', !!unit, unit && unit.cls);
    if (!unit) throw new Error('루미나 유닛을 찾지 못했다');
    check('픽셀 히어로 클래스와 스프라이트', unit.cls.includes('pixel-hero') && unit.hasSprite, { w: unit.w, h: unit.h, footGap: unit.footGap });
    check('키프레임 스타일 생성', unit.style && unit.anim === 'pxh-char_lumina-idle', unit.anim);
    check('발밑 고리·대장 왕관 유지', unit.aura && unit.crown, { aura: unit.aura, crown: unit.crown });
    const sheetOk = await ev(`new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth + 'x' + i.naturalHeight); i.onerror = () => res(null); i.src = 'assets/pixel/lumina_48.png'; })`);
    check('시트 이미지 로드', sheetOk === '1104x48', sheetOk);

    // 대기 애니메이션: 실제 시간 간격으로 칸 위치를 모은다
    const pos = [];
    for (let i = 0; i < 12; i++) {
      pos.push(await ev(`getComputedStyle(document.querySelector('#game-board .px-char_lumina')).backgroundPositionX`));
      await sleep(250);
    }
    const distinct = [...new Set(pos)];
    check('대기 애니메이션이 칸을 바꿈', distinct.length >= 3, distinct);

    const clip = { x: unit.cellX - 75, y: unit.cellY - 70, width: 180, height: 140, scale: 3 };
    const board = await ev(`(() => { const r = document.getElementById('game-board').getBoundingClientRect(); return { x: r.left - 4, y: r.top - 4, width: r.width + 8, height: r.height + 8, scale: 1 }; })()`);
    await shot('verify_board_z1.png', board);
    await shot('verify_idle_z3.png', clip);

    // 공격: 전투를 시작해 200ms씩 진행하다 is-attacking이 걸리면 바로 찍는다
    const atk = await ev(`(() => {
      startRound();
      for (let t = 0; t < 30000 && gameRunning; t += 200) {
        window.__bot.advance(200);
        const el = document.querySelector('#game-board .modular-char-unit[data-char-id="char_lumina"]');
        if (el && el.classList.contains('is-attacking')) return { t, anim: getComputedStyle(el.querySelector('.px-sprite')).animationName, still: el.classList.contains('pixel-hero') };
      }
      return null;
    })()`);
    check('공격 시 공격 애니메이션', !!atk && atk.anim === 'pxh-char_lumina-attack' && atk.still, atk);
    await sleep(150);
    await shot('verify_attack_z3.png', clip);

    const botErrors = await ev('window.__bot.errors.slice(0, 5)');
    check('페이지 오류 없음', exceptions.length === 0 && botErrors.length === 0, [...exceptions, ...botErrors].slice(0, 5));
  } finally {
    ws.close(); edge.kill(); if (server) server.kill();
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* 무시 */ }
  }
  const failed = results.filter(r => !r.ok).length;
  console.log(failed ? `실패 ${failed}건` : '모두 통과');
  process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
