// 우주 대칭 퍼즐: 조각 몇 개를 옮기고 돌려서 선대칭 도형을 만드는 게임 (데블스 플랜 유배지 매치 '대칭 퍼즐'에서 아이디어)
//
// 좌표계: 한 칸을 6으로 나눈 정수 좌표. 칸 하나는 대각선 두 개로 나뉜 삼각형 4개(위/오른쪽/아래/왼쪽)로 되어 있고,
// 각 삼각형을 무게중심 좌표로 표시한다. 칸 (cx,cy) 안에서 위=(3,1) 오른쪽=(5,3) 아래=(3,5) 왼쪽=(1,3).
// 이렇게 하면 90° 회전과 거울 반사가 모두 정수 계산으로 딱 떨어져서 45° 사선 조각과 구멍까지 정확히 판정할 수 있다.
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, PX, drawSpace, drawTopHUD, drawTip, drawOrbiters, pixelizeBigs, setPixelEmoji, drawEmoji } from '../../js/space.js';

import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';
const GAME_ID = 'symmetry';
// 이번 판 변수 (mod 라는 이름은 아래 나머지 함수가 쓰고 있어서 rule)
const RULES = [
  { id: 'speed', icon: '⏱', name: '스피드 퍼즐', desc: '제한 시간이 35% 줄어요 · 점수 1.5배', color: '#ffe14d', mult: 1.5 },
  { id: 'anchor', icon: '⚓', name: '닻 조각', desc: '한 조각이 바닥에 박혀서 안 움직여요. 나머지를 맞춰요 · 1.2배', color: '#5ef2ff', mult: 1.2 },
  { id: 'chaos', icon: '🌀', name: '뒤죽박죽', desc: '가끔 조각 하나가 제멋대로 돌아가요 · 1.3배', color: '#ff4fd8', mult: 1.3, min: 3 },
  { id: 'nohint', icon: '🙈', name: '힌트 없음', desc: '이번 판은 힌트를 못 써요 · 점수 1.4배', color: '#ff5c7a', mult: 1.4 },
  { id: 'extra', icon: '🧩', name: '조각 추가', desc: '조각이 더 많고 복잡해요 · 1.3배', color: '#7dff8a', mult: 1.3, min: 3 },
];
let rule = null, nextRule = null, chaosT = 0, warnSec = 0, wasLinked = false;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

// ---------- 삼각형 좌표 도구 ----------
const U = 6;
const key = (x, y) => x + ',' + y;
const unkey = k => k.split(',').map(Number);
const mod = (a, n) => ((a % n) + n) % n;
const isQuarter = (x, y) => { const a = mod(x, U), b = mod(y, U); return (a === 3 && (b === 1 || b === 5)) || (b === 3 && (a === 1 || a === 5)); };
const NB = [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [2, -2], [-2, 2], [-2, -2]];
function neighbors(x, y) { const out = []; for (const [dx, dy] of NB) if (isQuarter(x + dx, y + dy)) out.push([x + dx, y + dy]); return out; }
function outward(x, y) {          // 삼각형이 칸 중심에서 바깥으로 향하는 방향
  const a = mod(x, U), b = mod(y, U);
  return b === 1 ? [0, -1] : b === 5 ? [0, 1] : a === 5 ? [1, 0] : [-1, 0];
}
const rotCW = ([x, y]) => [-y, x];
function normalize(pts) {          // 가장 왼쪽 위 칸이 (0,0)이 되게 칸 단위로 옮긴다
  let mx = Infinity, my = Infinity;
  for (const [x, y] of pts) { mx = Math.min(mx, Math.floor(x / U)); my = Math.min(my, Math.floor(y / U)); }
  return pts.map(([x, y]) => [x - mx * U, y - my * U]);
}
function rotate(pts, r) { let p = pts; for (let i = 0; i < r; i++) p = p.map(rotCW); return normalize(p); }
function cellBox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { const cx = Math.floor(x / U), cy = Math.floor(y / U); x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy); }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function connected(set) {
  if (!set.size) return false;
  const start = set.values().next().value, seen = new Set([start]), st = [start];
  while (st.length) { const [x, y] = unkey(st.pop()); for (const [nx, ny] of neighbors(x, y)) { const k = key(nx, ny); if (set.has(k) && !seen.has(k)) { seen.add(k); st.push(k); } } }
  return seen.size === set.size;
}
// 선대칭인지: 세로/가로/두 대각선 축 중 하나라도 맞으면 그 축을 돌려준다 (점대칭은 인정 안 함)
function symmetryAxis(set) {
  const pts = [...set].map(unkey);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, d0 = Infinity, d1 = -Infinity, s0 = Infinity, s1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); d0 = Math.min(d0, y - x); d1 = Math.max(d1, y - x); s0 = Math.min(s0, x + y); s1 = Math.max(s1, x + y); }
  const tests = [
    ['v', (x, y) => [x0 + x1 - x, y], (x0 + x1) / 2],
    ['h', (x, y) => [x, y0 + y1 - y], (y0 + y1) / 2],
    ['d', (x, y) => [y - (d0 + d1) / 2, x + (d0 + d1) / 2], (d0 + d1) / 2],   // y = x + b
    ['a', (x, y) => [(s0 + s1) / 2 - y, (s0 + s1) / 2 - x], (s0 + s1) / 2],   // y = -x + c
  ];
  for (const [type, f, c] of tests) if (pts.every(([x, y]) => set.has(key(...f(x, y))))) return { type, c };
  return null;
}

