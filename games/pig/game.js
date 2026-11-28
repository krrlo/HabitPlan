// 꿀꿀 목욕탕: 흙 묻은 돼지를 물총으로 씻겨주는 게임
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
const VS = challenge.incoming('pig');
import { C, PX, drawSpace, drawPlanet, drawTopHUD, drawTip, pxBar, drawOrbiters, drawFlyers, drawEmoji, setPixelEmoji, pixelizeBigs } from '../../js/space.js';

const GAME_ID = 'pig';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const SPACE = 400;                 // 돼지 그림의 내부 좌표 크기
const mud = document.createElement('canvas');
mud.width = mud.height = SPACE;
const mctx = mud.getContext('2d');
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

let W = 0, H = 0, DPR = 1;
let state = 'intro';               // intro | play | clear
let level = 1, bestLevel = 1;
let runScore = 0;               // 이번 판(시작하기 ~ 그만둘 때까지) 누적 점수
let t = 0, levelTime = 0;
let water = 100;
let cleanPct = 0, mudStart = 1, probeTimer = 0;
let pointer = { x: 0, y: 0, down: false, touch: false };
let pig = { x: 0, y: 0, bob: 0, tilt: 0, happy: 0, jump: 0, rot: 0, sx: 1, sy: 1, alpha: 1, phase: 0, speed: 1, wide: 1 };
const particles = [];
// 돌발 행동(구르기, 투명 변신, 흙 뿌리기, 돌진), 화면에 튄 흙, 보너스 스펀지
let ev = null, evTimer = 5, lastEv = '', shake = 0, levelBonus = 0, itemTimer = 10, item = null;
let fever = 0, mudFlash = 0, frameDt = 0.016;
const timeLimit = () => Math.round(50 - Math.min(level - 1, 10) * 1.6);   // 레벨마다 제한 시간이 줄어든다
const splats = [];
const PINKS = ['#ffb6c1', '#ffc4d0', '#f9a8c0', '#ffcdb8'];

try { bestLevel = Number(localStorage.getItem('pig-best')) || 1; } catch {}

// ---------- 화면 크기 ----------
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
}
window.addEventListener('resize', resize);
resize();
const pigScale = () => Math.min(W * 0.8, H * 0.48) / SPACE * (state === 'intro' ? 1 : Math.max(0.62, 1 - (level - 1) * 0.045));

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

