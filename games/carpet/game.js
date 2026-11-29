// 우주 카페트 대청소: 외계 고양이가 더럽힌 픽셀 카페트를 청소기로 닦는 게임
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
const VS = challenge.incoming('carpet');
import { C, PX, drawSpace, drawOrbiters, drawFlyers, drawTopHUD, drawTip, pxBar, pxBox, drawEmoji, blit, sprite, pixelizeBigs, setPixelEmoji } from '../../js/space.js';

import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';
const GAME_ID = 'carpet';
const MODS = [
  { id: 'dark', icon: '🌑', name: '정전', desc: '청소기 불빛 주변만 보여요 · 점수 1.4배', color: '#ff4fd8', mult: 1.4 },
  { id: 'cats', icon: '🐾', name: '고양이 파티', desc: '외계 고양이가 쉴 새 없이 들어와요 · 1.3배', color: '#7dff8a', mult: 1.3 },
  { id: 'juice', icon: '🧃', name: '주스 대참사', desc: '번지는 주스가 잔뜩! 빨리 닦아요 · 1.3배', color: '#be5ae6', mult: 1.3 },
  { id: 'gold', icon: '💎', name: '보물 카페트', desc: '얼룩 밑에 보물이 세 배로 숨어 있어요', color: '#ffe14d', mult: 1 },
  { id: 'rush', icon: '⏱', name: '타임어택', desc: '제한 시간이 25% 줄어요 · 점수 1.5배', color: '#ffe14d', mult: 1.5, min: 3 },
];
let mod = null, nextMod = null, warnSec = 0;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

let COLS = 18; const SUB = 4;               // 카페트 가로 칸 수, 한 칸을 4x4 도트로
let W = 0, H = 0, DPR = 1;
let state = 'intro';                     // intro | play | clear
let level = 1, runScore = 0, bonus = 0, over = false;
let t = 0, levelTime = 0, frameDt = 0.016;
let rows = 24, cs = 16, cx0 = 0, cy0 = 0;
let dirt = new Float32Array(0), kind = new Uint8Array(0), noise = new Float32Array(0);
let startSum = 1, cleanPct = 0, probeTimer = 0, mustHint = 0;
let bag = 0, emptying = 0, turbo = 0, shake = 0;
let cat = null, catTimer = 4, item = null, itemTimer = 10;
const spills = [], pops = [];
let combo = 0, comboT = 0, bestCombo = 0, found = 0, ufo = null, ufoTimer = 12;
let treasure = new Uint8Array(0), nap = new Float32Array(0), napDirty = true;
const RS = 8;                            // 카페트 털 표현용: 한 칸을 8x8 도트로
const napC = document.createElement('canvas'), nctx = napC.getContext('2d');
const TREASURE = { 1: { e: '🪙', v: 10, txt: '+10 코인!' }, 2: { e: '💎', v: 30, txt: '보석! +30 코인' }, 3: { e: '🧦', v: 0, txt: '양말…? 누구 거야' }, 4: { e: '🔑', v: 15, txt: '열쇠 발견! +15 코인' } };
const pointer = { x: 0, y: 0, px: 0, py: 0, down: false, touch: false, moved: 0, seen: false };
const rug = document.createElement('canvas'), rctx = rug.getContext('2d');
const dirtC = document.createElement('canvas'), dctx = dirtC.getContext('2d');

const timeLimit = () => Math.round((45 - Math.min(level - 1, 10) * 1.2) * (mod?.id === 'rush' ? 0.75 : 1));
const brushR = () => cs * (turbo > 0 ? 2.5 : 1.45);

// ---------- 화면 크기 ----------
const isLand = () => W > H * 1.15;
// 가로 화면: 먼지통은 왼쪽, 카페트는 가운데~오른쪽에 넓게
function area() {
  if (isLand()) return { x: 168, w: W - 168 - 70, top: 84, bottom: 18 };
  return { x: 14, w: W - 28, top: 124, bottom: 92 };
}
function fit() {
  const A = area(), ah = H - A.top - A.bottom;
  cs = Math.max(8, Math.floor(Math.min(A.w / COLS, ah / rows)));
  cx0 = Math.round(A.x + (A.w - COLS * cs) / 2);
  cy0 = Math.round(A.top + (ah - rows * cs) / 2);
}
// 칸 수는 판을 시작할 때 화면 비율에 맞춰 정한다 (가로면 가로로 긴 카페트)
function pickGrid() {
  const A = area(), ah = H - A.top - A.bottom;
  if (isLand()) { rows = 12; COLS = Math.max(18, Math.min(30, Math.round(A.w / (ah / rows)))); }
  else { COLS = 18; rows = Math.max(12, Math.min(30, Math.floor(ah / (A.w / COLS)))); }
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  fit();
}
window.addEventListener('resize', resize);