// ---------- 퍼즐 만들기 ----------
// 왼쪽 절반을 무작위로 키우고 거울로 복사 → 대칭 도형. 이걸 조각으로 자른 뒤 각각 돌려서 흩어 놓는다.
const COLORS = [['#5ef2ff', '#1c7f93'], ['#ff5cc8', '#8e2a72'], ['#ffe14d', '#8f7a12'], ['#7dff6b', '#2f8a25']];
function difficulty(lv) {
  return {
    halfQ: Math.min(18 + lv * 3, 44),                 // 왼쪽 절반의 삼각형 수
    hw: lv < 4 ? 3 : 4, rows: lv < 3 ? 5 : lv < 7 ? 6 : 7,
    fill: Math.max(0.5, 0.9 - lv * 0.05),             // 칸을 통째로 채울 확률 (낮을수록 사선이 많다)
    k: lv < 6 ? 3 : 4,                                 // 조각 수
  };
}
function genShape(d) {
  const { halfQ, hw, rows, fill } = d;
  const inside = (x, y) => x > 0 && x < U * hw && y > 0 && y < U * rows;
  const left = new Set();
  const r0 = Math.floor(Math.random() * rows);
  const frontier = [[U * (hw - 1) + 5, U * r0 + 3]];   // 축에 닿는 삼각형에서 시작
  const add = (x, y) => {
    const k = key(x, y); if (left.has(k)) return;
    left.add(k);
    for (const n of neighbors(x, y)) if (inside(...n) && !left.has(key(...n))) frontier.push(n);
  };
  while (left.size < halfQ && frontier.length) {
    const i = Math.floor(Math.random() * frontier.length);
    const [x, y] = frontier.splice(i, 1)[0];
    if (left.has(key(x, y))) continue;
    add(x, y);
    if (Math.random() < fill) {                          // 같은 칸의 나머지 삼각형도 채우기
      const cx = Math.floor(x / U) * U, cy = Math.floor(y / U) * U;
      for (const [a, b] of [[3, 1], [5, 3], [3, 5], [1, 3]]) if (left.size < halfQ + 3) add(cx + a, cy + b);
    }
  }
  const full = new Set(left);
  for (const k of left) { const [x, y] = unkey(k); full.add(key(2 * U * hw - x, y)); }
  return full;
}
function partition(full, k) {
  const all = [...full];
  const owner = new Map();
  const seeds = [all[Math.floor(Math.random() * all.length)]];
  while (seeds.length < k) {                             // 서로 멀리 떨어진 시작점
    const cand = all.filter(p => !seeds.includes(p)).map(p => { const [x, y] = unkey(p); return [p, Math.min(...seeds.map(s => { const [a, b] = unkey(s); return Math.hypot(a - x, b - y); }))]; });
    cand.sort((a, b) => b[1] - a[1]);
    seeds.push(cand[Math.floor(Math.random() * Math.min(4, cand.length))][0]);
  }
  const parts = seeds.map((s, i) => { owner.set(s, i); return [s]; });
  let guard = 0;
  while (owner.size < all.length && guard++ < 20000) {
    const order = parts.map((p, i) => i).sort((a, b) => parts[a].length - parts[b].length + (Math.random() - 0.5) * 3);
    let grew = false;
    for (const i of order) {
      const cand = [], sib = [];
      for (const p of parts[i]) {
        const [x, y] = unkey(p);
        for (const n of neighbors(x, y)) {
          const nk = key(...n);
          if (!full.has(nk) || owner.has(nk)) continue;
          cand.push(nk);
          if (Math.floor(n[0] / U) === Math.floor(x / U) && Math.floor(n[1] / U) === Math.floor(y / U)) sib.push(nk);
        }
      }
      if (!cand.length) continue;
      const pool = sib.length && Math.random() < 0.85 ? sib : cand;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      owner.set(pick, i); parts[i].push(pick);
      grew = true; break;
    }
    if (!grew) break;
  }
  if (owner.size < all.length) return null;
  if (parts.some(p => p.length < all.length * 0.17)) return null;
  return parts;
}
function genPuzzle(lv) {
  const d = difficulty(lv);
  for (let tries = 0; tries < 200; tries++) {
    const full = genShape(d);
    if (full.size < d.halfQ * 1.6) continue;
    const parts = partition(full, d.k);
    if (!parts) continue;
    // 조각 하나만 돌리지 않은 채로 놓여 있으면 너무 쉬우니 모두 돌린다 (0이 하나쯤은 섞여도 됨)
    const rots = parts.map(() => Math.floor(Math.random() * 4));
    if (rots.filter(r => r === 0).length > 1) continue;
    return parts.map((p, i) => {
      const pts = p.map(unkey);
      const box = cellBox(pts);
      const base = normalize(pts);                         // 회전 0 = 정답 방향
      return { base, rot: rots[i], solX: box.x0, solY: box.y0, gx: 0, gy: 0, color: COLORS[i % COLORS.length] };
    });
  }
  return null;
}
const firstPiece = () => pieces.find(p => p.color === COLORS[0]) || pieces[0];
const piecePts = p => rotate(p.base, p.rot).map(([x, y]) => [x + p.gx * U, y + p.gy * U]);

