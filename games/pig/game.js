// 꿀꿀 목욕탕: 흙 묻은 돼지를 물총으로 씻겨주는 게임
import * as backend from '../../js/backend.js';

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
const pigScale = () => Math.min(W * 0.8, H * 0.48) / SPACE;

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
  const blobs = Math.min(7 + level * 2, 20);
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
  const r = 34;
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
function setPointer(e) {
  const r = canvas.getBoundingClientRect();
  pointer.touch = e.pointerType === 'touch';
  pointer.x = e.clientX - r.left;
  pointer.y = e.clientY - r.top - (pointer.touch ? 46 : 0);   // 손가락에 가리지 않게 살짝 위
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  initAudio(); if (audio && audio.state === 'suspended') audio.resume();
  canvas.setPointerCapture(e.pointerId);
  pointer.down = true; setPointer(e);
});
canvas.addEventListener('pointermove', e => { if (pointer.down || e.pointerType === 'mouse') setPointer(e); });
const up = () => { pointer.down = false; };
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 흐름 ----------
function startLevel() {
  state = 'play';
  levelTime = 0; water = 100;
  pig.happy = 0; pig.jump = 0;
  particles.length = 0;
  resetFx();
  evTimer = 4 + Math.random() * 2; itemTimer = 9 + Math.random() * 6; levelBonus = 0;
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
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${levelTime.toFixed(1)}초 만에 깨끗해졌어요!`;
  const gain = 500 + level * 200 + stars * 300 + Math.max(0, Math.round((par - levelTime) * 10)) + levelBonus;
  runScore += gain;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  recordScore();
  if (level + 1 > bestLevel) {
    bestLevel = level + 1;
    try { localStorage.setItem('pig-best', String(bestLevel)); } catch {}
  }
  setTimeout(() => { if (state === 'clear') $('clear').hidden = false; }, 900);
}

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

function showWho() {
  const w = $('who');
  const u = backend.configured ? backend.user() : null;
  if (!backend.configured) w.textContent = '';
  else w.innerHTML = u ? `👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요` : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/pig/index.html">로그인하면 랭킹에 기록돼요</a>';
  if (u) w.querySelector('b').textContent = u.nickname;
}
showWho();

$('start').onclick = () => { initAudio(); level = 1; runScore = 0; startLevel(); };
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { startLevel(); };
$('mute').onclick = e => {
  muted = !muted;
  e.currentTarget.textContent = muted ? '🔇' : '🔊';
  if (muted) setSprayVolume(0);
};

// ---------- 갱신 ----------
function nozzle() { return { x: W / 2, y: H - 64 }; }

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
function startEvent(type) {
  ev = { type, t: 0, dur: EV_DUR[type], dir: Math.random() < 0.5 ? 1 : -1, threw: false, puff: false };
  lastEv = type;
}
function endEvent() {
  const type = ev && ev.type;
  ev = null; pig.rot = 0; pig.alpha = 1; pig.sx = pig.sy = 1; pig.speed = 1; pig.wide = 1;
  evTimer = Math.max(2.5, 5 + Math.random() * 4 - level * 0.3);
  if (type === 'vanish') { sparkle(pig.x, pig.y, 14); popText('짜잔!', pig.x, pig.y - pigScale() * 120, '#fff6a0'); }
}

function throwMud() {
  const s = pigScale();
  thud(); shake = 14;
  for (let i = 0; i < 16; i++) {
    particles.push({ type: 'chunk', x: pig.x, y: pig.y - s * 30, vx: (Math.random() - .5) * 1000, vy: (Math.random() - .7) * 800,
      life: 0.6 + Math.random() * 0.3, r: 6 + Math.random() * 8, grow: 90 });
  }
  const n = 4 + ((Math.random() * 3) | 0) + (level > 4 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const r = Math.min(70, W * (0.08 + Math.random() * 0.07));
    const bits = [];
    for (let k = 0; k < 5; k++) bits.push({ a: Math.random() * Math.PI * 2, d: r * (0.7 + Math.random() * 0.5), r: r * (0.25 + Math.random() * 0.25) });
    splats.push({ x: W * (0.12 + Math.random() * 0.76), y: H * (0.18 + Math.random() * 0.5), r, hp: 1, born: t, bits });
  }
  if (splats.length > 14) splats.splice(0, splats.length - 14);
  addMudOnPig(3);
  popText('퉤!', pig.x, pig.y - s * 150, '#8a5d36', 38);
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

function spawnItem() {
  const dir = Math.random() < 0.5 ? 1 : -1;
  item = { x: dir > 0 ? -40 : W + 40, vx: dir * W * 0.28, baseY: Math.max(110, H * 0.2) + Math.random() * H * 0.1, y: 0 };
}

function update(dt) {
  t += dt;
  const s = pigScale();
  // 돼지 움직임
  const lvlSpeed = state === 'intro' ? 0.6 : 0.8 + Math.min(level, 10) * 0.18;
  const swing = state === 'play' ? W * 0.11 : W * 0.05;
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

  shake = Math.max(0, shake - dt * 30);
  if (state === 'play') {
    levelTime += dt;
    updateEvents(dt);
    for (let i = splats.length - 1; i >= 0; i--) {          // 화면에 튄 흙은 물을 쏘면 지워진다
      const sp = splats[i];
      if (spraying && Math.hypot(pointer.x - sp.x, pointer.y - sp.y) < sp.r * 1.1 + 16) {
        sp.hp -= dt * 3.5;
        if (sp.hp <= 0) { splats.splice(i, 1); continue; }
      }
    }
    if (!item) { itemTimer -= dt; if (itemTimer <= 0) spawnItem(); }
    else {
      item.x += item.vx * dt; item.y = item.baseY + Math.sin(t * 3) * 14;
      if (item.x < -60 || item.x > W + 60) { item = null; itemTimer = 10 + Math.random() * 8; }
      else if (spraying && Math.hypot(pointer.x - item.x, pointer.y - item.y) < 48) {
        water = 100; levelBonus += 150;
        popText('+150 💧 가득!', item.x, item.y, '#fff', 26); sparkle(item.x, item.y, 10, '🫧');
        item = null; itemTimer = 14 + Math.random() * 8;
      }
    }
    if (spraying) {
      water = Math.max(0, water - 16 * dt);
      spawnSpray(dt);
      setSprayVolume(0.22);
      const dx = pointer.x - pig.x, dy = pointer.y - (pig.y + pig.bob - pig.jump), a = -(pig.tilt + pig.rot);
      const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / (s * pig.sx) + SPACE / 2;
      const ly = (dx * Math.sin(a) + dy * Math.cos(a)) / (s * pig.sy) + SPACE / 2;
      if (lx > -40 && lx < SPACE + 40 && ly > -40 && ly < SPACE + 40) erase(lx, ly);
    } else {
      water = Math.min(100, water + (pointer.down ? 8 : 20) * dt);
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
function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#bfe9ff'); g.addColorStop(0.55, '#e6f6ff'); g.addColorStop(0.56, '#9fdc8a'); g.addColorStop(1, '#78c068');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (const [cx, cy, r] of [[.18, .12, 26], [.7, .08, 20], [.86, .2, 30]]) {
    for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(W * cx + k * r * 0.9, H * cy + Math.abs(k) * 4, r * (k ? .75 : 1), 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.fillStyle = `rgba(120,80,40,${0.35 * pig.alpha})`;           // 진흙 웅덩이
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
  ctx.translate(-SPACE / 2, -SPACE / 2);
  drawPigBase(ctx, color);
  drawSnout(ctx);
  ctx.drawImage(mud, 0, 0);
  drawFace(ctx, pig.happy, state === 'play' && pointer.down && water > 0);
  ctx.restore();
}

function drawGun() {
  const n = nozzle();
  const aim = state === 'play' && (pointer.down || pointer.touch === false)
    ? Math.atan2(pointer.y - n.y, pointer.x - n.x) : -Math.PI / 2;
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.rotate(aim);
  ctx.fillStyle = '#ff8a3d';                       // 몸통
  roundRect(-30, -16, 70, 32, 10); ctx.fill();
  ctx.fillStyle = '#3aa0ff';                       // 물통
  roundRect(-12, -30, 34, 22, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  roundRect(-6, -26, 10, 12, 4); ctx.fill();
  ctx.fillStyle = '#e8e8ee';                       // 총구
  roundRect(38, -8, 30, 16, 6); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ff8a3d';                       // 손잡이는 회전하지 않게
  roundRect(n.x - 12, n.y + 8, 22, 34, 8); ctx.fill();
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
      ctx.fillStyle = 'rgba(70,160,255,.75)';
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
      ctx.font = `${p.r * 2}px serif`; ctx.textAlign = 'center'; ctx.fillText(p.e, p.x, p.y);
      ctx.globalAlpha = 1;
    } else if (p.type === 'text') {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.font = `${p.size}px DotGothic16,system-ui,sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(60,40,30,.6)'; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    } else if (p.type === 'heart') {
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.font = `${p.r * 2}px serif`; ctx.textAlign = 'center'; ctx.fillText('💖', p.x, p.y);
      ctx.globalAlpha = 1;
    }
  }
}

