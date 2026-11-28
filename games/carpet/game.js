// 우주 카페트 대청소: 외계 고양이가 더럽힌 픽셀 카페트를 청소기로 닦는 게임
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
const VS = challenge.incoming('carpet');
import { C, PX, drawSpace, drawOrbiters, drawFlyers, drawTopHUD, drawTip, pxBar, pxBox, drawEmoji, blit, sprite, pixelizeBigs, setPixelEmoji } from '../../js/space.js';

const GAME_ID = 'carpet';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const COLS = 18, SUB = 4;               // 카페트 가로 칸 수, 한 칸을 4x4 도트로
let W = 0, H = 0, DPR = 1;
let state = 'intro';                     // intro | play | clear
let level = 1, runScore = 0, bonus = 0, over = false;
let t = 0, levelTime = 0, frameDt = 0.016;
let rows = 24, cs = 16, cx0 = 0, cy0 = 0;
let dirt = new Float32Array(0), kind = new Uint8Array(0), noise = new Float32Array(0);
let startSum = 1, cleanPct = 0, probeTimer = 0;
let bag = 0, emptying = 0, turbo = 0, shake = 0;
let cat = null, catTimer = 4, item = null, itemTimer = 10;
const spills = [], pops = [];
const pointer = { x: 0, y: 0, px: 0, py: 0, down: false, touch: false, moved: 0, seen: false };
const rug = document.createElement('canvas'), rctx = rug.getContext('2d');
const dirtC = document.createElement('canvas'), dctx = dirtC.getContext('2d');

const timeLimit = () => Math.round(45 - Math.min(level - 1, 10) * 1.2);
const brushR = () => cs * (turbo > 0 ? 2.5 : 1.45);

// ---------- 화면 크기 ----------
function fit() {
  const top = 124, bottom = 92;
  const aw = W - 28, ah = H - top - bottom;
  cs = Math.max(8, Math.floor(Math.min(aw / COLS, ah / rows)));
  cx0 = Math.round((W - COLS * cs) / 2);
  cy0 = Math.round(top + (ah - rows * cs) / 2);
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  fit();
}
window.addEventListener('resize', resize);

// ---------- 카페트 무늬 (픽셀 페르시안 러그, 우주 버전) ----------
function makeRug() {
  const w = COLS * SUB, h = rows * SUB;
  rug.width = dirtC.width = w; rug.height = dirtC.height = h;
  const img = rctx.createImageData(w, h);
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const pal = [['#241a5e', '#ff4fd8', '#5ef2ff', '#ffe14d', '#1a1347'], ['#3a1450', '#5ef2ff', '#ffe14d', '#7dff8a', '#260d36'],
    ['#123a4a', '#ffe14d', '#ff4fd8', '#5ef2ff', '#0b2633']][(level - 1) % 3].map(hex);
  const cxm = w / 2, cym = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    let c = pal[0];
    if (e < 2) c = pal[4];
    else if (e < 4) c = pal[1];
    else if (e < 6) c = (x + y) % 4 < 2 ? pal[2] : pal[4];
    else if (e < 7) c = pal[1];
    else {
      const dx = Math.abs(x - cxm), dy = Math.abs(y - cym);
      const md = dx + dy * 0.8;
      if (md < 10) c = md < 4 ? pal[3] : md < 7 ? pal[1] : pal[2];      // 가운데 메달
      else {
        const px = (x - 7) % 12, py = (y - 7) % 12;                       // 다이아몬드 무늬
        const d = Math.abs(px - 6) + Math.abs(py - 6);
        if (d === 4) c = pal[2]; else if (d < 2) c = pal[3];
        else if ((x + y) % 7 === 0 && d > 6) c = pal[4];
      }
    }
    const i = (y * w + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  rctx.putImageData(img, 0, 0);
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
  for (let i = 0; i < Math.min(1 + Math.floor(level / 2), 4); i++) {
    const c = (R() * COLS) | 0, r = (R() * rows) | 0;
    dirt[idx(c, r)] = 1.2; kind[idx(c, r)] = 2;
    spills.push({ i: idx(c, r), left: 5 + level, timer: 1 + R() });
  }
  startSum = Math.max(1, sumDirt());
  cleanPct = 0;
}
const sumDirt = () => { let s = 0; for (let i = 0; i < dirt.length; i++) s += Math.min(dirt[i], 1) * (kind[i] === 3 ? 2.5 : 1); return s; };

function paintDirt() {
  const w = COLS * SUB, h = rows * SUB;
  const img = dctx.createImageData(w, h), d = img.data;
  const COL = { 1: [[107, 68, 35], [138, 93, 54], [84, 52, 26]], 2: [[150, 60, 200], [190, 90, 230], [110, 40, 160]], 3: [[255, 120, 200], [255, 170, 225], [210, 70, 160]] };
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) {
    const i = idx(c, r), v = dirt[i];
    if (v <= 0.02) continue;
    const pal = COL[kind[i]] || COL[1];
    const cover = kind[i] === 3 ? Math.min(1, 0.55 + v * 0.25) : Math.min(1, v) * 0.95 + 0.05;
    for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
      const nz = noise[i * 16 + sy * 4 + sx];
      if (nz > cover) continue;
      const col = pal[(nz * 7 | 0) % 3];
      const p = ((r * SUB + sy) * w + c * SUB + sx) * 4;
      d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 240;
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
  if (d < 0.2) { cat.way.shift(); if (!cat.way.length) { cat = null; catTimer = Math.max(2.5, 8 - level * 0.6) + Math.random() * 3; } return; }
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
      bonus += 100; meow(); shake = 6;
      pop('냥!? +100', sx, sy - cs * 1.5, C.lime, 22);
    }
  }
}

