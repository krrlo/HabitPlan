// 사장실 청소하쥬: 사장님이 엘리베이터 타고 올라오기 전에 엉망인 사장실을 정리한다.
//  - ✋ 손: 물건을 집어 쓰레기통 / 재활용 / 서류함 / 책장에 넣기, 삐뚤어진 액자 바로잡기
//  - 🧽 걸레: 먼지·커피 얼룩 문질러 닦기 (커피는 여러 번)
//  - 💦 분무기: 끈적한 얼룩을 불려서 닦이게, 시든 화분에 물 주기
// 사장님이 도착하면 검사! 청결도 70% 미만이면 시말서 한 장 (3장이면 해고 = 게임 끝)
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, PX, KR, drawSpace, drawTopHUD, drawTip, pxBox, drawEmoji, sprite, blit, pixelizeBigs, setPixelEmoji } from '../../js/space.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';

const GAME_ID = 'office', TITLE = '사장실 청소하쥬', MAX_LIVES = 3;
const MODS = [
  { id: 'coffee', icon: '☕', name: '커피 대참사', desc: '사장님 머그컵이 자꾸 넘어져요. 흔들릴 때 손으로 탭! · 1.3배', color: '#ff9a3a', mult: 1.3 },
  { id: 'cat', icon: '🐈', name: '사장님 고양이', desc: '고양이가 발자국을 찍고 책을 떨어뜨려요. 탭하면 도망 · 1.3배', color: '#ff4fd8', mult: 1.3 },
  { id: 'robot', icon: '🤖', name: '고장난 로봇청소기', desc: '청소는커녕 먼지를 뿌려요. 탭해서 끄기 · 1.3배', color: '#5ef2ff', mult: 1.3 },
  { id: 'dark', icon: '🌑', name: '정전', desc: '손전등 불빛 주변만 보여요 · 1.4배', color: '#b18cff', mult: 1.4, min: 3 },
  { id: 'rush', icon: '🛗', name: '급행 엘리베이터', desc: '사장님이 25% 빨리 도착해요 · 1.5배', color: '#ffe14d', mult: 1.5, min: 3 },
];
const THEMES = [
  { name: '우주정거장 사장실', wall: '#2b2f6e', trim: '#1b1d4a', floor: '#4d3d6b', plank: '#433460', rug: '#7a4a8c', rugE: '#ffe14d', planet: ['#8b5cf6', '#4c2a9e'], frames: ['👔', '🚀'], extra: [], sticky: [120, 230, 110], stickyName: '외계 점액' },
  { name: '골프광 회장실', wall: '#1f4d3c', trim: '#143326', floor: '#6b5236', plank: '#5d4630', rug: '#3f8f4a', rugE: '#eae6ff', planet: ['#5ef2ff', '#2a6f9e'], frames: ['⛳', '🏆'], extra: ['⚾'], sticky: [255, 120, 200], stickyName: '껌' },
  { name: '고양이 집사 사장실', wall: '#5c3550', trim: '#3d2236', floor: '#6e5a4a', plank: '#5f4d3f', rug: '#c08a5a', rugE: '#ff4fd8', planet: ['#ffb36b', '#b35c1e'], frames: ['🐈', '🐟'], extra: ['🐟', '🧶'], sticky: [255, 210, 90], stickyName: '츄르' },
  { name: '파티 다음날 사장실', wall: '#4a2a63', trim: '#311a45', floor: '#3d3d5c', plank: '#34344f', rug: '#c43c7a', rugE: '#5ef2ff', planet: ['#ff4fd8', '#9e2a8a'], frames: ['🎉', '🎂'], extra: ['🍰', '🎈', '🍕'], sticky: [255, 120, 200], stickyName: '케이크 크림' },
  { name: '외계인 CEO실', wall: '#173d4d', trim: '#0d2733', floor: '#2f4d4a', plank: '#284340', rug: '#2fbf8a', rugE: '#ff4fd8', planet: ['#4fa8ff', '#2a5f2e'], frames: ['👽', '🛸'], extra: ['🛸'], sticky: [120, 255, 90], stickyName: '외계 점액' },
];
const ITEMS = {
  trash: { name: '쓰레기', e: ['🍌', '🍔', '🍩', '🧻', '🍗', '🥡', '🍕'] },
  recycle: { name: '재활용', e: ['🥫', '🍾', '🧃', '🥤', '📦'] },
  paper: { name: '서류', e: ['📄', '📃', '📑', '📋'] },
  book: { name: '책', e: ['📕', '📗', '📘', '📙'] },
};
let mod = null, nextMod = null;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const LS = 'office-v1';
const loadLife = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } };
const saveLife = v => { try { localStorage.setItem(LS, JSON.stringify(v)); } catch {} };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[(Math.random() * a.length) | 0];
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- 방 좌표 (320 x 220 단위, 화면에 맞춰 확대) ----------
// 가로 화면은 넓은 방(320x220), 세로 화면은 좁고 깊은 방(220 x 화면 비율)으로 배치를 바꾼다
const WALL_H = 100;
let RW = 320, RH = 220, CX = 0, tall = false;     // CX: 창문·책상 묶음을 옮기는 양
const TARGETS = {
  trash: { x: 8, y: 174, w: 28, h: 40, label: '일반' },
  recycle: { x: 40, y: 174, w: 28, h: 40, label: '재활용' },
  paper: { x: 102, y: 94, w: 30, h: 22, label: '서류함' },
  book: { x: 6, y: 26, w: 42, h: 98, label: '책장' },
};
const DESK = { x: 98, y: 104, w: 124, h: 48 };
const PLANT = { x: 276, y: 136 };
const MUG = { x: 210, y: 104 };
const DOOR = { x: 284, y: 22, w: 30, h: 80 };
const FL = { x0: 80, x1: 262, y0: 158, y1: 210 };   // 물건·얼룩이 놓이는 바닥
const RUG = { x: 84, y: 162, w: 176, h: 50 };
function layout() {
  const A = area();
  tall = A.h > A.w * 1.05;
  if (tall) { RW = 220; CX = -46; RH = Math.round(clamp(RW * A.h / A.w, 260, 380)); }
  else { RH = 220; CX = 0; RW = Math.round(clamp(RH * A.w / A.h, 320, 480) / 4) * 4; }
  TARGETS.trash.y = TARGETS.recycle.y = RH - 46;
  TARGETS.paper.x = 102 + CX; DESK.x = 98 + CX; MUG.x = 210 + CX;
  PLANT.x = RW - 44; DOOR.x = RW - 36;
  Object.assign(FL, tall ? { x0: 16, x1: RW - 16, y0: 160, y1: RH - 10 } : { x0: 80, x1: RW - 58, y0: 158, y1: 210 });
  Object.assign(RUG, tall ? { x: 18, y: 168, w: RW - 36, h: Math.max(50, RH - 168 - 62) } : { x: 84, y: 162, w: RW - 144, h: 50 });
  GW = RW / GC; GH = Math.ceil(RH / GC);
  const n = GW * GH;
  dirt = new Float32Array(n); kind = new Uint8Array(n); wet = new Float32Array(n); owner = new Int32Array(n); grain = new Float32Array(n * 4);
  for (let i = 0; i < grain.length; i++) grain[i] = Math.random();
  dirtC.width = GW * 2; dirtC.height = GH * 2;
  resize();
}
// 바닥의 빈자리 (쓰레기통 앞은 피한다)
function floorPt() {
  for (let k = 0; k < 12; k++) {
    const x = rnd(FL.x0, FL.x1), y = rnd(FL.y0 + 2, FL.y1);
    if (!(x < 76 && y > RH - 60)) return [x, y];
  }
  return [rnd(90, FL.x1), rnd(FL.y0, FL.y1)];
}
const leftPt = () => tall ? [rnd(10, 46), rnd(130, 156)] : [rnd(76, 124), rnd(130, 160)];

// ---------- 먼지 격자 ----------
const GC = 4; let GW = 80, GH = 55;
let dirt = new Float32Array(GW * GH), kind = new Uint8Array(GW * GH), wet = new Float32Array(GW * GH), owner = new Int32Array(GW * GH), grain = new Float32Array(GW * GH * 4);
for (let i = 0; i < grain.length; i++) grain[i] = Math.random();
const dirtC = document.createElement('canvas'); dirtC.width = GW * 2; dirtC.height = GH * 2;
const dctx = dirtC.getContext('2d');
let dirtDirty = true;
const RESIST = { 1: 1, 2: 3.2, 3: 1.6, 4: 1.1, 5: 1 };        // 1 먼지 2 커피 3 끈적(불린 뒤) 4 발자국 5 색종이
const BLOB_PTS = { 1: 60, 2: 120, 3: 180, 4: 30, 5: 60 };
let blobs = [], blobSeq = 0, dirtTotal = 1;