// ---------- 카페트: 단색 털 카페트 (얼룩이 잘 보이게 무늬 없이, 털결만) ----------
const RUGS = [
  { base: '#e6d8bc', edge: '#8a6a4a', line: '#c4ab84' },   // 크림 울
  { base: '#bccaa6', edge: '#55684a', line: '#9aae86' },   // 세이지
  { base: '#b3c4d6', edge: '#4a5f7e', line: '#90a6c0' },   // 더스티 블루
  { base: '#e6c0b4', edge: '#93594e', line: '#cf9e92' },   // 로즈
];
function makeRug() {
  const w = COLS * RS, h = rows * RS;
  rug.width = napC.width = w; rug.height = napC.height = h;
  dirtC.width = COLS * SUB; dirtC.height = rows * SUB;
  nap = new Float32Array(w * h); napDirty = true;
  const img = rctx.createImageData(w, h);
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const P = RUGS[(level - 1) % RUGS.length], base = hex(P.base), edge = hex(P.edge), line = hex(P.line);
  // 털결: 위아래로 이어지는 잔결 + 뭉친 털(덩어리 노이즈)
  const clump = [], cw = Math.ceil(w / 6) + 2, ch = Math.ceil(h / 6) + 2;
  for (let i = 0; i < cw * ch; i++) clump.push(Math.random());
  const cl = (x, y) => { const gx = x / 6, gy = y / 6, x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, g = (a, b) => clump[b * cw + a];
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy; };
  const prev = new Float32Array(w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    const fib = prev[x] = prev[x] * 0.55 + (Math.random() - 0.5) * 0.45;
    let c = base;
    if (e < 4) c = edge; else if (e === 6) c = line;
    const k = 1 + fib * 0.16 + (cl(x, y) - 0.5) * 0.12 + (Math.random() < 0.012 ? -0.18 : 0);
    const i = (y * w + x) * 4;
    img.data[i] = Math.min(255, c[0] * k); img.data[i + 1] = Math.min(255, c[1] * k); img.data[i + 2] = Math.min(255, c[2] * k); img.data[i + 3] = 255;
  }
  rctx.putImageData(img, 0, 0);
}
// 청소기가 지나간 자리에 털결 줄무늬가 남는다 (진짜 청소기 자국처럼)
function brushNap(bx, by, dx, dy, R) {
  if (!(Math.abs(dx) + Math.abs(dy) >= 0.5)) return;      // 처음 누른 순간(NaN)이나 멈춰 있을 땐 그대로
  const w = COLS * RS, h = rows * RS, sc = RS / cs;
  const dir = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 1 : -1) : (dx < 0 ? 0.6 : -0.6);
  const px = (bx - cx0) * sc, py = (by - cy0) * sc, pr = R * 0.8 * sc;
  for (let y = Math.max(0, Math.floor(py - pr)); y <= Math.min(h - 1, Math.ceil(py + pr)); y++)
    for (let x = Math.max(0, Math.floor(px - pr)); x <= Math.min(w - 1, Math.ceil(px + pr)); x++) {
      if (Math.abs(x - px) > pr * 0.95 || Math.abs(y - py) > pr * 0.5) continue;   // 청소기 머리 모양(가로로 넓은 직사각형)
      const i = y * w + x; nap[i] += (dir - nap[i]) * 0.5;
    }
  napDirty = true;
}
function paintNap() {
  if (!napDirty) return; napDirty = false;
  const w = COLS * RS, h = rows * RS, img = nctx.createImageData(w, h), d = img.data;
  for (let i = 0; i < nap.length; i++) {
    const v = nap[i]; if (Math.abs(v) < 0.03) continue;
    const p = i * 4, c = v > 0 ? 255 : 30;
    d[p] = c; d[p + 1] = c; d[p + 2] = c; d[p + 3] = Math.min(95, Math.abs(v) * 95);
  }
  nctx.putImageData(img, 0, 0);
}

// ---------- 얼룩 ----------
const idx = (c, r) => r * COLS + c;
function stain(c, r, rad, k, amt) {
  for (let y = Math.floor(r - rad); y <= Math.ceil(r + rad); y++) for (let x = Math.floor(c - rad); x <= Math.ceil(c + rad); x++) {
    if (x < 0 || y < 0 || x >= COLS || y >= rows) continue;
    const d = Math.hypot(x - c, y - r) + Math.random() * 0.8;
    if (d > rad) continue;
    const i = idx(x, y);
    if (kind[i] === 3 && k !== 3) continue;
    dirt[i] = Math.max(dirt[i], amt * (1 - d / (rad + 1) * 0.5)); kind[i] = k;
  }
}
function makeDirt() {
  const n = COLS * rows;
  dirt = new Float32Array(n); kind = new Uint8Array(n); noise = new Float32Array(n * SUB * SUB);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random();
  const R = () => Math.random();
  for (let i = 0; i < 6 + level * 2; i++) stain(R() * COLS, R() * rows, 1.5 + R() * 2.2, 1, 1);          // 흙
  for (let i = 0; i < 2 + Math.floor(level / 2); i++) stain(R() * COLS, R() * rows, 1 + R() * 1.4, 2, 1); // 주스
  for (let i = 0; i < Math.min(1 + level, 9); i++) {                                                      // 껌
    const c = (R() * COLS) | 0, r = (R() * rows) | 0;
    dirt[idx(c, r)] = 2.5; kind[idx(c, r)] = 3;
    if (R() < 0.5 && c + 1 < COLS) { dirt[idx(c + 1, r)] = 2.5; kind[idx(c + 1, r)] = 3; }
  }
  spills.length = 0;
  for (let i = 0; i < Math.min(1 + Math.floor(level / 2), 4) + (mod?.id === 'juice' ? 4 : 0); i++) {
    const c = (R() * COLS) | 0, r = (R() * rows) | 0;
    dirt[idx(c, r)] = 1.2; kind[idx(c, r)] = 2;
    spills.push({ i: idx(c, r), left: 5 + level, timer: 1 + R() });
  }
  treasure = new Uint8Array(n);       // 큰 흙 얼룩 밑에 보물이 숨어 있다
  const muddy = []; for (let i = 0; i < n; i++) if (kind[i] === 1 && dirt[i] > 0.7) muddy.push(i);
  for (let k = 0; k < Math.min((3 + (level > 3 ? 1 : 0)) * (mod?.id === 'gold' ? 3 : 1), muddy.length); k++) {
    const i = muddy.splice((R() * muddy.length) | 0, 1)[0];
    const roll = R(); treasure[i] = roll < 0.12 ? 2 : roll < 0.3 ? 3 : roll < 0.45 ? 4 : 1;
  }
  startSum = Math.max(1, sumDirt());
  cleanPct = 0; mustHint = 0;
}
// 껌과 번지는 주스 원천은 다 닦아야 완료
function mustLeft() {
  for (let i = 0; i < dirt.length; i++) if (kind[i] === 3 && dirt[i] > 0.05) return { c: i % COLS, r: (i / COLS) | 0, k: 3 };
  for (const s of spills) if (dirt[s.i] > 0.05) return { c: s.i % COLS, r: (s.i / COLS) | 0, k: 2 };
  return null;
}
const sumDirt = () => { let s = 0; for (let i = 0; i < dirt.length; i++) s += Math.min(dirt[i], 1) * (kind[i] === 3 ? 2.5 : 1); return s; };

