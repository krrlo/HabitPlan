// 뚝딱 재봉틀: 바늘은 고정, 천을 끌어서 초크선을 따라 박음질하는 게임
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
const VS = challenge.incoming('sewing');

import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';
import { C, PX, drawSpace, drawPlanet, drawTopHUD, drawTip, pxBox, drawOrbiters, drawFlyers, pixelizeBigs } from '../../js/space.js';
const GAME_ID = 'sewing';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const N = 360;                      // 초크선을 나눈 점의 수
const END = N - 8;                  // 이 지점까지 박으면 완성 (끝점 근처면 충분)
let W = 0, H = 0, DPR = 1;
let state = 'intro';                // intro | play | clear
let level = 1, runScore = 0;
let t = 0, levelTime = 0;
let path = [];                      // 천 좌표계의 초크선 점들 [{x,y,nx,ny}]
let fab = { w: 0, h: 0 };           // 천 크기 (화면보다 크다)
let off = { x: 0, y: 0 };           // 천의 위치 (화면 좌표). 천을 끌면 이 값이 바뀐다.
let pathLen = 0, tol = 22;
let prog = 0;                       // 지금까지 박은 위치(점 인덱스)
let stitches = [];                  // 천 좌표계의 땀들
let lastStitch = null;
let devSum = 0, devCount = 0;       // 정확도 계산용
let chunkDev = 0, chunkCnt = 0, nextMilestone = 0.125;
let drag = null;                    // 천을 끄는 중이면 {x,y}
let sewingUntil = 0, offTrack = false;
const READY = 1.6;                 // 시작 후 천이 움직이기 전까지 준비 시간(초)
const STROKES_PER_SEC = 7;         // 바늘이 1초에 오르내리는 횟수
let strokeCount = 0, movedSinceStroke = false;
const pops = [];                    // 떠오르는 글자와 실밥 조각
const THREAD = ['#ff4fd8', '#ffe14d', '#7dff8a', '#5ef2ff', '#ff8a5c'];
// 이번 판 변수: 레벨 2부터 하나씩 뽑힌다
const MODS = [
  { id: 'wind', icon: '🌬', name: '우주 바람', desc: '천이 옆으로 살랑살랑 밀려요. 버텨서 선을 지키세요!', color: C.cyan, mult: 1.3 },
  { id: 'turbo', icon: '⚡', name: '터보 재봉', desc: '천이 1.4배 빨라요 · 점수 1.5배', color: C.yel, mult: 1.5 },
  { id: 'gold', icon: '✨', name: '황금 실', desc: '반짝이는 구간을 정확히 박으면 보너스 +300', color: C.yel, mult: 1 },
  { id: 'dark', icon: '🌑', name: '정전', desc: '바늘 주변만 보여요 · 점수 1.4배', color: C.mag, mult: 1.4, min: 3 },
  { id: 'pins', icon: '📌', name: '시침핀 지뢰', desc: '선 옆에 꽂힌 핀을 건드리면 -150점', color: C.red, mult: 1.2, min: 3 },
];
let mod = null;
let combo = 0, bestCombo = 0, comboBonus = 0;   // EXCELLENT/GREAT 구간이 이어지면 콤보
let gold = [], goldBonus = 0;                  // 황금 실 구간 [{a,b,sum,cnt,done}]
let pins = [], pinHits = 0, flash = 0;         // 시침핀 [{x,y,hit}]

const vertical = () => H >= W;
// 바늘은 항상 같은 자리에 있다
const needle = () => (vertical() ? { x: W / 2, y: H * 0.42 } : { x: W * 0.3, y: H * 0.52 });
// 바늘 끝이 가리키는 천 위의 점
const tip = () => { const n = needle(); return { x: n.x - off.x, y: n.y - off.y }; };

// ---------- 화면 ----------
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  if (path.length) buildPath(true);
}
window.addEventListener('resize', resize);