function addBlob(cx, cy, r, k, amt = 1) {
  const b = { id: ++blobSeq, kind: k, cells: [], init: 0, done: false, x: cx, y: cy, small: r < 6 && k !== 3 };
  const ph = Math.random() * 6;
  for (let gy = Math.floor((cy - r) / GC); gy <= Math.ceil((cy + r) / GC); gy++) for (let gx = Math.floor((cx - r) / GC); gx <= Math.ceil((cx + r) / GC); gx++) {
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
    const px = gx * GC + 2, py = gy * GC + 2, a = Math.atan2(py - cy, px - cx);
    const rr = r * (0.75 + 0.25 * Math.sin(a * 3 + ph) + Math.random() * 0.12);
    const d = Math.hypot(px - cx, py - cy);
    if (d > rr) continue;
    const i = gy * GW + gx, v = amt * (1 - (d / rr) * 0.45);
    if (owner[i] && blobs[owner[i] - 1] && !blobs[owner[i] - 1].done) {   // 겹치면 원래 얼룩에서 빼고 새 얼룩으로
      const o = blobs[owner[i] - 1]; o.init -= Math.min(1, dirt[i]); const at = o.cells.indexOf(i); if (at >= 0) o.cells.splice(at, 1);
    }
    dirt[i] = Math.max(dirt[i], v); kind[i] = k; owner[i] = b.id;
    b.cells.push(i); b.init += Math.min(1, dirt[i]);
  }
  if (!b.cells.length) return null;
  blobs.push(b); dirtTotal += b.init; dirtDirty = true;
  return b;
}
const dirtLeft = () => { let s = 0; for (let i = 0; i < dirt.length; i++) s += Math.min(1, dirt[i]); return s; };
// 얼룩을 놓을 수 있는 자리 (쓰레기통·문 위는 피한다)
const SPOTS = {
  floor: floorPt,
  floorL: leftPt,
  desk: () => [rnd(140, 214) + CX, rnd(106, 116)],
  window: () => [rnd(132, 190) + CX, rnd(22, 62)],
  shelf: () => [rnd(12, 40), rnd(36, 114)],
  wall: () => tall ? [rnd(52, 70), rnd(64, 92)] : [rnd(56, 112), rnd(62, 92)],
};
function spot(list) { return SPOTS[pick(list)](); }

function paintDirt() {
  if (!dirtDirty) return; dirtDirty = false;
  const w = GW * 2, h = GH * 2, img = dctx.createImageData(w, h), d = img.data, T = theme();
  const COL = { 1: [[150, 140, 122], [128, 118, 100], [170, 160, 140]], 2: [[110, 62, 30], [92, 50, 24], [130, 78, 40]], 3: [T.sticky, T.sticky.map(v => v * 0.8), T.sticky.map(v => Math.min(255, v * 1.1))], 4: [[86, 66, 54], [70, 52, 42], [100, 80, 66]] };
  const CONF = [[255, 79, 216], [94, 242, 255], [255, 225, 77], [125, 255, 138]];
  for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) {
    const gx = X >> 1, gy = Y >> 1, i = gy * GW + gx, v = Math.min(1, dirt[i]);
    if (v < 0.03) continue;
    const nz = grain[i * 4 + (Y & 1) * 2 + (X & 1)];
    if (v * 1.4 < 0.12 + nz * 0.6) continue;
    const k = kind[i], p = (Y * w + X) * 4;
    const col = k === 5 ? CONF[(nz * 40 | 0) % 4] : COL[k][(nz * 9 | 0) % 3];
    let r = col[0], g = col[1], b = col[2];
    if (k === 3 && wet[i] > 0) { r = r * 0.7 + 60; g = g * 0.7 + 70; b = b * 0.7 + 90; }
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = Math.round((k === 1 ? 120 : 200) + v * (k === 1 ? 70 : 55));
  }
  dctx.putImageData(img, 0, 0);
}

// ---------- 상태 ----------
let W = 0, H = 0, DPR = 1, S = 1, OX = 0, OY = 0;
let state = 'intro';          // intro | play | boss | result | over
let level = 1, score = 0, lives = MAX_LIVES, stagesDone = 0, starsTotal = 0;
let t = 0, levelT = 0, timeLeft = 60, timeMax = 60;
let tool = 'hand', items = [], held = null, frames = [], plant = null, mug = null, cat = null, robot = null;
let combo = 0, comboT = 0, bestCombo = 0, pct = 0, shake = 0, stageScore = 0, warned = false;
let order = null, orderT = 12, tip = null, tipT = 0, tipCD = {};
let boss = null, bossRes = null;
const parts = [], pops = [], history = [];
const pointer = { x: 0, y: 0, rx: 0, ry: 0, down: false, touch: false, lx: 0, ly: 0, seen: false, wipeV: 0, sprayOn: false };
const theme = () => THEMES[(level - 1) % THEMES.length];
const mult = () => 1 + Math.min(combo, 20) * 0.1;

// ---------- 화면 맞추기 ----------
const isLand = () => W > H * 1.15;
function area() {
  if (isLand()) return { x: 104, y: 112, w: W - 104 - 14, h: H - 112 - 10 };
  return { x: 10, y: 124, w: W - 20, h: H - 124 - 96 };
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const A = area();
  S = Math.max(0.5, Math.min(A.w / RW, A.h / RH));
  OX = A.x + (A.w - RW * S) / 2; OY = A.y + (A.h - RH * S) / 2;
  document.body.classList.toggle('land', isLand());
}
window.addEventListener('resize', resize);
const toRoom = (x, y) => [(x - OX) / S, (y - OY) / S];
const toScreen = (x, y) => [OX + x * S, OY + y * S];

// ---------- 레벨 만들기 ----------
function newGame() {
  level = 1; score = 0; lives = MAX_LIVES; stagesDone = 0; starsTotal = 0; bestCombo = 0; history.length = 0;
  $('intro').hidden = true; $('clear').hidden = true; $('bossres').hidden = true;
  startLevel();
}
function startLevel() {
  mod = nextMod ? MODS.find(m => m.id === nextMod) || null : shell.pickMod(MODS, level); nextMod = null;
  const T = theme(), L = level;
  layout();
  dirt.fill(0); kind.fill(0); wet.fill(0); owner.fill(0); blobs = []; blobSeq = 0; dirtTotal = 0;
  items = []; held = null; parts.length = 0; pops.length = 0; combo = 0; comboT = 0; stageScore = 0; warned = false;
  order = null; orderT = rnd(10, 14); tip = null; tipCD = {}; boss = null; bossRes = null; cat = null; robot = null;
  // 얼룩
  const nDust = 3 + Math.min(L, 8), nCoffee = 1 + Math.min(Math.floor(L / 2), 4), nSticky = L >= 2 ? Math.min(L - 1, 4) + (T.name === '외계인 CEO실' ? 1 : 0) : 0;
  for (let i = 0; i < nDust; i++) { const [x, y] = spot(['floor', 'floor', 'desk', 'shelf', 'wall']); addBlob(x, y, rnd(9, 15), 1, rnd(0.8, 1)); }
  for (let i = 0; i < 1 + (L > 3 ? 1 : 0); i++) { const [x, y] = spot(['window']); addBlob(x, y, rnd(8, 12), 1, 0.9); }
  for (let i = 0; i < nCoffee; i++) { const [x, y] = spot(['desk', 'floor', 'floorL']); addBlob(x, y, rnd(7, 11), 2, 1); }
  for (let i = 0; i < nSticky; i++) { const [x, y] = spot(['floor', 'floor', 'desk']); addBlob(x, y, rnd(5, 8), 3, 1); }
  if (T.name === '파티 다음날 사장실') for (let i = 0; i < 3; i++) { const [x, y] = spot(['floor', 'desk', 'floorL']); addBlob(x, y, rnd(10, 16), 5, 0.9); }
  if (T.name === '고양이 집사 사장실') pawTrail(rnd(FL.x0 + 10, FL.x0 + 60), FL.y1 - 10, rnd(FL.x1 - 60, FL.x1 - 10), FL.y0 - 5);
  // 물건
  const nItems = Math.min(5 + L * 2, 18);
  const pool = [];
  for (let i = 0; i < nItems; i++) { const r = Math.random(); pool.push(r < 0.36 ? 'trash' : r < 0.56 ? 'recycle' : r < 0.8 ? 'paper' : 'book'); }
  if (L === 1) { pool[0] = 'trash'; pool[1] = 'recycle'; pool[2] = 'paper'; pool[3] = 'book'; }
  for (const cat of pool) addItem(cat);
  // 액자 · 화분 · 머그컵
  frames = [
    { x: tall ? 61 : 76, y: 44, e: T.frames[0], a: 0, ta: 0, fix: 0 },
    { x: tall ? 169 : RW - 84, y: 46, e: T.frames[1], a: 0, ta: 0, fix: 0 },
  ];
  if (RW >= 390) frames.splice(1, 0, { x: Math.round((200 + RW - 84) / 2), y: 40, e: '📈', a: 0, ta: 0, fix: 0 });
  for (const f of frames) { if (L === 1 ? f === frames[0] : Math.random() < 0.75) { f.a = f.ta = (Math.random() < 0.5 ? -1 : 1) * rnd(0.22, 0.42); } }
  plant = { wilt: 1, need: 1, bounce: 0, done: false };
  mug = { wob: 0, next: rnd(7, 10), spills: 0 };
  if (mod?.id === 'robot') robot = { x: (FL.x0 + FL.x1) / 2, y: FL.y1 - 16, a: rnd(0, 6), off: 0, dropT: 0.4 };
  catT = mod?.id === 'cat' ? 4 : T.name === '고양이 집사 사장실' ? 14 : 1e9;
  const base = 34 + nItems * 1.6 + blobs.length * 1.4 - Math.min(L - 1, 10) * 1.8;
  timeMax = timeLeft = Math.round(Math.max(30, base) * (mod?.id === 'rush' ? 0.75 : 1));
  t = 0; levelT = 0; state = 'play'; tool = tool || 'hand';
  syncTools(); $('tools').hidden = false;
  if (mod) shell.showMod(mod, level);
  else shell.banner(`🏢 ${T.name}`, level === 1 ? '사장님 오시기 전에 싹 치워요!' : `${timeMax}초 뒤 사장님 도착`, { kicker: `LV.${String(level).padStart(2, '0')}`, color: C.cyan });
  sound.play('whoosh');
  pct = cleanPct();
}
let catT = 1e9;
function addItem(cat, at) {
  let x, y, ok = false;
  for (let tries = 0; tries < 20 && !ok; tries++) {
    const r = Math.random();
    if (at) [x, y] = at;
    else if (r < 0.66) [x, y] = floorPt();
    else if (r < 0.84) [x, y] = [rnd(140, 200) + CX, rnd(104, 114)];
    else [x, y] = leftPt();
    ok = at || items.every(o => Math.hypot(o.x - x, o.y - y) > 15);
  }
  const extra = cat === 'trash' && theme().extra.length && Math.random() < 0.45 ? pick(theme().extra) : null;
  const it = { cat, e: extra || pick(ITEMS[cat].e), x, y, rot: rnd(-0.5, 0.5), placed: false, gone: 0, vy: 0, z: 0 };
  items.push(it);
  return it;
}
function pawTrail(x0, y0, x1, y1) {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), side = i % 2 ? 3 : -3;
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    addBlob(x0 + dx * k - dy / L * side, y0 + dy * k + dx / L * side, 3.2, 4, 0.95);
  }
}