function drawItem() {
  if (!item) return;
  ctx.font = '46px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🧽', item.x, item.y);
}

function drawSplats() {
  for (const sp of splats) {
    const k = Math.min(1, (t - sp.born) / 0.12) * Math.max(0.15, sp.hp);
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
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  roundRect(12, 12, W - 24, 56, 0); ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#4a3a30'; ctx.font = '17px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`Lv.${level}`, 28, 32);
  ctx.font = '13px DotGothic16,system-ui,sans-serif'; ctx.fillStyle = '#8a7a70';
  ctx.fillText(`${levelTime.toFixed(0)}초 · ${runScore.toLocaleString()}점`, 28, 52);
  const bx = 150, bw = W - 150 - 28, by = 30, bh = 18;
  ctx.fillStyle = '#eee3d8'; roundRect(bx, by, bw, bh, 9); ctx.fill();
  const pct = state === 'clear' ? 1 : cleanPct;
  if (pct > 0.01) { ctx.fillStyle = '#ff8fb0'; roundRect(bx, by, Math.max(18, bw * pct), bh, 9); ctx.fill(); }
  ctx.fillStyle = '#4a3a30'; ctx.font = '12px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`깨끗함 ${Math.round(pct * 100)}%`, bx + bw / 2, by + bh / 2 + 1);

  // 물통 게이지
  const gx = 16, gh = 120, gy = H - 190;
  ctx.fillStyle = 'rgba(255,255,255,.85)'; roundRect(gx, gy, 22, gh, 11); ctx.fill();
  ctx.fillStyle = water > 15 ? '#3aa0ff' : '#ff6b6b';
  const wh = (gh - 6) * (water / 100);
  roundRect(gx + 3, gy + gh - 3 - wh, 16, Math.max(0, wh), 8); ctx.fill();
  ctx.font = '18px serif'; ctx.fillStyle = '#000'; ctx.fillText('💧', gx + 11, gy - 12);
  if (state === 'play' && water <= 0 && pointer.down) {
    ctx.fillStyle = 'rgba(74,58,48,.85)'; ctx.font = '15px DotGothic16,system-ui,sans-serif';
    ctx.fillText('물이 떨어졌어요! 잠깐 기다려요', W / 2, H - 130);
  }
  if (state === 'play' && levelTime < 5 && !pointer.down) {
    ctx.fillStyle = 'rgba(74,58,48,.85)'; ctx.font = '15px DotGothic16,system-ui,sans-serif';
    ctx.fillText('화면을 문질러서 물을 쏘세요!', W / 2, H - 130);
  }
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
  forceItem: spawnItem, setPointer: (x, y) => { pointer.x = x; pointer.y = y; pointer.down = true; } };

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('../../sw.js').catch(() => {});
}