// ---------- 소리 ----------
let audio = null;
function initAudio() { if (!audio) audio = sound.context(); }
function beep(f, d = 0.08, type = 'square', v = 0.05) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(v, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + d);
  o.connect(g).connect(sound.out()); o.start(); o.stop(audio.currentTime + d);
}
const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.14, 'square', 0.06), i * 90));

// ---------- 상태 ----------
let W = 0, H = 0, DPR = 1, cs = 32, cols = 10, rows = 12, bx0 = 0, by0 = 0;
let state = 'intro', level = 1, runScore = 0, t = 0, levelTime = 0, hintsUsed = 0;
let pieces = [], drag = null, solved = null, ghost = 0, frameDt = 0.016, over = false;
const particles = [];
const timeLimit = () => Math.round((80 + pieces.length * 12 - Math.min(level, 10) * 2) * (rule?.id === 'speed' ? 0.65 : 1));

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const top = 84, bottom = 76;
  cs = Math.max(20, Math.min(46, Math.floor(Math.min((W - 16) / 11, (H - top - bottom) / 13))));
  cols = Math.floor((W - 16) / cs); rows = Math.floor((H - top - bottom) / cs);
  bx0 = Math.round((W - cols * cs) / 2); by0 = top + Math.round((H - top - bottom - rows * cs) / 2);
  for (const p of pieces) clampPiece(p);
}
window.addEventListener('resize', resize);