// ---------- 청결도 ----------
function cleanPct() {
  const dl = dirtLeft(), dD = dirtTotal > 0 ? 1 - dl / dirtTotal : 1;
  const iD = items.length ? items.filter(i => i.placed).length / items.length : 1;
  const fixN = frames.length + 1, fixDone = frames.filter(f => Math.abs(f.ta) < 0.01).length + (plant.done ? 1 : 0);
  return clamp((dD * 0.5 + iD * 0.35 + fixDone / fixN * 0.15) * 100, 0, 100);
}

// ---------- 점수 · 콤보 ----------
function gain(base, x, y, label, color = C.yel) {
  combo++; comboT = 3; bestCombo = Math.max(bestCombo, combo);
  const pts = Math.round(base * mult() * (mod?.mult || 1));
  score += pts; stageScore += pts;
  const [sx, sy] = toScreen(x, y);
  pops.push({ x: sx, y: sy, txt: `${label} +${pts}`, life: 1.1, c: color });
  if (combo > 0 && combo % 5 === 0) { pops.push({ x: sx, y: sy - 22, txt: `${combo} COMBO!`, life: 1.2, c: C.mag, big: true }); sound.play('achieve'); }
  checkOrder();
  return pts;
}
function lose(pts, x, y, label) {
  score = Math.max(0, score - pts); stageScore -= pts; combo = 0;
  const [sx, sy] = toScreen(x, y);
  pops.push({ x: sx, y: sy, txt: `${label} -${pts}`, life: 1.5, c: C.red });
  shake = 0.35; sound.play('wrong');
  if (navigator.vibrate) try { navigator.vibrate(60); } catch {}
}
function sparkle(x, y, n = 10, cols = [C.yel, '#ffffff', C.cyan]) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = rnd(20, 70); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: rnd(0.4, 0.8), c: pick(cols), sz: rnd(1.5, 3), g: 60, star: Math.random() < 0.4 }); }
}

// ---------- 사장님 특별 지시 ----------
const ORDERS = [
  { id: 'book', txt: '책 좀 책장에 꽂아놔', ok: () => items.some(i => i.cat === 'book' && !i.placed) },
  { id: 'paper', txt: '결재 서류 서류함에!', ok: () => items.some(i => i.cat === 'paper' && !i.placed) },
  { id: 'recycle', txt: '분리수거 똑바로 해', ok: () => items.some(i => i.cat === 'recycle' && !i.placed) },
  { id: 'trash', txt: '쓰레기부터 버려!', ok: () => items.some(i => i.cat === 'trash' && !i.placed) },
  { id: 'plant', txt: '내 화분 물 줬나?', ok: () => !plant.done },
  { id: 'frame', txt: '액자 삐뚤어진 거 봐', ok: () => frames.some(f => Math.abs(f.ta) > 0.01) },
  { id: 'coffee', txt: '책상 커피 자국 닦아', ok: () => blobs.some(b => !b.done && b.kind === 2) },
];
function updateOrder(dt) {
  if (level < 2) return;
  if (order) {
    order.t -= dt;
    if (order.t <= 0) { pops.push({ x: W / 2, y: orderY() + 30, txt: '읽씹… 사장님 서운', life: 1.4, c: C.dim }); order = null; orderT = rnd(12, 18); }
    return;
  }
  orderT -= dt;
  if (orderT <= 0 && timeLeft > 12) {
    const can = ORDERS.filter(o => o.ok());
    if (can.length) { const o = pick(can); order = { ...o, t: 10, max: 10 }; sound.play('hint'); if (navigator.vibrate) try { navigator.vibrate([30, 40, 30]); } catch {} }
    orderT = rnd(12, 18);
  }
}
let lastAct = '';
function checkOrder() {
  if (!order || order.id !== lastAct) return;
  const pts = Math.round(250 * (mod?.mult || 1));
  score += pts; stageScore += pts;
  pops.push({ x: W / 2, y: orderY() + 30, txt: `📱 지시 완료! +${pts}`, life: 1.5, c: C.lime, big: true });
  sound.play('star'); order = null; orderT = rnd(12, 18);
}

