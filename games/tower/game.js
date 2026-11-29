// 흔들흔들 우주 탑쌓기: UFO가 나르는 블록을 떨어뜨려 탑을 쌓는다.
// 진짜 쌓기 규칙: 어떤 블록이든, 그 위에 올라간 블록들 전체의 무게중심이 그 블록 밖으로 나가면 탑이 무너진다.
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, PX, KR, drawSpace, drawTopHUD, pxBox, drawEmoji, pixelizeBigs, setPixelEmoji } from '../../js/space.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';

const GAME_ID = 'tower', MAX_LIVES = 3;
const MODS = [
  { id: 'gust', icon: '🌪', name: '돌풍 구역', desc: '바람이 두 배 넘게 세져요. 떨어지는 블록이 휘어요 · 1.4배', color: '#5ef2ff', mult: 1.4 },
  { id: 'ice', icon: '🧊', name: '빙판 구역', desc: '블록 대부분이 미끄러운 얼음이에요 · 1.35배', color: '#a8e8ff', mult: 1.35 },
  { id: 'aliens', icon: '👾', name: '외계인 습격', desc: '탑을 찌르는 외계인이 자주 와요. 보이면 탭! · 1.4배', color: '#b18cff', mult: 1.4 },
  { id: 'moon', icon: '🌙', name: '저중력', desc: '블록이 둥실둥실 천천히 떨어져요. 바람에 더 휘어요 · 1.25배', color: '#ffe14d', mult: 1.25 },
  { id: 'fast', icon: '⏩', name: '급한 UFO', desc: 'UFO가 1.45배 빨리 움직여요 · 1.3배', color: '#ff4fd8', mult: 1.3 },
];
let mod = null, nextMod = null;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const LS = 'tower-v1';
const loadLife = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } };
const saveLife = v => { try { localStorage.setItem(LS, JSON.stringify(v)); } catch {} };

let W = 0, H = 0, DPR = 1, S = 1, t = 0;
let state = 'intro';                     // intro | play | dying | over
let blocks = [], fallers = [], parts = [], pops = [];
let held = null, falling = null, respawn = 0, lives = MAX_LIVES, score = 0, perfects = 0, streak = 0, bestStreak = 0, zone = 1;
let ph = 0, wind = 0, windTarget = 0, windT = 0, camY = 0, margin = 1, shake = 0, dieT = 0, toast = null, alien = null, alienT = 12, creakT = 0;
let testWind = null;
const GROUND = { x: 0, y: 0, w: 300, h: 0 };
const PALETTE = ['#5ef2ff', '#ff4fd8', '#ffe14d', '#7dff8a', '#b18cff', '#ff9a3a'];

const topY = () => blocks.reduce((s, b) => s + b.h, 0);
const top = () => blocks[blocks.length - 1] || GROUND;
const floors = () => blocks.length;
const gravity = () => 1500 * (mod?.id === 'moon' ? 0.42 : 1);
const carrierSpeed = () => Math.min(3.1, 1.5 + floors() * 0.035) * (mod?.id === 'fast' ? 1.45 : 1);
const windMax = () => {
  const n = floors();
  let m = n >= 10 ? 28 + Math.min(60, (n - 10) * 2.2) : 0;
  if (mod?.id === 'gust') m = Math.max(60, m * 2.2);
  if (mod?.id === 'moon') m = Math.max(m, 30);
  return m;
};

// ---------- 블록 종류 ----------
function makeBlock() {
  const n = floors(), r = Math.random();
  const col = PALETTE[(zone - 1) % PALETTE.length];
  const base = { x: 0, y: 0, w: 120 + ((Math.random() * 24) | 0) - 6, h: 34, mass: 1, kind: 'box', col, rot: 0 };
  if (n < 3) return { ...base, w: 130 };
  const iceP = mod?.id === 'ice' ? 0.6 : n >= 6 ? 0.16 : 0;
  if (r < iceP) return { ...base, kind: 'ice', col: '#a8e8ff', w: 110 + ((Math.random() * 20) | 0) };
  const r2 = Math.random();
  if (n >= 9 && r2 < 0.14) return { ...base, kind: 'pillar', w: 70 + ((Math.random() * 14) | 0), h: 44 };
  if (n >= 12 && r2 < 0.28) return { ...base, kind: 'heavy', col: '#8a8fa8', w: 112, mass: 2.4 };
  if (n >= 15 && r2 < 0.38) return { ...base, kind: 'plank', col: '#ff9a3a', w: 170, h: 22 };
  return base;
}