function paintDirt() {
  // 칸 사이를 부드럽게 이어서(쌍선형 보간) 네모 블록이 아니라 번진 얼룩처럼 보이게
  const w = COLS * SUB, h = rows * SUB;
  const img = dctx.createImageData(w, h), d = img.data;
  const COL = { 1: [[86, 54, 28], [112, 74, 40], [64, 40, 20]], 2: [[128, 28, 120], [160, 44, 150], [96, 18, 92]], 3: [[255, 64, 196], [255, 130, 220], [214, 30, 150]] };
  const val = (c, r) => (c < 0 || r < 0 || c >= COLS || r >= rows) ? 0 : (kind[idx(c, r)] === 3 ? 0 : Math.min(1, dirt[idx(c, r)]));
  for (let Y = 0; Y < h; Y++) {
    const gy = (Y + 0.5) / SUB - 0.5, r0 = Math.floor(gy), fy = gy - r0;
    for (let X = 0; X < w; X++) {
      const c = (X / SUB) | 0, r = (Y / SUB) | 0, i = idx(c, r);
      const nz = noise[i * 16 + (Y % SUB) * 4 + (X % SUB)];
      const p = (Y * w + X) * 4;
      if (kind[i] === 3 && dirt[i] > 0.02) {          // 껌: 칸 그대로, 모서리만 깎기
        const ex = X % SUB, ey = Y % SUB;
        if ((ex === 0 || ex === SUB - 1) && (ey === 0 || ey === SUB - 1)) continue;
        if (nz > Math.min(1, 0.75 + dirt[i] * 0.2)) continue;
        const col = COL[3][(nz * 7 | 0) % 3]; d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 250; continue;
      }
      const gx = (X + 0.5) / SUB - 0.5, c0 = Math.floor(gx), fx = gx - c0;
      const v = (val(c0, r0) * (1 - fx) + val(c0 + 1, r0) * fx) * (1 - fy) + (val(c0, r0 + 1) * (1 - fx) + val(c0 + 1, r0 + 1) * fx) * fy;
      if (v < 0.04 || v * 1.35 < 0.18 + nz * 0.55) continue;
      // 색은 가장 진한 이웃 칸의 종류를 따른다
      let best = 0, k = 1;
      for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const vv = val(c0 + dc, r0 + dr); if (vv > best) { best = vv; k = kind[idx(Math.min(COLS - 1, Math.max(0, c0 + dc)), Math.min(rows - 1, Math.max(0, r0 + dr)))] || 1; } }
      const col = COL[k][(nz * 7 | 0) % 3];
      d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = Math.round(170 + Math.min(1, v) * 80);
    }
  }
  dctx.putImageData(img, 0, 0);
}

// ---------- 외계 고양이 ----------
const CAT = sprite([
  '..y......y..',
  '...y....y...',
  '.gg......gg.',
  '.gggggggggg.',
  'ggewggggewgg',
  'ggeeggggeegg',
  'gggggnnggggg',
  '.gggggggggg.',
  '..g.g..g.g..',
], { y: C.yel, g: C.lime, e: '#07061a', w: '#ffffff', n: C.mag });
function spawnCat() {
  const side = Math.random() < 0.5 ? -1 : 1;
  const way = [];
  for (let k = 0; k < 3 + Math.min(level, 4); k++) way.push({ c: 1 + Math.random() * (COLS - 2), r: 1 + Math.random() * (rows - 2) });
  way.push({ c: side > 0 ? -3 : COLS + 3, r: Math.random() * rows });
  cat = { c: side > 0 ? COLS + 2 : -2, r: Math.random() * rows, way, speed: 3.2 + Math.min(level, 10) * 0.35, flee: false, print: 0, dir: -side };
}
function updateCat(dt, bx, by, cleaning) {
  if (!cat) { catTimer -= dt; if (catTimer <= 0 && state !== 'clear') spawnCat(); return; }
  const target = cat.way[0];
  const dx = target.c - cat.c, dy = target.r - cat.r, d = Math.hypot(dx, dy);
  const sp = cat.speed * (cat.flee ? 3.2 : 1);
  if (d < 0.2) { cat.way.shift(); if (!cat.way.length) { cat = null; catTimer = (Math.max(2.5, 8 - level * 0.6) + Math.random() * 3) * (mod?.id === 'cats' ? 0.25 : 1); } return; }
  cat.c += dx / d * sp * dt; cat.r += dy / d * sp * dt;
  if (Math.abs(dx) > 0.01) cat.dir = dx > 0 ? 1 : -1;
  // 발자국
  cat.print -= dt;
  if (!cat.flee && cat.print <= 0 && state === 'play') {
    cat.print = 0.16;
    const c = Math.floor(cat.c), r = Math.floor(cat.r + 0.4);
    if (c >= 0 && r >= 0 && c < COLS && r < rows) { const i = idx(c, r); if (kind[i] !== 3) { dirt[i] = Math.max(dirt[i], 0.8); kind[i] = 1; } }
  }
  // 청소기에 닿으면 깜짝 놀라 도망
  if (!cat.flee && cleaning) {
    const sx = cx0 + cat.c * cs, sy = cy0 + cat.r * cs;
    if (Math.hypot(bx - sx, by - sy) < brushR() + cs * 0.8) {
      cat.flee = true;
      const exit = cat.c < COLS / 2 ? -4 : COLS + 4;
      cat.way = [{ c: exit, r: cat.r }];
      bonus += 100; meow(); shake = 6; if (navigator.vibrate) try { navigator.vibrate(30); } catch {}
      pop('냥!? +100', sx, sy - cs * 1.5, C.lime, 22);
    }
  }
}