// ---------- 입력 ----------
function itemAt(x, y) {
  let best = null, bd = 13;
  for (const it of items) { if (it.placed) continue; const d = Math.hypot(it.x - x, it.y - 4 - y); if (d < bd) { bd = d; best = it; } }
  return best;
}
function frameAt(x, y) { return frames.find(f => Math.abs(f.x - x) < 17 && Math.abs(f.y - y) < 15); }
const nearPlant = (x, y, r = 18) => Math.hypot(x - PLANT.x, y - (PLANT.y - 16)) < r;
function setPointer(e) {
  const r = canvas.getBoundingClientRect();
  pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
  pointer.touch = e.pointerType === 'touch'; pointer.seen = true;
  [pointer.rx, pointer.ry] = toRoom(pointer.x, pointer.y);
}
canvas.addEventListener('pointerdown', e => {
  sound.unlock();
  setPointer(e);
  if (state !== 'play' || shell.paused()) return;
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  pointer.down = true; pointer.lx = pointer.rx; pointer.ly = pointer.ry;
  const x = pointer.rx, y = pointer.ry;
  // 어떤 도구든: 고양이·로봇·흔들리는 머그컵은 탭으로 처리
  if (cat && !cat.flee && Math.hypot(cat.x - x, cat.y - 6 - y) < 16) { scareCat(); return; }
  if (robot && robot.off <= 0 && Math.hypot(robot.x - x, robot.y - y) < 15) { robot.off = 8; gain(100, robot.x, robot.y - 10, '전원 OFF', C.cyan); sound.play('click'); return; }
  if (mug && mug.wob > 0 && Math.hypot(MUG.x - x, MUG.y - 4 - y) < 14) { mug.wob = 0; mug.next = rnd(7, 10); gain(80, MUG.x, MUG.y - 10, '휴 잡았다', C.lime); sound.play('pick'); return; }
  if (tool === 'hand') {
    const it = itemAt(x, y);
    if (it) { held = it; held.dx = it.x - x; held.dy = it.y - y; sound.play('pick'); return; }
    const f = frameAt(x, y);
    if (f && Math.abs(f.ta) > 0.01) { f.ta = 0; lastAct = 'frame'; gain(80, f.x, f.y - 14, '액자 반듯', C.cyan); sound.play('click'); setTimeout(() => sound.play('pop'), 90); return; }
    if (blobAt(x, y)) hint('hand', '🧽 얼룩은 걸레(2)로 문질러요');
    else if (nearPlant(x, y) && !plant.done) hint('hplant', '💦 화분엔 분무기(3)로 물을 줘요');
  } else if (tool === 'spray') { pointer.sprayOn = true; }
}, { passive: false });
canvas.addEventListener('pointermove', e => {
  setPointer(e);
  if (!pointer.down || state !== 'play' || shell.paused()) return;
  if (held) { held.x = clamp(pointer.rx + held.dx, 4, RW - 4); held.y = clamp(pointer.ry + held.dy - (pointer.touch ? 18 : 0), 8, RH - 2); }
  else if (tool === 'cloth') wipeTo(pointer.rx, pointer.ry);
  pointer.lx = pointer.rx; pointer.ly = pointer.ry;
});
function release() {
  pointer.down = false; pointer.sprayOn = false;
  if (held) drop(held);
  held = null;
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', e => { if (!pointer.touch) pointer.seen = false; });
window.addEventListener('keydown', e => {
  if (state !== 'play' || shell.paused()) return;
  const k = { Digit1: 'hand', Digit2: 'cloth', Digit3: 'spray', Numpad1: 'hand', Numpad2: 'cloth', Numpad3: 'spray' }[e.code];
  if (k) { setTool(k); e.preventDefault(); }
  if (e.code === 'KeyQ' || e.code === 'KeyE') { const L = ['hand', 'cloth', 'spray']; setTool(L[(L.indexOf(tool) + (e.code === 'KeyE' ? 1 : 2)) % 3]); }
});
function setTool(k) {
  if (tool === k) return;
  if (held) { drop(held); held = null; }
  tool = k; pointer.sprayOn = pointer.down && k === 'spray';
  syncTools(); sound.play('tap');
}
function syncTools() { for (const b of document.querySelectorAll('#tools button')) b.classList.toggle('on', b.dataset.t === tool); }
for (const b of document.querySelectorAll('#tools button')) b.addEventListener('click', () => setTool(b.dataset.t));

function inRect(x, y, r, pad = 6) { return x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad; }
function drop(it) {
  let hit = null;
  for (const [k, r] of Object.entries(TARGETS)) if (inRect(it.x, it.y - 4, r, k === 'book' ? 0 : 6)) { hit = k; break; }
  if (!hit) {
    if (it.y < WALL_H + 4 && !inRect(it.x, it.y, DESK, 0)) it.y = WALL_H + 8;      // 벽에 붙여 놓을 수는 없다
    sound.play('drop'); return;
  }
  if (hit === it.cat) {
    it.placed = true; it.gone = 1; it.into = hit;
    lastAct = hit;
    const r = TARGETS[hit];
    if (hit === 'book') shelfBooks.push({ c: pick(['#ff5c7a', '#5ef2ff', '#7dff8a', '#ffe14d', '#b18cff']), h: rnd(12, 16) });
    else if (hit === 'paper') trayN++;
    else binFill[hit]++;
    gain(100, r.x + r.w / 2, r.y, `${ITEMS[hit].name} 정리`, C.yel);
    sparkle(r.x + r.w / 2, r.y + 6, 8);
    sound.play('pop');
    return;
  }
  // 잘못 넣음: 튕겨 나온다
  const msg = it.cat === 'paper' && (hit === 'trash' || hit === 'recycle') ? ['결재 서류를 버려?!', 220]
    : it.cat === 'book' && hit !== 'book' ? ['사장님 애장 도서!', 160]
    : hit === 'book' ? ['책장에 그걸?', 80]
    : hit === 'paper' ? ['서류함에 그걸?!', 120]
    : ['분리수거 똑바로!', 100];
  lose(msg[1], it.x, it.y - 12, msg[0]);
  it.x = clamp(it.x + 34, Math.max(FL.x0, 80), FL.x1); it.y = clamp(it.y + 26, FL.y0, FL.y1); it.z = 18; it.vy = -40;
  setTimeout(() => sound.play('taunt'), 200);
}
let shelfBooks = [], trayN = 0, binFill = { trash: 0, recycle: 0 };

// ---------- 걸레질 ----------
function blobAt(x, y) { const gx = Math.floor(x / GC), gy = Math.floor(y / GC); if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return 0; return dirt[gy * GW + gx] > 0.05 ? kind[gy * GW + gx] : 0; }
function wipeTo(x, y) {
  const dx = x - pointer.lx, dy = y - pointer.ly, L = Math.hypot(dx, dy);
  if (!(L > 0.3)) return;
  pointer.wipeV += L;
  const steps = Math.ceil(L / 3), touched = new Set();
  let sticky = false;
  for (let s = 1; s <= steps; s++) {
    const px = pointer.lx + dx * s / steps, py = pointer.ly + dy * s / steps, amt = (L / steps) * 0.055, R = 11;
    for (let gy = Math.floor((py - R) / GC); gy <= Math.floor((py + R) / GC); gy++) for (let gx = Math.floor((px - R) / GC); gx <= Math.floor((px + R) / GC); gx++) {
      if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
      const i = gy * GW + gx; if (dirt[i] <= 0) continue;
      const d = Math.hypot(gx * GC + 2 - px, gy * GC + 2 - py); if (d > R) continue;
      const k = kind[i];
      let res = RESIST[k];
      if (k === 3 && wet[i] <= 0) { res = 30; sticky = true; }
      dirt[i] = Math.max(0, dirt[i] - amt * Math.sqrt(1 - d / R) / res);
      if (dirt[i] < 0.04) dirt[i] = 0;
      if (owner[i]) touched.add(owner[i]);
    }
  }
  dirtDirty = true;
  if (Math.random() < 0.35) parts.push({ x, y, vx: rnd(-15, 15), vy: rnd(-25, -5), life: 0.5, c: '#d8fbff', sz: rnd(1.5, 2.5), g: 0, bubble: true });
  if (sticky) hint('sticky', `끈적끈적! ${theme().stickyName}은 💦 분무기(3)로 먼저 불려요`);
  for (const id of touched) {
    const b = blobs[id - 1]; if (!b || b.done) continue;
    let rem = 0; for (const i of b.cells) if (owner[i] === id) rem += Math.min(1, dirt[i]);
    if (rem <= Math.max(0.15, b.init * 0.06)) {
      b.done = true; for (const i of b.cells) if (owner[i] === id) dirt[i] = 0;
      lastAct = b.kind === 2 ? 'coffee' : 'dirt';
      gain(b.small ? 20 : BLOB_PTS[b.kind], b.x, b.y - 6, b.kind === 2 ? '커피 자국 싹' : b.kind === 3 ? '끈적이 제거' : b.kind === 4 ? '발자국' : '반짝', b.kind === 3 ? C.lime : C.cyan);
      sparkle(b.x, b.y, 12); sound.play('star');
    }
  }
}
// ---------- 분무기 ----------
let sprayT = 0;
function spray(dt) {
  const x = pointer.rx, y = pointer.ry, R = 14;
  sprayT -= dt;
  if (sprayT <= 0) { sprayT = 0.16; psst(); }
  for (let k = 0; k < 3; k++) { const a = Math.random() * 6.28, r = Math.random() * R; parts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: 0, vy: 8, life: 0.35, c: '#9fe8ff', sz: rnd(1, 2), g: 0 }); }
  let any = false;
  for (let gy = Math.floor((y - R) / GC); gy <= Math.floor((y + R) / GC); gy++) for (let gx = Math.floor((x - R) / GC); gx <= Math.floor((x + R) / GC); gx++) {
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
    const i = gy * GW + gx; if (Math.hypot(gx * GC + 2 - x, gy * GC + 2 - y) > R) continue;
    if (kind[i] === 3 && dirt[i] > 0 && wet[i] <= 0) any = true;
    wet[i] = 7;
  }
  if (any) dirtDirty = true;
  if (!plant.done && nearPlant(x, y, 24)) {
    plant.wilt = Math.max(0, plant.wilt - dt * 0.7);
    if (plant.wilt <= 0) { plant.done = true; plant.bounce = 1; lastAct = 'plant'; gain(150, PLANT.x, PLANT.y - 36, '화분 쌩쌩', C.lime); sparkle(PLANT.x, PLANT.y - 24, 14, [C.lime, C.yel, '#ffffff']); sound.play('hint'); }
  }
  // 전자기기에 물 뿌리면 혼난다 (모니터)
  if (Math.abs(x - 167 - CX) < 12 && Math.abs(y - 92) < 9 && !tipCD.monitor) { tipCD.monitor = 1; lose(60, 167, 84, '모니터에 물?!'); }
}
function hint(id, txt) {
  if ((tipCD[id] || 0) > t) return;
  tipCD[id] = t + 6; tip = txt; tipT = 2.6;
}