function clampPiece(p) {
  const b = cellBox(rotate(p.base, p.rot));
  p.gx = Math.max(0, Math.min(cols - b.w, p.gx));
  p.gy = Math.max(0, Math.min(rows - b.h, p.gy));
}
function overlapsAny(p, others) {
  const mine = new Set(piecePts(p).map(([x, y]) => key(Math.floor(x / U), Math.floor(y / U))));
  for (const o of others) for (const [x, y] of piecePts(o)) {
    const cx = Math.floor(x / U), cy = Math.floor(y / U);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (mine.has(key(cx + dx, cy + dy))) return true;   // 한 칸 띄워서
  }
  return false;
}
function scatter() {
  const placed = [];
  for (const p of pieces) {
    const b = cellBox(rotate(p.base, p.rot));
    let ok = false;
    for (let i = 0; i < 400 && !ok; i++) {
      p.gx = Math.floor(Math.random() * Math.max(1, cols - b.w + 1));
      p.gy = Math.floor(Math.random() * Math.max(1, rows - b.h + 1));
      ok = !overlapsAny(p, placed);
    }
    clampPiece(p); placed.push(p);
  }
}

// ---------- 흐름 ----------
function startLevel() {
  rule = nextRule ? RULES.find(m => m.id === nextRule) : shell.pickMod(RULES, level); nextRule = null;
  pieces = genPuzzle(rule?.id === 'extra' ? level + 2 : level) || genPuzzle(1);
  if (rule?.id === 'anchor') anchorPiece(); else scatter();
  chaosT = 9; warnSec = 0; wasLinked = false;
  state = 'play'; levelTime = 0; hintsUsed = 0; solved = null; ghost = 0; drag = null;
  particles.length = 0;
  $('intro').hidden = true; $('clear').hidden = true; $('hint').hidden = rule?.id === 'nohint'; $('hint').disabled = false;
  if (rule) shell.showMod(rule, level);
  else shell.banner(`LV.${String(level).padStart(2, '0')}`, `조각 ${pieces.length}개로 대칭 도형 만들기`, { kicker: 'STAGE START', ms: 1600 });
  sound.play('whoosh');
}
// 닻 조각: 정답 모양이 판 안에 들어가는 자리를 하나 골라, 그 자리에 조각 하나를 박아 둔다
function anchorPiece() {
  const a = pieces[pieces.length - 1];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pieces) { const b = cellBox(rotate(p.base, 0)); x0 = Math.min(x0, p.solX); y0 = Math.min(y0, p.solY); x1 = Math.max(x1, p.solX + b.w); y1 = Math.max(y1, p.solY + b.h); }
  const ox = Math.floor(Math.random() * Math.max(1, cols - (x1 - x0) + 1)) - x0, oy = Math.floor(Math.random() * Math.max(1, rows - (y1 - y0) + 1)) - y0;
  a.rot = 0; a.gx = ox + a.solX; a.gy = oy + a.solY; a.locked = true; clampPiece(a);
  const placed = [a];
  for (const p of pieces) {
    if (p === a) continue;
    const b = cellBox(rotate(p.base, p.rot));
    let ok = false;
    for (let i = 0; i < 400 && !ok; i++) { p.gx = Math.floor(Math.random() * Math.max(1, cols - b.w + 1)); p.gy = Math.floor(Math.random() * Math.max(1, rows - b.h + 1)); ok = !overlapsAny(p, placed); }
    clampPiece(p); placed.push(p);
  }
}

function check() {
  const owner = new Map();
  for (let i = 0; i < pieces.length; i++) for (const [x, y] of piecePts(pieces[i])) {
    const k = key(x, y);
    if (owner.has(k)) return null;                       // 겹침
    owner.set(k, i);
  }
  const set = new Set(owner.keys());
  if (!connected(set)) return null;
  const axis = symmetryAxis(set);
  return axis ? { axis, set } : null;
}

function win(res) {
  solved = { ...res, t };
  state = 'won';
  fanfare(); sound.play('win');
  $('hint').hidden = true;
  const cx = bx0 + cs * 0.5 * (cols), cy = by0 + cs * rows * 0.4;
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 260;
    particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 1 + Math.random() * 0.6, c: [C.cyan, C.mag, C.yel][i % 3] });
  }
  setTimeout(finishLevel, 1500);
}

