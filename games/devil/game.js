// 킹받쥬 점프: 레벨 데블 스타일 트롤 플랫포머. 문까지 가기만 하면 되는데… 그게 안 돼쥬.
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, PX, KR, drawSpace, drawTopHUD, drawTip, pixelizeBigs, setPixelEmoji, drawEmoji } from '../../js/space.js';
import { LEVELS } from './levels.js';

import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';
const GAME_ID = 'devil';
// 이번 판 변수: 스테이지 3부터 가끔. 지도와 함정은 그대로라 깰 수 있는 건 똑같다.
const MODS = [
  { id: 'fog', icon: '🌫', name: '짙은 안개', desc: '내 주변만 보여요. 함정이 더 무섭쥬? · 1.25배', color: '#9a93c9', mult: 1.25 },
  { id: 'feather', icon: '🪶', name: '깃털 중력', desc: '몸이 가벼워서 둥실둥실 · 1.15배', color: '#5ef2ff', mult: 1.15 },
  { id: 'speed', icon: '⏩', name: '스피드런', desc: '빨리 깰수록 시간 보너스 두 배', color: '#ffe14d', mult: 1 },
];
let mod = null, nextMod = null, graves = [];
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const ROWS = 10;
const PW = 0.7, PH = 0.9;                       // 플레이어 크기 (칸)
const RUN = 6, GRAV = 52, JUMP = 17, MAXFALL = 22, COYOTE = 0.09, BUFFER = 0.12;
const TAUNTS = ['ㅋㅋㅋ', '킹받쥬?', '못하쥬?', '안되쥬~', '그럴 줄 알았쥬', '한 번 더?', '아깝쥬?', '눈물 나쥬?'];

// ---------- 소리 ----------
let audio = null, muted = false;   // muted: 시뮬레이션 중 소리 끄기
function initAudio() { if (!audio) audio = sound.context(); }
function beep(f, d = 0.08, type = 'square', v = 0.05, slide = 0) {
  if (!audio || muted) return;
  const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, now); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), now + d);
  g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(g).connect(sound.out()); o.start(); o.stop(now + d);
}

// ---------- 상태 ----------
let W = 0, H = 0, DPR = 1, T = 32, camX = 0, viewTop = 90;
let state = 'intro', level = 0, runScore = 0, t = 0, levelTime = 0, deaths = 0, totalDeaths = 0, frameDt = 0.016, over = false;
let L = null, grid = [], fake = new Set(), spikes = [], hazards = [], traps = [], door = null, fakeDoor = null, debris = [], particles = [], popups = [];
let reverseOn = false, reverseShown = 0, deadT = 0, deathMsg = '', winT = 0, shake = 0;
const P = { x: 0, y: 0, vx: 0, vy: 0, ground: false, coyote: 0, buffer: 0, cut: false, face: 1, squash: 0 };
const input = { left: false, right: false, jump: false };
let saved = { level: 0, deaths: 0 };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem('devil-save')) }; } catch {}

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const controls = 150;
  T = Math.max(22, Math.min(40, Math.floor((H - 90 - controls) / ROWS)));
  viewTop = 84 + Math.max(0, Math.floor((H - 84 - controls - T * ROWS) / 2));
}
window.addEventListener('resize', resize);