// ---------- 소리 ----------
let audio = null, vac = null, muted = false;
function initAudio() {
  if (audio) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    const len = audio.sampleRate, buf = audio.createBuffer(1, len, len), dd = buf.getChannelData(0);
    for (let i = 0; i < len; i++) dd[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.9;
    vac = audio.createGain(); vac.gain.value = 0;
    src.connect(bp); bp.connect(vac); vac.connect(audio.destination); src.start();
  } catch { audio = null; }
}
const vacVol = v => { if (audio && vac) vac.gain.setTargetAtTime(muted ? 0 : v, audio.currentTime, 0.04); };
function tone(seq, type = 'square', vol = 0.12) {
  if (!audio || muted) return;
  const now = audio.currentTime;
  for (const [dt, f0, f1, len] of seq) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, now + dt); o.frequency.exponentialRampToValueAtTime(f1, now + dt + len);
    g.gain.setValueAtTime(vol, now + dt); g.gain.exponentialRampToValueAtTime(0.0001, now + dt + len);
    o.connect(g); g.connect(audio.destination); o.start(now + dt); o.stop(now + dt + len + 0.02);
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
  levelTime = 0; bag = 0; emptying = 0; turbo = 0; bonus = 0; shake = 0;
  rows = Math.max(12, Math.min(30, Math.floor((H - 216) / ((W - 28) / COLS))));
  fit(); makeRug(); makeDirt();
  cat = null; catTimer = Math.max(2, 5 - level * 0.3); item = null; itemTimer = 7 + Math.random() * 5;
  pops.length = 0;
  $('next').hidden = false;
  $('intro').hidden = true; $('clear').hidden = true;
}
function finishLevel() {
  state = 'clear'; over = false;
  pointer.down = false; vacVol(0); fanfare();
  cat = null;
  const par = 20 + level * 3;
  const stars = levelTime <= par ? 3 : levelTime <= par + 12 ? 2 : 1;
  const gain = 500 + level * 200 + stars * 300 + Math.max(0, Math.round((par - levelTime) * 10)) + bonus;
  runScore += gain;
  $('clear').querySelector('h2').textContent = '카페트가 반짝반짝!';
  setPixelEmoji($('clear').querySelector('.big'), '✨');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${levelTime.toFixed(1)}초 만에 다 닦았어요!`;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const coins = profile.record('carpet', { cleared: true, level, time: levelTime, par, timeLeft: timeLimit() - levelTime, acc: undefined, gain });
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs();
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
  showVs();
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
$('mute').onclick = e => { muted = !muted; e.currentTarget.textContent = muted ? '🔇' : '🔊'; if (muted) vacVol(0); };

function pop(txt, x, y, c = '#fff', size = 20) { pops.push({ k: 't', txt, x, y, vx: 0, vy: -45, life: 1.1, c, size }); }

// ---------- 갱신 ----------
function update(dt) {
  t += dt; frameDt = dt;
  shake = Math.max(0, shake - dt * 30);
  const bx = pointer.x, by = pointer.y;
  const moved = Math.min(80, Math.hypot(pointer.x - pointer.px, pointer.y - pointer.py));
  pointer.px = pointer.x; pointer.py = pointer.y;
  const cleaning = state === 'play' && pointer.down && emptying <= 0 && bag < 100;

  if (state === 'play') {
    levelTime += dt;
    if (levelTime >= timeLimit()) { gameOver(); return; }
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
          if (Math.random() < 0.18) pops.push({ k: 'e', e: '✨', x: cx0 + (c + 0.5) * cs, y: cy0 + (r + 0.5) * cs, vx: 0, vy: -30, life: 0.6 });
          if (kind[i] === 3) pop('껌 제거!', cx0 + (c + 0.5) * cs, cy0 + r * cs, C.mag, 16);
        }
        if (Math.random() < 0.25) {      // 빨려 들어가는 먼지
          const a = Math.random() * 6.28, rr = R * (0.6 + Math.random() * 0.4);
          pops.push({ k: 'd', x: bx + Math.cos(a) * rr, y: by + Math.sin(a) * rr, tx: bx, ty: by, life: 0.25, c: kind[i] === 2 ? '#be5ae6' : kind[i] === 3 ? '#ff9ad8' : '#8a5d36' });
        }
      }
      if (turbo <= 0) bag = Math.min(100, bag + got / startSum * 100 * 2.6);
      if (bag >= 100 && got > 0) shake = 3;
    }
    // 주스가 번진다
    for (const s of spills) {
      if (s.left <= 0) continue;
      s.timer -= dt;
      if (s.timer > 0) continue;
      s.timer = Math.max(0.35, 0.8 - level * 0.04);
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
    probeTimer -= dt;
    if (probeTimer <= 0) {
      probeTimer = 0.2;
      cleanPct = Math.max(0, Math.min(1, 1 - sumDirt() / startSum));
      if (cleanPct >= 0.95) finishLevel();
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
  ctx.fillStyle = '#eae6ff';
  for (let x = cx0 + 4; x < cx0 + w - 4; x += 8) { ctx.fillRect(x, cy0 - 10, 3, 10); ctx.fillRect(x, cy0 + h, 3, 10); }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rug, cx0, cy0, w, h);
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
    else if (p.k === 'e') { ctx.globalAlpha = Math.min(1, p.life * 2); drawEmoji(ctx, p.e, p.x, p.y, 22, 10); ctx.globalAlpha = 1; }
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
  drawTopHUD(ctx, W, { level, sub: `남은 ${left}초 · ${runScore.toLocaleString()}점`, pct, label: turbo > 0 ? `TURBO ${Math.ceil(turbo)}` : `깨끗함 ${Math.round(pct * 100)}%`, color: turbo > 0 ? C.yel : C.lime });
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
  drawCat();
  drawPops();
  drawBrush();
  ctx.restore();
  if (turbo > 0) { ctx.strokeStyle = [C.cyan, C.mag, C.yel][Math.floor(t * 10) % 3]; ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, H - 6); }
  drawHUD();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!document.hidden) { update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
rows = Math.max(12, Math.min(30, Math.floor((H - 216) / ((W - 28) / COLS))));
fit(); makeRug(); makeDirt();
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = {
  get state() { return state; }, get level() { return level; }, get cleanPct() { return cleanPct; }, get bag() { return bag; },
  get cat() { return cat; }, get turbo() { return turbo; }, get runScore() { return runScore; },
  get grid() { return { cx0, cy0, cs, cols: COLS, rows }; },
  dirtyCells() { const out = []; for (let i = 0; i < dirt.length; i++) if (dirt[i] > 0.05) out.push({ c: i % COLS, r: (i / COLS) | 0, k: kind[i] }); return out; },
  spawnCat, startLevel, setTime: v => { levelTime = v; }, setBag: v => { bag = v; },
  dropItem: () => { item = { c: COLS / 2, r: rows / 2, life: 6 }; },
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