// ---------- 방해꾼들 ----------
function scareCat() {
  cat.flee = true; cat.tx = cat.x < RW / 2 ? -30 : RW + 30; cat.ty = cat.y;
  gain(100, cat.x, cat.y - 14, '냥?! 쫓아냄', C.mag); sound.play('taunt');
}
function updateCat(dt) {
  if (!cat) {
    catT -= dt;
    if (catT <= 0 && timeLeft > 6) {
      const side = Math.random() < 0.5;
      cat = { x: side ? -20 : RW + 20, y: rnd(FL.y0 + 6, FL.y1 - 4), tx: rnd(FL.x0 + 10, FL.x1 - 10), ty: rnd(FL.y0 + 2, FL.y1), legs: 0, paw: 0, hops: 3, flee: false, knock: Math.random() < 0.7 };
      sound.tone(700, 0.08, { type: 'triangle', vol: 0.3, slide: 300 });
    }
    return;
  }
  const dx = cat.tx - cat.x, dy = cat.ty - cat.y, d = Math.hypot(dx, dy), sp = cat.flee ? 160 : 55;
  cat.legs += dt * 12;
  if (d < 3) {
    if (cat.flee || cat.hops <= 0) { cat = null; catT = mod?.id === 'cat' ? rnd(6, 9) : rnd(14, 20); return; }
    cat.hops--;
    if (cat.knock && cat.hops === 1) {          // 책장에서 책을 툭
      const it = addItem('book', tall ? [rnd(12, 44), rnd(132, 150)] : [rnd(56, 80), rnd(130, 150)]); it.z = 30; it.vy = 0;
      pops.push({ x: toScreen(40, 90)[0], y: toScreen(40, 90)[1], txt: '툭…', life: 1, c: C.dim });
      sound.play('drop');
    }
    cat.tx = cat.hops > 0 ? rnd(FL.x0, FL.x1) : (Math.random() < 0.5 ? -30 : RW + 30); cat.ty = rnd(FL.y0 + 2, FL.y1);
    return;
  }
  cat.x += dx / d * sp * dt; cat.y += dy / d * sp * dt; cat.dir = dx > 0 ? 1 : -1;
  cat.paw -= dt;
  if (!cat.flee && cat.paw <= 0 && cat.x > FL.x0 - 6 && cat.x < FL.x1 + 6) { cat.paw = 0.28; addBlob(cat.x, cat.y + 2, 2.6, 4, 0.9); }
}
function updateRobot(dt) {
  if (!robot) return;
  if (robot.off > 0) { robot.off -= dt; return; }
  robot.x += Math.cos(robot.a) * 30 * dt; robot.y += Math.sin(robot.a) * 30 * dt;
  if (robot.x < FL.x0 || robot.x > FL.x1) { robot.a = Math.PI - robot.a; robot.x = clamp(robot.x, FL.x0, FL.x1); }
  if (robot.y < FL.y0 || robot.y > FL.y1) { robot.a = -robot.a; robot.y = clamp(robot.y, FL.y0, FL.y1); }
  if (Math.random() < dt * 0.5) robot.a += rnd(-1, 1);
  robot.dropT -= dt;
  if (robot.dropT <= 0) { robot.dropT = 1.1; addBlob(robot.x - Math.cos(robot.a) * 10, robot.y - Math.sin(robot.a) * 6, 5, 1, 0.7); }
}
function updateMug(dt) {
  if (mod?.id !== 'coffee' && level < 4) return;
  if (mug.wob > 0) {
    mug.wob -= dt;
    if (mug.wob <= 0) {   // 쏟았다
      addBlob(MUG.x - 8, MUG.y + 6, 8, 2, 1); addBlob(MUG.x - 4, 162, 7, 2, 0.9);
      mug.spills++; mug.next = mod?.id === 'coffee' ? rnd(7, 10) : rnd(14, 20);
      shake = 0.25; sound.play('splash');
      pops.push({ x: toScreen(MUG.x, MUG.y)[0], y: toScreen(MUG.x, MUG.y)[1] - 20, txt: '앗 커피!', life: 1.2, c: '#ff9a3a' });
    }
    return;
  }
  mug.next -= dt;
  if (mug.next <= 0 && timeLeft > 5) { mug.wob = 1.4; sound.tone(300, 0.1, { type: 'triangle', vol: 0.3, slide: 80 }); }
}

