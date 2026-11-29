// 꿀꿀 목욕탕: 여러 마리 흙 묻은 돼지를 물총으로 씻겨주는 게임
// 돼지 종류(꼬마/장난꾸러기/뚱땡이/뒹굴이/황금), 연속 세척 콤보, 판마다 고르는 업그레이드, 돼지 도감
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
const VS = challenge.incoming('pig');
import { C, PX, drawSpace, drawTopHUD, drawTip, pxBar, drawOrbiters, drawFlyers, drawEmoji, setPixelEmoji, pixelizeBigs } from '../../js/space.js';

import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';
const GAME_ID = 'pig';
// 이번 판 변수 (레벨 2부터 하나씩)
const MODS = [
  { id: 'rain', icon: '🌧', name: '진흙 비', desc: '하늘에서 흙이 떨어져 돼지가 다시 더러워져요 · 점수 1.3배', color: '#ff8a5c', mult: 1.3 },
  { id: 'float', icon: '🌀', name: '무중력', desc: '돼지들이 둥실둥실 떠다녀요 · 점수 1.3배', color: '#5ef2ff', mult: 1.3 },
  { id: 'rush', icon: '⏱', name: '타임어택', desc: '제한 시간이 25% 줄어요 · 점수 1.5배', color: '#ffe14d', mult: 1.5, min: 3 },
  { id: 'boss', icon: '🐗', name: '왕돼지 출몰', desc: '엄청 큰 왕돼지가 와요. 씻기면 점수 3배!', color: '#ff4fd8', mult: 1, min: 3 },
  { id: 'drought', icon: '💧', name: '물 절약', desc: '물이 빨리 닳지만 스펀지가 자주 날아와요 · 1.25배', color: '#5ef2ff', mult: 1.25 },
];
let mod = null, nextMod = null, rainT = 0, bossMade = false, warnSec = 0;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const SPACE = 400;                 // 돼지 그림의 내부 좌표 크기
const mask = document.createElement('canvas');     // 돼지 몸 모양(흙을 몸 안에만 남기는 용도)
mask.width = mask.height = SPACE;
{ const c = mask.getContext('2d'); c.fillStyle = '#000'; silhouette(c); }
const LOW = SPACE / 4;                               // 도트 해상도
const low = document.createElement('canvas'); low.width = low.height = LOW;
const lctx = low.getContext('2d', { willReadFrequently: true });
const maskLow = document.createElement('canvas'); maskLow.width = maskLow.height = LOW;
{ const c = maskLow.getContext('2d'); c.fillStyle = '#120a2a'; c.scale(LOW / SPACE, LOW / SPACE); silhouette(c); }
const probe = document.createElement('canvas');   // 남은 흙 비율을 재는 작은 캔버스
probe.width = probe.height = 80;
const pctx = probe.getContext('2d', { willReadFrequently: true });

// ---------- 돼지 종류 ----------
const KINDS = {
  normal: { name: '꿀꿀이',     e: '🐷', color: '#ffb6c1', size: 1,    speed: 1,   mud: 1,   pts: 300,  from: 1, tip: '평범하지만 꼼꼼히 씻겨야 해요' },
  baby:   { name: '꼬마 돼지',  e: '🐽', color: '#ffd0dc', size: 0.72, speed: 1.7, mud: 0.7, pts: 350,  from: 1, tip: '작고 빨라요. 조준을 잘해요!' },
  prank:  { name: '장난꾸러기', e: '😈', color: '#f79ab6', size: 0.95, speed: 1.2, mud: 1,   pts: 450,  from: 2, tip: '구르고, 숨고, 흙을 뿌려요' },
  chubby: { name: '뚱땡이',     e: '🍖', color: '#ffc4a8', size: 1.15, speed: 0.6, mud: 1.6, pts: 550,  from: 3, tip: '느리지만 흙이 엄청 많아요', bx: 1.12 },
  roller: { name: '뒹굴이',     e: '🌀', color: '#e9a58f', size: 1,    speed: 0.9, mud: 1.1, pts: 500,  from: 4, tip: '내버려 두면 다시 진흙에 뒹굴어요' },
  gold:   { name: '황금 돼지',  e: '👑', color: '#ffd84d', size: 0.82, speed: 2.3, mud: 0.75, pts: 1500, from: 2, tip: '아주 가끔 나와요. 물을 피해 도망가요!', rare: true },
};
const DEX_ORDER = ['normal', 'baby', 'prank', 'chubby', 'roller', 'gold'];
let dex = [];
try { dex = JSON.parse(localStorage.getItem('pig-dex')) || []; } catch {}

// ---------- 업그레이드 (한 판 클리어할 때마다 3개 중 1개) ----------
const UPGRADES = [
  { id: 'tank',   e: '🛢', name: '왕 물통',     desc: '물이 25% 천천히 줄어요' },
  { id: 'wide',   e: '🔫', name: '굵은 물줄기', desc: '한 번에 더 넓게 씻겨요' },
  { id: 'charge', e: '⚡', name: '급속 충전',   desc: '물이 50% 빨리 차요' },
  { id: 'time',   e: '⏱', name: '시간 연장',   desc: '매 판 제한 시간 +6초' },
  { id: 'luck',   e: '🍀', name: '행운',        desc: '황금 돼지·아이템이 더 자주 나와요' },
  { id: 'combo',  e: '🔥', name: '콤보 장인',   desc: '콤보 유지 +2초, 콤보 점수 UP' },
  { id: 'soap',   e: '🫧', name: '거품 비누',   desc: '한 마리 다 씻기면 거품이 옆 돼지도 씻겨요' },
];
const freshUp = () => Object.fromEntries(UPGRADES.map(u => [u.id, 0]));
let up = freshUp();

let W = 0, H = 0, DPR = 1;
let state = 'intro';               // intro | play | clear
let level = 1, bestLevel = 1;
let runScore = 0;                  // 이번 판(시작하기 ~ 그만둘 때까지) 누적 점수
let t = 0, levelTime = 0;
let water = 100;
let pointer = { x: 0, y: 0, down: false, touch: false };
let pigs = [], lanes = [], maxOn = 1, total = 0, washed = 0, queue = 0, spawnT = 0, goldThisLevel = false, featured = null;
let combo = 0, lastWashT = -99, levelPts = 0, newFound = [];
const particles = [];
let shake = 0, levelBonus = 0, itemTimer = 10, item = null;
let fever = 0, mudFlash = 0, frameDt = 0.016;
const timeLimit = () => Math.round((14 + total * 9.5 - Math.min(level - 1, 10) * 1.2 + up.time * 6) * (mod?.id === 'rush' ? 0.75 : 1));
const comboWindow = () => 4 + up.combo * 2;
const splats = [];

try { bestLevel = Number(localStorage.getItem('pig-best')) || 1; } catch {}

// ---------- 화면 크기 ----------
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  layoutLanes();
}
window.addEventListener('resize', resize);
const CROWD = { 1: 1, 2: 0.62, 3: 0.46, 4: 0.38 };
const baseScale = () => Math.min(W * 0.8, H * 0.48) / SPACE * (CROWD[maxOn] || 0.42) * (state === 'intro' ? 1 : Math.max(0.82, 1 - (level - 1) * 0.02));
const pigScale = p => baseScale() * p.K.size * (p.boss ? 1.45 : 1);