// ---------- 소리 ----------
let audio = null, vac = null;
function initAudio() {
  if (audio) return;
  try {
    audio = sound.context();
    if (!audio) return;
    const len = audio.sampleRate, buf = audio.createBuffer(1, len, len), dd = buf.getChannelData(0);
    for (let i = 0; i < len; i++) dd[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.9;
    vac = audio.createGain(); vac.gain.value = 0;
    src.connect(bp); bp.connect(vac); vac.connect(sound.out()); src.start();
  } catch { audio = null; }
}
const vacVol = v => { if (audio && vac) vac.gain.setTargetAtTime(v, audio.currentTime, 0.04); };
function tone(seq, type = 'square', vol = 0.12) {
  if (!audio) return;
  const now = audio.currentTime;
  for (const [dt, f0, f1, len] of seq) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, now + dt); o.frequency.exponentialRampToValueAtTime(f1, now + dt + len);
    g.gain.setValueAtTime(vol, now + dt); g.gain.exponentialRampToValueAtTime(0.0001, now + dt + len);
    o.connect(g); g.connect(sound.out()); o.start(now + dt); o.stop(now + dt + len + 0.02);
  }
}
const meow = () => tone([[0, 600, 900, 0.12], [0.12, 900, 500, 0.2]], 'triangle', 0.18);
const blip = () => tone([[0, 400, 1200, 0.15]]);
const fanfare = () => tone([[0, 523, 523, 0.12], [0.12, 659, 659, 0.12], [0.24, 784, 784, 0.12], [0.36, 1046, 1046, 0.3]]);

// ---------- 입력 ----------
const btnRect = () => ({ x: 14, y: H - 78, w: 132, h: 46 });
const inBtn = (x, y) => { const b = btnRect(); return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; };
function setPointer(e) {
  const r = canvas.getBoundingClientRect();
  pointer.touch = e.pointerType === 'touch'; pointer.seen = true;
  pointer.x = e.clientX - r.left;
  pointer.y = e.clientY - r.top - (pointer.touch ? 50 : 0);
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  initAudio(); if (audio && audio.state === 'suspended') audio.resume();
  const r = canvas.getBoundingClientRect();
  if (inBtn(e.clientX - r.left, e.clientY - r.top) && bag > 15 && emptying <= 0) { emptyBag(); return; }
  canvas.setPointerCapture(e.pointerId);
  pointer.down = true; setPointer(e); pointer.px = pointer.x; pointer.py = pointer.y;
});
canvas.addEventListener('pointermove', e => { if (pointer.down || e.pointerType === 'mouse') setPointer(e); });
const up = () => { pointer.down = false; };
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => e.preventDefault());
function emptyBag() { emptying = 0.6; blip(); pop('먼지통 비움!', 80, H - 100, C.yel, 18); }

// ---------- 흐름 ----------
function startLevel() {
  state = 'play';
  mod = nextMod ? MODS.find(m => m.id === nextMod) : shell.pickMod(MODS, level); nextMod = null; warnSec = 0;
  levelTime = 0; bag = 0; emptying = 0; turbo = 0; bonus = 0; shake = 0;
  combo = 0; comboT = 0; bestCombo = 0; found = 0; ufo = null; ufoTimer = Math.max(6, 13 - level);
  pickGrid();
  fit(); makeRug(); makeDirt();
  cat = null; catTimer = Math.max(2, 5 - level * 0.3); item = null; itemTimer = 7 + Math.random() * 5;
  pops.length = 0;
  $('next').hidden = false;
  $('intro').hidden = true; $('clear').hidden = true;
  if (mod?.id === 'cats') catTimer = 1;
  if (mod) shell.showMod(mod, level);
  else shell.banner(`LV.${String(level).padStart(2, '0')}`, `${timeLimit()}초 안에 95% 닦기! 껌은 꼭!`, { kicker: 'STAGE START', ms: 1600 });
  sound.play('whoosh');
}
function finishLevel() {
  state = 'clear'; over = false;
  pointer.down = false; vacVol(0); fanfare();
  cat = null;
  const par = 20 + level * 3;
  const stars = levelTime <= par ? 3 : levelTime <= par + 12 ? 2 : 1;
  const gain = Math.round((500 + level * 200 + stars * 300 + Math.max(0, Math.round((par - levelTime) * 10)) + bonus) * (mod?.mult || 1));
  runScore += gain;
  $('clear').querySelector('h2').textContent = '카페트가 반짝반짝!';
  setPixelEmoji($('clear').querySelector('.big'), '✨');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${levelTime.toFixed(1)}초 만에 다 닦았어요!${mod && mod.mult > 1 ? ` · ${mod.icon} ${mod.name} ×${mod.mult}` : ''}`;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const coins = profile.record('carpet', { cleared: true, level, time: levelTime, par, timeLeft: timeLimit() - levelTime, acc: undefined, gain });
  if (found) profile.addCoins(found);
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins + found} 코인 🪙${found ? ` (보물 ${found})` : ''}</small><small>최고 콤보 ${bestCombo}</small>`);
  showVs();
  shell.best(runScore, $('score-box'));
  recordScore();
  for (let i = 0; i < 20; i++) pops.push({ k: 'e', e: '✨', x: cx0 + Math.random() * COLS * cs, y: cy0 + Math.random() * rows * cs, vx: 0, vy: -40, life: 1.2 + Math.random() });
  setTimeout(() => { if (state === 'clear') $('clear').hidden = false; }, 900);
}
function gameOver() {
  state = 'clear'; over = true;
  pointer.down = false; vacVol(0);
  $('clear').querySelector('h2').textContent = 'TIME OVER';
  setPixelEmoji($('clear').querySelector('.big'), '⏰');
  $('stars').textContent = '';
  $('clear-msg').textContent = `Lv.${level}에서 시간이 다 됐어요. 고양이가 이겼어요 😼`;
  $('score-box').innerHTML = `이번 판 총 ${runScore.toLocaleString()}점`;
  profile.record('carpet', { cleared: false, level });
  if (found) { profile.addCoins(found); $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">찾은 보물 +${found} 코인 🪙</small>`); }
  showVs();
  shell.best(runScore, $('score-box'));
  sound.play('wrong');
  $('next').hidden = true;
  if (runScore > 0) recordScore(); else $('rec').textContent = '';
  setTimeout(() => { $('clear').hidden = false; }, 500);
}
async function recordScore() {
  const rec = $('rec');
  rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) {
    rec.innerHTML = '로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/carpet/index.html">로그인하기</a>';
    return;
  }
  rec.textContent = '랭킹에 기록하는 중…';
  try {
    await backend.submitScore(GAME_ID, runScore);
    rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!';
  } catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}