function finishLevel() {
  state = 'clear';
  const limit = timeLimit(), left = Math.max(0, limit - levelTime);
  const par = limit * 0.45;
  const stars = hintsUsed ? 1 : levelTime <= par ? 3 : levelTime <= limit * 0.75 ? 2 : 1;
  const gain = Math.round(Math.max(100, 500 + level * 200 + Math.round(left * 15) - hintsUsed * 300) * (rule?.mult || 1));
  runScore += gain;
  $('clear').querySelector('h2').textContent = '대칭 완성!';
  setPixelEmoji($('clear').querySelector('.big'), '🪞');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  const axisName = { v: '세로', h: '가로', d: '대각선', a: '대각선' }[solved.axis.type];
  $('clear-msg').textContent = `${axisName} 축 대칭을 ${levelTime.toFixed(1)}초 만에 찾았어요!${hintsUsed ? ` (힌트 ${hintsUsed}번)` : ''}${rule && rule.mult > 1 ? ` · ${rule.icon} ${rule.name} ×${rule.mult}` : ''}`;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const coins = profile.record(GAME_ID, { cleared: true, level, time: levelTime, par, timeLeft: left, gain });
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  $('next').hidden = false; over = false;
  showVs(); shell.best(runScore, $('score-box')); recordScore();
  $('clear').hidden = false;
}

function gameOver() {
  state = 'clear'; drag = null; over = true;
  $('hint').hidden = true;
  $('clear').querySelector('h2').textContent = 'TIME OVER';
  setPixelEmoji($('clear').querySelector('.big'), '⏰');
  $('stars').textContent = '';
  $('clear-msg').textContent = `Lv.${level}에서 시간이 다 됐어요. 대칭축이 어디 숨어 있었을까요?`;
  $('score-box').innerHTML = `이번 판 총 ${runScore.toLocaleString()}점`;
  profile.record(GAME_ID, { cleared: false, level });
  $('next').hidden = true;
  showVs(); shell.best(runScore, $('score-box')); sound.play('wrong');
  if (runScore > 0) recordScore(); else $('rec').textContent = '';
  setTimeout(() => { $('clear').hidden = false; }, 400);
}

async function recordScore() {
  const rec = $('rec');
  rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) { rec.innerHTML = `로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하기</a>`; return; }
  rec.textContent = '랭킹에 기록하는 중…';
  try { await backend.submitScore(GAME_ID, runScore); rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!'; }
  catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}