// ---------- 돼지 모양 ----------
function silhouette(c) {
  c.beginPath(); c.ellipse(200, 270, 132, 92, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(200, 178, 96, 0, Math.PI * 2); c.fill();
  for (const sx of [-1, 1]) {            // 귀
    c.beginPath();
    c.moveTo(200 + sx * 55, 112); c.lineTo(200 + sx * 118, 70); c.lineTo(200 + sx * 98, 150);
    c.closePath(); c.fill();
  }
  for (const x of [120, 165, 235, 280]) { // 발
    c.beginPath(); c.ellipse(x, 350, 24, 15, 0, 0, Math.PI * 2); c.fill();
  }
}

function drawPigBase(c, color) {
  c.save();
  c.fillStyle = color;
  silhouette(c);
  c.fillStyle = 'rgba(255,255,255,.22)';
  c.beginPath(); c.ellipse(165, 130, 40, 24, -0.4, 0, Math.PI * 2); c.fill();   // 하이라이트
  c.fillStyle = 'rgba(255,120,150,.55)';
  for (const sx of [-1, 1]) {                                                      // 귀 안쪽
    c.beginPath();
    c.moveTo(200 + sx * 68, 118); c.lineTo(200 + sx * 108, 90); c.lineTo(200 + sx * 94, 142);
    c.closePath(); c.fill();
  }
  c.fillStyle = 'rgba(255,90,120,.28)';                                            // 볼터치
  c.beginPath(); c.arc(138, 205, 17, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(262, 205, 17, 0, Math.PI * 2); c.fill();
  c.strokeStyle = color; c.lineWidth = 9; c.lineCap = 'round';                     // 꼬리
  c.beginPath(); c.arc(342, 262, 12, Math.PI * 0.9, Math.PI * 2.6); c.stroke();
  c.restore();
}

function drawSnout(c, gold) {
  c.fillStyle = gold ? '#f0b52a' : '#ff94ae';
  c.beginPath(); c.ellipse(200, 205, 46, 33, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = gold ? '#a8740f' : '#d65b7b';
  c.beginPath(); c.ellipse(184, 205, 7, 11, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(216, 205, 7, 11, 0, 0, Math.PI * 2); c.fill();
}

function drawFace(c, p, spraying) {
  const happy = p.happy, kind = p.kind;
  c.strokeStyle = '#3b2a2a'; c.fillStyle = '#3b2a2a'; c.lineCap = 'round'; c.lineWidth = 7;
  const eyeR = kind === 'baby' ? 1.35 : 1;
  for (const x of [160, 240]) {
    if (happy > 0.5 || (spraying && p.hit > 0)) {   // 웃는 눈
      c.beginPath(); c.arc(x, 158, 15, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else {
      c.beginPath(); c.ellipse(x, 156, 9 * eyeR, 12 * eyeR, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 3, 151, 3.5 * eyeR, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3b2a2a';
    }
  }
  c.lineWidth = 6;                                 // 입
  c.beginPath();
  const m = Math.max(0, Math.min(1, happy));
  if (kind === 'prank' && m < 0.5) {               // 씨익 웃는 입
    c.moveTo(172, 238); c.quadraticCurveTo(210, 258, 232, 230);
  } else c.arc(200, 236 - m * 4, 20 + m * 10, Math.PI * 0.15, Math.PI * 0.85);
  c.stroke();
  if (kind === 'prank' && m < 0.5) {               // 장난꾸러기 눈썹
    c.beginPath(); c.moveTo(140, 128); c.lineTo(178, 142); c.stroke();
    c.beginPath(); c.moveTo(260, 128); c.lineTo(222, 142); c.stroke();
  } else if (m < 0.2 && !spraying) {               // 시무룩 눈썹
    c.beginPath(); c.moveTo(142, 132); c.lineTo(178, 140); c.stroke();
    c.beginPath(); c.moveTo(258, 132); c.lineTo(222, 140); c.stroke();
  }
  if (kind === 'gold') {                           // 왕관
    c.fillStyle = '#ffe14d'; c.strokeStyle = '#a8740f'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(150, 92); c.lineTo(162, 40); c.lineTo(185, 76); c.lineTo(200, 30); c.lineTo(215, 76); c.lineTo(238, 40); c.lineTo(250, 92); c.closePath(); c.fill(); c.stroke();
  }
  if (kind === 'roller') {                         // 얼룩 무늬
    c.fillStyle = 'rgba(150,80,60,.35)';
    for (const [x, y, r] of [[120, 260, 22], [270, 300, 26], [230, 120, 14]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  }
}

// ---------- 흙 (돼지마다 따로) ----------
const MUDS = ['#6b4423', '#7d5230', '#5a3a1c', '#8a5d36'];
function blobAt(c, cx, cy, pieces) {
  c.fillStyle = MUDS[(Math.random() * MUDS.length) | 0];
  for (let k = 0; k < pieces; k++) {
    c.beginPath();
    c.arc(cx + (Math.random() - .5) * 46, cy + (Math.random() - .5) * 38, 14 + Math.random() * 30, 0, Math.PI * 2);
    c.fill();
  }
}
function clipToPig(c) {
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mask, 0, 0);
  c.globalCompositeOperation = 'source-over';
}
function fillMud(p) {
  const c = p.mctx;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, SPACE, SPACE);
  const blobs = Math.round(Math.min(5 + level * 1.4, 18) * p.K.mud);
  for (let i = 0; i < blobs; i++) blobAt(c, 70 + Math.random() * 260, 90 + Math.random() * 260, 3 + ((Math.random() * 4) | 0));
  // 배와 발 쪽에도 꼭 흙이 묻는다 (아래쪽도 씻겨야 클리어)
  for (let i = 0; i < 2 + Math.round(p.K.mud); i++) blobAt(c, 110 + Math.random() * 180, 300 + Math.random() * 50, 3);
  c.fillStyle = '#6b4423';                       // 튄 흙방울
  for (let i = 0; i < 20; i++) { c.beginPath(); c.arc(60 + Math.random() * 280, 80 + Math.random() * 280, 3 + Math.random() * 6, 0, 7); c.fill(); }
  clipToPig(c);
  p.mudStart = Math.max(1, measureMud(p));
  p.clean = 0;
}
function addMud(p, n) {
  for (let i = 0; i < n; i++) blobAt(p.mctx, 70 + Math.random() * 260, 110 + Math.random() * 240, 4);
  clipToPig(p.mctx);
}
function measureMud(p) {
  pctx.clearRect(0, 0, 80, 80);
  pctx.drawImage(p.mud, 0, 0, 80, 80);
  const d = pctx.getImageData(0, 0, 80, 80).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 70) n++;
  return n;
}
function eraseLocal(p, lx, ly, r) {
  const c = p.mctx;
  c.save();
  c.globalCompositeOperation = 'destination-out';
  const g = c.createRadialGradient(lx, ly, 2, lx, ly, r);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(lx, ly, r, 0, Math.PI * 2); c.fill();
  c.restore();
}
// 화면 좌표 → 돼지 안쪽 좌표
function toLocal(p, x, y) {
  const s = pigScale(p), dx = x - p.x, dy = y - (p.y + p.bob - p.jump), a = -(p.tilt + p.rot);
  return [(dx * Math.cos(a) - dy * Math.sin(a)) / (s * p.sx * p.bx) + SPACE / 2, (dx * Math.sin(a) + dy * Math.cos(a)) / (s * p.sy) + SPACE / 2];
}
const inside = (lx, ly, pad = 30) => lx > -pad && lx < SPACE + pad && ly > -pad && ly < SPACE + pad;

// ---------- 소리 (선택) ----------
let audio = null, noiseGain = null;
function initAudio() {
  if (audio) return;
  try {
    audio = sound.context();
    if (!audio) return;
    const len = audio.sampleRate;
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.7;
    noiseGain = audio.createGain(); noiseGain.gain.value = 0;
    src.connect(bp); bp.connect(noiseGain); noiseGain.connect(sound.out());
    src.start();
  } catch { audio = null; }
}
function setSprayVolume(v) {
  if (!audio || !noiseGain) return;
  noiseGain.gain.setTargetAtTime(v, audio.currentTime, 0.03);
}
function squeal() {
  if (!audio) return;
  const now = audio.currentTime;
  [[0, 700, 1100], [0.18, 900, 1400]].forEach(([dt, f0, f1]) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0, now + dt);
    o.frequency.exponentialRampToValueAtTime(f1, now + dt + 0.14);
    g.gain.setValueAtTime(0.0001, now + dt);
    g.gain.exponentialRampToValueAtTime(0.18, now + dt + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.2);
    o.connect(g); g.connect(sound.out());
    o.start(now + dt); o.stop(now + dt + 0.22);
  });
}

function thud() {
  if (!audio) return;
  const now = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(170, now); o.frequency.exponentialRampToValueAtTime(45, now + 0.25);
  g.gain.setValueAtTime(0.5, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  o.connect(g); g.connect(sound.out()); o.start(now); o.stop(now + 0.32);
}


// ---------- 입력 ----------
// 물총을 손으로 잡고 움직인다: 물총은 손가락을 따라가고, 물은 물총 앞쪽(위)으로 나간다
const gun = { x: 0, y: 0, vx: 0, held: false, grabDy: 0 };
const gunBand = () => [H * 0.45, H - 60];
const reach = () => H * 0.36;
function placeGun(fx, fy) {
  const [y0, y1] = gunBand();
  const nx = Math.max(40, Math.min(W - 40, fx));
  gun.vx = nx - gun.x;
  gun.x = nx; gun.y = Math.max(y0, Math.min(y1, fy));
  pointer.x = gun.x + Math.max(-60, Math.min(60, gun.vx * 4));   // 휘두르면 물줄기가 살짝 휜다
  pointer.y = gun.y - reach();
}
function setPointer(e) {
  const r = canvas.getBoundingClientRect();
  pointer.touch = e.pointerType === 'touch';
  placeGun(e.clientX - r.left, e.clientY - r.top + gun.grabDy);
}
function onGun(x, y) { return Math.abs(x - gun.x) < 80 && y > gun.y - 70 && y < gun.y + 80; }
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  initAudio(); if (audio && audio.state === 'suspended') audio.resume();
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (!onGun(x, y)) { missTap = 1.2; return; }          // 돼지나 빈 곳을 누르면 안 나간다
  canvas.setPointerCapture(e.pointerId);
  gun.grabDy = gun.y - y;
  pointer.down = true; gun.held = true; setPointer(e);
});
canvas.addEventListener('pointermove', e => { if (pointer.down) setPointer(e); });
const up_ = () => { pointer.down = false; gun.held = false; };
let missTap = 0;
canvas.addEventListener('pointerup', up_);
canvas.addEventListener('pointercancel', up_);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 돼지 만들기 / 배치 ----------
function layoutLanes() {
  for (let i = 0; i < lanes.length; i++) {
    const p = lanes[i];
    if (p) { p.homeX = W * (i + 0.5) / maxOn; p.baseY = laneY(i); }
  }
}
const laneY = i => H * (maxOn >= 3 ? (i % 2 ? 0.36 : 0.42) : 0.4);
function makePig(kind, lane) {
  const K = KINDS[kind];
  const c = document.createElement('canvas'); c.width = c.height = SPACE;
  const fromLeft = lane == null ? Math.random() < 0.5 : (lane + 0.5) / maxOn < 0.5;
  const p = {
    kind, K, mud: c, mctx: c.getContext('2d'), mudStart: 1, clean: 0, done: false, leaving: false, gone: false,
    lane, homeX: lane == null ? W * (0.2 + Math.random() * 0.6) : W * (lane + 0.5) / maxOn,
    baseY: lane == null ? H * 0.24 : laneY(lane),
    x: state === 'intro' ? W / 2 : fromLeft ? -120 : W + 120, y: 0,
    phase: Math.random() * 6, speed: 1, wide: 1, bob: 0, tilt: 0, jump: 0, rot: 0, sx: 1, sy: 1, bx: K.bx || 1, alpha: 1, happy: 0,
    ev: null, evTimer: 2.5 + Math.random() * 2, lastEv: '', probe: Math.random() * 0.2, hit: 0, life: K.rare ? 11 : 0, tag: 2.2, doneT: 0,
  };
  fillMud(p);
  return p;
}
function pickKind() {
  if (featured) { const k = featured; featured = null; return k; }
  const pool = DEX_ORDER.filter(k => !KINDS[k].rare && KINDS[k].from <= level);
  const w = pool.map(k => k === 'normal' ? 3 : 2);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return 'normal';
}
function spawnPig() {
  const lane = lanes.findIndex(x => !x);
  if (lane < 0 || queue <= 0) return;
  const p = makePig(pickKind(), lane);
  if (mod?.id === 'boss' && !bossMade) { bossMade = true; p.boss = true; addMud(p, 6); p.mudStart = Math.max(1, measureMud(p)); popText('🐗 왕돼지 등장!', W / 2, H * 0.2, C.mag, 28); sound.play('taunt'); }
  lanes[lane] = p; pigs.push(p); queue--;
  // 아주 가끔 황금 돼지가 같이 나온다 (보너스, 시간 지나면 도망)
  if (level >= 2 && !goldThisLevel && Math.random() < 0.09 + up.luck * 0.07) {
    goldThisLevel = true;
    const g = makePig('gold', null);
    pigs.push(g);
    popText('✨ 황금 돼지 출현! ✨', W / 2, H * 0.2, C.yel, 26);
  }
}

// ---------- 흐름 ----------
function startLevel() {
  gun.x = W / 2; gun.y = H - 64;
  state = 'play';
  mod = nextMod ? MODS.find(m => m.id === nextMod) : shell.pickMod(MODS, level); nextMod = null; rainT = 3; bossMade = false; warnSec = 0;
  levelTime = 0; water = 100;
  particles.length = 0;
  resetFx();
  total = Math.min(2 + Math.floor(level / 2), 8);
  maxOn = Math.min(total, level < 3 ? 2 : level < 7 ? 3 : 4);
  if (W < 340) maxOn = Math.min(maxOn, 3);
  pigs = []; lanes = new Array(maxOn).fill(null);
  washed = 0; queue = total; spawnT = 0; goldThisLevel = false; combo = 0; lastWashT = -99; levelPts = 0; newFound = [];
  featured = DEX_ORDER.find(k => KINDS[k].from === level && !KINDS[k].rare && level > 1) || null;
  for (let i = 0; i < maxOn; i++) spawnPig();
  itemTimer = (6 + Math.random() * 5) * (1 - up.luck * 0.15); levelBonus = 0; fever = 0;
  $('next').hidden = false; $('ups').textContent = '';
  $('intro').hidden = true; $('clear').hidden = true;
  if (mod) shell.showMod(mod, level);
  else shell.banner(`LV.${String(level).padStart(2, '0')}`, `돼지 ${total}마리를 ${timeLimit()}초 안에!`, { kicker: 'STAGE START', ms: 1600 });
  sound.play('whoosh');
}

function pigWashed(p) {
  p.done = true; p.doneT = t; p.happy = 1;
  p.mctx.clearRect(0, 0, SPACE, SPACE);
  squeal();
  const s = pigScale(p);
  for (let i = 0; i < 10; i++) {
    particles.push({ type: 'heart', x: p.x + (Math.random() - .5) * s * 260, y: p.y, vx: (Math.random() - .5) * 60, vy: -60 - Math.random() * 90, life: 1.3, r: 10 + Math.random() * 10 });
  }
  if (p.K.rare) {
    profile.addCoins(25);
    popText('황금 돼지 반짝! +25🪙', p.x, p.y - s * 170, C.yel, 26);
    sparkle(p.x, p.y, 24, '⭐');
  } else {
    washed++;
    combo = t - lastWashT <= comboWindow() ? combo + 1 : 1;
    lastWashT = t;
  }
  const mult = p.K.rare ? 1 : 1 + (combo - 1) * (0.5 + up.combo * 0.25);
  const pts = Math.round(p.K.pts * mult * (p.boss ? 3 : 1));
  levelPts += pts;
  popText(`반짝! +${pts}`, p.x, p.y - s * 130, '#ffffff', 26);
  if (!p.K.rare && combo >= 2) sound.play(combo >= 4 ? 'star' : 'pop');
  if (!p.K.rare && combo >= 2) { popText(combo >= 4 ? `미쳤다! 콤보 x${combo}` : `콤보 x${combo}!`, W / 2, H * 0.22, combo >= 3 ? C.yel : C.cyan, 30 + Math.min(combo, 5) * 3); shake = 6 + combo * 2; }
  if (!dex.includes(p.kind)) {
    dex.push(p.kind); newFound.push(p.kind);
    try { localStorage.setItem('pig-dex', JSON.stringify(dex)); } catch {}
    popText(`📖 새 돼지 발견: ${p.K.name}`, W / 2, H * 0.28, C.yel, 22);
  }
  if (up.soap) {                                     // 거품 비누: 옆 돼지들도 조금 씻긴다
    for (const o of pigs) if (o !== p && !o.done) {
      for (let i = 0; i < 2 + up.soap * 2; i++) eraseLocal(o, 80 + Math.random() * 240, 100 + Math.random() * 250, 46);
      sparkle(o.x, o.y, 6, '🫧');
    }
  }
  if (washed >= total) setTimeout(() => { if (state === 'play') finishLevel(); }, 500);
}

function finishLevel() {
  state = 'clear';
  pointer.down = false; setSprayVolume(0);
  resetFx();
  const par = 10 + total * 7;
  const stars = levelTime <= par ? 3 : levelTime <= par + 15 ? 2 : 1;
  $('clear').querySelector('h2').textContent = '모두 반짝반짝!';
  setPixelEmoji($('clear').querySelector('.big'), '🛁');
  over = false;
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `돼지 ${total}마리를 ${levelTime.toFixed(1)}초 만에 씻겼어요!`;
  if (newFound.length) $('clear-msg').textContent += ` 📖 새로 발견: ${newFound.map(k => KINDS[k].name).join(', ')}`;
  if (mod && mod.mult > 1) $('clear-msg').textContent += ` · ${mod.icon} ${mod.name} ×${mod.mult}`;
  sound.play('win');
  const gain = Math.round((levelPts + level * 150 + stars * 300 + Math.max(0, Math.round((par - levelTime) * 10)) + levelBonus) * (mod?.mult || 1));
  runScore += gain;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const coins = profile.record('pig', { cleared: true, level, time: levelTime, par, timeLeft: timeLimit() - levelTime, acc: undefined, gain });
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs();
  shell.best(runScore, $('score-box'));
  recordScore();
  if (level + 1 > bestLevel) {
    bestLevel = level + 1;
    try { localStorage.setItem('pig-best', String(bestLevel)); } catch {}
  }
  showUpgrades();
  setTimeout(() => { if (state === 'clear') $('clear').hidden = false; }, 900);
}

// 클리어하면 업그레이드 3개 중 하나를 골라 다음 판으로
function showUpgrades() {
  const box = $('ups'); box.textContent = '';
  const pool = [...UPGRADES].sort(() => Math.random() - 0.5).slice(0, 3);
  const head = document.createElement('p'); head.className = 'ups-head'; head.textContent = '다음 판 업그레이드를 골라요!';
  box.append(head);
  for (const u of pool) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'up';
    const n = up[u.id];
    b.innerHTML = `<span class="up-e"></span><span class="up-t"><b></b><small></small></span>`;
    b.querySelector('.up-e').textContent = u.e;
    b.querySelector('b').textContent = u.name + (n ? ` Lv.${n + 1}` : '');
    b.querySelector('small').textContent = u.desc;
    b.onclick = () => { up[u.id]++; level++; startLevel(); };
    box.append(b);
  }
  $('next').hidden = true;
}

function gameOver() {
  state = 'clear';
  pointer.down = false; setSprayVolume(0);
  resetFx(); fever = 0;
  $('clear').querySelector('h2').textContent = 'TIME OVER';
  setPixelEmoji($('clear').querySelector('.big'), '⏰');
  $('stars').textContent = '';
  $('clear-msg').textContent = `Lv.${level}에서 시간이 다 됐어요. ${total - washed}마리가 아직 꼬질꼬질 😏`;
  $('score-box').innerHTML = `이번 판 총 ${runScore.toLocaleString()}점`;
  shell.best(runScore, $('score-box'));
  sound.play('wrong');
  profile.record('pig', { cleared: false, level });
  showVs();
  $('next').hidden = true; $('ups').textContent = '';
  over = true;
  if (runScore > 0) recordScore(); else $('rec').textContent = '';
  setTimeout(() => { $('clear').hidden = false; }, 500);
}
let over = false;

async function recordScore() {
  const rec = $('rec');
  rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) {
    rec.innerHTML = '로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/pig/index.html">로그인하기</a>';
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
  challenge.resultBox($('vsbox'), 'pig', '꿀꿀 목욕탕', VS, runScore, level, u ? u.nickname : '');
}
challenge.showBanner(document.querySelector('#intro .card'), VS);

function showWho() {
  const w = $('who');
  const u = backend.configured ? backend.user() : null;
  if (!backend.configured) w.textContent = '';
  else w.innerHTML = u ? `👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요` : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/pig/index.html">로그인하면 랭킹에 기록돼요</a>';
  if (u) w.querySelector('b').textContent = u.nickname;
}


function renderDex() {
  const box = $('dex'); if (!box) return;
  box.textContent = '';
  const head = document.createElement('div'); head.className = 'dex-head';
  head.textContent = `📖 돼지 도감 ${dex.length}/${DEX_ORDER.length} · 최고 Lv.${Math.max(1, bestLevel - 1)}`;
  box.append(head);
  const row = document.createElement('div'); row.className = 'dex-row';
  for (const k of DEX_ORDER) {
    const known = dex.includes(k), K = KINDS[k];
    const c = document.createElement('span'); c.className = 'dex-chip' + (known ? ' on' : '') + (K.rare ? ' rare' : '');
    c.textContent = known ? `${K.e} ${K.name}` : '❓ ???';
    c.title = known ? K.tip : `Lv.${K.from}부터 나와요`;
    row.append(c);
  }
  box.append(row);
}

$('start').onclick = () => { initAudio(); level = 1; runScore = 0; up = freshUp(); startLevel(); };
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { if (over) { level = 1; runScore = 0; up = freshUp(); over = false; } startLevel(); };
shell.init({
  game: GAME_ID, track: 'drive', countdown: true,
  isPlaying: () => state === 'play',
  onRestart: () => $('retry').onclick(),
  restartLabel: '이 레벨 다시',
  info: () => `LV.${level} · 🐷 ${washed}/${total}마리 · 남은 ${Math.max(0, Math.ceil(timeLimit() - levelTime))}초${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
shell.onPause(on => { if (on) { pointer.down = false; gun.held = false; setSprayVolume(0); } });

// ---------- 갱신 ----------
function streamDist(px, py) {      // 물총에서 물줄기 끝(조금 더 멀리)까지 선분과의 거리
  const n = nozzle(), ex = pointer.x + (pointer.x - n.x) * 0.4, ey = pointer.y + (pointer.y - n.y) * 0.4;
  const vx = ex - n.x, vy = ey - n.y, k = Math.max(0, Math.min(1, ((px - n.x) * vx + (py - n.y) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - n.x - vx * k, py - n.y - vy * k);
}
function nozzle() { return { x: gun.x, y: gun.y }; }

function spawnSpray() {
  const n = nozzle();
  const dx = pointer.x - n.x, dy = pointer.y - n.y;
  const dist = Math.max(40, Math.hypot(dx, dy));
  const speed = 1100;
  for (let i = 0; i < 7; i++) {
    const a = Math.atan2(dy, dx) + (Math.random() - .5) * 0.06;
    const sp = speed * (0.9 + Math.random() * 0.2);
    particles.push({ type: 'drop', x: n.x, y: n.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: dist / sp, r: 2.5 + Math.random() * 2.5 + up.wide * 0.6 });
  }
  if (Math.random() < 0.45) {                           // 맞은 자리 물방울/비누방울
    const a = Math.random() * Math.PI * 2, sp = 80 + Math.random() * 160;
    particles.push({ type: 'drop', x: pointer.x, y: pointer.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: 0.35, r: 2 + Math.random() * 3, grav: 600 });
  }
  if (Math.random() < 0.22) {
    particles.push({ type: 'bubble', x: pointer.x + (Math.random() - .5) * 50, y: pointer.y, vx: (Math.random() - .5) * 20,
      vy: -30 - Math.random() * 40, life: 1.2, r: 6 + Math.random() * 10 });
  }
}

// 물줄기가 지나가는 길 전체가 씻긴다 (끝부분이 가장 세다). 그래서 배·발처럼 아래쪽도 씻긴다.
function washPigs() {
  const n = nozzle(), r = (fever > 0 ? 58 : 34) * (1 + up.wide * 0.22);
  for (const p of pigs) {
    if (p.done || p.leaving) continue;
    let touched = false;
    const [tx, ty] = toLocal(p, pointer.x, pointer.y);
    if (inside(tx, ty, r)) { eraseLocal(p, tx, ty, r); touched = true; }
    for (let k = 1; k <= 8; k++) {
      const f = k / 9, [lx, ly] = toLocal(p, n.x + (pointer.x - n.x) * f, n.y + (pointer.y - n.y) * f);
      if (inside(lx, ly, 0)) { eraseLocal(p, lx, ly, r * 0.6); touched = true; }
    }
    if (touched) {
      p.hit = 0.15;
      if (p.K.rare) p.homeX = Math.max(W * 0.12, Math.min(W * 0.88, p.homeX + Math.sign(p.x - pointer.x || 1) * W * 0.9 * frameDt));   // 황금 돼지는 물을 피해 도망
    }
  }
}

function resetFx() {
  splats.length = 0; item = null; shake = 0;
}

function popText(text, x, y, color = '#ffffff', size = 30) {
  particles.push({ type: 'text', text, x, y, vx: 0, vy: -50, life: 1.1, size, color });
}
function sparkle(x, y, n, e = '✨') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 180;
    particles.push({ type: 'emoji', e, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7 + Math.random() * 0.5, r: 9 + Math.random() * 9 });
  }
}

// ---------- 돼지 돌발 행동 ----------
const EV_DUR = { roll: 1.0, vanish: 2.2, mud: 1.1, dash: 1.0, wallow: 1.6 };
const evDur = type => EV_DUR[type] * (type === 'vanish' || type === 'dash' ? 1 + Math.min(level, 10) * 0.06 : 1);
function startEvent(p, type) {
  p.ev = { type, t: 0, dur: evDur(type), dir: Math.random() < 0.5 ? 1 : -1, threw: false, puff: false };
  p.lastEv = type;
}
function endEvent(p) {
  const type = p.ev && p.ev.type, s = pigScale(p);
  p.ev = null; p.rot = 0; p.alpha = 1; p.sx = p.sy = 1; p.speed = 1; p.wide = 1;
  p.evTimer = p.kind === 'prank' ? Math.max(1.2, 3.5 + Math.random() * 2.5 - level * 0.2) : p.kind === 'roller' ? 5 + Math.random() * 3 : 7 + Math.random() * 4;
  if (type === 'vanish') { sparkle(p.x, p.y, 10); popText('짜잔!', p.x, p.y - s * 120, '#fff6a0'); }
  if (type === 'wallow') { addMud(p, 2 + Math.floor(level / 3)); popText('뒹굴뒹굴~', p.x, p.y - s * 140, '#c98a4a', 24); }
}
function canEvent(p) { return p.kind === 'prank' || p.kind === 'roller' || (level >= 5 && p.kind !== 'gold' && p.kind !== 'baby'); }

function splatScreen(n, cx, cy) {
  for (let i = 0; i < n; i++) {
    const r = Math.min(120, W * (0.12 + Math.random() * 0.14));
    const bits = [];
    for (let k = 0; k < 6; k++) bits.push({ a: Math.random() * Math.PI * 2, d: r * (0.7 + Math.random() * 0.5), r: r * (0.25 + Math.random() * 0.3) });
    const gx = (i % 4 + Math.random()) / 4, gy = (Math.floor(i / 4) % 6 + Math.random()) / 6;
    splats.push({ x: W * gx, y: H * (0.04 + gy * 0.92), r, hp: 1, born: t + Math.hypot(W * gx - cx, H * gy - cy) / 2200, bits });
  }
  if (splats.length > 40) splats.splice(0, splats.length - 40);
}

function throwMud(p) {
  const s = pigScale(p);
  thud(); shake = 22; mudFlash = 0.35;
  for (let i = 0; i < 30; i++) {
    particles.push({ type: 'chunk', x: p.x, y: p.y - s * 30, vx: (Math.random() - .5) * 1600, vy: (Math.random() - .65) * 1300,
      life: 0.5 + Math.random() * 0.4, r: 8 + Math.random() * 12, grow: 160 });
  }
  splatScreen(Math.min(10 + level * 2, 24), p.x, p.y);
  addMud(p, 2 + Math.floor(level / 3));
  for (const o of pigs) if (o !== p && !o.done && Math.abs(o.x - p.x) < W * 0.4) addMud(o, 1);   // 옆 돼지한테도 튄다
  popText('퉤퉤퉤!', p.x, p.y - s * 150, '#c98a4a', 36);
}

function updateEvent(p, dt) {
  if (!p.ev) {
    if (!canEvent(p) || p.done || p.leaving) return;
    p.evTimer -= dt;
    if (p.evTimer <= 0) {
      if (p.kind === 'roller') { if (p.clean > 0.25) startEvent(p, 'wallow'); else p.evTimer = 2; }
      else {
        const pool = (p.kind === 'prank' ? ['roll', 'vanish', 'mud', 'dash'] : ['roll', 'dash']).filter(k => k !== p.lastEv);
        startEvent(p, pool[(Math.random() * pool.length) | 0]);
      }
    }
    return;
  }
  const ev = p.ev;
  ev.t += dt;
  const k = Math.min(1, ev.t / ev.dur), s = pigScale(p);
  if (ev.type === 'roll') {
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    p.rot = ev.dir * Math.PI * 2 * e;
    p.jump = Math.sin(Math.PI * k) * 68 * s;
  } else if (ev.type === 'vanish') {
    if (!ev.puff) { ev.puff = true; sparkle(p.x, p.y, 10, '💨'); }
    const back = ev.dur - 0.4;
    p.alpha = ev.t < 0.15 ? 1 - (ev.t / 0.15) * 0.94 : ev.t > back ? 0.06 + 0.94 * ((ev.t - back) / 0.4) : 0.06;
    p.speed = 1.8; p.wide = 1.5;
  } else if (ev.type === 'mud') {
    if (ev.t < 0.35) {
      const q = ev.t / 0.35;
      p.sy = 1 - 0.1 * q; p.sx = 1 + 0.08 * q;
      p.tilt += Math.sin(t * 70) * 0.05;
    } else {
      if (!ev.threw) { ev.threw = true; throwMud(p); }
      const q = Math.max(0, 1 - (ev.t - 0.35) / 0.3);
      p.sy = 1 + 0.1 * q; p.sx = 1 - 0.08 * q;
    }
  } else if (ev.type === 'dash') {
    p.speed = 5; p.wide = 1.8;
  } else if (ev.type === 'wallow') {             // 진흙에 드러누워 데굴데굴
    p.rot = Math.sin(ev.t * 10) * 0.5; p.sy = 0.85; p.sx = 1.08;
    if (Math.random() < 0.3) particles.push({ type: 'chunk', x: p.x + (Math.random() - .5) * s * 200, y: p.y + s * 120, vx: (Math.random() - .5) * 300, vy: -200 - Math.random() * 200, life: 0.5, r: 5 + Math.random() * 6, grav: 900 });
  }
  if (ev.t >= ev.dur) endEvent(p);
}

// ---------- 아이템 ----------
const ITEM_EMOJI = { sponge: '🧽', bomb: '💣', star: '⭐' };
function spawnItem(kind) {
  const dir = Math.random() < 0.5 ? 1 : -1;
  const r = Math.random();
  kind = kind || (mod?.id === 'drought' ? (r < 0.75 ? 'sponge' : 'star') : level >= 2 && r < 0.3 ? 'bomb' : r < 0.55 ? 'star' : 'sponge');
  item = { kind, x: dir > 0 ? -40 : W + 40, vx: dir * W * (0.24 + Math.min(level, 10) * 0.02), baseY: Math.max(110, H * 0.17) + Math.random() * H * 0.08, y: 0 };
}
function hitItem() {
  const { kind, x, y } = item;
  sound.play(kind === 'bomb' ? 'crack' : kind === 'star' ? 'achieve' : 'ok');
  if (kind === 'sponge') {
    water = 100; levelBonus += 150;
    popText('+150 물 가득!', x, y, C.cyan, 24); sparkle(x, y, 10, '🫧');
  } else if (kind === 'star') {
    fever = 5; water = 100; levelBonus += 200;
    popText('FEVER!', x, y, C.yel, 34); sparkle(x, y, 16, '⭐');
  } else {                                            // 폭탄을 맞히면 흙이 터진다
    thud(); shake = 18; mudFlash = 0.3;
    splatScreen(10, x, y);
    for (const p of pigs) if (!p.done) addMud(p, 1);
    popText('펑! 흙폭탄', x, y, '#ff8a5c', 28);
  }
  item = null; itemTimer = (7 + Math.random() * 6) * (1 - up.luck * 0.15) * (mod?.id === 'drought' ? 0.45 : 1);
}

function updatePig(p, dt) {
  const s = pigScale(p);
  const lvlSpeed = state === 'intro' ? 0.6 : (0.7 + Math.min(level, 12) * 0.12) * p.K.speed;
  const swing = state === 'play' ? (W / maxOn) * (0.28 + Math.min(level, 10) * 0.012) : W * 0.05;
  p.phase += dt * lvlSpeed * p.speed;
  p.hit = Math.max(0, p.hit - dt); p.tag = Math.max(0, p.tag - dt);
  let targetX;
  if (p.leaving) targetX = p.x < W / 2 ? -W * 0.5 : W * 1.5;
  else if (p.done) targetX = p.x;
  else {
    const sw = swing * p.wide * (p.K.rare ? 1.6 : 1);
    targetX = p.homeX + Math.sin(p.phase) * sw + Math.sin(p.phase * 2.3) * sw * 0.35;
  }
  if (!p.leaving && state === 'play') { const hw = 135 * s * p.bx; targetX = Math.max(hw, Math.min(W - hw, targetX)); }   // 화면 밖으로 나가지 않게
  p.x += (targetX - p.x) * Math.min(1, dt * (p.leaving ? 2.5 : 5));
  p.y = state === 'intro' ? H * 0.4 : p.baseY + (mod?.id === 'float' && state === 'play' && !p.done ? Math.sin(t * 1.3 + p.phase * 0.7) * H * 0.07 : 0);
  const moving = Math.abs(targetX - p.x) > 1.5;
  p.bob = Math.sin(t * 9 + p.phase) * (moving ? 4 : 1.2) * s * 2;
  if (p.done) {
    p.jump = Math.abs(Math.sin((t - p.doneT) * 8)) * 40 * s;
    if (!p.leaving && t - p.doneT > 0.9) p.leaving = true;
  } else if (!p.ev || p.ev.type !== 'roll') p.jump = 0;
  if (!p.ev) p.tilt = p.hit > 0 ? Math.sin(t * 28) * 0.04 : Math.sin(t * 2 + p.phase) * 0.012;
  if (p.K.rare && !p.done && Math.random() < dt * 4) particles.push({ type: 'emoji', e: '✨', x: p.x + (Math.random() - .5) * s * 280, y: p.y + (Math.random() - .5) * s * 240, vx: 0, vy: -30, life: 0.6, r: 7 });
  if (state === 'play') {
    updateEvent(p, dt);
    if (p.K.rare && !p.done && !p.leaving) {
      p.life -= dt;
      if (p.life <= 0) { p.leaving = true; popText('황금 돼지가 도망갔어요 💨', p.x, p.y - s * 150, C.yel, 22); }
    }
    if (!p.done) {
      p.probe -= dt;
      if (p.probe <= 0) {
        p.probe = 0.2;
        p.clean = Math.max(0, Math.min(1, 1 - measureMud(p) / p.mudStart));
        p.happy = p.clean;
        if (p.clean >= 0.95) pigWashed(p);
      }
    }
  }
  if (p.leaving && (p.x < -W * 0.3 || p.x > W * 1.3)) {
    p.gone = true;
    if (p.lane != null && lanes[p.lane] === p) { lanes[p.lane] = null; spawnT = 0.5; }
  }
}

function update(dt) {
  t += dt;
  frameDt = dt;
  const spraying = state === 'play' && pointer.down && water > 0;
  shake = Math.max(0, shake - dt * 30); mudFlash = Math.max(0, mudFlash - dt); missTap = Math.max(0, missTap - dt);
  if (!gun.x) { gun.x = W / 2; gun.y = H - 64; }
  if (!pointer.down) gun.y += (H - 64 - gun.y) * Math.min(1, dt * 4);
  for (const p of pigs) updatePig(p, dt);
  pigs = pigs.filter(p => !p.gone);
  if (state === 'play') {
    levelTime += dt;
    if (fever > 0) { fever -= dt; water = 100; }
    if (levelTime >= timeLimit()) { gameOver(); return; }
    const leftS = Math.ceil(timeLimit() - levelTime);
    if (leftS <= 5 && leftS !== warnSec) { warnSec = leftS; sound.play('tick'); }
    if (mod?.id === 'rain') {
      rainT -= dt;
      if (rainT <= 0) {
        rainT = Math.max(2.2, 4 - level * 0.12);
        const live = pigs.filter(q => !q.done && !q.leaving && !q.K.rare);
        const v = live[Math.floor(Math.random() * live.length)];
        if (v) {
          addMud(v, 2); v.hit = 0.4;
          const s2 = pigScale(v);
          for (let i = 0; i < 8; i++) particles.push({ type: 'chunk', x: v.x + (Math.random() - .5) * s2 * 200, y: v.y - s2 * 200 - Math.random() * 80, vx: (Math.random() - .5) * 40, vy: 220 + Math.random() * 120, life: 0.5, r: 5 + Math.random() * 5, grav: 400 });
          popText('철퍽!', v.x, v.y - s2 * 160, '#ff8a5c', 20); sound.play('splash');
        }
      }
    }
    if (queue > 0 && lanes.some(x => !x)) { spawnT -= dt; if (spawnT <= 0) spawnPig(); }
    for (let i = splats.length - 1; i >= 0; i--) {          // 화면에 튄 흙은 물을 쏘면 지워진다
      const sp = splats[i];
      sp.hp -= dt * 0.08;
      if (sp.hp <= 0) { splats.splice(i, 1); continue; }
      if (spraying && streamDist(sp.x, sp.y) < sp.r * 1.1 + 16) {
        sp.hp -= dt * (fever > 0 ? 9 : 4.5);
        if (sp.hp <= 0) { splats.splice(i, 1); continue; }
      }
    }
    if (!item) { itemTimer -= dt; if (itemTimer <= 0) spawnItem(); }
    else {
      item.x += item.vx * dt; item.y = item.baseY + Math.sin(t * 3) * 14;
      if (item.x < -60 || item.x > W + 60) { item = null; itemTimer = 6 + Math.random() * 6; }
      else if (spraying && Math.hypot(pointer.x - item.x, pointer.y - item.y) < 48) hitItem();
    }
    if (spraying) {
      water = Math.max(0, water - (16 + Math.min(level, 10) * 1.4) * (1 - Math.min(0.6, up.tank * 0.25)) * (mod?.id === 'drought' ? 1.5 : 1) * dt);
      spawnSpray();
      setSprayVolume(0.22);
      washPigs();
    } else {
      water = Math.min(100, water + (pointer.down ? 8 : 20 - Math.min(level, 10) * 0.8) * (1 + up.charge * 0.5) * dt);
      setSprayVolume(0);
    }
    if (combo > 0 && t - lastWashT > comboWindow()) combo = 0;
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.grav) p.vy += p.grav * dt;
    if (p.grow) p.r += p.grow * dt;
    if (p.type === 'bubble') p.vx += Math.sin(t * 6 + p.r) * 20 * dt;
  }
}

// ---------- 그리기 ----------
const PIG_PLANETS = [
  { x: 0.84, y: 0.15, r: 46, ax: 12, ay: 10, sp: 0.3, ph: 0, body: '#ff8a5c', shade: '#b8406a', ring: C.cyan },
  { x: 0.13, y: 0.2, r: 14, ax: 26, ay: 14, sp: 0.55, ph: 1.5, body: '#5ef2ff', shade: '#2a7fb8', ring: null },
  { x: 0.5, y: 0.08, r: 8, ax: 60, ay: 6, sp: 0.4, ph: 3, body: '#ffe14d', shade: '#c08a1a', ring: null },
];

function drawBackground() {
  drawSpace(ctx, W, H, t, frameDt, { shootEvery: Math.max(0.6, 1.6 - level * 0.08) });
  drawOrbiters(ctx, W, H, t, PIG_PLANETS);
  drawFlyers(ctx, W, H, t, frameDt, 8);
  // 달 표면 (픽셀 지평선 + 분화구)
  const gy = Math.round(H * 0.5), u = 8;
  ctx.fillStyle = '#2b2066'; ctx.fillRect(0, gy, W, H - gy);
  ctx.fillStyle = '#4a3a9e';
  for (let x = 0; x < W; x += u) {
    const h = (Math.round(Math.sin(x * 0.021) * 1.5 + Math.sin(x * 0.067) * 1) + 2) * 4;
    ctx.fillRect(x, gy - h, u, h + 4);
  }
  ctx.fillStyle = '#3a2d85'; ctx.fillRect(0, gy + 4, W, 4);
  for (const [cx, cy, r] of [[0.12, 0.7, 22], [0.82, 0.66, 30], [0.62, 0.86, 18], [0.28, 0.92, 26], [0.92, 0.9, 14]]) {
    const x = Math.round(W * cx / 4) * 4, y = Math.round(H * cy / 4) * 4;
    ctx.fillStyle = '#4a3a9e'; ctx.fillRect(x - r, y - 4, r * 2, Math.round(r * 0.5) + 4);
    ctx.fillStyle = '#1d1648'; ctx.fillRect(x - r + 4, y, r * 2 - 8, Math.round(r * 0.5));
  }
  for (const p of pigs) {                                          // 돼지마다 진흙 웅덩이
    const s = pigScale(p);
    ctx.fillStyle = `rgba(120,80,40,${0.45 * p.alpha})`;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + s * 190, s * 170 * p.bx, s * 28, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPig(p) {
  const s = pigScale(p);
  ctx.save();
  ctx.globalAlpha = p.alpha;
  ctx.translate(p.x, p.y + p.bob - p.jump);
  ctx.rotate(p.tilt + p.rot);
  ctx.scale(s * p.sx * p.bx, s * p.sy);
  // 1/4 크기로 그려서 확대하면 도트 그림이 된다
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, LOW, LOW);
  lctx.setTransform(LOW / SPACE, 0, 0, LOW / SPACE, 0, 0);
  drawPigBase(lctx, p.K.color);
  drawSnout(lctx, p.K.rare);
  lctx.drawImage(p.mud, 0, 0);
  drawFace(lctx, p, state === 'play' && pointer.down && water > 0);
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  const d = lctx.getImageData(0, 0, LOW, LOW);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 90 ? 255 : 0;
  lctx.putImageData(d, 0, 0);
  lctx.globalCompositeOperation = 'destination-over';
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) lctx.drawImage(maskLow, dx, dy);
  lctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(low, -SPACE / 2, -SPACE / 2, SPACE, SPACE);
  ctx.imageSmoothingEnabled = true;
  ctx.restore();
  // 이름표 (처음 나올 때 잠깐) + 남은 흙 게이지
  if (state === 'play' && !p.done && p.alpha > 0.5) {
    const bw = Math.max(36, s * 180), by = p.y + s * 215;
    pxBar(ctx, p.x - bw / 2, by, bw, 12, p.clean, p.K.rare ? C.yel : C.mag);
    if (p.tag > 0 || p.K.rare || p.boss) {
      ctx.font = '13px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = '#07061a'; const label = p.K.rare ? `${p.K.name} ${Math.ceil(p.life)}초` : p.boss ? `🐗 왕${p.K.name} ×3` : p.K.name;
      ctx.strokeText(label, p.x, by + 24); ctx.fillStyle = p.K.rare ? C.yel : '#fff'; ctx.fillText(label, p.x, by + 24);
    }
  }
}

function drawGun() {
  const n = nozzle();
  const aim = state === 'play' && pointer.down ? Math.atan2(pointer.y - n.y, pointer.x - n.x) : -Math.PI / 2;
  if (state === 'play' && !pointer.down) {            // "잡아요" 표시
    const k = Math.floor(t * 3) % 2;
    ctx.fillStyle = k ? C.yel : C.cyan;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) ctx.fillRect(Math.round(n.x + Math.cos(a) * 62) - 3, Math.round(n.y + 10 + Math.sin(a) * 62) - 3, 6, 6);
    ctx.font = `10px ${PX}`; ctx.textAlign = 'center'; ctx.fillText('GRAB!', n.x, n.y - 72);
  }
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.rotate(aim);
  ctx.fillStyle = '#111';                          // 외곽선
  ctx.fillRect(-33, -19, 76, 38); ctx.fillRect(-15, -33, 40, 28); ctx.fillRect(36, -11, 36, 22);
  ctx.fillStyle = C.mag; ctx.fillRect(-30, -16, 70, 32);        // 몸통
  ctx.fillStyle = '#ffffff55'; ctx.fillRect(-26, -12, 60, 6);
  ctx.fillStyle = C.cyan; ctx.fillRect(-12, -30, 34, 22);        // 물통
  ctx.fillStyle = '#ffffffaa'; ctx.fillRect(-6, -26, 8, 10);
  ctx.fillStyle = C.ink; ctx.fillRect(39, -8, 30, 16);           // 총구
  ctx.fillStyle = C.yel; ctx.fillRect(62, -8, 7, 16);
  ctx.restore();
  ctx.fillStyle = '#111'; ctx.fillRect(n.x - 15, n.y + 5, 28, 40);   // 손잡이는 회전하지 않게
  ctx.fillStyle = C.mag; ctx.fillRect(n.x - 12, n.y + 8, 22, 34);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawParticles() {
  for (const p of particles) {
    if (p.type === 'drop') {
      ctx.fillStyle = fever > 0 ? [C.cyan, C.mag, C.yel][(p.r * 10 | 0) % 3] : 'rgba(94,242,255,.85)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'bubble') {
      const a = Math.min(1, p.life);
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.fillStyle = `rgba(255,255,255,${a * .35})`;
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (p.type === 'chunk') {
      ctx.fillStyle = `rgba(107,68,35,${Math.min(1, p.life * 2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'emoji') {
      ctx.globalAlpha = Math.min(1, p.life * 1.5);
      drawEmoji(ctx, p.e, p.x, p.y, p.r * 2, 10);
      ctx.globalAlpha = 1;
    } else if (p.type === 'text') {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.font = `${p.size}px DotGothic16,system-ui,sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(60,40,30,.6)'; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    } else if (p.type === 'heart') {
      ctx.globalAlpha = Math.min(1, p.life);
      drawEmoji(ctx, '💖', p.x, p.y, p.r * 2, 10);
      ctx.globalAlpha = 1;
    }
  }
}


function drawItem() {
  if (!item) return;
  if (item.kind !== 'sponge') {
    ctx.fillStyle = item.kind === 'star' ? 'rgba(255,225,77,.25)' : 'rgba(255,92,122,.25)';
    ctx.fillRect(Math.round(item.x - 30), Math.round(item.y - 30), 60, 60);
  }
  drawEmoji(ctx, ITEM_EMOJI[item.kind], item.x, item.y, 52, 14);
}

function drawSplats() {
  for (const sp of splats) {
    const k = Math.max(0, Math.min(1, (t - sp.born) / 0.12)) * Math.max(0.15, sp.hp);
    if (k <= 0) continue;
    ctx.fillStyle = 'rgba(107,68,35,.93)';
    ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r * k, 0, Math.PI * 2); ctx.fill();
    for (const b of sp.bits) {
      ctx.beginPath(); ctx.arc(sp.x + Math.cos(b.a) * b.d * k, sp.y + Math.sin(b.a) * b.d * k, b.r * k, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.arc(sp.x - sp.r * 0.3 * k, sp.y - sp.r * 0.3 * k, sp.r * 0.25 * k, 0, Math.PI * 2); ctx.fill();
  }
}


function drawHUD() {
  if (state === 'intro') return;
  let pct = state === 'clear' ? 1 : washed;
  if (state === 'play') { for (const p of pigs) if (!p.done && !p.K.rare) pct += p.clean; pct /= Math.max(1, total); }
  const left = Math.max(0, Math.ceil(timeLimit() - levelTime));
  drawTopHUD(ctx, W, { level, sub: `남은 ${left}초 · ${runScore.toLocaleString()}점`, pct, label: fever > 0 ? `FEVER ${Math.ceil(fever)}` : `${mod ? mod.icon + ' ' : ''}🐷 ${washed}/${total}마리`, color: fever > 0 ? C.yel : C.mag });
  // 콤보 (남은 시간 막대와 함께)
  if (state === 'play' && combo >= 2) {
    const k = 1 - (t - lastWashT) / comboWindow();
    ctx.font = `12px ${PX}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillStyle = Math.floor(t * 8) % 2 ? C.yel : C.mag;
    ctx.fillText(`COMBO x${combo}`, W - 18, 88);
    ctx.fillStyle = C.yel; ctx.fillRect(W - 18 - 110 * k, 98, 110 * k, 4);
  }
  // 고른 업그레이드
  const owned = UPGRADES.filter(u => up[u.id]);
  owned.forEach((u, i) => { const x = W - 28 - i * 28; drawEmoji(ctx, u.e, x, 122, 20, 10); if (up[u.id] > 1) { ctx.font = `8px ${PX}`; ctx.fillStyle = C.yel; ctx.textAlign = 'left'; ctx.fillText(up[u.id], x + 8, 134); } });
  // 물통 게이지
  const gx = 14, gh = 130, gy = H - 200;
  ctx.fillStyle = C.cyan; ctx.font = `8px ${PX}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('H2O', gx, gy - 10);
  pxBar(ctx, gx, gy, 28, gh, water / 100, water > 15 ? C.cyan : C.red, true);
  if (state === 'play' && left <= 7 && Math.floor(t * 4) % 2) drawTip(ctx, W, H - 136, `서둘러요! ${left}초`);
  else if (state === 'play' && water <= 0 && pointer.down) drawTip(ctx, W, H - 136, '물이 떨어졌어요! 잠깐 기다려요');
  else if (state === 'play' && (missTap > 0 || (levelTime < 6 && !pointer.down))) drawTip(ctx, W, H * 0.62, missTap > 0 ? '물총을 잡아야 물이 나가요!' : '물총을 꾹 누른 채 움직여요!');
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  drawBackground();
  for (const p of [...pigs].sort((a, b) => (a.K.rare - b.K.rare) || a.y - b.y)) drawPig(p);   // 황금 돼지는 항상 맨 앞
  drawItem();
  drawParticles();
  drawSplats();
  drawGun();
  ctx.restore();
  if (mudFlash > 0) { ctx.fillStyle = `rgba(90,55,25,${mudFlash * 1.6})`; ctx.fillRect(0, 0, W, H); }
  if (fever > 0) {
    ctx.strokeStyle = [C.cyan, C.mag, C.yel][Math.floor(t * 10) % 3]; ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
  }
  drawHUD();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
// 시작 화면에서도 돼지가 보이도록
resize();
pigs = [makePig('normal', null)]; pigs[0].homeX = W / 2;
showWho();
renderDex();
pixelizeBigs();
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = { get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; mod = MODS.find(m => m.id === id) || null; }, get runScore() { return runScore; }, get state() { return state; }, get level() { return level; }, get pigs() { return pigs; },
  get washed() { return washed; }, get total() { return total; }, get combo() { return combo; }, get up() { return up; }, get dex() { return dex; },
  get splats() { return splats.length; }, get item() { return item; }, startLevel, startEvent, forceItem: spawnItem, pigWashed,
  setLevel: v => { level = v; }, get fever() { return fever; }, get timeLimit() { return timeLimit(); }, setTime: v => { levelTime = v; },
  setPointer: (x, y) => { pointer.x = x; pointer.y = y; pointer.down = true; }, release: () => { pointer.down = false; }, gun, placeGun };

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('../../sw.js').catch(() => {});
}