// ---------- 흐름 ----------
function newGame() {
  blocks = []; fallers = []; parts = []; pops = []; held = null; falling = null;
  lives = MAX_LIVES; score = 0; perfects = 0; streak = 0; bestStreak = 0; zone = 1; mod = nextMod ? MODS.find(m => m.id === nextMod) || null : null; nextMod = null;
  ph = Math.random() * 6; wind = 0; windTarget = 0; windT = 4; camY = 0; margin = 1; shake = 0; alien = null; alienT = 14; toast = null;
  state = 'play'; respawn = 0.5;
  $('intro').hidden = true; $('clear').hidden = true;
  showToast('1구역 · 발사대', '블록을 정중앙에 놓아 보세요!', C.cyan);
  sound.play('whoosh');
}
function enterZone(z) {
  zone = z;
  mod = nextMod ? MODS.find(m => m.id === nextMod) || null : shell.pickMod(MODS, zone); nextMod = null;
  if (mod?.id === 'aliens') alienT = 3;
  windT = 0;
  if (mod) showToast(`${zone}구역 · ${mod.icon} ${mod.name}`, mod.desc, mod.color);
  else showToast(`${zone}구역`, '점점 높아져요!', C.cyan);
  sound.play('achieve');
}
const showToast = (title, sub, color) => { toast = { title, sub, color, life: 2.6 }; };  // 2.6초 동안 보여줌
function spawnHeld() { held = makeBlock(); }
function drop() {
  if (state !== 'play' || !held || falling || shell.paused()) return;
  falling = held; held = null; falling.vy = 0;
  sound.play('drop');
}

// ---------- 착지 판정 ----------
function land(b) {
  const tp = top(), d = b.x - tp.x, half = tp.w / 2;
  b.y = topY();
  if (Math.abs(d) <= 5) {                              // PERFECT: 딱 가운데로 붙는다
    b.x = tp.x; streak++; perfects++; bestStreak = Math.max(bestStreak, streak);
    burst(b.x, b.y + b.h / 2, 18, C.yel);
    const bonus = 50 * Math.min(streak, 6);
    award(100 + bonus, `PERFECT${streak > 1 ? ` ×${streak}` : ''}`, C.yel);
    sound.play('star');
    if (streak % 3 === 0 && lives < MAX_LIVES) { lives++; pops.push({ x: b.x, y: b.y + 60, txt: '❤️ 목숨 회복!', life: 1.4, c: C.mag }); sound.play('ok'); }
  } else if (Math.abs(d) > half) {                     // 블록 무게중심이 받침 밖 → 굴러떨어짐
    tip(b, Math.sign(d));
    return;
  } else {
    streak = 0;
    award(100, Math.abs(d) < 15 ? 'GOOD' : '', C.lime);
    sound.play('pop');
  }
  blocks.push(b);
  b.land = 1;
  // 얼음 블록: 쏠린 쪽으로 미끄러진다
  if (b.kind === 'ice') {
    const dir = Math.sign(b.x - tp.x) || (Math.random() < 0.5 ? -1 : 1);
    b.slide = dir * (10 + Math.abs(b.x - tp.x) * 0.5);
    if (Math.abs(b.x - tp.x) <= 0.01) b.slide = dir * 8;
  }
  checkStable();
  shake = Math.max(shake, 0.25);
  if (state === 'play' && floors() > 0 && floors() % 10 === 0 && Math.floor(floors() / 10) + 1 > zone) enterZone(Math.floor(floors() / 10) + 1);
  respawn = 0.35;
}
function award(pts, label, c) {
  const p = Math.round(pts * (mod?.mult || 1));
  score += p;
  const b = blocks[blocks.length - 1] || top();
  pops.push({ x: (falling || b).x, y: topY() + 50, txt: `${label ? label + ' ' : ''}+${p}`, life: 1.1, c });
}
function tip(b, dir) {
  fallers.push({ ...b, vx: dir * 90, vy: 120, vr: dir * 4 });
  loseLife(b.kind === 'ice' ? '얼음에 미끄러졌쥬~ 🧊' : pick(['삐뚤빼뚤 떨어졌쥬? 😏', '받침 밖이쥬~ 킹받쥬?', '아깝쥬~ 조금만 더 가운데!']));
}
const pick = a => a[(Math.random() * a.length) | 0];
function loseLife(msg) {
  lives--; streak = 0; shake = 1;
  sound.play('wrong'); setTimeout(() => sound.play('taunt'), 250);
  pops.push({ x: top().x, y: topY() + 80, txt: msg, life: 1.8, c: C.red });
  if (lives <= 0) { state = 'dying'; dieT = 1.6; }
  respawn = 0.6;
}
// 무게중심 검사: 위에서부터 내려오며, i번 블록 위에 올라간 것들의 무게중심이 i번 블록 범위 안인가
function checkStable() {
  let m = 0, mx = 0, worst = 1;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (m > 0) {
      const com = mx / m, half = b.w / 2, off = Math.abs(com - b.x);
      if (off > half) { collapse(i, Math.sign(com - b.x)); return; }
      worst = Math.min(worst, (half - off) / half);
    }
    m += b.mass; mx += b.mass * b.x;
  }
  margin = worst;
}
function collapse(i, dir) {
  const fall = blocks.splice(i + 1);
  fall.forEach((b, k) => fallers.push({ ...b, vx: dir * (60 + k * 25), vy: 60 + k * 20, vr: dir * (1.6 + k * 0.4) }));
  shake = 1.6; sound.play('crack'); setTimeout(() => sound.play('wrong'), 150); setTimeout(() => sound.play('taunt'), 500);
  pops.push({ x: top().x, y: topY() + 90, txt: '와르르~ 무너졌쥬! 🫠', life: 2.2, c: C.red });
  lives = 0; state = 'dying'; dieT = 2.2; held = null;
  margin = 1;
}
function burst(x, y, n, c) {
  const cs = [c, '#fff', C.cyan, C.mag];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 200; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 80, life: 0.5 + Math.random() * 0.5, c: cs[i % cs.length] }); }
}