// ---------- 초크선 만들기 ----------
function catmull(p0, p1, p2, p3, k) {
  const k2 = k * k, k3 = k2 * k;
  return 0.5 * ((2 * p1) + (-p0 + p2) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k2 + (-p0 + 3 * p1 - 3 * p2 + p3) * k3);
}
let shape = null;                   // 레벨마다 한 번 정한 곡선 모양 (정규화 좌표)
function newShape() {
  const bends = Math.min(3 + level * 2, 14);
  const amp = Math.min(0.16 + level * 0.03, 0.34);
  const pts = [];
  let sign = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i <= bends; i++) {
    pts.push({ u: i / bends, v: 0.5 + sign * amp * (0.6 + Math.random() * 0.4) });
    sign = -sign;
  }
  pts.unshift({ u: -0.1, v: pts[0].v }); pts.push({ u: 1.1, v: pts[pts.length - 1].v });
  shape = pts;
}
function buildPath(keepProgress) {
  const grow = Math.min(1.5 + 0.12 * level, 2.6);          // 레벨이 오를수록 천이 길어진다
  const v = vertical();
  fab = v ? { w: W * 0.94, h: H * grow } : { w: W * grow, h: H * 0.8 };
  const area = v
    ? { x: fab.w * 0.14, y: fab.h * 0.1, w: fab.w * 0.72, h: fab.h * 0.8 }
    : { x: fab.w * 0.1, y: fab.h * 0.15, w: fab.w * 0.8, h: fab.h * 0.7 };
  const raw = [];
  const segs = shape.length - 3;
  for (let i = 0; i < N; i++) {
    const f = (i / (N - 1)) * segs;
    const s = Math.min(segs - 1, Math.floor(f)), k = f - s;
    const a = shape[s], b = shape[s + 1], c = shape[s + 2], d = shape[s + 3];
    const u = Math.max(0, Math.min(1, catmull(a.u, b.u, c.u, d.u, k)));
    const w = catmull(a.v, b.v, c.v, d.v, k);
    raw.push(v ? { x: area.x + w * area.w, y: area.y + u * area.h } : { x: area.x + u * area.w, y: area.y + w * area.h });
  }
  path = raw.map((p, i) => {
    const q = raw[Math.min(N - 1, i + 2)], o = raw[Math.max(0, i - 2)];
    const dx = q.x - o.x, dy = q.y - o.y, l = Math.hypot(dx, dy) || 1;
    return { x: p.x, y: p.y, nx: dx / l, ny: dy / l };
  });
  pathLen = 0;
  for (let i = 1; i < N; i++) pathLen += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  tol = Math.max(13, 24 - level * 1.2) * Math.min(1.25, Math.max(0.8, Math.min(W, H) / 400));
  if (!keepProgress) { prog = 0; stitches = []; lastStitch = null; }
  if (state === 'play' && !keepProgress) placeExtras();
  else if (keepProgress && pins.length) { const old = pins; placeExtras(); pins.forEach((p, i) => { p.hit = old[i]?.hit; }); }
  const n = needle(), p = path[keepProgress ? prog : 0];
  off = { x: n.x - p.x, y: n.y - p.y };                     // 바늘 밑에 시작점(또는 현재 위치)이 오도록
}

// ---------- 흐름 ----------
function startLevel() {
  state = 'play';
  levelTime = 0; prog = 0; stitches = []; lastStitch = null;
  devSum = devCount = chunkDev = chunkCnt = 0; nextMilestone = 0.125;
  pops.length = 0; offTrack = false; drag = null; movedSinceStroke = false; strokeCount = Math.floor(t * STROKES_PER_SEC + 0.5);
  combo = 0; comboBonus = 0; goldBonus = 0; pinHits = 0; flash = 0;
  mod = shell.pickMod(MODS, level);
  newShape(); buildPath(false);
  $('intro').hidden = true; $('clear').hidden = true;
  if (mod) shell.showMod(mod, level);
  else shell.banner(`LV.${String(level).padStart(2, '0')}`, level === 1 ? '천을 끌어서 선을 바늘 밑에!' : '선 가운데를 따라가요', { kicker: 'STAGE START', ms: 1500 });
  sound.play('whoosh');
}
// 황금 구간과 시침핀은 초크선이 정해진 뒤에 놓는다
function placeExtras() {
  gold = []; pins = [];
  if (mod?.id === 'gold') {
    for (const c of [0.25, 0.55, 0.8]) { const a = Math.floor(c * N), b = a + 28; gold.push({ a, b, sum: 0, cnt: 0, done: false }); }
  }
  if (mod?.id === 'pins') {
    const k = 3 + Math.min(4, level - 2);
    for (let i = 0; i < k; i++) {
      const idx = Math.floor((0.15 + 0.75 * (i + 0.5) / k) * N), P = path[idx], side = i % 2 ? 1 : -1;
      const d = tol * 1.25;
      pins.push({ x: P.x - P.ny * d * side, y: P.y + P.nx * d * side, hit: false, idx });
    }
  }
}