// ---------- 사장님 도착 ----------
function bossArrive(early) {
  state = 'boss'; release(); order = null; $('tools').hidden = true;
  pct = cleanPct();
  boss = { t: 0, early, x: DOOR.x + 15, y: DOOR.y + 70, face: '😐' };
  knock();
}
function knock() { sound.tone(170, 0.06, { type: 'square', vol: 0.5 }); sound.tone(150, 0.07, { type: 'square', vol: 0.5, delay: 0.16 }); }
function judge() {
  const p = Math.round(pct);
  const stars = p >= 97 ? 3 : p >= 85 ? 2 : p >= 70 ? 1 : 0;
  const pass = stars > 0;
  const timeBonus = boss.early ? Math.round(timeLeft * 30) : 0;
  const bonus = Math.round((p * 15 + stars * 300 + timeBonus) * (mod?.mult || 1));
  if (pass) { score += bonus; stageScore += bonus; stagesDone++; starsTotal += stars; }
  else lives--;
  history.push({ name: theme().name, pct: p, stars });
  const R = [
    { face: '🤬', title: '자네 지금 장난하나?!', msg: lives > 0 ? `시말서 한 장 추가… (남은 기회 ${lives})` : '시말서 3장. 짐 싸게!' },
    { face: '😑', title: '음… 이 정도면 됐네', msg: '사장님이 손가락으로 책상을 쓱 훑어봤어요' },
    { face: '😊', title: '오, 깔끔하구먼!', msg: '사장님이 흐뭇하게 고개를 끄덕여요' },
    { face: '😍', title: '여기가 내 방 맞나?!', msg: '먼지 한 톨 없음! 사장님 감동' },
  ][stars];
  boss.face = R.face;
  bossRes = { p, stars, pass, bonus: pass ? bonus : 0, timeBonus, ...R };
  if (pass) { sound.play(stars === 3 ? 'win' : 'ok'); sparkle(boss.x, boss.y - 40, 16); }
  else { sound.play('wrong'); setTimeout(() => sound.play('taunt'), 260); shake = 0.6; }
}
function showBossRes() {
  state = 'result';
  const r = bossRes;
  $('br-stars').textContent = '⭐'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
  $('br-pct').textContent = `${r.p}%`; $('br-pct').classList.toggle('bad', !r.pass);
  setPixelEmoji($('br-face'), r.face, 40);
  $('br-title').textContent = r.title;
  $('br-msg').textContent = r.msg;
  $('br-pts').innerHTML = r.pass ? `+${(stageScore).toLocaleString()}점<small>청소 ${(stageScore - r.bonus).toLocaleString()} · 검사 보너스 ${r.bonus.toLocaleString()}${r.timeBonus ? ` (일찍 끝냄 +${r.timeBonus})` : ''}</small>` : `<small>청결도 70%가 넘어야 통과예요 · 같은 방을 다시 치워요</small>`;
  $('br-lives').textContent = `${'📄'.repeat(MAX_LIVES - lives)} ${MAX_LIVES - lives}/${MAX_LIVES}장`;
  $('next').textContent = lives <= 0 ? '결과 보기' : r.pass ? '다음 사장실 ▶' : '다시 치우기 ▶';
  $('bossres').hidden = false;
  setTimeout(() => $('next').focus({ preventScroll: true }), 50);
}
function nextStage() {
  $('bossres').hidden = true;
  if (lives <= 0) return gameOver();
  if (bossRes?.pass) level++;
  shelfBooks = []; trayN = 0; binFill = { trash: 0, recycle: 0 };
  startLevel();
}
function gameOver() {
  state = 'over'; $('tools').hidden = true;
  const life = loadLife();
  const newBest = stagesDone > (life.bestStages || 0);
  if (newBest) life.bestStages = stagesDone;
  life.total = (life.total || 0) + stagesDone; saveLife(life);
  const avg = history.length ? Math.round(history.reduce((a, b) => a + b.pct, 0) / history.length) : 0;
  const stars = stagesDone >= 8 ? 3 : stagesDone >= 4 ? 2 : stagesDone >= 1 ? 1 : 0;
  $('clear').querySelector('h2').textContent = stagesDone ? `사장실 ${stagesDone}곳 청소 완료!` : '첫 방부터 해고쥬…';
  setPixelEmoji($('clear').querySelector('.big'), stagesDone >= 5 ? '🏆' : stagesDone ? '🧽' : '📦');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `평균 청결도 ${avg}% · 최고 콤보 ${bestCombo}${newBest ? ' · 🎉 인생 최고 기록!' : life.bestStages ? ` · 최고 ${life.bestStages}곳` : ''}`;
  const log = $('log'); log.innerHTML = '';
  for (const h of history.slice(-8)) { const li = document.createElement('li'); li.textContent = `${h.stars ? '⭐'.repeat(h.stars) : '📄'} ${h.name} · ${h.pct}%`; log.append(li); }
  $('score-box').innerHTML = `${score.toLocaleString()}점`;
  const coins = profile.record(GAME_ID, { cleared: stagesDone >= 1, level, acc: avg / 100, gain: score });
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
function showVs() { const u = backend.configured && backend.user(); challenge.resultBox($('vsbox'), GAME_ID, TITLE, VS, score, level, u ? u.nickname : ''); }
function lifeLine() { const l = loadLife(); $('lifebest').textContent = l.bestStages ? `🧽 한 판 최고 ${l.bestStages}곳 · 지금까지 치운 사장실 ${l.total || 0}곳` : ''; }

// ---------- 걸레질 소리 (게임이 만든 소리도 공용 음량 버스로) ----------
let rub = null;
function ensureRub() {
  if (rub) return rub;
  const ac = sound.context(), out = sound.out();
  if (!ac || !out) return null;
  const len = ac.sampleRate, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const n = ac.createBufferSource(); n.buffer = buf; n.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 1.2;
  const g = ac.createGain(); g.gain.value = 0;
  n.connect(f).connect(g).connect(out); n.start();
  rub = { ac, f, g };
  return rub;
}
function updateRub(dt) {
  const v = pointer.wipeV / Math.max(dt, 0.001); pointer.wipeV = 0;
  const r = state === 'play' && tool === 'cloth' && pointer.down ? ensureRub() : rub;
  if (!r) return;
  const on = state === 'play' && !shell.paused() && tool === 'cloth' && pointer.down;
  r.g.gain.setTargetAtTime(on ? Math.min(0.35, v / 900) : 0, r.ac.currentTime, 0.04);
  r.f.frequency.setTargetAtTime(1000 + Math.min(1600, v * 3), r.ac.currentTime, 0.05);
}
function psst() {
  const ac = sound.context(), out = sound.out(); if (!ac || !out) return;
  const n = Math.floor(ac.sampleRate * 0.12), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = 3500; g.gain.value = 0.12;
  s.connect(f).connect(g).connect(out); s.start();
}

// ---------- 갱신 ----------
function update(dt) {
  t += dt; levelT += dt; shake = Math.max(0, shake - dt * 2);
  tipT -= dt;
  if (state === 'play') {
    timeLeft -= dt;
    comboT -= dt; if (comboT <= 0) combo = 0;
    for (let i = 0; i < wet.length; i++) if (wet[i] > 0) { wet[i] -= dt; if (wet[i] <= 0 && kind[i] === 3 && dirt[i] > 0) dirtDirty = true; }
    if (pointer.down && tool === 'spray' && pointer.sprayOn) spray(dt);
    updateCat(dt); updateRobot(dt); updateMug(dt); updateOrder(dt);
    for (const f of frames) if (Math.abs(f.ta) > 0.01) f.ta += Math.sin(t * 2 + f.x) * 0.0004;
    pct = cleanPct();
    if (timeLeft < 6 && Math.ceil(timeLeft) !== Math.ceil(timeLeft + dt)) { sound.play('tick'); if (Math.ceil(timeLeft) === 3) knock(); }
    if (timeLeft <= 10 && !warned) { warned = true; pops.push({ x: W / 2, y: OY + 40, txt: '🛗 띵! 사장님 엘리베이터 탔다!', life: 1.8, c: C.red, big: true }); sound.tone(1320, 0.2, { type: 'triangle', vol: 0.4 }); sound.tone(1050, 0.3, { type: 'triangle', vol: 0.4, delay: 0.22 }); }
    if (pct >= 99.95) { gainSpark(); bossArrive(true); }
    else if (timeLeft <= 0) { timeLeft = 0; bossArrive(false); }
  } else if (state === 'boss') {
    boss.t += dt;
    const k = clamp((boss.t - 0.5) / 1.4, 0, 1);
    boss.x = DOOR.x + 15 + (RW - 94 - DOOR.x - 15) * k; boss.y = DOOR.y + 70 + (168 - DOOR.y - 70) * k;
    if (boss.t > 2.6 && !bossRes) judge();
    if (boss.t > 4 && bossRes) showBossRes();
  }
  for (const f of frames) f.a += (f.ta - f.a) * (1 - Math.exp(-12 * dt));
  if (plant) plant.bounce = Math.max(0, plant.bounce - dt);
  for (const it of items) {
    if (it.gone > 0 && it.placed) it.gone = Math.max(0, it.gone - dt * 3);
    if (it.z > 0 || it.vy) { it.vy += 300 * dt; it.z -= it.vy * dt; if (it.z <= 0) { it.z = 0; it.vy = 0; } }
  }
  for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  for (const p of pops) { p.life -= dt; p.y -= 26 * dt; }
  for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
  updateRub(dt);
}
function gainSpark() { pops.push({ x: W / 2, y: OY + RH * S / 2, txt: '✨ 100% 완벽! ✨', life: 1.8, c: C.yel, big: true }); sound.play('achieve'); }

// ---------- 그리기 ----------
const BOSS = sprite([
  '...hhhhhh...',
  '..hhhhhhhh..',
  '.....ss.....',
  '..kkkwwkkk..',
  '.kkkkwrkkkk.',
  '.kkkkwrkkkk.',
  'kkkkkwrkkkkk',
  'kk.kkwrkk.kk',
  'ss.kkkkkk.ss',
  '...kkkkkk...',
  '...kk..kk...',
  '...kk..kk...',
  '...bb..bb...',
], { h: '#3a2a20', s: '#ffd2a8', k: '#2a2f4a', w: '#eae6ff', r: '#ff5c7a', b: '#111' });
const ROBOT = sprite([
  '..cccccc..',
  '.cddddddc.',
  'cddmmmmddc',
  'cdmyyyymdc',
  'cddmmmmddc',
  '.cddddddc.',
  '..cccccc..',
], { c: '#9a93c9', d: '#3a3a5c', m: '#5ef2ff', y: '#ff5c7a' });
const CAT = sprite([
  'o.......o.',
  'oo.....oo.',
  'ooooooooo.',
  'oeoooeooo.',
  'ooopoooo.t',
  '.oooooooot',
  '.oooooooo.',
  '.o.o..o.o.',
], { o: '#ff9a3a', e: '#07061a', p: '#ff4fd8', t: '#ff9a3a' });

function render() {
  const sh = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpace(ctx, W, H, t, 0.016, { shootEvery: 4 });
  if (state === 'intro' || state === 'over') { if (state === 'over') drawRoomScaled(sh); return; }
  drawRoomScaled(sh);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // 정전: 손전등
  if (mod?.id === 'dark' && state === 'play') {
    const lx = pointer.seen ? pointer.x : W / 2, ly = pointer.seen ? pointer.y : OY + RH * S / 2, r = 70 * Math.max(1, S * 0.8);
    const g = ctx.createRadialGradient(lx, ly, r * 0.4, lx, ly, r);
    g.addColorStop(0, 'rgba(4,3,14,0)'); g.addColorStop(1, 'rgba(4,3,14,.94)');
    ctx.fillStyle = g; ctx.fillRect(OX - 4, OY - 4, RW * S + 8, RH * S + 8);
  }
  for (const p of pops) {
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.font = `${p.big ? 18 : 13}px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#07061a'; ctx.fillText(p.txt, p.x + 2, p.y + 2);
    ctx.fillStyle = p.c; ctx.fillText(p.txt, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  // HUD
  const elev = Math.max(1, Math.round(12 - (timeLeft / timeMax) * 11));
  drawTopHUD(ctx, W, {
    level, sub: `${'📄'.repeat(MAX_LIVES - lives)}${'♥'.repeat(Math.max(0, lives))} · 🛗 ${elev}F · ${Math.ceil(timeLeft)}초`,
    pct: pct / 100, label: `청결 ${Math.floor(pct)}% · ${score.toLocaleString()}점`, color: pct >= 85 ? C.lime : pct >= 70 ? C.yel : C.red,
  });
  // 콤보
  if (state === 'play' && combo >= 2) {
    const [cx, cy] = [OX + 8, OY + 6];
    ctx.font = `11px ${PX}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#07061a'; ctx.fillText(`x${combo} COMBO`, cx + 2, cy + 2);
    ctx.fillStyle = combo >= 10 ? C.mag : C.yel; ctx.fillText(`x${combo} COMBO`, cx, cy);
    ctx.fillStyle = C.cyan; ctx.font = `10px ${KR}`; ctx.fillText(`점수 ×${mult().toFixed(1)}`, cx, cy + 16);
    ctx.fillStyle = C.yel; ctx.fillRect(cx, cy + 32, 70 * clamp(comboT / 3, 0, 1), 3);
  }
  // 지시 / 팁
  if (state === 'play') {
    if (order) drawOrder();
    else if (tipT > 0 && tip) drawTip(ctx, W, orderY() + 12, tip);
    else if (level === 1 && levelT > 2.4 && levelT < 26) {
      const tips = ['✋ 바닥의 물건을 끌어서 쓰레기통·재활용·서류함·책장에 넣어요', '🧽 걸레(2)로 먼지와 커피 자국을 박박 문질러요', '💦 분무기(3)로 시든 화분에 물을 줘요', '🖼 삐뚤어진 액자는 손으로 탭! 쉬지 않고 하면 콤보'];
      drawTip(ctx, W, orderY() + 12, tips[Math.min(3, Math.floor((levelT - 2.4) / 6))]);
    }
  }
}
const orderY = () => isLand() ? 88 : 98;
function drawOrder() {
  ctx.font = `13px ${KR}`;
  const txt = `📱 사장님: "${order.txt}"`, w = Math.min(W - 24, ctx.measureText(txt).width + 40), x = W / 2 - w / 2, y = orderY() - 12;
  const flash = order.t > order.max - 0.6 && Math.floor(t * 10) % 2;
  pxBox(ctx, x, y, w, 30, flash ? '#3a2a10' : C.panel, C.yel, 3);
  ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, W / 2, y + 14);
  ctx.fillStyle = C.yel; ctx.fillRect(x + 6, y + 24, (w - 12) * (order.t / order.max), 2);
}