// ---------- 외계인 ----------
function spawnAlien() {
  if (blocks.length < 4) return;
  const lo = Math.max(1, blocks.length - 6), i = lo + ((Math.random() * (blocks.length - lo)) | 0);
  const side = Math.random() < 0.5 ? -1 : 1;
  alien = { i, side, x: blocks[i].x + side * 400, y: blocks[i].y + blocks[i].h / 2, wind: 1.9, phase: 'come', life: 0 };
  sound.play('taunt');
}
function updateAlien(dt) {
  const a = alien; if (!a) return;
  const b = blocks[a.i];
  if (!b) { alien = null; return; }
  const tx = b.x + a.side * (b.w / 2 + 34), ty = b.y + b.h / 2;
  a.life += dt;
  if (a.phase === 'come') { a.x += (tx - a.x) * Math.min(1, dt * 3); a.y += (ty - a.y) * Math.min(1, dt * 3); if (Math.abs(a.x - tx) < 6) a.phase = 'wind'; }
  else if (a.phase === 'wind') { a.x = tx + Math.sin(t * 30) * 2; a.y = ty; a.wind -= dt; if (a.wind <= 0) poke(); }
  else if (a.phase === 'leave') { a.x += a.side * 500 * dt; a.y += 140 * dt; if (Math.abs(a.x - b.x) > 700) alien = null; }
}
function poke() {
  const a = alien, dx = -a.side * (8 + Math.random() * 7);           // 바깥에서 안쪽으로 밀기
  for (let k = a.i; k < blocks.length; k++) blocks[k].x += dx;
  a.phase = 'leave'; shake = 0.6;
  sound.play('crack');
  pops.push({ x: a.x, y: a.y + 30, txt: '콕! 찔렀쥬~ 😈', life: 1.4, c: C.mag });
  checkStable();
}
function shoo() {
  if (!alien || alien.phase === 'leave') return false;
  alien.phase = 'leave'; alien.side *= -1;
  const p = Math.round(80 * (mod?.mult || 1)); score += p;
  pops.push({ x: alien.x, y: alien.y + 30, txt: `쫓아냈다! +${p}`, life: 1.2, c: C.lime });
  sound.play('ok');
  return true;
}