function showVs() {
  const u = backend.configured && backend.user();
  challenge.resultBox($('vsbox'), GAME_ID, '우주 대칭 퍼즐', VS, runScore, level, u ? u.nickname : '');
}
function showWho() {
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (!backend.configured) w.textContent = '';
  else w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`;
  if (u) w.querySelector('b').textContent = u.nickname;
}
challenge.showBanner(document.querySelector('#intro .card'), VS);

$('start').onclick = () => { initAudio(); level = 1; runScore = 0; startLevel(); };
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { if (over) { level = 1; runScore = 0; over = false; } startLevel(); };
shell.init({
  game: GAME_ID, track: 'mystery',
  isPlaying: () => state === 'play',
  onRestart: () => $('retry').onclick(),
  restartLabel: '이 퍼즐 다시',
  info: () => `LV.${level} · 조각 ${pieces.length}개 · 남은 ${Math.max(0, Math.ceil(timeLimit() - levelTime))}초${rule ? ` · ${rule.icon} ${rule.name}` : ''}`,
});
shell.onPause(on => { if (on && drag) release(); });
// 힌트: 첫 조각을 정답 방향으로 돌리고, 나머지 조각이 갈 자리를 잠깐 보여준다
$('hint').onclick = () => {
  if (state !== 'play' || rule?.id === 'nohint') return;
  hintsUsed++;
  const p0 = rule?.id === 'anchor' ? pieces.find(p => p.locked) || firstPiece() : firstPiece();
  p0.rot = 0; clampPiece(p0);
  ghost = 3; sound.play('hint');
  beep(880, 0.1, 'triangle');
  const res = check(); if (res) win(res);
};

// ---------- 입력 ----------
function toWorld(px, py) { return [(px - bx0) / cs * U, (py - by0) / cs * U]; }
function pieceAt(px, py) {
  const [ux, uy] = toWorld(px, py);
  const cx = Math.floor(ux / U), cy = Math.floor(uy / U), lx = ux - cx * U - 3, ly = uy - cy * U - 3;
  const q = Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? [5, 3] : [1, 3]) : (ly < 0 ? [3, 1] : [3, 5]);
  const k = key(cx * U + q[0], cy * U + q[1]);
  for (let i = pieces.length - 1; i >= 0; i--) if (piecePts(pieces[i]).some(([x, y]) => key(x, y) === k)) return i;
  // 삼각형 사이 틈을 눌렀을 때를 위해 같은 칸까지는 봐준다
  for (let i = pieces.length - 1; i >= 0; i--) if (piecePts(pieces[i]).some(([x, y]) => Math.floor(x / U) === cx && Math.floor(y / U) === cy)) return i;
  return -1;
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  initAudio();
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const i = pieceAt(x, y);
  if (i < 0) return;
  if (pieces[i].locked) { sound.play('wrong'); shell.banner('⚓ 박혀 있는 조각', '이 조각은 못 움직여요. 나머지를 맞춰요!', { ms: 1400, color: '#5ef2ff' }); return; }
  const p = pieces.splice(i, 1)[0]; pieces.push(p);     // 맨 위로
  canvas.setPointerCapture(e.pointerId);
  drag = { p, sx: x, sy: y, gx: p.gx, gy: p.gy, t: performance.now(), moved: false };
  beep(440, 0.04);
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.moved = true;
  const p = drag.p, ngx = drag.gx + Math.round((x - drag.sx) / cs), ngy = drag.gy + Math.round((y - drag.sy) / cs);
  if (ngx !== p.gx || ngy !== p.gy) { p.gx = ngx; p.gy = ngy; clampPiece(p); beep(660, 0.02, 'square', 0.02); }
});
function release() {
  if (!drag) return;
  const p = drag.p;
  if (!drag.moved && performance.now() - drag.t < 400) {   // 톡 → 90° 회전 (가운데 기준)
    const b0 = cellBox(rotate(p.base, p.rot));
    p.rot = (p.rot + 1) % 4;
    const b1 = cellBox(rotate(p.base, p.rot));
    p.gx += Math.round((b0.w - b1.w) / 2); p.gy += Math.round((b0.h - b1.h) / 2);
    clampPiece(p); beep(520, 0.06, 'triangle');
  }
  drag = null;
  const res = check();
  if (res) return win(res);
  const linked = allLinked();
  if (linked && !wasLinked) { sound.play('pop'); }
  wasLinked = linked;
}
// 겹치지 않고 모두 붙어 있는지 (대칭은 아직)
function allLinked() {
  const set = new Set();
  for (const p of pieces) for (const [x, y] of piecePts(p)) { const k = key(x, y); if (set.has(k)) return false; set.add(k); }
  return connected(set);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 그리기 ----------
const PLANETS = [{ x: 0.86, y: 0.18, r: 26, body: '#8b5cf6', shade: '#4c2a9e', speed: 0.05 }, { x: 0.1, y: 0.82, r: 16, body: '#ff5cc8', shade: '#8e2a72', speed: -0.07 }];
function triVerts(x, y) {
  const cx = Math.floor(x / U) * U + 3, cy = Math.floor(y / U) * U + 3, [ox, oy] = outward(x, y), [px, py] = [-oy, ox];
  return { c: [cx, cy], a: [cx + 3 * ox + 3 * px, cy + 3 * oy + 3 * py], b: [cx + 3 * ox - 3 * px, cy + 3 * oy - 3 * py], o: [ox, oy], p: [px, py] };
}
const sx = u => bx0 + u / U * cs, sy = u => by0 + u / U * cs;
function drawPiece(pts, fill, edge, alpha = 1, bad = null, dashed = false) {
  const set = new Set(pts.map(([x, y]) => key(x, y)));
  ctx.save(); ctx.globalAlpha = alpha;
  if (fill) {
    for (const [x, y] of pts) {
      const v = triVerts(x, y);
      ctx.fillStyle = bad && bad.has(key(x, y)) ? C.red : fill;
      ctx.beginPath(); ctx.moveTo(sx(v.c[0]), sy(v.c[1])); ctx.lineTo(sx(v.a[0]), sy(v.a[1])); ctx.lineTo(sx(v.b[0]), sy(v.b[1])); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1; ctx.stroke();   // 삼각형 사이 실금 메우기
    }
  }
  // 조각 바깥 테두리: 이웃 삼각형이 같은 조각이 아닌 변만 그린다
  ctx.strokeStyle = edge; ctx.lineWidth = dashed ? 2 : 3; ctx.lineCap = 'square';
  if (dashed) ctx.setLineDash([5, 5]);
  ctx.beginPath();
  for (const [x, y] of pts) {
    const v = triVerts(x, y), [ox, oy] = v.o, [px, py] = v.p;
    const edges = [[v.a, v.b, [x + 2 * ox, y + 2 * oy]], [v.c, v.a, [x - 2 * ox + 2 * px, y - 2 * oy + 2 * py]], [v.c, v.b, [x - 2 * ox - 2 * px, y - 2 * oy - 2 * py]]];
    for (const [p1, p2, n] of edges) if (!set.has(key(...n))) { ctx.moveTo(sx(p1[0]), sy(p1[1])); ctx.lineTo(sx(p2[0]), sy(p2[1])); }
  }
  ctx.stroke();
  ctx.restore();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawSpace(ctx, W, H, t, frameDt, { shootEvery: 3 });
  drawOrbiters(ctx, W, H, t, PLANETS);
  if (state !== 'intro') {
    // 판 (점 격자)
    ctx.fillStyle = 'rgba(18,14,56,.55)'; ctx.fillRect(bx0, by0, cols * cs, rows * cs);
    ctx.fillStyle = 'rgba(94,242,255,.25)';
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) ctx.fillRect(bx0 + i * cs - 1, by0 + j * cs - 1, 2, 2);
    // 겹친 곳 표시
    const count = new Map();
    for (const p of pieces) for (const [x, y] of piecePts(p)) { const k = key(x, y); count.set(k, (count.get(k) || 0) + 1); }
    const bad = new Set([...count].filter(([, n]) => n > 1).map(([k]) => k));
    for (const p of pieces) drawPiece(piecePts(p), p.color[0], drag && drag.p === p ? '#ffffff' : p.locked ? '#ffffff' : p.color[1], drag && drag.p === p ? 0.85 : 1, bad);
    for (const p of pieces) if (p.locked) { const pts = piecePts(p); const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length; drawEmoji(ctx, '⚓', sx(cx), sy(cy), Math.max(16, cs * 0.6), 10); }
    for (const p of pieces) if (p.spin > 0) { const pts = piecePts(p); const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length; ctx.strokeStyle = C.mag; ctx.lineWidth = 3; ctx.globalAlpha = p.spin; ctx.beginPath(); ctx.arc(sx(cx), sy(cy), cs * (1.6 - p.spin * 0.6), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
    // 힌트: 다른 조각들이 갈 자리 (첫 조각 기준)
    if (ghost > 0 && pieces.length) {
      const p0 = rule?.id === 'anchor' ? pieces.find(p => p.locked) || firstPiece() : firstPiece();
      for (const p of pieces) {
        if (p === p0) continue;
        const gx = p0.gx + p.solX - p0.solX, gy = p0.gy + p.solY - p0.solY;
        const pts = p.base.map(([x, y]) => [x + gx * U, y + gy * U]);
        drawPiece(pts, null, Math.floor(t * 6) % 2 ? '#ffffff' : p.color[0], Math.min(1, ghost), null, true);
      }
    }
    // 완성: 대칭축 그리기
    if (solved) {
      const { type, c } = solved.axis, k = Math.min(1, (t - solved.t) * 2);
      ctx.save(); ctx.strokeStyle = C.yel; ctx.lineWidth = 4; ctx.setLineDash([10, 8]); ctx.globalAlpha = k;
      ctx.shadowColor = C.yel; ctx.shadowBlur = 12;
      ctx.beginPath();
      const big = 2000;
      if (type === 'v') { ctx.moveTo(sx(c), sy(-big)); ctx.lineTo(sx(c), sy(big)); }
      else if (type === 'h') { ctx.moveTo(sx(-big), sy(c)); ctx.lineTo(sx(big), sy(c)); }
      else if (type === 'd') { ctx.moveTo(sx(-big), sy(-big + c)); ctx.lineTo(sx(big), sy(big + c)); }
      else { ctx.moveTo(sx(-big), sy(c + big)); ctx.lineTo(sx(big), sy(c - big)); }
      ctx.stroke(); ctx.restore();
    }
    for (const q of particles) { ctx.fillStyle = q.c; ctx.fillRect(Math.round(q.x), Math.round(q.y), 6, 6); }
    const left = Math.max(0, Math.ceil(timeLimit() - levelTime));
    drawTopHUD(ctx, W, { level, sub: `남은 ${left}초 · ${runScore.toLocaleString()}점`, pct: state === 'play' ? Math.max(0, 1 - levelTime / timeLimit()) : 1, label: `${rule ? rule.icon + ' ' : ''}조각 ${pieces.length}개${state === 'play' ? (allLinked() ? ' · 연결 ✓' : '') : ''}`, color: left <= 10 ? C.red : C.cyan });
    if (state === 'play') {
      if (levelTime < 5) drawTip(ctx, W, H - 108, '끌어서 옮기고, 톡 눌러서 돌려요');
      else if (left <= 10 && Math.floor(t * 4) % 2) drawTip(ctx, W, H - 108, `서둘러요! ${left}초`);
      else if (bad.size) drawTip(ctx, W, H - 108, '조각이 겹쳐 있어요');
    } else if (state === 'won') {
      ctx.font = `20px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = Math.floor(t * 8) % 2 ? C.yel : C.mag; ctx.fillText('SYMMETRY!', W / 2, by0 + rows * cs + 30 > H - 80 ? H - 110 : by0 + rows * cs + 30);
    }
  }
}