function finishLevel() {
  state = 'clear'; drag = null;
  const acc = devCount ? devSum / devCount : 0;
  const stars = acc >= 0.8 ? 3 : acc >= 0.6 ? 2 : 1;
  const par = pathLen / 140 + 6;
  const base = Math.round(acc * 800) + stars * 300 + level * 200 + Math.max(0, Math.round((par - levelTime) * 10));
  const gain = Math.max(0, Math.round(base * (mod?.mult || 1)) + comboBonus + goldBonus - pinHits * 150);
  runScore += gain;
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  const extra = [mod ? `${mod.icon} ${mod.name} ×${mod.mult}` : '', bestCombo > 1 ? `최대 콤보 ${bestCombo}` : '', goldBonus ? `황금 +${goldBonus}` : '', pinHits ? `핀 ${pinHits}번 −${pinHits * 150}` : ''].filter(Boolean).join(' · ');
  $('clear-msg').innerHTML = `정확도 ${Math.round(acc * 100)}% · ${levelTime.toFixed(1)}초${extra ? `<br><small>${extra}</small>` : ''}`;
  sound.play('win');
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const coins = profile.record('sewing', { cleared: true, level, time: levelTime, par, timeLeft: undefined, acc: acc, gain });
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs();
  shell.best(runScore, $('score-box'));
  const n = needle();
  for (let i = 0; i < 20; i++) {
    pops.push({ kind: 'bit', x: n.x, y: n.y, vx: (Math.random() - .5) * 400, vy: -150 - Math.random() * 300, life: 1.2, c: THREAD[i % 5] });
  }
  recordScore();
  setTimeout(() => { if (state === 'clear') $('clear').hidden = false; }, 700);
}

async function recordScore() {
  const rec = $('rec');
  rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) {
    rec.innerHTML = '로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/sewing/index.html">로그인하기</a>';
    return;
  }
  rec.textContent = '랭킹에 기록하는 중…';
  try {
    await backend.submitScore(GAME_ID, runScore);
    rec.className = 'rec ok';
    rec.textContent = '🏆 랭킹에 기록했어요!';
  } catch (err) {
    rec.className = 'rec bad';
    rec.textContent = `기록하지 못했어요 (${err.message})`;
  }
}

function showVs() {
  const u = backend.configured && backend.user();
  challenge.resultBox($('vsbox'), 'sewing', '뚝딱 재봉틀', VS, runScore, level, u ? u.nickname : '');
}
challenge.showBanner(document.querySelector('#intro .card'), VS);

function showWho() {
  const w = $('who');
  const u = backend.configured ? backend.user() : null;
  if (!backend.configured) w.textContent = '';
  else w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/sewing/index.html">로그인하면 랭킹에 기록돼요</a>';
  if (u) w.querySelector('b').textContent = u.nickname;
}
pixelizeBigs();
showWho();