// ---------- 스테이지 만들기 ----------
const active = tr => !tr.when || (tr.when === 'first' ? deaths === 0 : deaths > 0);
function buildLevel() {
  L = LEVELS[level];
  const w = L.map[0].length;
  grid = []; fake = new Set(); spikes = []; hazards = []; debris = []; popups = [];
  for (let y = 0; y < ROWS; y++) {
    grid.push([]);
    for (let x = 0; x < w; x++) {
      const ch = L.map[y][x];
      grid[y].push(ch === '#' || ch === 'f');
      if (ch === 'f') fake.add(x + ',' + y);
      if (ch === '^') spikes.push({ x, y, k: 1 });
      if (ch === 'P') { P.x = x + (1 - PW) / 2; P.y = y + 1 - PH; }
      if (ch === 'D') door = { x, y, tx: x, ty: y, k: 1, moving: 0, step: 0 };
    }
  }
  traps = L.traps.filter(active).map(tr => ({ ...tr, done: false, s: 0, tt: 0 }));
  fakeDoor = null;
  for (const tr of traps) if (tr.t === 'fake') fakeDoor = { x: tr.pos[0], y: tr.pos[1], tr };
  Object.assign(P, { vx: 0, vy: 0, ground: false, coyote: 0, buffer: 0, cut: false, face: 1, squash: 0 });
  reverseOn = false;
  camX = Math.max(0, P.x - 2);
}
const levelW = () => grid[0].length;
function solid(x, y) {
  if (x < 0 || x >= levelW()) return true;                      // 양옆 벽
  if (y < 0 || y >= ROWS) return false;
  return grid[y][x] && !fake.has(x + ',' + y);
}

// ---------- 흐름 ----------
function startRun(from = 0) {
  initAudio();
  level = from; runScore = 0; totalDeaths = 0; over = false;
  startLevel();
}
function startLevel() {
  deaths = 0; levelTime = 0; state = 'play'; winT = 0; graves = [];
  mod = nextMod ? MODS.find(m => m.id === nextMod) : (Math.random() < 0.5 ? shell.pickMod(MODS, level + 1, { from: 3 }) : null); nextMod = null;
  buildLevel();
  $('intro').hidden = true; $('clear').hidden = true;
  $('pad').hidden = false;
  popText(`STAGE ${level + 1}`, P.x + 2, 3.2, C.yel, 18, 1.6);
  popText(L.name, P.x + 2, 4.2, '#ffffff', 16, 1.6);
  if (mod) shell.showMod(mod, level + 1);
  sound.play('whoosh');
}
function die(msg) {
  if (state !== 'play') return;
  state = 'dead'; deadT = 0.9; deaths++; totalDeaths++;
  graves.push({ x: P.x + PW / 2, y: P.y + PH / 2 }); if (graves.length > 12) graves.shift();
  if (!muted) { sound.play('taunt'); if (navigator.vibrate) try { navigator.vibrate(60); } catch {} }
  deathMsg = msg || TAUNTS[Math.floor(Math.random() * TAUNTS.length)];
  shake = 10;
  beep(330, 0.25, 'sawtooth', 0.06, -250);
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 9;
    particles.push({ x: P.x + PW / 2, y: P.y + PH / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 4, life: 0.8 + Math.random() * 0.4, c: i % 3 ? '#ff8fb0' : '#ffffff' });
  }
  saved.deaths = (saved.deaths || 0) + 1; persist();
}
function win() {
  state = 'won'; winT = 0;
  beep(523, 0.1); setTimeout(() => beep(784, 0.12), 90); setTimeout(() => beep(1047, 0.18), 180);
  if (!muted) sound.play('win');
  setTimeout(finishLevel, 900);
}
function finishLevel() {
  state = 'clear';
  $('pad').hidden = true;
  const gain = Math.round((Math.max(200, 1000 + level * 150 - deaths * 40) + Math.max(0, Math.round((40 - levelTime) * (mod?.id === 'speed' ? 10 : 5)))) * (mod?.mult || 1));
  runScore += gain;
  const last = level === LEVELS.length - 1;
  $('clear').querySelector('h2').textContent = last ? '전 스테이지 클리어!!' : `STAGE ${level + 1} 클리어`;
  setPixelEmoji($('clear').querySelector('.big'), last ? '👑' : deaths ? '😤' : '😎');
  $('clear-msg').textContent = deaths === 0 ? `한 번도 안 죽고 깼어요?! 진짜 안 킹받쥬?` : `${deaths}번 죽고 ${levelTime.toFixed(1)}초 만에 탈출. ${deaths >= 10 ? '진짜 킹받았쥬?' : '이 정도면 잘했쥬~'}`;
  $('stars').textContent = deaths === 0 ? '⭐⭐⭐' : deaths <= 3 ? '⭐⭐☆' : '⭐☆☆';
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점 · 총 ${totalDeaths}번 죽음</small>`;
  const coins = profile.record(GAME_ID, { cleared: true, level: level + 1, time: levelTime, par: 25, gain });
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  $('next').hidden = last;
  $('next').textContent = `다음 스테이지 (${level + 2}/${LEVELS.length}) ▶`;
  over = last;
  if (level + 1 > (saved.level || 0)) saved.level = Math.min(level + 1, LEVELS.length - 1);
  persist();
  showVs(); shell.best(runScore, $('score-box')); recordScore();
  if (mod && mod.mult > 1) $('clear-msg').textContent += ` · ${mod.icon} ${mod.name} ×${mod.mult}`;
  $('clear').hidden = false;
}
function persist() { try { localStorage.setItem('devil-save', JSON.stringify(saved)); } catch {} }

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
  challenge.resultBox($('vsbox'), GAME_ID, '킹받쥬 점프', VS, runScore, level + 1, u ? u.nickname : '');
}
function showWho() {
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (!backend.configured) w.textContent = '';
  else w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`;
  if (u) w.querySelector('b').textContent = u.nickname;
  const c = $('continue');
  c.hidden = !(saved.level > 0);
  c.textContent = `이어하기 (STAGE ${saved.level + 1})`;
  $('total-deaths').textContent = saved.deaths ? `지금까지 ${saved.deaths.toLocaleString()}번 죽었어요 💀` : '';
}
challenge.showBanner(document.querySelector('#intro .card'), VS);