function showVs() {
  const u = backend.configured && backend.user();
  challenge.resultBox($('vsbox'), 'carpet', '우주 카페트 대청소', VS, runScore, level, u ? u.nickname : '');
}
challenge.showBanner(document.querySelector('#intro .card'), VS);

function showWho() {
  const w = $('who');
  const u = backend.configured ? backend.user() : null;
  if (!backend.configured) w.textContent = '';
  else w.innerHTML = u ? `👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요` : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/carpet/index.html">로그인하면 랭킹에 기록돼요</a>';
  if (u) w.querySelector('b').textContent = u.nickname;
}
showWho();
pixelizeBigs();
$('start').onclick = () => { initAudio(); level = 1; runScore = 0; startLevel(); };
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { if (over) { level = 1; runScore = 0; over = false; } startLevel(); };
shell.init({
  game: GAME_ID, track: 'drive', countdown: true,
  isPlaying: () => state === 'play',
  onRestart: () => $('retry').onclick(),
  restartLabel: '이 카페트 다시',
  info: () => `LV.${level} · 깨끗함 ${Math.round(cleanPct * 100)}% · 남은 ${Math.max(0, Math.ceil(timeLimit() - levelTime))}초${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
shell.onPause(on => { if (on) { pointer.down = false; vacVol(0); } });

function pop(txt, x, y, c = '#fff', size = 20) { x = Math.max(txt.length * size * 0.32 + 8, Math.min(W - txt.length * size * 0.32 - 8, x)); pops.push({ k: 't', txt, x, y, vx: 0, vy: -45, life: 1.1, c, size }); }

// ---------- 콤보 / 보물 / UFO ----------
const brushPrev = { x: NaN, y: NaN };
function cellCleaned(i, x, y) {
  combo++; comboT = 0.9; bestCombo = Math.max(bestCombo, combo);
  bonus += 4 * Math.min(combo, 60);
  if (combo % 10 === 0) { pop(`${combo} COMBO!`, x, y - 24, [C.cyan, C.mag, C.yel][(combo / 10) % 3], 22 + Math.min(combo, 40) / 4); blip(); }
  if (combo === 30 && turbo <= 0) { turbo = 4; pop('FEVER! 자동 터보', W / 2, H * 0.45, C.yel, 30); shake = 6; }
  const tr = treasure[i];
  if (tr) {
    treasure[i] = 0;
    const T = TREASURE[tr];
    found += T.v; bonus += T.v * 10;
    pops.push({ k: 'e', e: T.e, x, y, vx: 0, vy: -70, life: 1.6, big: true });
    pop(T.txt, x, y - 40, tr === 3 ? C.dim : C.yel, 20);
    tone([[0, 880, 880, 0.08], [0.08, 1320, 1320, 0.2]], 'square', 0.14);
  }
}
const UFO_R = () => cs * 2.3;
function updateUfo(dt, bx, by, cleaning) {
  if (!ufo) {
    ufoTimer -= dt;
    if (ufoTimer <= 0) ufo = { c: 2 + Math.random() * (COLS - 4), r: 2 + Math.random() * (rows - 4), phase: 'in', k: 0, side: Math.random() < 0.5 ? -1 : 1 };
    return;
  }
  ufo.k += dt;
  if (ufo.phase === 'in' && ufo.k > 0.7) { ufo.phase = 'aim'; ufo.k = 0; }
  else if (ufo.phase === 'aim' && ufo.k > Math.max(1.1, 1.8 - level * 0.06)) { ufo.phase = 'drop'; ufo.k = 0; }
  else if (ufo.phase === 'drop' && ufo.k > 0.32) {
    const x = cx0 + ufo.c * cs, y = cy0 + ufo.r * cs;
    if (cleaning && Math.hypot(bx - x, by - y) < UFO_R() + cs * 0.5) {          // 떨어지는 흙폭탄을 청소기로 받으면!
      bonus += 200; pop('꿀꺽! 흙폭탄 흡입 +200', x, y - 30, C.lime, 20); blip();
    } else {
      stain(ufo.c, ufo.r, 2.4 + Math.min(level, 8) * 0.12, 1, 1.15);
      startSum += 6; shake = 10; pop('퍽!', x, y - 20, '#c98a4a', 30);
      for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28; pops.push({ k: 'd', x, y, tx: x + Math.cos(a) * cs * 3, ty: y + Math.sin(a) * cs * 3, life: 0.35, c: '#704a28' }); }
    }
    ufo.phase = 'out'; ufo.k = 0;
  } else if (ufo.phase === 'out' && ufo.k > 0.8) { ufo = null; ufoTimer = Math.max(4.5, 11 - level * 0.7) + Math.random() * 3; }
}
function drawUfo() {
  if (!ufo) return;
  const x = cx0 + ufo.c * cs, y = cy0 + ufo.r * cs, R = UFO_R();
  if (ufo.phase === 'aim' || ufo.phase === 'drop') {       // 떨어질 자리 그림자
    const blink = Math.floor(t * (ufo.phase === 'drop' ? 20 : 8)) % 2;
    ctx.fillStyle = blink ? 'rgba(40,20,10,.38)' : 'rgba(40,20,10,.22)';
    ctx.beginPath(); ctx.ellipse(x, y, R, R * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.red;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) ctx.fillRect(Math.round(x + Math.cos(a) * R) - 2, Math.round(y + Math.sin(a) * R * 0.7) - 2, 4, 4);
  }
  let ux = x, uy = y - cs * 5;
  if (ufo.phase === 'in') { const k = 1 - ufo.k / 0.7; ux += ufo.side * W * k; uy -= k * 60; }
  if (ufo.phase === 'out') { const k = ufo.k / 0.8; ux -= ufo.side * W * k; uy -= k * 80; }
  ux += Math.sin(t * 5) * 4;
  if (ufo.phase === 'aim') { ctx.fillStyle = 'rgba(126,255,138,.18)'; ctx.beginPath(); ctx.moveTo(ux - 10, uy + 10); ctx.lineTo(ux + 10, uy + 10); ctx.lineTo(x + R, y); ctx.lineTo(x - R, y); ctx.fill(); }
  if (ufo.phase === 'drop') { const k = ufo.k / 0.32; ctx.fillStyle = '#5a3a1e'; ctx.fillRect(Math.round(ux + (x - ux) * k) - 6, Math.round(uy + (y - uy) * k) - 6, 12, 12); }
  drawEmoji(ctx, '🛸', ux, uy, cs * 3.4, 14);
}
function drawCombo() {
  if (state !== 'play' || combo < 3) return;
  const x = W - 18, y = 112, s = 12 + Math.min(combo, 40) / 5;
  pxBox(ctx, x - 92, y - s - 4, 100, s * 2 + 30, 'rgba(7,6,26,.85)', C.mag, 3);
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(s)}px ${PX}`;
  ctx.fillStyle = '#07061a'; ctx.fillText(`x${combo}`, x + 2, y + 2);
  ctx.fillStyle = [C.cyan, C.mag, C.yel][Math.floor(t * 8) % 3]; ctx.fillText(`x${combo}`, x, y);
  ctx.font = `8px ${PX}`; ctx.fillStyle = C.ink; ctx.fillText('COMBO', x, y + s);
  pxBar(ctx, x - 70, y + s + 10, 70, 6, Math.max(0, comboT / 0.9), C.mag);
}
function drawTreasureGlints() {
  if (state !== 'play') return;
  for (let i = 0; i < treasure.length; i++) {
    if (!treasure[i] || dirt[i] < 0.05) continue;
    const ph = (t * 0.7 + i * 0.37) % 3;
    if (ph > 0.35) continue;                      // 가끔 반짝: 여기 뭔가 있다!
    const x = cx0 + (i % COLS + 0.5) * cs, y = cy0 + (((i / COLS) | 0) + 0.5) * cs, k = Math.sin(ph / 0.35 * Math.PI) * cs * 0.6;
    ctx.fillStyle = '#fff6a0';
    ctx.fillRect(Math.round(x - 1), Math.round(y - k), 3, Math.round(k * 2)); ctx.fillRect(Math.round(x - k), Math.round(y - 1), Math.round(k * 2), 3);
  }
}

// ---------- 갱신 ----------
function update(dt) {
  t += dt; frameDt = dt;
  shake = Math.max(0, shake - dt * 30);
  const bx = pointer.x, by = pointer.y;
  const moved = Math.min(80, Math.hypot(pointer.x - pointer.px, pointer.y - pointer.py));
  pointer.px = pointer.x; pointer.py = pointer.y;
  const cleaning = state === 'play' && pointer.down && emptying <= 0 && bag < 100;
  const lastBX = brushPrev.x, lastBY = brushPrev.y; brushPrev.x = bx; brushPrev.y = by;
  if (!pointer.down) { brushPrev.x = NaN; }

  if (state === 'play') {
    levelTime += dt;
    if (levelTime >= timeLimit()) { gameOver(); return; }
    const leftS = Math.ceil(timeLimit() - levelTime);
    if (leftS <= 5 && leftS !== warnSec) { warnSec = leftS; sound.play('tick'); }
    if (emptying > 0) { emptying -= dt; if (emptying <= 0) bag = 0; }
    if (turbo > 0) turbo -= dt;
    vacVol(cleaning ? 0.12 + Math.min(0.12, moved / 200) : 0);
    if (cleaning) {
      const R = brushR(), amount = (moved / cs) * 0.42 + dt * 0.35;
      const c0 = Math.floor((bx - R - cx0) / cs), c1 = Math.floor((bx + R - cx0) / cs);
      const r0 = Math.floor((by - R - cy0) / cs), r1 = Math.floor((by + R - cy0) / cs);
      let got = 0;
      for (let r = Math.max(0, r0); r <= Math.min(rows - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++) {
        const i = idx(c, r);
        if (dirt[i] <= 0) continue;
        const d = Math.hypot(cx0 + (c + 0.5) * cs - bx, cy0 + (r + 0.5) * cs - by);
        if (d > R) continue;
        const f = Math.max(0.35, 1 - d / R);
        const k = kind[i] === 3 ? 0.2 : kind[i] === 2 ? 0.85 : 1;
        const before = dirt[i];
        dirt[i] = Math.max(0, dirt[i] - amount * f * k * (turbo > 0 ? 2 : 1));
        got += (Math.min(before, 1) - Math.min(dirt[i], 1)) * (kind[i] === 3 ? 2.5 : 1);
        if (before > 0.05 && dirt[i] <= 0.05) {
          dirt[i] = 0;
          cellCleaned(i, cx0 + (c + 0.5) * cs, cy0 + (r + 0.5) * cs);
          if (Math.random() < 0.18) pops.push({ k: 'e', e: '✨', x: cx0 + (c + 0.5) * cs, y: cy0 + (r + 0.5) * cs, vx: 0, vy: -30, life: 0.6 });
          if (kind[i] === 3) pop('껌 제거!', cx0 + (c + 0.5) * cs, cy0 + r * cs, C.mag, 16);
        }
        if (Math.random() < 0.25) {      // 빨려 들어가는 먼지
          const a = Math.random() * 6.28, rr = R * (0.6 + Math.random() * 0.4);
          pops.push({ k: 'd', x: bx + Math.cos(a) * rr, y: by + Math.sin(a) * rr, tx: bx, ty: by, life: 0.25, c: kind[i] === 2 ? '#be5ae6' : kind[i] === 3 ? '#ff9ad8' : '#8a5d36' });
        }
      }
      brushNap(bx, by, bx - lastBX, by - lastBY, R);
      if (turbo <= 0) bag = Math.min(100, bag + got / startSum * 100 * 2.6);
      if (bag >= 100 && got > 0) shake = 3;
    }
    // 주스가 번진다
    for (const s of spills) {
      if (s.left <= 0) continue;
      s.timer -= dt;
      if (s.timer > 0) continue;
      s.timer = Math.max(0.35, 0.8 - level * 0.04) * (mod?.id === 'juice' ? 0.7 : 1);
      if (dirt[s.i] < 0.3) { s.left = 0; continue; }
      const c = s.i % COLS, r = (s.i / COLS) | 0;
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]][(Math.random() * 4) | 0];
      const nc = c + nb[0], nr = r + nb[1];
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= rows) continue;
      const j = idx(nc, nr);
      if (kind[j] === 3) continue;
      dirt[j] = Math.max(dirt[j], 1); kind[j] = 2; s.left--;
      if (Math.random() < 0.5) s.i = j;
    }
    // 세제 아이템
    if (!item) { itemTimer -= dt; if (itemTimer <= 0) item = { c: 1 + Math.random() * (COLS - 2), r: 1 + Math.random() * (rows - 2), life: 6 }; }
    else {
      item.life -= dt;
      const ix = cx0 + item.c * cs, iy = cy0 + item.r * cs;
      if (item.life <= 0) { item = null; itemTimer = 9 + Math.random() * 6; }
      else if (cleaning && Math.hypot(bx - ix, by - iy) < brushR()) {
        turbo = 5; bonus += 150; item = null; itemTimer = 10 + Math.random() * 6;
        pop('TURBO!', ix, iy, C.yel, 30); blip();
      }
    }
    comboT -= dt; if (comboT <= 0 && combo) { if (combo >= 8) pop(`콤보 ${combo} 끝!`, W / 2, 150, C.dim, 16); combo = 0; }
    updateUfo(dt, bx, by, cleaning);
    probeTimer -= dt;
    if (probeTimer <= 0) {
      probeTimer = 0.2;
      cleanPct = Math.max(0, Math.min(1, 1 - sumDirt() / startSum));
      const must = mustLeft();
      if (must) cleanPct = Math.min(cleanPct, 0.99);          // 껌·주스 원천이 남으면 100% 아님
      if (cleanPct >= 0.95) {
        if (!must) finishLevel();
        else if ((mustHint -= 0.2) <= 0) {                     // 95% 넘었는데 껌이 남았으면 알려주기
          mustHint = 2.5;
          pop(must.k === 3 ? '껌이 남았어요!' : '주스 얼룩이 남았어요!', cx0 + (must.c + 0.5) * cs, cy0 + must.r * cs, C.mag, 18);
        }
      }
    }
  } else vacVol(0);
  updateCat(dt, bx, by, cleaning);

  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.life -= dt;
    if (p.life <= 0) { pops.splice(i, 1); continue; }
    if (p.k === 'd') { p.x += (p.tx - p.x) * Math.min(1, dt * 14); p.y += (p.ty - p.y) * Math.min(1, dt * 14); }
    else { p.x += p.vx * dt; p.y += p.vy * dt; }
  }
}