$('start').onclick = () => { level = 1; runScore = 0; bestCombo = 0; startLevel(); };
shell.init({ buddy: 'tr',
  game: GAME_ID, track: 'cozy', countdown: true,
  isPlaying: () => state === 'play',
  onRestart: () => startLevel(),
  restartLabel: '이 천 다시 박기',
  info: () => `LV.${level} · 박음질 ${Math.round(Math.min(1, prog / END) * 100)}%${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { startLevel(); };

// ---------- 입력: 누른 채 끌면 천이 따라 움직인다 (마우스, 터치 공통) ----------
function moveFabric(dx, dy) {
  const n = needle();
  off.x = Math.min(n.x, Math.max(n.x - fab.w, off.x + dx));    // 바늘이 천 밖으로 나가지 않게
  off.y = Math.min(n.y, Math.max(n.y - fab.h, off.y + dy));
  sew();
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  drag = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('grabbing');
});
canvas.addEventListener('pointermove', e => {
  if (!drag || state !== 'play') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag = { x: e.clientX, y: e.clientY };
  moveFabric(dx, dy);
});
const release = () => { drag = null; canvas.classList.remove('grabbing'); };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// 천이 움직일 때마다: 바늘 끝이 초크선에서 얼마나 떨어졌는지 보고 앞으로 박는다
function nearest() {
  const q = tip();
  const lo = Math.max(0, prog - 3), hi = Math.min(N - 1, prog + 70);
  let best = -1, bd = Infinity;
  for (let i = lo; i <= hi; i++) {
    const d = Math.hypot(q.x - path[i].x, q.y - path[i].y);
    if (d < bd) { bd = d; best = i; }
  }
  return { best, bd, q };
}

function sew() {
  if (state !== 'play') return;
  const { best, bd, q } = nearest();
  const was = offTrack;
  offTrack = bd > tol * 2;
  if (offTrack && !was) { sound.play('wrong'); if (combo >= 2) combo = 0; }
  for (const pn of pins) {
    if (pn.hit || Math.hypot(q.x - pn.x, q.y - pn.y) > 13) continue;
    pn.hit = true; pinHits++; flash = 0.35; combo = 0; sound.play('crack');
    const n = needle(); pops.push({ kind: 'text', x: n.x + 40, y: n.y - 40, vx: 0, vy: -50, life: 1.1, txt: '콕! −150', c: C.red, size: 13 });
    if (navigator.vibrate) try { navigator.vibrate(40); } catch {}
  }
  if (offTrack || best <= prog) return;
  const target = Math.min(best, prog + 28);
  const q2 = Math.max(0, 1 - bd / tol / 2);            // 가운데 1, 가장자리 0
  const steps = target - prog;
  devSum += q2 * steps; devCount += steps; chunkDev += q2 * steps; chunkCnt += steps;
  for (const g of gold) {
    if (g.done || target <= g.a || prog >= g.b) continue;
    const k = Math.min(target, g.b) - Math.max(prog, g.a); g.sum += q2 * k; g.cnt += k;
    if (target >= g.b) {
      g.done = true;
      const n = needle(), ok = g.cnt && g.sum / g.cnt > 0.55;
      if (ok) { goldBonus += 300; sound.play('achieve'); for (let i = 0; i < 14; i++) pops.push({ kind: 'bit', x: n.x, y: n.y, vx: (Math.random() - .5) * 380, vy: -120 - Math.random() * 260, life: 1, c: C.yel }); }
      else sound.play('wrong');
      pops.push({ kind: 'text', x: n.x, y: n.y - 70, vx: 0, vy: -50, life: 1.2, txt: ok ? 'GOLD +300' : 'GOLD MISS', c: ok ? C.yel : C.dim, size: 13 });
    }
  }
  prog = target;
  sewingUntil = t + 0.12;
  movedSinceStroke = true;
  if (prog / END >= nextMilestone) {
    const avg = chunkCnt ? chunkDev / chunkCnt : 0;
    const [txt, col] = avg > 0.82 ? ['EXCELLENT!', C.cyan] : avg > 0.62 ? ['GREAT!', C.lime] : avg > 0.4 ? ['GOOD', C.yel] : ['OOPS', C.red];
    const n = needle();
    if (avg > 0.62) { combo++; bestCombo = Math.max(bestCombo, combo); comboBonus += (avg > 0.82 ? 80 : 40) * combo; sound.play(avg > 0.82 ? 'star' : 'pop'); }
    else { if (combo >= 2) pops.push({ kind: 'text', x: n.x, y: n.y - 150, vx: 0, vy: -30, life: 1, txt: 'COMBO BREAK', c: C.red, size: 11 }); combo = 0; sound.play(avg > 0.4 ? 'tap' : 'drop'); }
    pops.push({ kind: 'text', x: n.x, y: n.y - 120, vx: 0, vy: -40, life: 1.1, txt, c: col });
    if (combo >= 2) pops.push({ kind: 'text', x: n.x, y: n.y - 96, vx: 0, vy: -40, life: 1.1, txt: `COMBO ×${combo}`, c: C.mag, size: 12 });
    chunkDev = chunkCnt = 0; nextMilestone += 0.125;
  }
  if (prog >= END) finishLevel();
}

// ---------- 갱신 ----------
function update(dt) {
  t += dt;
  if (state === 'play') {
    levelTime += dt;
    if (levelTime > READY) {
      const { bd } = nearest();
      if (bd <= tol * 2) {
        // 천은 곡선을 알아서 따라가지 않고, 곧게(세로 화면은 위로, 가로 화면은 왼쪽으로) 밀려간다.
        // 곡선 구간에서는 사용자가 천을 옆으로 끌어서 선을 맞춰야 한다.
        const spd = Math.min(60 + level * 10, 150) * Math.min(1.3, Math.max(0.8, Math.min(W, H) / 400)) * (mod?.id === 'turbo' ? 1.4 : 1);
        const n = needle();
        if (vertical()) off.y = Math.min(n.y, Math.max(n.y - fab.h, off.y - spd * dt));
        else off.x = Math.min(n.x, Math.max(n.x - fab.w, off.x - spd * dt));
      }
      if (mod?.id === 'wind') {
        // 바람: 진행 방향과 직각으로 천이 천천히 흔들리며 밀린다
        const w = Math.sin(levelTime * 0.9) * (38 + level * 4) * dt, n = needle();
        if (vertical()) off.x = Math.min(n.x, Math.max(n.x - fab.w, off.x + w));
        else off.y = Math.min(n.y, Math.max(n.y - fab.h, off.y + w));
      }
      sew();
    }
    if (flash > 0) flash -= dt;
    const strokes = Math.floor(t * STROKES_PER_SEC + 0.5);   // 위상 0.5 = 바늘이 가장 아래
    if (strokes !== strokeCount) {
      strokeCount = strokes;
      if (movedSinceStroke && !offTrack) {                    // 천이 움직인 만큼, 선 위에서만 박힌다
        const q = tip();
        stitches.push({ x: q.x, y: q.y, a: Math.atan2(path[Math.min(prog, N - 1)].ny, path[Math.min(prog, N - 1)].nx) });
        sound.tone(1900 + (strokes % 2) * 200, 0.018, { type: 'square', vol: 0.12 });
      }
      movedSinceStroke = false;
    }
  }
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.life -= dt;
    if (p.life <= 0) { pops.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'bit') p.vy += 700 * dt;
  }
}

// ---------- 그리기 ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

const SEW_PLANETS = [
  { x: 0.86, y: 0.86, r: 40, ax: 14, ay: 10, sp: 0.3, ph: 0, body: '#7dff8a', shade: '#2f9e6a', ring: C.mag },
  { x: 0.12, y: 0.12, r: 22, ax: 16, ay: 12, sp: 0.45, ph: 2, body: '#ff8a5c', shade: '#b8406a', ring: null },
  { x: 0.9, y: 0.25, r: 12, ax: 20, ay: 20, sp: 0.6, ph: 4, body: '#b18cff', shade: '#5b3bb8', ring: C.yel },
];
function drawTable() {
  drawSpace(ctx, W, H, t, 0.016, { shootEvery: 1.3 });
  drawOrbiters(ctx, W, H, t, SEW_PLANETS);
  drawFlyers(ctx, W, H, t, 0.016, 8);
}

// 천 (끌면 움직인다) — 안에 초크선, 땀이 같이 그려진다
function drawFabric() {
  ctx.save();
  ctx.translate(off.x, off.y);
  ctx.save();
  ctx.shadowColor = 'rgba(94,242,255,.35)'; ctx.shadowBlur = 28;
  ctx.fillStyle = '#1b1650'; roundRect(0, 0, fab.w, fab.h, 4); ctx.fill();
  ctx.restore();
  roundRect(0, 0, fab.w, fab.h, 4); ctx.clip();
  // 올 무늬 (화면에 보이는 부분만)
  ctx.strokeStyle = 'rgba(94,242,255,.08)'; ctx.lineWidth = 1;
  const x0 = Math.max(0, Math.floor(-off.x / 9) * 9), x1 = Math.min(fab.w, -off.x + W);
  const y0 = Math.max(0, Math.floor(-off.y / 9) * 9), y1 = Math.min(fab.h, -off.y + H);
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 9) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
  for (let y = y0; y <= y1; y += 9) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,79,216,.6)'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2;   // 가장자리 박음선
  roundRect(10, 10, fab.w - 20, fab.h - 20, 2); ctx.stroke(); ctx.setLineDash([]);
  drawGuide();
  drawExtras();
  drawStitches();
  ctx.restore();
}
function drawExtras() {
  for (const g of gold) {
    ctx.save();
    tracePath(g.a, Math.min(N - 1, g.b));
    ctx.lineCap = 'round';
    ctx.strokeStyle = g.done ? (g.cnt && g.sum / g.cnt > 0.55 ? 'rgba(255,225,77,.55)' : 'rgba(154,147,201,.25)') : `rgba(255,225,77,${0.35 + 0.25 * Math.sin(t * 6)})`;
    ctx.lineWidth = tol * 1.6; ctx.stroke();
    ctx.restore();
  }
  for (const pn of pins) {
    ctx.save(); ctx.translate(pn.x, pn.y);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(2, 3, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d6dbe3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, 9); ctx.stroke();
    ctx.fillStyle = pn.hit ? '#666' : C.red; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-3, -3, 2, 2);
    if (!pn.hit) { ctx.strokeStyle = `rgba(255,92,122,${0.3 + 0.3 * Math.sin(t * 5)})`; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
}
// 정전: 바늘 주변만 밝게
function drawDark() {
  if (mod?.id !== 'dark' || state !== 'play') return;
  const n = needle(), r = Math.max(110, Math.min(W, H) * 0.3);
  const g = ctx.createRadialGradient(n.x, n.y - 30, r * 0.35, n.x, n.y - 30, r);
  g.addColorStop(0, 'rgba(4,3,14,0)'); g.addColorStop(1, 'rgba(4,3,14,.94)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

function tracePath(from, to) {
  ctx.beginPath();
  ctx.moveTo(path[from].x, path[from].y);
  for (let i = from + 1; i <= to; i++) ctx.lineTo(path[i].x, path[i].y);
}

function drawGuide() {
  if (!path.length) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  tracePath(0, N - 1);                                              // 넓은 허용 범위
  ctx.strokeStyle = 'rgba(94,242,255,.10)'; ctx.lineWidth = tol * 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(94,242,255,.22)'; ctx.lineWidth = tol * 2.2; ctx.stroke();
  tracePath(0, N - 1);                                              // 초크 가운데 선
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = C.cyan;                                        // 시작점
  ctx.beginPath(); ctx.arc(path[0].x, path[0].y, 8, 0, Math.PI * 2); ctx.fill();
  const e = path[N - 1];                                            // 끝 깃발
  ctx.fillStyle = C.mag;
  ctx.beginPath(); ctx.arc(e.x, e.y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '11px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('끝', e.x, e.y + 1);
}

function drawStitches() {
  const col = THREAD[(level - 1) % THREAD.length];
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (const s of stitches) {
    const c = Math.cos(s.a) * 5, d = Math.sin(s.a) * 5;
    ctx.moveTo(s.x - c, s.y - d + 1.5); ctx.lineTo(s.x + c, s.y + d + 1.5);
  }
  ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  ctx.beginPath();
  for (const s of stitches) {
    const c = Math.cos(s.a) * 5, d = Math.sin(s.a) * 5;
    ctx.moveTo(s.x - c, s.y - d); ctx.lineTo(s.x + c, s.y + d);
  }
  ctx.stroke();
}

// 고정된 재봉틀 바늘
function drawMachine() {
  const n = needle();
  const phase = (t * STROKES_PER_SEC) % 1;
  const d = state === 'intro' ? 0 : (1 - Math.cos(phase * Math.PI * 2)) / 2;   // 0 = 위, 1 = 천을 찌른 순간
  const tipY = n.y - 24 + d * 26;                                              // 바늘 끝 높이
  const x = n.x, y = n.y;
  // 재봉틀 머리와 바늘대
  const g = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
  g.addColorStop(0, '#9aa3ad'); g.addColorStop(.5, '#f1f4f7'); g.addColorStop(1, '#8c959f');
  pxBox(ctx, x - 37, y - 153, 74, 70, '#111', '#111', 3);
  pxBox(ctx, x - 34, y - 150, 68, 64, '#7a5cff', C.cyan, 3);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - 26, y - 142, 20, 8);
  ctx.fillStyle = C.yel; ctx.fillRect(x + 10, y - 126, 16, 16);   // 손잡이 바퀴
  ctx.fillStyle = '#111'; ctx.fillRect(x + 16, y - 120, 4, 4);
  ctx.fillStyle = g; ctx.fillRect(x - 5, y - 88, 10, tipY - 34 - (y - 88));
  // 누름발
  ctx.fillStyle = '#6b7280'; roundRect(x - 16, y - 16, 32, 8, 3); ctx.fill();
  ctx.fillStyle = '#4b5563'; ctx.fillRect(x - 14, y - 9, 28, 4);
  // 바늘
  ctx.strokeStyle = offTrack ? '#ef4444' : '#e5e7eb'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, tipY - 34); ctx.lineTo(x, tipY + 2); ctx.stroke();
  // 바늘 끝 표시 (지금 박히는 자리)
  ctx.strokeStyle = offTrack ? C.red : C.cyan; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y + 4, 9 + d * 2, 0, Math.PI * 2); ctx.stroke();
  if (offTrack && state === 'play') {
    ctx.fillStyle = C.red; ctx.font = '14px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('선으로 돌아와요!', x, y + 34);
  }
}

// 천을 끌어야 할 방향을 알려주는 화살표 (초반 레벨) 와 시작 카운트다운
function drawHint() {
  if (state !== 'play') return;
  const n = needle();
  if (levelTime < READY) {
    ctx.fillStyle = C.yel; ctx.font = `16px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`READY ${Math.ceil(READY - levelTime)}`, n.x, n.y + 74);
    return;
  }
  if (level > 3) return;
  const { best, bd, q } = nearest();
  if (bd < tol * 0.8) return;
  const P = path[best];
  const dx = q.x - P.x, dy = q.y - P.y, l = Math.hypot(dx, dy) || 1;   // 천을 이 방향으로 끌면 선이 바늘 밑으로 온다
  const ux = dx / l, uy = dy / l, k = (Math.sin(t * 8) + 1) / 2;
  const cx = n.x + ux * (46 + k * 10), cy = n.y + uy * (46 + k * 10) + 6;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(uy, ux));
  ctx.fillStyle = offTrack ? C.red : C.yel;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -12); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPops() {
  for (const p of pops) {
    if (p.kind === 'text') {
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.font = `${p.size || 16}px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 6; ctx.strokeStyle = '#07061a'; ctx.strokeText(p.txt, p.x, p.y);
      ctx.fillStyle = p.c; ctx.fillText(p.txt, p.x, p.y);
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 10, 3);
      ctx.globalAlpha = 1;
    }
  }
}

function drawHUD() {
  if (state === 'intro') return;
  const acc = devCount ? devSum / devCount : 1;
  const pct = state === 'clear' ? 1 : Math.min(1, prog / END);
  drawTopHUD(ctx, W, { level, sub: `${levelTime.toFixed(0)}초 · ${runScore.toLocaleString()}점`, pct, label: `${combo >= 2 ? `🔥${combo} · ` : ''}${mod ? mod.icon + ' ' : ''}박음질 ${Math.round(pct * 100)}% · 정확도 ${Math.round(acc * 100)}%`, color: C.lime });
  if (state === 'play' && levelTime < 8 && prog < 40) drawTip(ctx, W, H - 54, '천을 끌어서 선을 바늘 밑에 맞추세요!');
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawTable();
  drawFabric();
  drawHint();
  drawDark();
  drawMachine();
  drawPops();
  drawHUD();
  if (flash > 0) { ctx.fillStyle = `rgba(255,92,122,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
newShape(); buildPath(false);        // 시작 화면 뒤에도 천이 보이도록
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = {
  get state() { return state; }, get level() { return level; }, get runScore() { return runScore; },
  get path() { return path; }, get prog() { return prog; }, get tol() { return tol; },
  get off() { return { x: off.x, y: off.y }; }, get stitchCount() { return stitches.length; }, get offTrack() { return offTrack; },
  get t() { return t; }, get mod() { return mod; }, setMod(id) { mod = MODS.find(m => m.id === id) || null; placeExtras(); }, get pins() { return pins; }, get combo() { return combo; },
  get steer() { const { best, q } = nearest(); return { dx: q.x - path[best].x, dy: q.y - path[best].y }; }, get needle() { return needle(); },
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('../../sw.js').catch(() => {});
}