// ---------- 좌표 ----------
const groundSY = () => H - 70;
const sx = x => W / 2 + x * S;
const sy = y => groundSY() - (y - camY) * S;
const carrierSY = () => Math.max(110, H * 0.2);
const carrierWY = () => camY + (groundSY() - carrierSY() - 60) / S;

// ---------- 입력 ----------
canvas.addEventListener('pointerdown', e => {
  sound.unlock();
  if (state !== 'play' || shell.paused()) return;
  const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (alien && Math.hypot(px - sx(alien.x), py - sy(alien.y)) < 46) { shoo(); return; }
  drop();
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.repeat || (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'ArrowDown')) return;
  if (state !== 'play' || shell.paused()) return;
  e.preventDefault(); drop();
});

// ---------- 끝 ----------
function endGame() {
  state = 'over';
  const n = floors(), life = loadLife();
  const newBest = n > (life.bestFloors || 0);
  if (newBest) life.bestFloors = n;
  saveLife(life);
  const stars = n >= 30 ? 3 : n >= 20 ? 2 : n >= 10 ? 1 : 0;
  $('clear').querySelector('h2').textContent = `${n}층 탑 완성!`;
  setPixelEmoji($('clear').querySelector('.big'), n >= 20 ? '🏆' : '🏗️');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${zone}구역까지 · PERFECT ${perfects}번 · 최대 연속 ${bestStreak}번${newBest ? ' · 🎉 인생 최고 층수!' : life.bestFloors ? ` · 최고 ${life.bestFloors}층` : ''}`;
  $('score-box').innerHTML = `${score.toLocaleString()}점`;
  const coins = profile.record(GAME_ID, { cleared: n >= 10, level: zone, acc: n ? perfects / n : 0, gain: score });
  if (coins) $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs(); shell.best(score, $('score-box'));
  if (score > 0) recordScore(); else $('rec').textContent = '';
  $('clear').hidden = false;
  lifeLine();
}
async function recordScore() {
  const rec = $('rec'); rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) { rec.innerHTML = `로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하기</a>`; return; }
  rec.textContent = '랭킹에 기록하는 중…';
  try { await backend.submitScore(GAME_ID, score); rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!'; }
  catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}
function showVs() { const u = backend.configured && backend.user(); challenge.resultBox($('vsbox'), GAME_ID, '흔들흔들 우주 탑쌓기', VS, score, zone, u ? u.nickname : ''); }
function lifeLine() { const l = loadLife(); $('lifebest').textContent = l.bestFloors ? `🏗️ 내 최고 기록 ${l.bestFloors}층` : ''; }
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`; if (u) w.querySelector('b').textContent = u.nickname; }
}
lifeLine();
pixelizeBigs();
$('start').onclick = () => { sound.unlock(); newGame(); };
$('retry').onclick = () => newGame();
shell.init({
  game: GAME_ID, track: 'space', countdown: true,
  isPlaying: () => state === 'play' || state === 'dying',
  onRestart: () => newGame(), restartLabel: '처음부터 다시 쌓기',
  info: () => `${floors()}층 · ${zone}구역 · 목숨 ${'♥'.repeat(Math.max(0, lives))} · ${score.toLocaleString()}점${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});

// ---------- 갱신 ----------
function update(dt) {
  t += dt; shake = Math.max(0, shake - dt * 2.2);
  if (toast) { toast.life -= dt; if (toast.life <= 0) toast = null; }
  // 바람
  windT -= dt;
  if (windT <= 0) { const m = windMax(); windTarget = m ? (Math.random() * 2 - 1) * m : 0; windT = 5 + Math.random() * 3; }
  if (testWind != null) windTarget = testWind;
  wind += (windTarget - wind) * Math.min(1, dt * 0.8);
  if (testWind != null) wind = testWind;
  if (state === 'play') {
    ph += dt * carrierSpeed();
    const A = 120 + Math.min(40, floors() * 1.2);
    const cx = top().x * 0.3 + Math.sin(ph) * A;
    if (!held && !falling) { respawn -= dt; if (respawn <= 0) spawnHeld(); }
    if (held) { held.x = held.lockX ?? cx; held.y = carrierWY() - held.h; }
    if (falling) {
      falling.vy -= gravity() * dt;
      falling.y += falling.vy * dt;
      falling.x += wind * dt * (mod?.id === 'moon' ? 1.4 : 1);
      if (falling.y <= topY()) { const b = falling; falling = null; land(b); }
    }
    // 얼음 미끄러짐 (탑 위에서 천천히)
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.slide) {
        const step = Math.sign(b.slide) * Math.min(Math.abs(b.slide), 60 * dt);
        b.x += step; b.slide -= step;
        if (Math.abs(b.slide) < 0.01) b.slide = 0;
        const under = blocks[i - 1] || GROUND;
        if (Math.abs(b.x - under.x) > under.w / 2) { blocks.splice(i, 1); tip(b, Math.sign(b.x - under.x)); break; }
        if (!b.slide) checkStable();
      }
      b.land = Math.max(0, (b.land || 0) - dt * 4);
    }
    // 외계인
    const alienOn = mod?.id === 'aliens' || floors() >= 14;
    if (alienOn && !alien) { alienT -= dt; if (alienT <= 0) { spawnAlien(); alienT = mod?.id === 'aliens' ? 5 + Math.random() * 3 : 10 + Math.random() * 5; } }
    updateAlien(dt);
    // 균형 위험 경고음
    if (margin < 0.25) { creakT -= dt; if (creakT <= 0) { sound.tone(90 + Math.random() * 30, 0.18, { type: 'sawtooth', vol: 0.18, slide: -30 }); creakT = 0.9; } }
  } else if (state === 'dying') {
    if (falling) { fallers.push({ ...falling, vx: 0, vr: 0 }); falling = null; }
    dieT -= dt; if (dieT <= 0) endGame();
  }
  for (const f of fallers) { f.vy -= gravity() * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.rot += f.vr * dt; }
  for (let i = fallers.length - 1; i >= 0; i--) if (sy(fallers[i].y) > H + 200) fallers.splice(i, 1);
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 400 * dt; p.life -= dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  for (const p of pops) { p.y += 30 * dt; p.life -= dt; }
  for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
  // 카메라: 탑 꼭대기가 화면 58% 쯤에
  const want = Math.max(0, topY() - (groundSY() - H * 0.58) / S);
  camY += (want - camY) * Math.min(1, dt * 3);
}

// ---------- 그리기 ----------
function drawBlock(b, swayX = 0, alpha = 1) {
  const w = b.w * S, h = b.h * S, x = sx(b.x) + swayX - w / 2, y = sy(b.y) - h;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (b.rot) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate(b.rot); ctx.translate(-(x + w / 2), -(y + h / 2)); }
  const squash = (b.land || 0) * 3;
  const bw = Math.max(3, Math.round(3 * S));
  pxBox(ctx, x - squash, y + squash, w + squash * 2, h - squash, b.col, '#0b0920', bw);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + bw + 2, y + squash + bw + 1, w - bw * 2 - 4, Math.max(2, 3 * S));
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + bw, y + h - bw - Math.max(2, 4 * S), w - bw * 2, Math.max(2, 4 * S));
  if (b.kind === 'box' || b.kind === 'pillar') {                 // 우주 모듈 창문
    const n = Math.max(1, Math.floor(b.w / 34)), ws = Math.max(4, 8 * S);
    for (let i = 0; i < n; i++) { const wx = x + (i + 0.5) * w / n - ws / 2; ctx.fillStyle = '#14102e'; ctx.fillRect(wx, y + h / 2 - ws / 2 + squash / 2, ws, ws); ctx.fillStyle = 'rgba(255,255,200,.8)'; ctx.fillRect(wx + 1, y + h / 2 - ws / 2 + 1 + squash / 2, Math.max(2, ws / 3), Math.max(2, ws / 3)); }
  } else if (b.kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x + w * 0.18, y + h * 0.3, Math.max(2, 4 * S), h * 0.4); ctx.fillRect(x + w * 0.24, y + h * 0.3, Math.max(2, 2 * S), h * 0.2);
  } else if (b.kind === 'heavy') {
    ctx.fillStyle = '#4a4e66';
    for (const fx of [0.12, 0.88]) for (const fy of [0.3, 0.7]) ctx.fillRect(x + w * fx - 2, y + h * fy - 2, 4, 4);
    ctx.fillStyle = '#fff'; ctx.font = `${Math.round(10 * S)}px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('HEAVY', x + w / 2, y + h / 2 + 1);
  } else if (b.kind === 'plank') {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 1; i < 4; i++) ctx.fillRect(x + w * i / 4, y + bw, 2, h - bw * 2);
  }
  ctx.restore();
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpace(ctx, W, H, t);
  if (state === 'intro') return;
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 6 * shake);
  // 행성 땅 + 발사대
  const gy = sy(0);
  if (gy < H + 40) {
    ctx.fillStyle = '#2a1f5e'; ctx.fillRect(0, gy, W, H - gy + 50);
    ctx.fillStyle = '#3b2d80'; for (let x = (t * 0) % 16; x < W; x += 16) ctx.fillRect(x, gy, 8, 4);
    pxBox(ctx, sx(-GROUND.w / 2), gy - 6, GROUND.w * S, 16, '#55508a', '#0b0920', 3);
    ctx.fillStyle = C.yel; for (let i = 0; i < 6; i++) ctx.fillRect(sx(-GROUND.w / 2) + 10 + i * (GROUND.w * S - 20) / 5 - 3, gy - 2, 6, 4);
  }
  // 최고 기록 선
  const best = loadLife().bestFloors || 0;
  if (best > 0) {
    let by = 0; for (let i = 0; i < Math.min(best, blocks.length); i++) by += blocks[i].h;
    if (best > blocks.length) by += (best - blocks.length) * 34;
    const yy = sy(by);
    if (yy > 70 && yy < H) { ctx.fillStyle = 'rgba(255,225,77,.6)'; for (let x = 0; x < W; x += 14) ctx.fillRect(x, yy, 8, 2); ctx.fillStyle = C.yel; ctx.font = `11px ${KR}`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(`🏆 내 최고 ${best}층`, 8, yy - 3); }
  }
  // 탑 (흔들흔들은 화면 연출만, 판정은 실제 좌표)
  const amp = (1 - Math.max(0, Math.min(1, margin))) * 10 + Math.abs(wind) * 0.05 + 0.6;
  const n = blocks.length;
  blocks.forEach((b, i) => drawBlock(b, amp * Math.pow((i + 1) / Math.max(1, n), 1.5) * Math.sin(t * 2.4) * S));
  for (const f of fallers) drawBlock(f, 0, 0.9);
  if (falling) drawBlock(falling);
  // UFO + 들고 있는 블록
  if (state === 'play') {
    const ux = held ? sx(held.x) : falling ? sx(falling.x) : W / 2 + Math.sin(ph) * 120 * S, uy = carrierSY();
    if (held) {
      ctx.fillStyle = 'rgba(94,242,255,.18)';
      ctx.beginPath(); ctx.moveTo(ux - 12, uy + 10); ctx.lineTo(ux + 12, uy + 10); ctx.lineTo(ux + held.w * S / 2 + 6, sy(held.y + held.h)); ctx.lineTo(ux - held.w * S / 2 - 6, sy(held.y + held.h)); ctx.fill();
      drawBlock(held);
      // 떨어질 자리 안내선
      ctx.fillStyle = 'rgba(255,255,255,.25)'; for (let y = sy(held.y); y < sy(topY()); y += 10) ctx.fillRect(sx(held.x) - 1, y, 2, 5);
    }
    drawEmoji(ctx, '🛸', ux, uy, 52);
  }
  // 외계인
  if (alien) {
    const ax = sx(alien.x), ay = sy(alien.y);
    drawEmoji(ctx, '👾', ax, ay, 44);
    if (alien.phase === 'wind') {
      ctx.strokeStyle = C.red; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ax, ay, 30 + Math.sin(t * 12) * 3, 0, 6.28); ctx.stroke();
      ctx.font = `12px ${KR}`; ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      pxBox(ctx, ax - 48, ay - 56, 96, 24, '#fff', C.mag, 2); ctx.fillStyle = '#2a1640'; ctx.fillText('찌를 거쥬~', ax, ay - 44);
    }
  }
  for (const p of parts) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); ctx.fillStyle = p.c; ctx.fillRect(sx(p.x) | 0, sy(p.y) | 0, 4, 4); }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of pops) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c; ctx.font = `15px ${KR}`; ctx.fillText(p.txt, Math.max(90, Math.min(W - 90, sx(p.x))), sy(p.y)); }
  ctx.globalAlpha = 1;
  ctx.restore();
  // 바람 표시
  if (Math.abs(wind) > 3) {
    const k = Math.min(1, Math.abs(wind) / 120), dir = Math.sign(wind), wx = W - 70, wy = 96;
    pxBox(ctx, wx - 56, wy - 16, 112, 32, C.panel, C.cyan, 2);
    ctx.fillStyle = C.cyan; ctx.font = `12px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`💨 ${dir > 0 ? '→' : '←'} ${'▮'.repeat(1 + Math.round(k * 4))}`, wx, wy);
  }
  // 균형 경고
  if (state === 'play' && margin < 0.25 && blocks.length > 1 && Math.floor(t * 4) % 2) {
    ctx.fillStyle = C.red; ctx.font = `16px ${KR}`; ctx.textAlign = 'center'; ctx.fillText('⚠ 흔들흔들! 균형이 위험해요', W / 2, H - 30);
  }
  // 구역 안내
  if (toast) {
    const a = Math.min(1, toast.life * 2, (2.6 - toast.life) * 4);
    ctx.globalAlpha = a;
    ctx.font = `13px ${KR}`;
    const land = W > H * 1.2;
    const tw = land ? Math.min(300, W * 0.3) : Math.min(W - 24, 420), lines = wrapText(toast.sub, tw - 24), th = 44 + lines.length * 17;
    const cx = land ? 16 + tw / 2 : W / 2, ty = land ? 84 : Math.min(H * 0.42, H - th - 90);
    pxBox(ctx, cx - tw / 2, ty, tw, th, C.panel, toast.color, 3);
    ctx.fillStyle = toast.color; ctx.font = `17px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(toast.title, cx, ty + 20);
    ctx.fillStyle = C.ink; ctx.font = `13px ${KR}`; lines.forEach((l, i) => ctx.fillText(l, cx, ty + 42 + i * 17));
    ctx.globalAlpha = 1;
  }
  drawTopHUD(ctx, W, { level: zone, sub: `목숨 ${'♥'.repeat(Math.max(0, lives))}${'♡'.repeat(MAX_LIVES - Math.max(0, lives))} · ${floors()}층`, pct: (floors() % 10) / 10, label: `${score.toLocaleString()}점${streak >= 2 ? ` · 연속 ${streak}` : ''}`, color: margin < 0.25 ? C.red : C.lime });
}
function wrapText(text, maxW) {
  const out = []; let line = '';
  for (const w of String(text).split(' ')) { const tl = line ? line + ' ' + w : w; if (line && ctx.measureText(tl).width > maxW) { out.push(line); line = w; } else line = tl; }
  if (line) out.push(line);
  return out;
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  S = Math.max(0.55, Math.min(1.5, Math.min(W / 400, H / 700)));
}
window.addEventListener('resize', resize);
let lastF = performance.now();
function loop(now) {
  const dt = Math.min((now - lastF) / 1000, 0.05); lastF = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
requestAnimationFrame(loop);

window.__game = {
  get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; }, startLevel: () => { if (state !== 'play') newGame(); else enterZone(zone + 1); },
  get state() { return state; }, get blocks() { return blocks; }, get lives() { return lives; }, get score() { return score; }, get held() { return held; }, get falling() { return falling; },
  get margin() { return margin; }, get zone() { return zone; }, get alien() { return alien; }, get streak() { return streak; },
  // 테스트용: 들고 있는 블록을 꼭대기 기준 dx 위치에 고정
  aim(dx) { if (held) held.x = held.lockX = top().x + dx; }, drop, setWind(w) { testWind = w; }, spawnAlien: () => { spawnAlien(); }, shoo,
  setLives(n) { lives = n; }, newGame, checkStable,
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