// ---------- 그리기 ----------
const BG_PLANETS = [
  { x: 0.88, y: 0.1, r: 30, ax: 10, ay: 8, sp: 0.35, ph: 0, body: '#b18cff', shade: '#5b3bb8', ring: C.yel },
  { x: 0.08, y: 0.92, r: 22, ax: 14, ay: 10, sp: 0.5, ph: 2, body: '#ff8a5c', shade: '#b8406a', ring: null },
];
function drawCarpet() {
  const w = COLS * cs, h = rows * cs;
  // 그림자 + 술 장식
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(cx0 + 8, cy0 + 10, w, h);
  for (let x = cx0 + 3, k = 0; x < cx0 + w - 3; x += 5, k++) {       // 술 장식 (살짝 들쭉날쭉)
    ctx.fillStyle = k % 3 ? '#efe6d2' : '#d8ccb2';
    const l = 8 + ((k * 7) % 4);
    ctx.fillRect(x, cy0 - l, 2, l); ctx.fillRect(x, cy0 + h, 2, l);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rug, cx0, cy0, w, h);
  paintNap(); ctx.drawImage(napC, cx0, cy0, w, h);
  paintDirt();
  ctx.drawImage(dirtC, cx0, cy0, w, h);
  ctx.imageSmoothingEnabled = true;
}
function drawCat() {
  if (!cat) return;
  const x = cx0 + cat.c * cs, y = cy0 + cat.r * cs + Math.abs(Math.sin(t * 14)) * -4;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(cat.dir, 1);
  blit(ctx, CAT, 0, 0, Math.max(3, Math.round(cs / 4)));
  ctx.restore();
  if (cat.flee) { ctx.fillStyle = C.yel; ctx.font = `14px ${PX}`; ctx.textAlign = 'center'; ctx.fillText('!', x, y - cs * 1.3); }
}
function drawBrush() {
  if (state !== 'play') return;
  const x = pointer.x, y = pointer.y, R = brushR();
  if (!pointer.seen || (!pointer.down && pointer.touch)) return;
  // 호스
  ctx.strokeStyle = '#111'; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.quadraticCurveTo(x, H - 40, W - 60, H + 20); ctx.stroke();
  ctx.strokeStyle = C.mag; ctx.lineWidth = 7; ctx.stroke();
  // 빨아들이는 범위 (도트 점선 원)
  const col = bag >= 100 ? C.red : turbo > 0 ? C.yel : C.cyan;
  ctx.fillStyle = col;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
    if (((a * 12 / Math.PI) | 0) % 2 === Math.floor(t * 8) % 2) continue;
    ctx.fillRect(Math.round(x + Math.cos(a) * R) - 2, Math.round(y + Math.sin(a) * R) - 2, 4, 4);
  }
  // 청소기 머리
  const hw = Math.max(36, R * 1.1);
  pxBox(ctx, x - hw / 2 - 3, y - 11, hw + 6, 22, '#111', '#111', 3);
  pxBox(ctx, x - hw / 2, y - 8, hw, 16, turbo > 0 ? C.yel : '#7a5cff', col, 3);
  ctx.fillStyle = '#ffffff66'; ctx.fillRect(Math.round(x - hw / 2 + 5), Math.round(y - 5), Math.round(hw - 10), 3);
}
function drawPops() {
  for (const p of pops) {
    if (p.k === 'd') { ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4); }
    else if (p.k === 'e') { ctx.globalAlpha = Math.min(1, p.life * 2); drawEmoji(ctx, p.e, p.x, p.y, p.big ? 40 : 22, p.big ? 14 : 10); ctx.globalAlpha = 1; }
    else {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.font = `${p.size}px DotGothic16,system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = '#07061a'; ctx.strokeText(p.txt, p.x, p.y);
      ctx.fillStyle = p.c; ctx.fillText(p.txt, p.x, p.y);
      ctx.globalAlpha = 1;
    }
  }
}
function drawHUD() {
  if (state === 'intro') return;
  const pct = state === 'clear' && !over ? 1 : cleanPct;
  const left = Math.max(0, Math.ceil(timeLimit() - levelTime));
  drawTopHUD(ctx, W, { level, sub: `남은 ${left}초 · ${runScore.toLocaleString()}점`, pct, label: turbo > 0 ? `TURBO ${Math.ceil(turbo)}` : `${mod ? mod.icon + ' ' : ''}깨끗함 ${Math.round(pct * 100)}%`, color: turbo > 0 ? C.yel : C.lime });
  // 먼지통
  const gx = 14, gh = 110, gy = H - 206;
  ctx.fillStyle = C.yel; ctx.font = `8px ${PX}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('BAG', gx, gy - 10);
  pxBar(ctx, gx, gy, 28, gh, emptying > 0 ? emptying / 0.6 * bag / 100 : bag / 100, bag >= 85 ? C.red : C.yel, true);
  const b = btnRect(), full = bag >= 100, blink = full && Math.floor(t * 4) % 2;
  pxBox(ctx, b.x, b.y, b.w, b.h, blink ? C.red : 'rgba(23,18,74,.92)', bag > 15 ? (full ? C.red : C.yel) : C.dim, 3);
  ctx.fillStyle = bag > 15 ? C.ink : C.dim; ctx.font = `14px DotGothic16,system-ui,sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(emptying > 0 ? '비우는 중…' : '통 비우기', b.x + b.w / 2, b.y + b.h / 2 + 1);
  if (state !== 'play') return;
  if (full) drawTip(ctx, W, H - 120, '먼지통이 꽉 찼어요! 통 비우기를 눌러요');
  else if (left <= 7 && Math.floor(t * 4) % 2) drawTip(ctx, W, H - 120, `서둘러요! ${left}초`);
  else if (levelTime < 5 && !pointer.down) drawTip(ctx, W, H - 120, '화면을 문질러서 청소하세요!');
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawSpace(ctx, W, H, t, frameDt, { shootEvery: 1.6 });
  drawOrbiters(ctx, W, H, t, BG_PLANETS);
  drawFlyers(ctx, W, H, t, frameDt, 9);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  drawCarpet();
  if (item) {
    const ix = cx0 + item.c * cs, iy = cy0 + item.r * cs;
    ctx.fillStyle = Math.floor(t * 6) % 2 ? 'rgba(255,225,77,.35)' : 'rgba(255,225,77,.15)';
    ctx.fillRect(Math.round(ix - cs * 1.2), Math.round(iy - cs * 1.2), Math.round(cs * 2.4), Math.round(cs * 2.4));
    drawEmoji(ctx, '🧴', ix, iy, cs * 2.2, 12);
  }
  drawTreasureGlints();
  drawCat();
  drawUfo();
  drawPops();
  drawBrush();
  ctx.restore();
  if (mod?.id === 'dark' && state === 'play') {
    // 정전: 청소기 불빛 주변만 보인다 (손을 떼고 있으면 마지막 자리)
    const r = Math.max(cs * 5, Math.min(W, H) * 0.24), x = pointer.seen ? pointer.x : W / 2, y = pointer.seen ? pointer.y : H / 2;
    const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r);
    g.addColorStop(0, 'rgba(4,3,14,0)'); g.addColorStop(1, 'rgba(4,3,14,.93)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (turbo > 0) { ctx.strokeStyle = [C.cyan, C.mag, C.yel][Math.floor(t * 10) % 3]; ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, H - 6); }
  drawHUD();
  drawCombo();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
pickGrid();
fit(); makeRug(); makeDirt();
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = {
  get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; mod = MODS.find(m => m.id === id) || null; },
  get state() { return state; }, get level() { return level; }, get cleanPct() { return cleanPct; }, get bag() { return bag; },
  get cat() { return cat; }, get turbo() { return turbo; }, get runScore() { return runScore; },
  get grid() { return { cx0, cy0, cs, cols: COLS, rows }; },
  dirtyCells() { const out = []; for (let i = 0; i < dirt.length; i++) if (dirt[i] > 0.05) out.push({ c: i % COLS, r: (i / COLS) | 0, k: kind[i] }); return out; },
  spawnCat, startLevel, setTime: v => { levelTime = v; }, setBag: v => { bag = v; },
  dropItem: () => { item = { c: COLS / 2, r: rows / 2, life: 6 }; },
  get combo() { return combo; }, get bestCombo() { return bestCombo; }, get found() { return found; }, get ufo() { return ufo; },
  treasures() { const out = []; for (let i = 0; i < treasure.length; i++) if (treasure[i]) out.push({ c: i % COLS, r: (i / COLS) | 0, t: treasure[i] }); return out; },
  spawnUfo: (c, r) => { ufo = { c: c ?? COLS / 2, r: r ?? rows / 2, phase: 'aim', k: 0, side: 1 }; },
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