function update(dt) {
  t += dt; frameDt = dt;
  ghost = Math.max(0, ghost - dt);
  for (const p of pieces) if (p.spin > 0) p.spin = Math.max(0, p.spin - dt * 1.5);
  if (state === 'play') {
    levelTime += dt;
    if (levelTime >= timeLimit()) gameOver();
    const leftS = Math.ceil(timeLimit() - levelTime);
    if (leftS <= 5 && leftS !== warnSec) { warnSec = leftS; sound.play('tick'); }
    if (rule?.id === 'chaos') {
      chaosT -= dt;
      if (chaosT <= 0) {
        chaosT = 10 + Math.random() * 5;
        const cand = pieces.filter(p => !p.locked && (!drag || drag.p !== p));
        const p = cand[Math.floor(Math.random() * cand.length)];
        if (p) {
          const b0 = cellBox(rotate(p.base, p.rot)); p.rot = (p.rot + 1) % 4; const b1 = cellBox(rotate(p.base, p.rot));
          p.gx += Math.round((b0.w - b1.w) / 2); p.gy += Math.round((b0.h - b1.h) / 2); clampPiece(p); p.spin = 1;
          sound.play('taunt');
          const res = check(); if (res) win(res);
        }
      }
    }
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i]; q.life -= dt;
    if (q.life <= 0) { particles.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 400 * dt;
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
showWho();
pixelizeBigs();
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = { get t() { return t; }, get mod() { return rule; }, setMod(id) { nextRule = id; rule = RULES.find(m => m.id === id) || null; }, get state() { return state; }, get pieces() { return pieces; }, get level() { return level; }, get runScore() { return runScore; },
  startLevel, check, tryWin: () => { const r = check(); if (r) win(r); return !!r; }, setLevel: v => { level = v; }, solve: () => { const p0 = pieces.find(p => p.locked) || pieces[0]; for (const p of pieces) { p.rot = 0; p.gx = p0.gx + p.solX - p0.solX; p.gy = p0.gy + p.solY - p0.solY; } }, genPuzzle, symmetryAxis };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