function drawRoomScaled(sh) {
  ctx.setTransform(S * DPR, 0, 0, S * DPR, (OX + sh) * DPR, OY * DPR);
  ctx.imageSmoothingEnabled = false;
  drawRoom();
  paintDirt();
  ctx.drawImage(dirtC, 0, 0, GW * 2, GH * 2, 0, 0, GW * GC, GH * GC);
  drawFront();
  ctx.imageSmoothingEnabled = true;
}
function drawRoom() {
  const T = theme();
  // 벽
  ctx.fillStyle = T.wall; ctx.fillRect(0, 0, RW, WALL_H);
  ctx.fillStyle = T.trim; for (let x = 0; x < RW; x += 20) ctx.fillRect(x, 0, 1, WALL_H);
  ctx.fillRect(0, WALL_H - 6, RW, 6);
  // 바닥 (나무 판자)
  ctx.fillStyle = T.floor; ctx.fillRect(0, WALL_H, RW, RH - WALL_H);
  ctx.fillStyle = T.plank;
  for (let y = WALL_H + 10, r = 0; y < RH; y += 12, r++) { ctx.fillRect(0, y, RW, 1); for (let x = (r % 2) * 30; x < RW; x += 60) ctx.fillRect(x, y - 11, 1, 11); }
  // 카펫
  ctx.fillStyle = T.rugE; ctx.fillRect(RUG.x, RUG.y, RUG.w, RUG.h);
  ctx.fillStyle = T.rug; ctx.fillRect(RUG.x + 3, RUG.y + 3, RUG.w - 6, RUG.h - 6);
  ctx.fillStyle = T.rugE; ctx.globalAlpha = 0.35; for (let x = RUG.x + 11; x < RUG.x + RUG.w - 8; x += 12) ctx.fillRect(x, RUG.y + RUG.h / 2, 6, 2); ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(CX, 0);
  // 창문 (우주 풍경)
  ctx.fillStyle = '#c8c4e8'; ctx.fillRect(122, 12, 76, 58);
  ctx.fillStyle = '#07061a'; ctx.fillRect(126, 16, 68, 50);
  for (let i = 0; i < 18; i++) { const sx = 127 + ((i * 37) % 66), sy = 17 + ((i * 23) % 48); ctx.fillStyle = (i + Math.floor(t * 2)) % 7 === 0 ? C.cyan : '#ffffff'; ctx.fillRect(sx, sy, 1, 1); }
  ctx.fillStyle = T.planet[0]; ctx.beginPath(); ctx.arc(176, 48, 11, 0, 7); ctx.fill();
  ctx.fillStyle = T.planet[1]; ctx.beginPath(); ctx.arc(180, 51, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#c8c4e8'; ctx.fillRect(159, 16, 2, 50); ctx.fillRect(126, 40, 68, 2);
  ctx.restore();
  // 문
  const open = boss ? clamp(boss.t / 0.5, 0, 1) : 0;
  ctx.fillStyle = '#0c0a20'; ctx.fillRect(DOOR.x, DOOR.y, DOOR.w, DOOR.h);
  ctx.fillStyle = '#7a4a2a'; ctx.fillRect(DOOR.x, DOOR.y, DOOR.w * (1 - open * 0.8), DOOR.h);
  ctx.fillStyle = '#5c361e'; ctx.fillRect(DOOR.x + 3, DOOR.y + 4, DOOR.w * (1 - open * 0.8) - 6, 30); ctx.fillRect(DOOR.x + 3, DOOR.y + 40, DOOR.w * (1 - open * 0.8) - 6, 34);
  const rattle = state === 'play' && timeLeft < 4 ? Math.sin(t * 40) * 1.2 : 0;
  ctx.fillStyle = C.yel; ctx.fillRect(DOOR.x + 4 + rattle, DOOR.y + 44, 3, 3);
  ctx.fillStyle = '#eae6ff'; ctx.font = `6px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('CEO', DOOR.x + DOOR.w / 2, DOOR.y - 5);
  // 책장
  const B = TARGETS.book;
  ctx.fillStyle = '#5c3a22'; ctx.fillRect(B.x, B.y, B.w, B.h);
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(B.x + 3, B.y + 3, B.w - 6, B.h - 6);
  const rows = [B.y + 25, B.y + 49, B.y + 73, B.y + 95];
  ctx.fillStyle = '#5c3a22'; for (const y of rows) ctx.fillRect(B.x, y, B.w, 3);
  const BASE = [[3, '#8a6a4a', 14], [2, '#4a6a8a', 12], [3, '#6a4a6a', 15]];
  const all = [...BASE.map(([n, c, h], i) => ({ n, c, h, row: i })), ...shelfBooks.map((b, i) => ({ n: 1, c: b.c, h: b.h, row: 3, i }))];
  let colX = [B.x + 5, B.x + 5, B.x + 5, B.x + 5];
  for (const b of all) for (let k = 0; k < b.n; k++) {
    const r = b.row === 3 ? Math.floor((b.i ?? 0) / 6) % 3 : b.row;
    const row = b.row === 3 ? [1, 2, 0][r] : r;
    if (colX[row] > B.x + B.w - 8) continue;
    ctx.fillStyle = b.c; ctx.fillRect(colX[row], rows[row] - b.h, 4, b.h);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(colX[row], rows[row] - b.h + 2, 4, 1);
    colX[row] += 5;
  }
  drawEmoji(ctx, '🏆', B.x + B.w - 9, rows[3] - 9, 13);
  // 액자
  for (const f of frames) {
    ctx.save(); ctx.translate(f.x, f.y - 10); ctx.rotate(f.a);
    ctx.fillStyle = '#ffe14d'; ctx.fillRect(-14, 0, 28, 24);
    ctx.fillStyle = '#b8862a'; ctx.fillRect(-12, 2, 24, 20);
    ctx.fillStyle = '#eae6ff'; ctx.fillRect(-10, 4, 20, 16);
    drawEmoji(ctx, f.e, 0, 12, 14);
    ctx.restore();
    ctx.fillStyle = '#9a93c9'; ctx.fillRect(f.x - 0.5, f.y - 14, 1, 4);
    if (state === 'play' && Math.abs(f.ta) > 0.01 && tool === 'hand' && Math.floor(t * 3) % 2) { ctx.strokeStyle = C.yel; ctx.lineWidth = 1; ctx.strokeRect(f.x - 17, f.y - 14, 34, 32); }
  }
  // 의자 · 책상
  ctx.save(); ctx.translate(CX, 0);
  ctx.fillStyle = '#2a2236'; ctx.fillRect(142, 74, 38, 32); ctx.fillStyle = '#3e3352'; ctx.fillRect(145, 77, 32, 26);
  ctx.restore();
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(DESK.x, DESK.y, DESK.w, 16);
  ctx.fillStyle = '#a06c40'; ctx.fillRect(DESK.x, DESK.y, DESK.w, 3);
  ctx.fillStyle = '#6a4226'; ctx.fillRect(DESK.x + 3, DESK.y + 16, DESK.w - 6, 32);
  ctx.fillStyle = '#5a361e'; ctx.fillRect(DESK.x + 10, DESK.y + 22, 34, 20); ctx.fillRect(DESK.x + DESK.w - 44, DESK.y + 22, 34, 20);
  ctx.fillStyle = C.yel; ctx.fillRect(DESK.x + 25, DESK.y + 31, 4, 2); ctx.fillRect(DESK.x + DESK.w - 29, DESK.y + 31, 4, 2);
  // 모니터
  ctx.save(); ctx.translate(CX, 0);
  ctx.fillStyle = '#1a1a2e'; ctx.fillRect(152, 82, 30, 20); ctx.fillStyle = '#2a6f9e'; ctx.fillRect(154, 84, 26, 15);
  ctx.fillStyle = C.cyan; ctx.fillRect(157, 87, 12, 2); ctx.fillRect(157, 91, 18, 2);
  ctx.fillStyle = '#1a1a2e'; ctx.fillRect(164, 102, 6, 4);
  // 명패
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(186, 106, 18, 6); ctx.fillStyle = C.yel; ctx.font = `5px ${KR}`; ctx.fillText('사장', 195, 109.5);
  ctx.restore();
  // 서류함
  const P = TARGETS.paper;
  ctx.fillStyle = '#9a93c9'; ctx.fillRect(P.x + 2, P.y + 10, P.w - 4, 10); ctx.fillStyle = '#c8c4e8'; ctx.fillRect(P.x + 2, P.y + 10, P.w - 4, 2);
  for (let i = 0; i < Math.min(trayN, 6); i++) { ctx.fillStyle = i % 2 ? '#ffffff' : '#eae6ff'; ctx.fillRect(P.x + 5, P.y + 9 - i * 1.5, P.w - 10, 1.5); }
  // 머그컵
  if (mug) {
    const wob = mug.wob > 0 ? Math.sin(t * 30) * 0.3 : 0;
    ctx.save(); ctx.translate(MUG.x, MUG.y + 4); ctx.rotate(wob); drawEmoji(ctx, '☕', 0, -6, 12); ctx.restore();
    if (mug.wob > 0 && Math.floor(t * 8) % 2) { ctx.fillStyle = C.red; ctx.font = `9px ${PX}`; ctx.fillText('!', MUG.x, MUG.y - 16); }
  }
  // 화분
  if (plant) {
    ctx.fillStyle = '#b35c1e'; ctx.fillRect(PLANT.x - 10, PLANT.y - 12, 20, 14); ctx.fillStyle = '#d9783a'; ctx.fillRect(PLANT.x - 12, PLANT.y - 14, 24, 4);
    const b = plant.bounce > 0 ? Math.sin(plant.bounce * 20) * 2 : 0;
    if (plant.done) drawEmoji(ctx, '🌻', PLANT.x, PLANT.y - 28 - b, 26);
    else { ctx.save(); ctx.translate(PLANT.x, PLANT.y - 14); ctx.rotate(0.5 * plant.wilt); ctx.globalAlpha = 0.6 + 0.4 * (1 - plant.wilt); drawEmoji(ctx, plant.wilt > 0.5 ? '🥀' : '🌿', 0, -12, 22); ctx.restore(); ctx.globalAlpha = 1; }
    if (!plant.done && state === 'play') { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(PLANT.x - 12, PLANT.y + 4, 24, 3); ctx.fillStyle = C.cyan; ctx.fillRect(PLANT.x - 12, PLANT.y + 4, 24 * (1 - plant.wilt), 3); }
  }
  // 쓰레기통
  for (const k of ['trash', 'recycle']) {
    const r = TARGETS[k], col = k === 'trash' ? ['#6a6a86', '#4a4a64'] : ['#2fbf6a', '#1f8a4a'];
    ctx.fillStyle = col[1]; ctx.fillRect(r.x + 2, r.y + 8, r.w - 4, r.h - 8);
    ctx.fillStyle = col[0]; ctx.fillRect(r.x + 4, r.y + 10, r.w - 8, r.h - 12);
    ctx.fillStyle = col[1]; ctx.fillRect(r.x, r.y + 4, r.w, 5);
    const fill = Math.min(binFill[k], 8);
    for (let i = 0; i < fill; i++) { ctx.fillStyle = ['#ffe14d', '#ff9a3a', '#eae6ff', '#7dff8a'][i % 4]; ctx.fillRect(r.x + 4 + (i * 7) % 18, r.y + 2 - Math.floor(i / 3) * 2, 4, 3); }
    drawEmoji(ctx, k === 'trash' ? '🗑️' : '♻️', r.x + r.w / 2, r.y + 23, 12);
    ctx.fillStyle = '#eae6ff'; ctx.font = `6px ${KR}`; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h - 4);
  }
  // 들고 있는 물건이 갈 곳을 반짝 표시
  if (held) {
    const r = TARGETS[held.cat];
    if (Math.floor(t * 4) % 2) { ctx.strokeStyle = C.lime; ctx.lineWidth = 1.5; ctx.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4); }
    for (const [k, rr] of Object.entries(TARGETS)) if (k !== held.cat && inRect(held.x, held.y - 4, rr, k === 'book' ? 0 : 6)) { ctx.strokeStyle = C.red; ctx.strokeRect(rr.x - 2, rr.y - 2, rr.w + 4, rr.h + 4); }
  }
}
function drawFront() {
  // 물건
  const sorted = items.filter(i => i !== held && (!i.placed || i.gone > 0)).sort((a, b) => a.y - b.y);
  for (const it of sorted) {
    if (it.placed) {
      const r = TARGETS[it.into], k = it.gone;
      const x = r.x + r.w / 2 + (it.x - r.x - r.w / 2) * k, y = r.y + 6 + (it.y - r.y - 6) * k;
      ctx.globalAlpha = k; drawEmoji(ctx, it.e, x, y - 6, 16 * (0.4 + 0.6 * k)); ctx.globalAlpha = 1; continue;
    }
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(it.x - 6, it.y - 1, 12, 2);
    ctx.save(); ctx.translate(it.x, it.y - 7 - it.z); ctx.rotate(it.rot); drawEmoji(ctx, it.e, 0, 0, 15); ctx.restore();
  }
  // 로봇청소기
  if (robot) {
    blit(ctx, ROBOT, robot.x, robot.y - 3, 2);
    if (robot.off > 0) { ctx.fillStyle = C.dim; ctx.font = `6px ${KR}`; ctx.textAlign = 'center'; ctx.fillText(`zZ ${Math.ceil(robot.off)}`, robot.x, robot.y - 14); }
    else if (Math.floor(t * 4) % 2) { ctx.fillStyle = C.red; ctx.fillRect(robot.x - 1, robot.y - 10, 2, 2); }
  }
  // 고양이
  if (cat) {
    ctx.save(); ctx.translate(cat.x, cat.y - 8 + Math.abs(Math.sin(cat.legs)) * -1.5); ctx.scale(cat.dir === 1 ? -1 : 1, 1); blit(ctx, CAT, 0, 0, 2); ctx.restore();
  }
  // 사장님
  if (boss) {
    const by = boss.y - 26 + (boss.t < 1.9 ? Math.abs(Math.sin(boss.t * 9)) * -2 : 0);
    blit(ctx, BOSS, boss.x, by, 3);
    drawEmoji(ctx, boss.face, boss.x, by - 26, 20);
    if (boss.t > 1.9 && !bossRes) { ctx.fillStyle = C.ink; ctx.font = `7px ${KR}`; ctx.textAlign = 'center'; ctx.fillText(boss.t % 0.8 < 0.4 ? '흐음…' : '어디 보자…', boss.x, by - 42); drawEmoji(ctx, '🔍', boss.x - 22, by - 6 + Math.sin(boss.t * 6) * 3, 12); }
  }
  // 파티클
  for (const p of parts) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c;
    if (p.star) { ctx.fillRect(p.x - p.sz, p.y - 0.5, p.sz * 2, 1); ctx.fillRect(p.x - 0.5, p.y - p.sz, 1, p.sz * 2); }
    else if (p.bubble) { ctx.strokeStyle = p.c; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz, 0, 7); ctx.stroke(); }
    else ctx.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz);
  }
  ctx.globalAlpha = 1;
  // 들고 있는 물건
  if (held) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(held.x - 7, held.y + 4, 14, 2); drawEmoji(ctx, held.e, held.x, held.y - 8, 19); }
  // 도구 커서
  if (state === 'play' && pointer.seen && !shell.paused()) {
    const x = pointer.rx, y = pointer.ry;
    if (tool === 'cloth') {
      ctx.strokeStyle = 'rgba(94,242,255,.55)'; ctx.lineWidth = 0.8; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      drawEmoji(ctx, '🧽', x + (pointer.down ? Math.sin(t * 30) * 1.5 : 0), y, 16);
    } else if (tool === 'spray') {
      if (pointer.down) { ctx.strokeStyle = 'rgba(159,232,255,.5)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.stroke(); }
      drawEmoji(ctx, '🧴', x + 10, y + 10, 16);
    } else if (!held) drawEmoji(ctx, pointer.down ? '✊' : '✋', x + 2, y + 4, 15);
  }
}

// ---------- 시작 ----------
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`; if (u) w.querySelector('b').textContent = u.nickname; }
}
lifeLine();
pixelizeBigs();
for (const b of document.querySelectorAll('#tools button i')) setPixelEmoji(b, b.textContent.trim(), 30);
$('start').onclick = () => { sound.unlock(); newGame(); };
$('retry').onclick = () => newGame();
$('next').onclick = () => nextStage();
shell.init({
  game: GAME_ID, track: 'office', countdown: true, buddy: 'tr',
  isPlaying: () => state === 'play',
  onRestart: () => { $('bossres').hidden = true; shelfBooks = []; trayN = 0; binFill = { trash: 0, recycle: 0 }; newGame(); }, restartLabel: '처음부터 다시',
  info: () => `${level}단계 · ${theme().name} · 청결 ${Math.floor(pct)}% · 시말서 ${MAX_LIVES - lives}장 · ${score.toLocaleString()}점${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
shell.onPause(p => { if (p) release(); });

let lastF = performance.now();
function loop(now) {
  const dt = Math.min((now - lastF) / 1000, 0.05); lastF = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
requestAnimationFrame(loop);

window.__game = {
  get state() { return state; }, get level() { return level; }, get score() { return score; }, get pct() { return pct; }, get lives() { return lives; },
  get items() { return items; }, get blobs() { return blobs; }, get frames() { return frames; }, get plant() { return plant; }, get tool() { return tool; }, get mod() { return mod; },
  get timeLeft() { return timeLeft; }, get combo() { return combo; }, get order() { return order; }, get cat() { return cat; }, get robot() { return robot; }, get mug() { return mug; },
  setMod(id) { nextMod = id; }, startLevel: () => { if (state === 'intro' || state === 'over') newGame(); else { level++; startLevel(); } },
  newGame, nextStage, setTool, setTime(v) { timeLeft = v; }, setLives(n) { lives = n; },
  toScreen, toRoom, targets: TARGETS, plantPos: PLANT,
  dirtCells() { const out = []; for (let i = 0; i < dirt.length; i++) if (dirt[i] > 0.05) out.push([(i % GW) * GC + 2, Math.floor(i / GW) * GC + 2, kind[i]]); return out; },
  // 테스트용: 다 치운 상태로
  solve() { dirt.fill(0); dirtDirty = true; for (const b of blobs) b.done = true; for (const it of items) { it.placed = true; it.gone = 0; it.into = it.cat; } for (const f of frames) f.ta = 0; plant.done = true; plant.wilt = 0; },
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