$('start').onclick = () => startRun(0);
$('continue').onclick = () => startRun(saved.level || 0);
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { if (over) startRun(0); else startLevel(); };
shell.init({ buddy: 'tr',
  game: GAME_ID, track: 'troll', countdown: true,
  isPlaying: () => state === 'play' || state === 'dead',
  onRestart: () => startLevel(),
  restartLabel: '이 스테이지 처음부터',
  info: () => `STAGE ${level + 1} · 💀 ${deaths}번${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
shell.onPause(on => { if (on) { input.left = input.right = input.jump = false; for (const b of document.querySelectorAll('[data-key].on')) b.classList.remove('on'); } });

// ---------- 입력 (화면 버튼 + 키보드) ----------
for (const b of document.querySelectorAll('[data-key]')) {
  const k = b.dataset.key;
  const on = e => { e.preventDefault(); initAudio(); b.setPointerCapture?.(e.pointerId); if (k === 'jump' && !input.jump) P.buffer = BUFFER; input[k] = true; b.classList.add('on'); };
  const off = e => { e.preventDefault(); input[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump' };
addEventListener('keydown', e => { const k = KEYS[e.code]; if (!k) return; e.preventDefault(); if (k === 'jump' && !input.jump) P.buffer = BUFFER; input[k] = true; });
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) input[k] = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 함정 ----------
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const pbox = (shrink = 0) => ({ x: P.x + shrink, y: P.y + shrink, w: PW - shrink * 2, h: PH - shrink * 2 });
function popText(text, x, y, color = '#fff', size = 16, life = 1.1) { popups.push({ text, x, y, color, size, life, max: life }); }
function trapMsg(tr) { if (tr.msg) tr.shown = tr.msg; }

function updateTraps(dt) {
  const cx = P.x + PW / 2;
  reverseOn = false;
  for (const tr of traps) {
    switch (tr.t) {
      case 'drop':
        if (!tr.done && cx >= tr.at + PW / 2) {
          tr.done = true;
          for (const [x, y] of tr.cells) if (grid[y][x]) { grid[y][x] = false; debris.push({ x, y, vy: 0, d: Math.random() * 0.06 }); }
          beep(140, 0.2, 'square', 0.05, -60);
        }
        break;
      case 'spike':
        if (!tr.done && cx >= tr.at) {
          tr.done = true;
          for (const [x, y] of tr.cells) spikes.push({ x, y, k: 0, msg: tr.msg });
          beep(900, 0.06, 'square', 0.05);
        }
        break;
      case 'appear':
        if (!tr.done && cx >= tr.range[0] && cx <= tr.range[1] && (!tr.jump || P.vy < 0)) {
          tr.done = true;
          for (const [x, y] of tr.cells) { grid[y][x] = true; particles.push({ x: x + 0.5, y: y + 0.5, vx: 0, vy: 0, life: 0.3, c: '#ffffff', big: true }); }
          tr.bonk = tr.msg;
        }
        break;
      case 'arrow':
        if (!tr.done && cx >= tr.at) {
          tr.done = true;
          hazards.push({ kind: 'arrow', x: Math.min(levelW() + 1, camX + W / T + 1), y: tr.y, w: 0.9, h: 0.25, vx: -tr.speed, msg: tr.msg });
          beep(1200, 0.08, 'triangle', 0.04, -600);
        }
        break;
      case 'crush': {
        if (tr.s === 0 && cx >= tr.range[0] && cx <= tr.range[1]) { tr.s = 1; tr.tt = tr.delay ?? 0.25; tr.y = 0; }
        if (tr.s === 1) { tr.tt -= dt; if (tr.tt <= 0) tr.s = 2; }                       // 덜덜 떨기
        else if (tr.s === 2) { tr.y += 26 * dt; const floorY = crushFloor(tr); if (tr.y >= floorY) { tr.y = floorY; tr.s = 3; tr.tt = 0.6; shake = 8; beep(90, 0.2, 'square', 0.07); } }
        else if (tr.s === 3) { tr.tt -= dt; if (tr.tt <= 0) tr.s = 4; }
        else if (tr.s === 4) { tr.y -= 4 * dt; if (tr.y <= -1.5) tr.s = 5; }                // 한 번만
        if (tr.s >= 1 && tr.s <= 4 && overlap(pbox(0.08), { x: tr.x, y: tr.y - 2, w: tr.w, h: 2 })) die(tr.msg || '납작해졌쥬?');
        break;
      }
      case 'door':
        if (door && !door.moving && door.step < tr.moves.length && Math.hypot(cx - (door.x + 0.5), P.y + PH / 2 - (door.y + 0.5)) < tr.near) {
          const [nx, ny] = tr.moves[door.step++];
          door.fx = door.x; door.fy = door.y; door.tx = nx; door.ty = ny; door.moving = 0.35;
          beep(700, 0.12, 'triangle', 0.05, 500);
          if (tr.msg) popText(tr.msg, door.x + 0.5, door.y - 0.6, C.mag, 15);
        }
        break;
      case 'reverse':
        if (cx >= (tr.done ? tr.from - 2 : tr.from) && cx <= tr.to) {      // 한 번 들어가면 입구 근처도 반대로 (경계에서 덜덜 떨지 않게)
          reverseOn = true;
          if (!tr.done) { tr.done = true; reverseShown = 1.6; beep(300, 0.3, 'sine', 0.05, 300); }
        }
        break;
      case 'chase':
        if (!tr.done && cx >= tr.at) { tr.done = true; tr.front = 0; }
        if (tr.done) {
          const before = Math.floor(tr.front);
          tr.front += tr.speed * dt;
          for (let x = before; x < Math.floor(tr.front) && x < levelW(); x++) {
            for (let y = 0; y < ROWS; y++) if (grid[y][x]) { grid[y][x] = false; debris.push({ x, y, vy: 0, d: 0 }); }
            spikes = spikes.filter(s => s.x !== x);
          }
          if (Math.floor(tr.front) !== before) beep(120, 0.05, 'square', 0.03);
          tr.shown = tr.msg;
        }
        break;
    }
  }
  if (fakeDoor && overlap(pbox(0.1), { x: fakeDoor.x + 0.15, y: fakeDoor.y, w: 0.7, h: 1 })) {
    spikes.push({ x: fakeDoor.x, y: fakeDoor.y, k: 1 });
    const m = fakeDoor.tr.msg; fakeDoor = null; die(m);
  }
}
function crushFloor(tr) {                     // 누르개가 멈출 바닥 높이
  for (let y = 0; y < ROWS; y++) for (let x = tr.x; x < tr.x + tr.w; x++) if (grid[y][x]) return y;
  return ROWS + 2;
}

// ---------- 물리 ----------
function step(dt) {
  let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (reverseOn) dir = -dir;
  P.vx = dir * RUN;
  if (dir) P.face = dir;
  P.coyote = P.ground ? COYOTE : Math.max(0, P.coyote - dt);
  P.buffer = Math.max(0, P.buffer - dt);
  const feather = mod?.id === 'feather' && !muted;
  if (P.buffer > 0 && P.coyote > 0) { P.vy = -JUMP * (feather ? 0.9 : 1); P.buffer = 0; P.coyote = 0; P.ground = false; P.cut = false; beep(520, 0.07, 'square', 0.04, 300); }
  P.vy = Math.min(MAXFALL * (feather ? 0.75 : 1), P.vy + GRAV * (feather ? 0.8 : 1) * dt);
  // 가로 이동
  P.x += P.vx * dt;
  if (P.vx > 0) { const tx = Math.floor(P.x + PW); for (let ty = Math.floor(P.y + 0.01); ty <= Math.floor(P.y + PH - 0.01); ty++) if (solid(tx, ty)) { P.x = tx - PW; break; } }
  else if (P.vx < 0) { const tx = Math.floor(P.x); for (let ty = Math.floor(P.y + 0.01); ty <= Math.floor(P.y + PH - 0.01); ty++) if (solid(tx, ty)) { P.x = tx + 1; break; } }
  // 세로 이동
  const wasGround = P.ground;
  P.y += P.vy * dt; P.ground = false;
  const x0 = Math.floor(P.x + 0.01), x1 = Math.floor(P.x + PW - 0.01);
  if (P.vy > 0) {
    const ty = Math.floor(P.y + PH);
    for (let tx = x0; tx <= x1; tx++) if (solid(tx, ty)) { P.y = ty - PH; P.vy = 0; P.ground = true; if (!wasGround) P.squash = 0.12; break; }
  } else if (P.vy < 0) {
    const ty = Math.floor(P.y);
    for (let tx = x0; tx <= x1; tx++) if (solid(tx, ty)) {
      P.y = ty + 1; P.vy = 0; beep(160, 0.08, 'square', 0.05);
      const tr = traps.find(q => q.bonk); if (tr) { popText(tr.bonk, P.x + PW / 2, P.y - 0.4, C.mag, 15); tr.bonk = null; }
      break;
    }
  }
  // 발밑이 가짜 땅이면 한 번 흔들리고 빠진다
  if (P.y > ROWS + 1) die(lastMsg() || '떨어졌쥬~');
}
function lastMsg() {
  for (const tr of traps) if (tr.done && (tr.t === 'drop' || tr.t === 'chase') && tr.msg) return tr.msg;
  if (fake.size) return '가짜 바닥이었쥬~';
  return null;
}
function checkHazards() {
  const b = pbox(0.1);
  for (const s of spikes) if (s.k > 0.6 && overlap(b, { x: s.x + 0.15, y: s.y + 0.5, w: 0.7, h: 0.5 })) return die(s.msg || '가시 맛 어떻쥬?');
  for (const h of hazards) if (overlap(b, h)) return die(h.msg || '아야!');
  if (door && !door.moving && overlap(pbox(0.15), { x: door.x + 0.2, y: door.y + 0.1, w: 0.6, h: 0.9 })) win();
}

function update(dt) {
  t += dt; frameDt = dt;
  shake = Math.max(0, shake - dt * 30);
  reverseShown = Math.max(0, reverseShown - dt);
  if (state === 'play') {
    levelTime += dt;
    const n = Math.ceil(dt / (1 / 120)), h = dt / n;
    for (let i = 0; i < n && state === 'play'; i++) { step(h); updateTraps(h); if (state === 'play') checkHazards(); }
    P.squash = Math.max(0, P.squash - dt);
  } else if (state === 'dead') {
    deadT -= dt;
    if (deadT <= 0) { state = 'play'; buildLevel(); }
  } else if (state === 'won') winT += dt;
  if (door && door.moving) {
    door.moving = Math.max(0, door.moving - dt);
    const k = 1 - door.moving / 0.35;
    door.x = door.fx + (door.tx - door.fx) * k; door.y = door.fy + (door.ty - door.fy) * k - Math.sin(Math.PI * k) * 1.5;
    if (!door.moving) { door.x = door.tx; door.y = door.ty; }
  }
  for (const s of spikes) s.k = Math.min(1, s.k + dt * 14);
  for (const h of hazards) h.x += h.vx * dt;
  hazards = hazards.filter(h => h.x > -3);
  for (const d of debris) { if (d.d > 0) { d.d -= dt; continue; } d.vy += GRAV * 0.6 * dt; d.y += d.vy * dt; }
  debris = debris.filter(d => d.y < ROWS + 4);
  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i]; q.life -= dt;
    if (q.life <= 0) { particles.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 20 * dt;
  }
  for (let i = popups.length - 1; i >= 0; i--) { const q = popups[i]; q.life -= dt; q.y -= dt * 0.6; if (q.life <= 0) popups.splice(i, 1); }
  // 카메라: 앞쪽을 조금 더 보여준다
  if (grid.length) {
    const view = W / T, target = Math.max(0, Math.min(levelW() - view, P.x + PW / 2 - view * 0.42));
    camX += (target - camX) * Math.min(1, dt * 8);
    if (levelW() <= view) camX = (levelW() - view) / 2;
  }
}

// ---------- 그리기 ----------
const sx = x => Math.round((x - camX) * T), sy = y => Math.round(viewTop + y * T);
function drawTile(x, y) {
  const px = sx(x), py = sy(y);
  ctx.fillStyle = '#2b2066'; ctx.fillRect(px, py, T, T);
  if (!grid[y - 1] || !grid[y - 1][x]) { ctx.fillStyle = '#6a56d8'; ctx.fillRect(px, py, T, Math.max(3, T / 8)); ctx.fillStyle = C.cyan; ctx.fillRect(px, py, T, 2); }
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px + T - 2, py, 2, T); ctx.fillRect(px, py + T - 2, T, 2);
  const u = Math.max(2, T / 8);
  ctx.fillStyle = '#3a2d85'; ctx.fillRect(px + u * 2, py + u * 3, u, u); ctx.fillRect(px + u * 5, py + u * 5, u, u);
}
function drawSpike(s) {
  const px = sx(s.x), base = sy(s.y + 1), hgt = T * 0.5 * s.k;
  for (const ox of [0, 0.5]) {
    ctx.fillStyle = '#e8e6ff';
    ctx.beginPath(); ctx.moveTo(px + ox * T, base); ctx.lineTo(px + (ox + 0.25) * T, base - hgt); ctx.lineTo(px + (ox + 0.5) * T, base); ctx.fill();
    ctx.fillStyle = C.red; ctx.fillRect(px + (ox + 0.25) * T - 2, base - hgt, 4, 4);
  }
}
function drawDoor(d, isFake) {
  const px = sx(d.x), py = sy(d.y), u = T / 8;
  ctx.save();
  ctx.shadowColor = C.yel; ctx.shadowBlur = 10 + Math.sin(t * 4) * 4;
  ctx.fillStyle = C.yel; ctx.fillRect(px + u, py, u * 6, T);
  ctx.restore();
  ctx.fillStyle = '#1a1240'; ctx.fillRect(px + u * 2, py + u, u * 4, T - u);
  ctx.fillStyle = isFake ? '#ffd84d' : C.yel; ctx.fillRect(px + u * 5, py + u * 4, u, u);
  if (isFake && Math.floor(t * 3) % 7 === 0) { ctx.fillStyle = C.red; ctx.fillRect(px + u * 3, py + u * 2, u, u); }   // 아주 잠깐 빨간 눈이 보인다
}
function drawPlayer() {
  const u = PW * T / 7, sq = P.squash > 0 ? 0.18 : 0;
  const w = PW * T * (1 + sq), h = PH * T * (1 - sq);
  const px = Math.round(sx(P.x) + (PW * T - w) / 2), py = Math.round(sy(P.y) + (PH * T - h));
  ctx.fillStyle = '#ff8fb0'; ctx.fillRect(px, py + u, w, h - u);                  // 몸
  ctx.fillRect(px + u, py, w - 2 * u, u);
  ctx.fillStyle = '#ffb6c9'; ctx.fillRect(px + u, py + u, w - 2 * u, u);
  ctx.fillStyle = '#d65b7b'; ctx.fillRect(px + (P.face > 0 ? w - 3 * u : u), py + h * 0.55, 2 * u, u * 1.3);   // 코
  ctx.fillStyle = '#07061a';
  const ex = P.face > 0 ? w * 0.45 : w * 0.2;
  ctx.fillRect(px + ex, py + h * 0.28, u, u * 1.4); ctx.fillRect(px + ex + u * 2.2, py + h * 0.28, u, u * 1.4);
  if (reverseOn) { ctx.font = `${Math.round(T * 0.4)}px ${KR}`; ctx.textAlign = 'center'; ctx.fillStyle = C.mag; ctx.fillText('?!', px + w / 2, py - 6); }
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawSpace(ctx, W, H, t, frameDt, { shootEvery: 2.5 });
  if (state === 'intro' || !grid.length) return;
  ctx.save();
  if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  const x0 = Math.max(0, Math.floor(camX) - 1), x1 = Math.min(levelW() - 1, Math.ceil(camX + W / T) + 1);
  for (let y = 0; y < ROWS; y++) for (let x = x0; x <= x1; x++) if (grid[y][x]) drawTile(x, y);
  for (const d of debris) { ctx.globalAlpha = 0.85; drawTileAt(d.x, d.y); ctx.globalAlpha = 1; }
  for (const s of spikes) drawSpike(s);
  for (const tr of traps) if (tr.t === 'crush' && tr.s >= 1 && tr.s <= 4) {
    const jitter = tr.s === 1 ? (Math.random() - 0.5) * 3 : 0;
    const px = sx(tr.x) + jitter, py = sy(tr.y - 2), w = tr.w * T, h = 2 * T;
    ctx.fillStyle = '#4a3a9e'; ctx.fillRect(px, sy(-1), w, py - sy(-1) + h);
    ctx.fillStyle = '#6a56d8'; ctx.fillRect(px, py, w, h);
    ctx.fillStyle = '#e8e6ff';
    for (let i = 0; i < tr.w * 2; i++) { const bx = px + i * T / 2; ctx.beginPath(); ctx.moveTo(bx, py + h); ctx.lineTo(bx + T / 4, py + h + T / 3); ctx.lineTo(bx + T / 2, py + h); ctx.fill(); }
  }
  for (const h of hazards) {
    const px = sx(h.x), py = sy(h.y), u = T / 8;
    ctx.fillStyle = '#e8e6ff'; ctx.fillRect(px + 2 * u, py, h.w * T - 2 * u, h.h * T);
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.moveTo(px, py + h.h * T / 2); ctx.lineTo(px + 3 * u, py - u); ctx.lineTo(px + 3 * u, py + h.h * T + u); ctx.fill();
  }
  if (fakeDoor) drawDoor(fakeDoor, true);
  if (door && state !== 'won') drawDoor(door, false);
  else if (door) { ctx.globalAlpha = Math.max(0, 1 - winT * 2); drawDoor(door, false); ctx.globalAlpha = 1; }
  for (const g of graves) { ctx.globalAlpha = 0.55; drawEmoji(ctx, '💀', sx(g.x), sy(g.y), Math.max(14, T * 0.55), 8); ctx.globalAlpha = 1; }
  if (state === 'play' || (state === 'won' && winT < 0.4)) drawPlayer();
  for (const q of particles) { ctx.fillStyle = q.c; const s = q.big ? T : Math.max(3, T / 6); ctx.globalAlpha = q.big ? q.life / 0.3 * 0.6 : 1; ctx.fillRect(sx(q.x) - s / 2, sy(q.y) - s / 2, s, s); ctx.globalAlpha = 1; }
  for (const q of popups) {
    ctx.globalAlpha = Math.min(1, q.life / q.max * 2);
    ctx.font = `${q.size}px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = '#07061a'; ctx.strokeText(q.text, sx(q.x), sy(q.y)); ctx.fillStyle = q.color; ctx.fillText(q.text, sx(q.x), sy(q.y));
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (mod?.id === 'fog') {
    const r = T * 4.2, x = sx(P.x + PW / 2), y = sy(P.y + PH / 2);
    const g = ctx.createRadialGradient(x, y, r * 0.35, x, y, r);
    g.addColorStop(0, 'rgba(4,3,14,0)'); g.addColorStop(1, 'rgba(4,3,14,.95)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // 아래 화면 밖으로 떨어지는 부분 가리기
  ctx.fillStyle = 'rgba(7,6,26,.5)'; ctx.fillRect(0, sy(ROWS), W, H - sy(ROWS));
  drawTopHUD(ctx, W, { level: level + 1, sub: `💀 ${deaths} · ${levelTime.toFixed(1)}초${mod ? ' · ' + mod.icon : ''}`, pct: (level + (state === 'won' || state === 'clear' ? 1 : 0)) / LEVELS.length, label: L.name, color: C.mag });
  if (state === 'dead') {
    ctx.font = `${Math.min(34, W / 10)}px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = '#07061a'; const y = sy(3.4);
    ctx.strokeText(deathMsg, W / 2, y); ctx.fillStyle = Math.floor(t * 8) % 2 ? C.yel : C.mag; ctx.fillText(deathMsg, W / 2, y);
    ctx.font = `12px ${PX}`; ctx.fillStyle = '#fff'; ctx.fillText(`DEATH ${deaths}`, W / 2, y + 36);
  } else if (reverseShown > 0) drawTip(ctx, W, sy(2.5), '방향이 바뀌었쥬? ⇄');
  else if (state === 'play' && levelTime < 2.5 && level === 0 && deaths === 0) drawTip(ctx, W, sy(2.5), '문까지 가면 끝! 쉽쥬?');
}
function drawTileAt(x, y) {
  const px = sx(x), py = sy(y);
  ctx.fillStyle = '#2b2066'; ctx.fillRect(px, py, T, T);
  ctx.fillStyle = '#6a56d8'; ctx.fillRect(px, py, T, Math.max(3, T / 8));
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
window.__game = { get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; mod = MODS.find(m => m.id === id) || null; }, startLevel, get state() { return state; }, get level() { return level; }, get deaths() { return deaths; }, get P() { return P; }, get runScore() { return runScore; },
  input, startRun, setLevel: v => { level = v; startLevel(); }, get door() { return door; }, get traps() { return traps; }, get spikes() { return spikes; }, get hazards() { return hazards; }, get reverseOn() { return reverseOn; }, solid,
  // 빠른 시뮬레이션: policy(time, P) → {left,right,jump}. 결과 'won' | 'dead' | 'timeout'
  sim(lv, presetDeaths, policy, maxT = 30) {
    level = lv; deaths = presetDeaths; buildLevel(); state = 'play'; levelTime = 0; const save = muted; muted = true;
    let res = 'timeout', prevJump = false;
    for (let i = 0; i < maxT * 60; i++) {
      const a = policy(i / 60, P); input.left = !!a.left; input.right = !!a.right;
      if (a.jump && !prevJump) P.buffer = BUFFER; input.jump = !!a.jump; prevJump = !!a.jump;
      update(1 / 60);
      if (state === 'dead') { res = 'dead'; break; }
      if (state === 'won') { res = 'won'; break; }
    }
    muted = save; input.left = input.right = input.jump = false; state = 'intro';
    return res;
  } };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