function drawSnout(c) {
  c.fillStyle = '#ff94ae';
  c.beginPath(); c.ellipse(200, 205, 46, 33, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#d65b7b';
  c.beginPath(); c.ellipse(184, 205, 7, 11, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(216, 205, 7, 11, 0, 0, Math.PI * 2); c.fill();
}

function drawFace(c, happy, spraying) {
  c.strokeStyle = '#3b2a2a'; c.fillStyle = '#3b2a2a'; c.lineCap = 'round'; c.lineWidth = 7;
  for (const x of [160, 240]) {
    if (happy > 0.5 || spraying) {                 // 웃는 눈
      c.beginPath(); c.arc(x, 158, 15, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else {
      c.beginPath(); c.ellipse(x, 156, 9, 12, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 3, 151, 3.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3b2a2a';
    }
  }
  c.lineWidth = 6;                                 // 입
  c.beginPath();
  const m = Math.max(0, Math.min(1, happy));
  c.arc(200, 236 - m * 4, 20 + m * 10, Math.PI * 0.15, Math.PI * 0.85);
  c.stroke();
  if (m < 0.2 && !spraying) {                      // 시무룩 눈썹
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(142, 132); c.lineTo(178, 140); c.stroke();
    c.beginPath(); c.moveTo(258, 132); c.lineTo(222, 140); c.stroke();
  }
}

// ---------- 흙 ----------
function makeMud() {
  mctx.globalCompositeOperation = 'source-over';
  mctx.clearRect(0, 0, SPACE, SPACE);
  const blobs = Math.min(8 + level * 3, 32);
  const cols = ['#6b4423', '#7d5230', '#5a3a1c', '#8a5d36'];
  for (let i = 0; i < blobs; i++) {
    const cx = 70 + Math.random() * 260, cy = 90 + Math.random() * 250;
    const col = cols[(Math.random() * cols.length) | 0];
    mctx.fillStyle = col;
    const pieces = 3 + ((Math.random() * 4) | 0);
    for (let k = 0; k < pieces; k++) {
      const r = 14 + Math.random() * 30;
      mctx.beginPath();
      mctx.arc(cx + (Math.random() - .5) * 46, cy + (Math.random() - .5) * 38, r, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  mctx.fillStyle = '#6b4423';                       // 튄 흙방울
  for (let i = 0; i < 26; i++) {
    mctx.beginPath(); mctx.arc(60 + Math.random() * 280, 80 + Math.random() * 280, 3 + Math.random() * 6, 0, 7); mctx.fill();
  }
  mctx.globalCompositeOperation = 'destination-in';  // 돼지 몸 안에만 남기기
  mctx.drawImage(mask, 0, 0);
  mctx.globalCompositeOperation = 'source-over';
  mudStart = Math.max(1, measureMud());
  cleanPct = 0;
}

function measureMud() {
  pctx.clearRect(0, 0, 80, 80);
  pctx.drawImage(mud, 0, 0, 80, 80);
  const d = pctx.getImageData(0, 0, 80, 80).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 70) n++;
  return n;
}

function erase(lx, ly) {
  mctx.save();
  mctx.globalCompositeOperation = 'destination-out';
  const r = fever > 0 ? 58 : 34;
  const g = mctx.createRadialGradient(lx, ly, 2, lx, ly, r);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = g;
  mctx.beginPath(); mctx.arc(lx, ly, r, 0, Math.PI * 2); mctx.fill();
  mctx.restore();
}

// ---------- 소리 (선택) ----------
let audio = null, noiseGain = null, muted = false;
function initAudio() {
  if (audio) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    const len = audio.sampleRate;
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.7;
    noiseGain = audio.createGain(); noiseGain.gain.value = 0;
    src.connect(bp); bp.connect(noiseGain); noiseGain.connect(audio.destination);
    src.start();
  } catch { audio = null; }
}
function setSprayVolume(v) {
  if (!audio || !noiseGain) return;
  noiseGain.gain.setTargetAtTime(muted ? 0 : v, audio.currentTime, 0.03);
}
function squeal() {
  if (!audio || muted) return;
  const now = audio.currentTime;
  [[0, 700, 1100], [0.18, 900, 1400]].forEach(([dt, f0, f1]) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0, now + dt);
    o.frequency.exponentialRampToValueAtTime(f1, now + dt + 0.14);
    g.gain.setValueAtTime(0.0001, now + dt);
    g.gain.exponentialRampToValueAtTime(0.18, now + dt + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.2);
    o.connect(g); g.connect(audio.destination);
    o.start(now + dt); o.stop(now + dt + 0.22);
  });
}

function thud() {
  if (!audio || muted) return;
  const now = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(170, now); o.frequency.exponentialRampToValueAtTime(45, now + 0.25);
  g.gain.setValueAtTime(0.5, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  o.connect(g); g.connect(audio.destination); o.start(now); o.stop(now + 0.32);
}

// ---------- 입력 ----------
// 물총을 손으로 잡고 움직인다: 물총은 손가락을 따라가고, 물은 물총 앞쪽(위)으로 나간다
const gun = { x: 0, y: 0, vx: 0, held: false, grabDy: 0 };
const gunBand = () => [H * 0.5, H - 64];
const reach = () => H * 0.4;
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
const up = () => { pointer.down = false; gun.held = false; };
let missTap = 0;
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 흐름 ----------
function startLevel() {
  gun.x = W / 2; gun.y = H - 64;
  state = 'play';
  levelTime = 0; water = 100;
  pig.happy = 0; pig.jump = 0;
  particles.length = 0;
  resetFx();
  evTimer = Math.max(1.5, 4 - level * 0.25) + Math.random() * 1.5; itemTimer = 6 + Math.random() * 5; levelBonus = 0; fever = 0;
  $('next').hidden = false;
  makeMud();
  $('intro').hidden = true; $('clear').hidden = true;
}

function finishLevel() {
  state = 'clear';
  pointer.down = false; setSprayVolume(0);
  resetFx();
  mctx.clearRect(0, 0, SPACE, SPACE);
  squeal();
  for (let i = 0; i < 18; i++) {
    particles.push({ type: 'heart', x: pig.x + (Math.random() - .5) * W * .5, y: pig.y + 40,
      vx: (Math.random() - .5) * 40, vy: -60 - Math.random() * 90, life: 1.6, r: 14 + Math.random() * 12 });
  }
  const par = 24 + level * 5;
  const stars = levelTime <= par ? 3 : levelTime <= par + 15 ? 2 : 1;
  $('clear').querySelector('h2').textContent = '반짝반짝 깨끗해졌어요!';
  setPixelEmoji($('clear').querySelector('.big'), '🛁');
  over = false;
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${levelTime.toFixed(1)}초 만에 깨끗해졌어요!`;
  const gain = 500 + level * 200 + stars * 300 + Math.max(0, Math.round((par - levelTime) * 10)) + levelBonus;
  runScore += gain;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const coins = profile.record('pig', { cleared: true, level, time: levelTime, par, timeLeft: timeLimit() - levelTime, acc: undefined, gain });
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs();
  recordScore();
  if (level + 1 > bestLevel) {
    bestLevel = level + 1;
    try { localStorage.setItem('pig-best', String(bestLevel)); } catch {}
  }
  setTimeout(() => { if (state === 'clear') $('clear').hidden = false; }, 900);
}

function gameOver() {
  state = 'clear';
  pointer.down = false; setSprayVolume(0);
  resetFx(); fever = 0;
  $('clear').querySelector('h2').textContent = 'TIME OVER';
  setPixelEmoji($('clear').querySelector('.big'), '⏰');
  $('stars').textContent = '';
  $('clear-msg').textContent = `Lv.${level}에서 시간이 다 됐어요. 돼지가 이겼어요 😏`;
  $('score-box').innerHTML = `이번 판 총 ${runScore.toLocaleString()}점`;
  profile.record('pig', { cleared: false, level });
  showVs();
  $('next').hidden = true;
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
showWho();
pixelizeBigs();

$('start').onclick = () => { initAudio(); level = 1; runScore = 0; startLevel(); };
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { if (over) { level = 1; runScore = 0; over = false; } startLevel(); };
$('mute').onclick = e => {
  muted = !muted;
  e.currentTarget.textContent = muted ? '🔇' : '🔊';
  if (muted) setSprayVolume(0);
};

// ---------- 갱신 ----------
function streamDist(px, py) {      // 물총에서 물줄기 끝(조금 더 멀리)까지 선분과의 거리
  const n = nozzle(), ex = pointer.x + (pointer.x - n.x) * 0.4, ey = pointer.y + (pointer.y - n.y) * 0.4;
  const vx = ex - n.x, vy = ey - n.y, k = Math.max(0, Math.min(1, ((px - n.x) * vx + (py - n.y) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - n.x - vx * k, py - n.y - vy * k);
}
function nozzle() { return { x: gun.x, y: gun.y }; }

function spawnSpray(dt) {
  const n = nozzle();
  const dx = pointer.x - n.x, dy = pointer.y - n.y;
  const dist = Math.max(40, Math.hypot(dx, dy));
  const speed = 1100;
  for (let i = 0; i < 7; i++) {
    const a = Math.atan2(dy, dx) + (Math.random() - .5) * 0.06;
    const sp = speed * (0.9 + Math.random() * 0.2);
    particles.push({ type: 'drop', x: n.x, y: n.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: dist / sp, r: 2.5 + Math.random() * 2.5 });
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

function resetFx() {
  ev = null; splats.length = 0; item = null; shake = 0;
  pig.rot = 0; pig.alpha = 1; pig.sx = pig.sy = 1; pig.speed = 1; pig.wide = 1;
}

function addMudOnPig(n) {
  const cols = ['#6b4423', '#7d5230', '#5a3a1c', '#8a5d36'];
  for (let i = 0; i < n; i++) {
    const cx = 70 + Math.random() * 260, cy = 110 + Math.random() * 230;
    mctx.fillStyle = cols[(Math.random() * cols.length) | 0];
    for (let k = 0; k < 4; k++) {
      mctx.beginPath();
      mctx.arc(cx + (Math.random() - .5) * 46, cy + (Math.random() - .5) * 38, 14 + Math.random() * 28, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  mctx.globalCompositeOperation = 'destination-in';
  mctx.drawImage(mask, 0, 0);
  mctx.globalCompositeOperation = 'source-over';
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

const EV_DUR = { roll: 1.0, vanish: 2.2, mud: 1.1, dash: 1.0 };
const evDur = type => EV_DUR[type] * (type === 'vanish' || type === 'dash' ? 1 + Math.min(level, 10) * 0.08 : 1);
function startEvent(type) {
  ev = { type, t: 0, dur: evDur(type), dir: Math.random() < 0.5 ? 1 : -1, threw: false, puff: false };
  lastEv = type;
}
function endEvent() {
  const type = ev && ev.type;
  ev = null; pig.rot = 0; pig.alpha = 1; pig.sx = pig.sy = 1; pig.speed = 1; pig.wide = 1;
  evTimer = Math.max(1.2, 4.5 + Math.random() * 3 - level * 0.45);
  if (type === 'vanish') { sparkle(pig.x, pig.y, 14); popText('짜잔!', pig.x, pig.y - pigScale() * 120, '#fff6a0'); }
}

function splatScreen(n, cx, cy) {
  for (let i = 0; i < n; i++) {
    const r = Math.min(120, W * (0.12 + Math.random() * 0.14));
    const bits = [];
    for (let k = 0; k < 6; k++) bits.push({ a: Math.random() * Math.PI * 2, d: r * (0.7 + Math.random() * 0.5), r: r * (0.25 + Math.random() * 0.3) });
    // 화면을 격자로 나눠 골고루 덮는다
    const gx = (i % 4 + Math.random()) / 4, gy = (Math.floor(i / 4) % 6 + Math.random()) / 6;
    splats.push({ x: W * gx, y: H * (0.04 + gy * 0.92), r, hp: 1, born: t + Math.hypot(W * gx - cx, H * gy - cy) / 2200, bits });
  }
  if (splats.length > 40) splats.splice(0, splats.length - 40);
}

function throwMud() {
  const s = pigScale();
  thud(); shake = 22; mudFlash = 0.35;
  for (let i = 0; i < 40; i++) {
    particles.push({ type: 'chunk', x: pig.x, y: pig.y - s * 30, vx: (Math.random() - .5) * 1600, vy: (Math.random() - .65) * 1300,
      life: 0.5 + Math.random() * 0.4, r: 8 + Math.random() * 12, grow: 160 });
  }
  splatScreen(Math.min(14 + level * 2, 28), pig.x, pig.y);
  addMudOnPig(3 + Math.floor(level / 2));
  popText('퉤퉤퉤!', pig.x, pig.y - s * 150, '#c98a4a', 40);
}

function updateEvents(dt) {
  if (!ev) {
    evTimer -= dt;
    if (evTimer <= 0) {
      const pool = ['roll', 'vanish', 'mud', 'dash'].filter(k => k !== lastEv);
      startEvent(pool[(Math.random() * pool.length) | 0]);
    }
    return;
  }
  ev.t += dt;
  const p = Math.min(1, ev.t / ev.dur), s = pigScale();
  if (ev.type === 'roll') {                     // 앞구르기 / 뒷구르기
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    pig.rot = ev.dir * Math.PI * 2 * e;
    pig.jump = Math.sin(Math.PI * p) * 34 * s * 2;
  } else if (ev.type === 'vanish') {            // 갑자기 투명
    if (!ev.puff) { ev.puff = true; sparkle(pig.x, pig.y, 12, '💨'); }
    const back = ev.dur - 0.4;
    pig.alpha = ev.t < 0.15 ? 1 - (ev.t / 0.15) * 0.94 : ev.t > back ? 0.06 + 0.94 * ((ev.t - back) / 0.4) : 0.06;
    pig.speed = 1.8; pig.wide = 1.5;
  } else if (ev.type === 'mud') {               // 흙 뿌리기: 몸을 움츠렸다가 퍽!
    if (ev.t < 0.35) {
      const k = ev.t / 0.35;
      pig.sy = 1 - 0.1 * k; pig.sx = 1 + 0.08 * k;
      pig.tilt += Math.sin(t * 70) * 0.05;
    } else {
      if (!ev.threw) { ev.threw = true; throwMud(); }
      const k = Math.max(0, 1 - (ev.t - 0.35) / 0.3);
      pig.sy = 1 + 0.1 * k; pig.sx = 1 - 0.08 * k;
    }
  } else if (ev.type === 'dash') {              // 휙 돌진
    pig.speed = 5; pig.wide = 1.9;
  }
  if (ev.t >= ev.dur) endEvent();
}

const ITEM_EMOJI = { sponge: '🧽', bomb: '💣', star: '⭐' };
function spawnItem(kind) {
  const dir = Math.random() < 0.5 ? 1 : -1;
  const r = Math.random();
  kind = kind || (level >= 2 && r < 0.35 ? 'bomb' : r < 0.55 ? 'star' : 'sponge');
  item = { kind, x: dir > 0 ? -40 : W + 40, vx: dir * W * (0.24 + Math.min(level, 10) * 0.02), baseY: Math.max(110, H * 0.2) + Math.random() * H * 0.12, y: 0 };
}
function hitItem() {
  const { kind, x, y } = item;
  if (kind === 'sponge') {
    water = 100; levelBonus += 150;
    popText('+150 물 가득!', x, y, C.cyan, 24); sparkle(x, y, 10, '🫧');
  } else if (kind === 'star') {
    fever = 5; water = 100; levelBonus += 200;
    popText('FEVER!', x, y, C.yel, 34); sparkle(x, y, 16, '⭐');
  } else {                                            // 폭탄을 맞히면 흙이 터진다
    thud(); shake = 18; mudFlash = 0.3;
    splatScreen(10, x, y); addMudOnPig(2);
    popText('펑! 흙폭탄', x, y, '#ff8a5c', 28);
  }
  item = null; itemTimer = 7 + Math.random() * 6;
}

function update(dt) {
  t += dt;
  const s = pigScale();
  // 돼지 움직임
  frameDt = dt;
  const lvlSpeed = state === 'intro' ? 0.6 : 0.8 + Math.min(level, 12) * 0.22;
  const swing = state === 'play' ? W * (0.11 + Math.min(level, 10) * 0.012) : W * 0.05;
  pig.phase += dt * lvlSpeed * pig.speed;
  const sw = swing * pig.wide;
  const targetX = W / 2 + Math.sin(pig.phase) * sw + Math.sin(pig.phase * 2.3) * sw * 0.35;
  pig.x += (targetX - pig.x) * Math.min(1, dt * 6);
  pig.y = H * 0.4;
  const moving = Math.abs(targetX - pig.x) > 1.5;
  pig.bob = Math.sin(t * 9) * (moving ? 4 : 1.2) * s * 2;
  if (state === 'clear') { pig.jump = Math.abs(Math.sin(t * 6)) * 24 * s * 2; pig.happy = 1; }
  else pig.jump = 0;

  const spraying = state === 'play' && pointer.down && water > 0;
  pig.tilt = spraying ? Math.sin(t * 28) * 0.025 : Math.sin(t * 2) * 0.01;

  shake = Math.max(0, shake - dt * 30); mudFlash = Math.max(0, mudFlash - dt); missTap = Math.max(0, missTap - dt);
  if (!gun.x) { gun.x = W / 2; gun.y = H - 64; }
  if (!pointer.down) gun.y += (H - 64 - gun.y) * Math.min(1, dt * 4);
  if (state === 'play') {
    levelTime += dt;
    if (fever > 0) { fever -= dt; water = 100; }
    if (levelTime >= timeLimit()) { gameOver(); return; }
    updateEvents(dt);
    for (let i = splats.length - 1; i >= 0; i--) {          // 화면에 튄 흙은 물을 쏘면 지워진다
      const sp = splats[i];
      sp.hp -= dt * 0.08;                                    // 가만 둬도 아주 천천히 흘러내린다
      if (sp.hp <= 0) { splats.splice(i, 1); continue; }
      if (spraying && streamDist(sp.x, sp.y) < sp.r * 1.1 + 16) {   // 물줄기가 지나가는 곳은 다 닦인다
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
      water = Math.max(0, water - (16 + Math.min(level, 10) * 1.6) * dt);
      spawnSpray(dt);
      setSprayVolume(0.22);
      const dx = pointer.x - pig.x, dy = pointer.y - (pig.y + pig.bob - pig.jump), a = -(pig.tilt + pig.rot);
      const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / (s * pig.sx) + SPACE / 2;
      const ly = (dx * Math.sin(a) + dy * Math.cos(a)) / (s * pig.sy) + SPACE / 2;
      if (lx > -40 && lx < SPACE + 40 && ly > -40 && ly < SPACE + 40) erase(lx, ly);
    } else {
      water = Math.min(100, water + (pointer.down ? 8 : 20 - Math.min(level, 10) * 0.8) * dt);
      setSprayVolume(0);
    }
    probeTimer -= dt;
    if (probeTimer <= 0) {
      probeTimer = 0.2;
      const cur = measureMud();
      cleanPct = Math.max(cleanPct * 0, Math.min(1, 1 - cur / mudStart));
      pig.happy = cleanPct;
      if (cleanPct >= 0.95) finishLevel();
    }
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
  const gy = Math.round(H * 0.56), u = 8;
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
  ctx.fillStyle = `rgba(120,80,40,${0.45 * pig.alpha})`;           // 진흙 웅덩이
  ctx.beginPath(); ctx.ellipse(pig.x, pig.y + pigScale() * 190, pigScale() * 170, pigScale() * 28, 0, 0, Math.PI * 2); ctx.fill();
}

function drawPig() {
  const s = pigScale();
  const color = PINKS[(level - 1) % PINKS.length];
  ctx.save();
  ctx.globalAlpha = pig.alpha;
  ctx.translate(pig.x, pig.y + pig.bob - pig.jump);
  ctx.rotate(pig.tilt + pig.rot);
  ctx.scale(s * pig.sx, s * pig.sy);
  // 1/4 크기로 그려서 확대하면 도트 그림이 된다
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, LOW, LOW);
  lctx.setTransform(LOW / SPACE, 0, 0, LOW / SPACE, 0, 0);
  drawPigBase(lctx, color);
  drawSnout(lctx);
  lctx.drawImage(mud, 0, 0);
  drawFace(lctx, pig.happy, state === 'play' && pointer.down && water > 0);
  // 또렷한 도트 + 검은 외곽선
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
  if (item.kind !== 'sponge') {                    // 좋은 건 노란 빛, 폭탄은 빨간 빛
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
  const pct = state === 'clear' ? 1 : cleanPct;
  const left = Math.max(0, Math.ceil(timeLimit() - levelTime));
  drawTopHUD(ctx, W, { level, sub: `남은 ${left}초 · ${runScore.toLocaleString()}점`, pct, label: fever > 0 ? `FEVER ${Math.ceil(fever)}` : `깨끗함 ${Math.round(pct * 100)}%`, color: fever > 0 ? C.yel : C.mag });
  // 물통 게이지
  const gx = 14, gh = 130, gy = H - 200;
  ctx.fillStyle = C.cyan; ctx.font = `8px ${PX}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('H2O', gx, gy - 10);
  pxBar(ctx, gx, gy, 28, gh, water / 100, water > 15 ? C.cyan : C.red, true);
  if (state === 'play' && left <= 7 && Math.floor(t * 4) % 2) drawTip(ctx, W, H - 136, `서둘러요! ${left}초`);
  else if (state === 'play' && water <= 0 && pointer.down) drawTip(ctx, W, H - 136, '물이 떨어졌어요! 잠깐 기다려요');
  else if (state === 'play' && (missTap > 0 || (levelTime < 6 && !pointer.down))) drawTip(ctx, W, H * 0.6, missTap > 0 ? '물총을 잡아야 물이 나가요!' : '물총을 꾹 누른 채 움직여요!');
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  drawBackground();
  drawPig();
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
  if (!document.hidden) { update(dt); render(); }
  requestAnimationFrame(loop);
}
// 시작 화면에서도 돼지가 보이도록 흙을 미리 만든다
makeMud();
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = { get runScore() { return runScore; }, get state() { return state; }, get cleanPct() { return cleanPct; }, get level() { return level; },
  get ev() { return ev; }, get splats() { return splats.length; }, get splatList() { return splats.map(s => ({ x: s.x, y: s.y })); }, get item() { return item; }, pig, startLevel, startEvent,
  forceItem: spawnItem, get fever() { return fever; }, get timeLimit() { return timeLimit(); }, setTime: v => { levelTime = v; }, setPointer: (x, y) => { pointer.x = x; pointer.y = y; pointer.down = true; }, gun };

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('../../sw.js').catch(() => {});
}
