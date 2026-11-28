// 오늘의 방탈출: 우주선 선실에 갇혔다! 물건을 조사하고 단서를 이어서 문 비밀번호를 알아낸다.
// 비밀번호와 단서는 "한국 날짜"를 씨앗으로 만들어서, 같은 날엔 모두 같은 방을 푼다. (서버 필요 없음)
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { drawSpace, drawOrbiters, drawFlyers, emojiSprite, setPixelEmoji, pixelizeBigs, C } from '../../js/space.js';

const GAME_ID = 'escape';
const VS = challenge.incoming(GAME_ID);
const $ = id => document.getElementById(id);
const HINT_COST = 20;

// ---------- 오늘의 씨앗 ----------
function kstDay(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600e3);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}
function rng(str) {
  let h = 1779033703;
  for (const ch of str) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const pick = (r, a) => a[(r() * a.length) | 0];
function shuffle(r, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

const COLORS = {
  red: ['#ff5b5b', '빨강'], orange: ['#ff9a3c', '주황'], yellow: ['#ffe14d', '노랑'],
  green: ['#7dff8a', '초록'], blue: ['#5ea8ff', '파랑'], purple: ['#c08cff', '보라'],
};
const CAT_NAMES = ['MOMO', 'NABI', 'COCO', 'LUNA', 'TOTO', 'BORI', 'KONG', 'DUBU', 'MANDU', 'BAMI'];

export function makeRoom(day) {
  const r = rng('escape-' + day);
  const stars = { red: 2 + ((r() * 8) | 0), blue: 2 + ((r() * 8) | 0), yellow: 2 + ((r() * 8) | 0) };
  const lockOrder = shuffle(r, ['red', 'blue', 'yellow']);                // 서랍 자물쇠 색 점 순서
  const planets = shuffle(r, Object.keys(COLORS)).slice(0, 4);          // 창밖 행성 (왼쪽→오른쪽)
  const fromRight = r() < 0.5;
  const hh = 1 + ((r() * 12) | 0), mm = (r() * 60) | 0;
  return {
    day, cat: pick(r, CAT_NAMES), stars, lockOrder,
    drawerCode: lockOrder.map(c => stars[c]).join(''),
    planets, fromRight, safeCode: fromRight ? planets.slice().reverse() : planets.slice(),
    clock: `${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}`,
    starPos: Object.fromEntries(['red', 'blue', 'yellow'].map(c => [c, placeStars(r, stars[c])])),
  };
}
function placeStars(r, n) {        // 별자리 확대 그림용: 서로 떨어진 별 위치 n개
  const out = [];
  for (let tries = 0; out.length < n && tries < 500; tries++) {
    const p = { x: 3 + ((r() * 22) | 0), y: 6 + ((r() * 40) | 0) };
    if (out.every(q => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) >= 8)) out.push(p);
  }
  return out;
}

const DAY = kstDay();
const ROOM = makeRoom(DAY);

// ---------- 진행 상태 ----------
const S = { started: false, done: false, t0: 0, penalty: 0, hints: 0, trolls: 0,
  items: [], drawer: false, memo: false, pc: false, safe: false, vent: false, clockOn: false };
const ITEMS = { flash: ['🔦', '손전등'], memo: ['📝', '쪽지'], driver: ['🪛', '드라이버'], battery: ['🔋', '배터리'] };
const has = k => S.items.includes(k);
const elapsed = () => S.started ? (S.done ? S.doneAt : (performance.now() - S.t0) / 1000) + S.penalty : 0;

function say(txt, mood = '') {
  const el = $('talk'); el.textContent = txt; el.className = 'talk ' + mood;
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}
function give(k, msg) {
  if (has(k)) return;
  S.items.push(k); renderInv(k);
  say(msg, 'good'); sfx('item');
}
function renderInv(fresh) {
  const box = $('inv'); box.textContent = '';
  for (const k of S.items) {
    const b = document.createElement('button'); b.type = 'button';
    b.className = (k === fresh ? 'new ' : '') + (used(k) ? 'used' : '');
    b.title = ITEMS[k][1]; b.setAttribute('aria-label', ITEMS[k][1]);
    const img = document.createElement('img'); img.alt = ''; img.src = emojiSprite(ITEMS[k][0], 16).toDataURL(); b.append(img);
    b.onclick = () => itemInfo(k);
    box.append(b);
  }
}
const used = k => (k === 'flash' && S.memo) || (k === 'driver' && S.vent) || (k === 'battery' && S.clockOn);
function itemInfo(k) {
  if (k === 'memo') return open('memo');
  const lines = {
    flash: S.memo ? '손전등. 침대 밑은 이미 다 봤어요.' : '손전등. 어두운 곳을 비춰볼 수 있겠어요.',
    driver: S.vent ? '드라이버. 할 일을 다 했어요.' : '드라이버. 나사로 잠긴 곳이 어디 있었더라…',
    battery: S.clockOn ? '배터리는 시계에 넣었어요.' : '배터리. 멈춰 있는 뭔가에 넣어볼까요?',
  };
  say(lines[k]);
}

// ---------- 소리 ----------
let audio = null;
function tone(seq, type = 'square', vol = 0.1) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const now = audio.currentTime;
    for (const [dt, f0, f1, len] of seq) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, now + dt); o.frequency.exponentialRampToValueAtTime(f1, now + dt + len);
      g.gain.setValueAtTime(vol, now + dt); g.gain.exponentialRampToValueAtTime(0.0001, now + dt + len);
      o.connect(g); g.connect(audio.destination); o.start(now + dt); o.stop(now + dt + len + 0.02);
    }
  } catch {}
}
function sfx(k) {
  if (k === 'item') tone([[0, 660, 660, 0.08], [0.08, 990, 990, 0.08], [0.16, 1320, 1320, 0.16]]);
  else if (k === 'bad') tone([[0, 180, 120, 0.25]], 'sawtooth', 0.08);
  else if (k === 'click') tone([[0, 900, 700, 0.04]], 'square', 0.05);
  else if (k === 'open') tone([[0, 300, 600, 0.2], [0.2, 600, 900, 0.2]], 'triangle', 0.12);
  else if (k === 'troll') tone([[0, 500, 250, 0.15], [0.18, 500, 250, 0.15], [0.36, 300, 120, 0.4]], 'square', 0.1);
  else if (k === 'win') tone([[0, 523, 523, 0.12], [0.12, 659, 659, 0.12], [0.24, 784, 784, 0.12], [0.36, 1046, 1046, 0.4]]);
}

// ---------- 방 그리기 (120x150 도트) ----------
const RW = 120, RH = 150;
const room = $('room'), g = room.getContext('2d');
room.width = RW; room.height = RH;
const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function disc(cx, cy, r, c) { g.fillStyle = c; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); } }
const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000' };
function digits(str, x, y, c) {
  g.fillStyle = c;
  for (const ch of str) {
    if (ch === ':') { g.fillRect(x, y + 1, 1, 1); g.fillRect(x, y + 3, 1, 1); x += 2; continue; }
    const m = FONT[ch]; for (let i = 0; i < 15; i++) if (m[i] === '1') g.fillRect(x + i % 3, y + ((i / 3) | 0), 1, 1);
    x += 4;
  }
}
// 누를 수 있는 곳
const SPOTS = [
  { id: 'window', x: 6, y: 8, w: 48, h: 34 },
  { id: 'poster', x: 60, y: 8, w: 26, h: 36 },
  { id: 'clock', x: 92, y: 8, w: 22, h: 16 },
  { id: 'frame', x: 93, y: 28, w: 20, h: 18 },
  { id: 'vent', x: 6, y: 48, w: 22, h: 14 },
  { id: 'exit', x: 54, y: 50, w: 14, h: 12 },
  { id: 'keypad', x: 80, y: 70, w: 8, h: 14 },
  { id: 'door', x: 89, y: 50, w: 26, h: 72 },
  { id: 'pc', x: 8, y: 64, w: 30, h: 22 },
  { id: 'drawer', x: 44, y: 82, w: 22, h: 32 },
  { id: 'safe', x: 66, y: 98, w: 20, h: 22 },
  { id: 'bed', x: 2, y: 112, w: 60, h: 30 },
  { id: 'plant', x: 66, y: 124, w: 18, h: 24 },
];
let flash = null;   // 누른 곳 깜빡임
function drawRoom(t) {
  // 벽과 바닥
  R(0, 0, RW, 96, '#221a58');
  for (let x = 0; x < RW; x += 20) R(x, 0, 1, 96, '#2c2370');
  R(0, 44, RW, 1, '#2c2370');
  R(0, 96, RW, RH - 96, '#15103c');
  for (let y = 96; y < RH; y += 6) for (let x = ((y / 6) % 2) * 6; x < RW; x += 12) R(x, y, 6, 6, '#1a1448');
  R(0, 95, RW, 2, '#3a2f8a');
  // 천장 조명
  const blink = Math.floor(t * 1.3) % 7 === 0;
  R(40, 0, 40, 3, blink ? '#5a5490' : '#fff6c8'); if (!blink) { g.fillStyle = 'rgba(255,246,200,.06)'; g.beginPath(); g.moveTo(40, 3); g.lineTo(80, 3); g.lineTo(100, 96); g.lineTo(20, 96); g.fill(); }
  // 창문 + 행성
  R(6, 8, 48, 34, '#9aa0d8'); R(8, 10, 44, 30, '#05041a');
  for (let i = 0; i < 14; i++) { const sx = 9 + ((i * 37) % 42), sy = 11 + ((i * 23) % 27); if ((Math.floor(t * 2 + i) % 5) > 0) R(sx, sy, 1, 1, '#c8c8ff'); }
  ROOM.planets.forEach((c, i) => disc(13 + i * 11, 25 + Math.round(Math.sin(t * 0.8 + i) * 1.5) + (i % 2 ? 3 : -2), 3, COLORS[c][0]));
  R(29, 10, 2, 30, '#9aa0d8');
  // 포스터 (별자리)
  R(60, 8, 26, 36, '#ffe14d'); R(61, 9, 24, 34, '#0d0a33');
  for (const [c, x0] of [['red', 62], ['blue', 70], ['yellow', 78]]) for (const p of ROOM.starPos[c].slice(0, 9)) R(x0 + (p.x / 4 | 0), 11 + (p.y * 0.62 | 0), 1, 1, COLORS[c][0]);
  // 시계
  R(92, 8, 22, 16, '#5ef2ff'); R(93, 9, 20, 14, '#07061a');
  if (S.clockOn) digits(`${ROOM.clock.slice(0, 2)}:${ROOM.clock.slice(2)}`, 94, 13, '#ff5b5b');
  else if (Math.floor(t * 2) % 2) digits('--:--', 94, 13, '#5a3040');
  // 액자
  R(93, 28, 20, 18, '#c9864a'); R(95, 30, 16, 14, '#ffd8a8');
  R(99, 35, 8, 6, '#7dff8a'); R(99, 33, 2, 2, '#7dff8a'); R(105, 33, 2, 2, '#7dff8a'); R(100, 37, 1, 1, '#07061a'); R(105, 37, 1, 1, '#07061a');
  // 환풍구
  R(6, 48, 22, 14, '#5a5490'); R(8, 50, 18, 10, S.vent ? '#07061a' : '#2a2560');
  if (!S.vent) { for (let y = 51; y < 60; y += 2) R(8, y, 18, 1, '#8a84c8'); R(7, 49, 1, 1, '#ffe14d'); R(26, 49, 1, 1, '#ffe14d'); R(7, 60, 1, 1, '#ffe14d'); R(26, 60, 1, 1, '#ffe14d'); }
  else if (!has('battery')) R(14, 54, 5, 3, '#7dff8a');
  // 수상한 EXIT 버튼
  R(54, 50, 14, 12, '#3a2f8a'); disc(61, 56, 4, Math.floor(t * 3) % 2 ? '#ff4f6a' : '#c0304a'); R(59, 55, 4, 1, '#ffd0d8');
  // 문 + 키패드
  R(89, 50, 26, 72, '#5a5490'); R(91, 52, 22, 70, S.done ? '#05041a' : '#3d3680');
  if (!S.done) { R(101, 52, 2, 70, '#2a2560'); R(93, 84, 3, 6, '#ffe14d'); R(108, 84, 3, 6, '#ffe14d'); R(96, 60, 12, 4, Math.floor(t * 2) % 2 ? '#ff4f6a' : '#7a2030'); }
  else { R(96, 60, 12, 4, '#7dff8a'); for (let i = 0; i < 6; i++) R(92 + ((i * 7) % 20), 56 + ((i * 13) % 60), 1, 1, '#ffffff'); }
  R(80, 70, 8, 14, '#9aa0d8'); for (let i = 0; i < 6; i++) R(81 + (i % 2) * 4, 72 + ((i / 2) | 0) * 4, 2, 2, '#07061a');
  // 책상 + 컴퓨터
  R(4, 86, 40, 4, '#8a5d36'); R(6, 90, 3, 22, '#6a4526'); R(39, 90, 3, 22, '#6a4526');
  R(10, 64, 26, 20, '#9aa0d8'); R(12, 66, 22, 15, S.pc ? '#0d3a24' : '#05041a'); R(21, 84, 4, 2, '#9aa0d8');
  if (S.pc) { for (let i = 0; i < 4; i++) R(14, 68 + i * 3, 8 + ((i * 5) % 10), 1, '#7dff8a'); }
  else if (Math.floor(t * 2) % 2) R(14, 68, 3, 1, '#7dff8a');
  // 서랍장
  R(44, 82, 22, 32, '#8a5d36'); R(46, 84, 18, 13, '#a87444'); R(46, 99, 18, 13, '#a87444');
  if (S.drawer) R(46, 84, 18, 4, '#3a2410');
  ROOM.lockOrder.forEach((c, i) => R(50 + i * 4, 90, 2, 2, COLORS[c][0]));
  R(53, 106, 4, 1, '#3a2410');
  // 금고
  R(66, 98, 20, 22, '#7a7f9a'); R(68, 100, 16, 18, S.safe ? '#202436' : '#5c6178');
  if (!S.safe) { disc(76, 109, 3, '#c9cde0'); R(76, 106, 1, 3, '#202436'); }
  // 침대
  R(2, 112, 60, 22, '#e8e2ff'); R(2, 112, 14, 10, '#ffffff'); R(16, 116, 46, 18, '#5ef2ff'); for (let x = 18; x < 62; x += 6) R(x, 116, 2, 18, '#4ad8e8');
  R(2, 134, 60, 8, '#05041a'); R(3, 134, 2, 8, '#8a5d36'); R(59, 134, 2, 8, '#8a5d36');
  if (S.memo) R(26, 137, 6, 3, '#3a3460');
  // 화분 (째려보는 외계 식물)
  R(68, 138, 14, 9, '#c9864a'); R(70, 132, 2, 6, '#3fae58'); R(77, 130, 2, 8, '#3fae58');
  disc(74, 128, 5, '#7dff8a'); const look = Math.floor(t * 0.5) % 2;
  R(71 + look, 127, 2, 2, '#ffffff'); R(76 + look, 127, 2, 2, '#ffffff'); R(72 + look, 128, 1, 1, '#07061a'); R(77 + look, 128, 1, 1, '#07061a');
  // 누른 곳 표시
  if (flash && t - flash.t < 0.35) {
    g.strokeStyle = Math.floor((t - flash.t) * 16) % 2 ? '#ffe14d' : '#ff4fd8'; g.lineWidth = 1;
    g.strokeRect(flash.x + 0.5, flash.y + 0.5, flash.w - 1, flash.h - 1);
  }
}

// ---------- 조사하기 ----------
const PLANT_LINES = ['외계 식물이 당신을 째려봐요. 👀', '식물: "물이나 줘."', '식물이 혀를 내밀었어요. 킹받쥬?', '식물: "나한테서 단서 찾지 마. 없어."', '흙에서 동전이… 아니 그냥 돌멩이였어요.'];
let plantN = 0;
room.addEventListener('click', e => {
  if (!S.started || S.done) return;
  const r = room.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * RW, y = (e.clientY - r.top) / r.height * RH;
  const s = SPOTS.find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
  if (!s) { say(pick(Math.random, ['여긴 그냥 벽이에요.', '아무것도 없어요.', '바닥이 차가워요.', '먼지만 날려요.'])); return; }
  flash = { ...s, t: tNow }; sfx('click');
  inspect(s.id);
});
function inspect(id) {
  switch (id) {
    case 'window': return open('window');
    case 'poster': return open('poster');
    case 'frame': return open('frame');
    case 'clock':
      if (!S.clockOn && has('battery')) { S.clockOn = true; renderInv(); sfx('open'); say('배터리를 넣었더니 시계가 켜졌어요! 숫자가 보여요.', 'good'); return open('clock'); }
      return open('clock');
    case 'vent':
      if (S.vent) return say(has('battery') ? '텅 빈 환풍구예요. 먼지 토끼가 손을 흔들어요.' : '환풍구 안에 뭔가 있어요!', '');
      if (has('driver')) { S.vent = true; renderInv(); sfx('open'); give('battery', '드라이버로 나사를 풀었더니… 환풍구 안에서 배터리 🔋 발견!'); return; }
      return say('환풍구가 나사 4개로 꽉 조여 있어요. 손으로는 안 돼요.');
    case 'exit': return troll();
    case 'keypad': return open('keypad');
    case 'door': return S.done ? null : (say('꿈쩍도 안 해요. 옆에 숫자 키패드가 있어요.'), open('keypad'));
    case 'pc': return open('pc');
    case 'drawer': return S.drawer ? say('빈 서랍이에요. 먼지 한 톨과 누군가의 양말 한 짝.') : open('drawer');
    case 'safe': return S.safe ? say('금고는 비어 있어요.') : open('safe');
    case 'bed':
      if (S.memo) return say('침대 밑은 이미 봤어요. 거미가 이사 갔어요.');
      if (has('flash')) { S.memo = true; give('memo', '손전등으로 침대 밑을 비추니… 쪽지 📝 발견!'); renderInv('memo'); return open('memo'); }
      return say('침대 밑이 너무 어두워서 하나도 안 보여요. 빛이 있으면 좋을 텐데…');
    case 'plant': return say(PLANT_LINES[plantN++ % PLANT_LINES.length], 'troll');
  }
}
function troll() {
  S.trolls++; S.penalty += 10; sfx('troll');
  const lines = ['속았쥬? 킹받쥬? 🤪 (+10초)', '진짜라며!! …라고 할 줄 알았쥬? (+10초)', '버튼이 웃고 있어요. 또 누를 거예요? (+10초)', '이쯤 되면 일부러 누르는 거쥬? (+10초)'];
  say(lines[Math.min(S.trolls - 1, lines.length - 1)], 'troll');
  room.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 240, iterations: 2 });
}

// ---------- 가까이 보기 ----------
const zoom = $('zoom'), zbody = $('zoom-body');
zoom.addEventListener('click', e => { if (e.target === zoom || e.target.closest('[data-close]')) zoom.hidden = true; });
addEventListener('keydown', e => { if (e.key === 'Escape') zoom.hidden = true; });
function zc(w = 96, h = 64) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'zcanvas';
  return [c, c.getContext('2d')];
}
const P = (txt, cls = '') => { const p = document.createElement('p'); p.className = 'zt ' + cls; p.innerHTML = txt; return p; };
function open(kind) {
  zbody.textContent = '';
  const title = $('zoom-title');
  const V = VIEWS[kind]; title.textContent = V.title;
  V.build(zbody);
  zoom.hidden = false;
}
function pdisc(x, cx, cy, r, c) { x.fillStyle = c; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); x.fillRect(cx - w, cy + y, w * 2 + 1, 1); } }
function pline(x, a, b, c) {
  x.fillStyle = c; const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 0; i <= n; i += 2) x.fillRect(Math.round(a.x + (b.x - a.x) * i / n), Math.round(a.y + (b.y - a.y) * i / n), 1, 1);
}
const VIEWS = {
  window: { title: '창문', build(el) {
    const [c, x] = zc(96, 48); x.fillStyle = '#05041a'; x.fillRect(0, 0, 96, 48);
    for (let i = 0; i < 40; i++) { x.fillStyle = i % 5 ? '#6a6aa8' : '#ffffff'; x.fillRect((i * 53) % 96, (i * 29) % 48, 1, 1); }
    ROOM.planets.forEach((k, i) => { pdisc(x, 14 + i * 22, 24 + (i % 2 ? 5 : -4), 7, COLORS[k][0]); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(14 + i * 22, 17 + (i % 2 ? 5 : -4), 8, 15); });
    el.append(c, P('창밖에 행성 4개가 나란히 떠 있어요. 색깔이 다 달라요.', 'dim'));
  } },
  poster: { title: '별자리 포스터', build(el) {
    const [c, x] = zc(96, 56); x.fillStyle = '#0d0a33'; x.fillRect(0, 0, 96, 56);
    ['red', 'blue', 'yellow'].forEach((k, i) => {
      const ox = 4 + i * 31, pts = ROOM.starPos[k].map(p => ({ x: ox + p.x, y: p.y }));
      for (let j = 1; j < pts.length; j++) pline(x, pts[j - 1], pts[j], 'rgba(200,200,255,.35)');
      for (const p of pts) { x.fillStyle = COLORS[k][0]; x.fillRect(p.x - 1, p.y, 3, 1); x.fillRect(p.x, p.y - 1, 1, 3); }
    });
    el.append(c, P('"우주의 세 별자리" 포스터. 빨강, 파랑, 노랑 별자리가 그려져 있어요.', 'dim'));
  } },
  frame: { title: '액자', build(el) {
    const [c, x] = zc(64, 56); x.fillStyle = '#c9864a'; x.fillRect(0, 0, 64, 56); x.fillStyle = '#ffd8a8'; x.fillRect(4, 4, 56, 40);
    const cat = ['..y......y..', '...y....y...', '.gg......gg.', '.gggggggggg.', 'ggewggggewgg', 'ggeeggggeegg', 'gggggnnggggg', '.gggggggggg.', '..g.g..g.g..'];
    const pal = { y: '#ffe14d', g: '#7dff8a', e: '#07061a', w: '#ffffff', n: '#ff4fd8' };
    cat.forEach((row, yy) => [...row].forEach((ch, xx) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(14 + xx * 3, 12 + yy * 3, 3, 3); } }));
    x.fillStyle = '#7a4a26'; x.fillRect(10, 47, 44, 7);
    el.append(c, P(`액자 아래 이름표: <b>♥ 세상에서 제일 좋아하는 ${ROOM.cat} ♥</b>`));
  } },
  clock: { title: '디지털 시계', build(el) {
    const sc = document.createElement('div'); sc.className = 'screen' + (S.clockOn ? '' : ' bad');
    sc.textContent = S.clockOn ? `${ROOM.clock.slice(0, 2)}:${ROOM.clock.slice(2)}` : '--:--';
    el.append(sc, P(S.clockOn ? '시계가 이 시간에서 멈춰 있어요. 왜 하필 이 시간일까요?' : '시계가 꺼져 있어요. 뒤에 배터리 넣는 곳이 비어 있어요.', 'dim'));
  } },
  memo: { title: '구겨진 쪽지', build(el) {
    el.append(P('"컴퓨터 비밀번호 까먹을까 봐 적어둠.<br><b>비번 = 내가 세상에서 제일 좋아하는 것의 이름</b> (영어 대문자)<br>p.s. 사람 아님 ㅋ"'));
  } },
  drawer: { title: '서랍 자물쇠', build(el) {
    el.append(P('숫자 3개짜리 자물쇠. 각 칸 위에 <b>색 점</b>이 찍혀 있어요.', 'dim'));
    const box = document.createElement('div'); box.className = 'dials';
    const vals = [0, 0, 0];
    ROOM.lockOrder.forEach((k, i) => {
      const d = document.createElement('div'); d.className = 'dial';
      d.innerHTML = `<i style="background:${COLORS[k][0]}"></i><button type="button" aria-label="올리기">▲</button><b>0</b><button type="button" aria-label="내리기">▼</button>`;
      const [up, dn] = d.querySelectorAll('button'), b = d.querySelector('b');
      const set = v => { vals[i] = (v + 10) % 10; b.textContent = vals[i]; sfx('click'); check(); };
      up.onclick = () => set(vals[i] + 1); dn.onclick = () => set(vals[i] - 1);
      box.append(d);
    });
    const check = () => {
      if (vals.join('') !== ROOM.drawerCode) return;
      S.drawer = true; sfx('open'); zoom.hidden = true;
      give('flash', '찰칵! 서랍이 열렸어요. 안에서 손전등 🔦 발견!');
    };
    el.append(box);
  } },
  pc: { title: '컴퓨터', build(el) {
    const sc = document.createElement('div'); sc.className = 'screen';
    const done = () => {
      sc.className = 'screen';
      sc.innerHTML = `ACCESS OK<small>📂 금고_비밀.txt<br>"금고는 창밖 행성 색깔을 <b>${ROOM.fromRight ? '오른쪽' : '왼쪽'}부터</b> 순서대로."<br>📂 바이러스.exe … 열지 마세요 (진짜)</small>`;
    };
    if (S.pc) { done(); el.append(sc); return; }
    sc.textContent = 'PASSWORD?';
    const f = document.createElement('form'); f.className = 'pcform';
    f.innerHTML = '<input id="pw" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="비밀번호 입력"><button type="submit" class="primary">확인</button>';
    f.onsubmit = e => {
      e.preventDefault();
      const v = f.querySelector('input').value.trim().toUpperCase();
      if (v === ROOM.cat) { S.pc = true; sfx('open'); done(); f.remove(); say('컴퓨터가 열렸어요! 금고 단서가 보여요.', 'good'); return; }
      sc.className = 'screen bad'; sc.innerHTML = `WRONG<small>${pick(Math.random, ['비번 틀림. 혹시 1234 눌렀쥬?', '땡! 컴퓨터가 비웃어요. 😏', '틀렸어요. 쪽지를 다시 읽어볼까요?'])}</small>`; sfx('bad');
    };
    el.append(sc, f);
    setTimeout(() => f.querySelector('input').focus(), 50);
  } },
  safe: { title: '금고', build(el) {
    el.append(P('색깔 버튼 6개짜리 금고. <b>4번</b> 눌러야 열려요.', 'dim'));
    const dots = document.createElement('div'); dots.className = 'dots'; dots.innerHTML = '<i></i><i></i><i></i><i></i>';
    const grid = document.createElement('div'); grid.className = 'colors';
    const seq = [];
    for (const [k, [hex, name]] of Object.entries(COLORS)) {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = hex; b.setAttribute('aria-label', name);
      b.onclick = () => {
        seq.push(k); sfx('click');
        dots.children[seq.length - 1].style.background = hex;
        if (seq.length < 4) return;
        if (seq.join() === ROOM.safeCode.join()) { S.safe = true; sfx('open'); zoom.hidden = true; give('driver', '띠리링! 금고가 열렸어요. 안에서 드라이버 🪛 발견!'); return; }
        sfx('bad'); say('삐빅! 틀렸어요. 금고가 처음으로 돌아갔어요.', 'troll');
        setTimeout(() => { seq.length = 0; for (const d of dots.children) d.style.background = ''; }, 350);
      };
      grid.append(b);
    }
    el.append(dots, grid);
  } },
  keypad: { title: '문 키패드', build(el) {
    const sc = document.createElement('div'); sc.className = 'screen'; sc.textContent = '____';
    const keys = document.createElement('div'); keys.className = 'keys';
    let v = '';
    const show = () => { sc.className = 'screen'; sc.textContent = (v + '____').slice(0, 4); };
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK']) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = k;
      b.onclick = () => {
        sfx('click');
        if (k === 'C') v = '';
        else if (k === 'OK') {
          if (v === ROOM.clock) { zoom.hidden = true; return escape(); }
          sc.className = 'screen bad'; sc.textContent = 'ERROR'; sfx('bad'); v = '';
          say(pick(Math.random, ['문이 "응 아니야"라고 했어요.', '틀렸어요. 문이 살짝 비웃은 것 같아요.', '삐-! 숫자 4개… 어디서 봤더라?']), 'troll');
          return;
        } else if (v.length < 4) v += k;
        show();
      };
      keys.append(b);
    }
    el.append(P('숫자 4자리를 넣으면 문이 열려요.', 'dim'), sc, keys);
  } },
};

// ---------- 힌트 ----------
function hintText() {
  if (!has('flash')) return '포스터 속 별자리마다 별이 몇 개인지 세어 보세요. 서랍 자물쇠의 색 점 순서대로!';
  if (!S.memo) return '손전등이 생겼어요. 방에서 제일 어두운 곳은… 침대 밑!';
  if (!S.pc) return `쪽지의 "제일 좋아하는 것"은 벽에 걸린 액자에 이름이 적혀 있어요.`;
  if (!S.safe) return `컴퓨터 말대로 창밖 행성 색깔을 ${ROOM.fromRight ? '오른쪽' : '왼쪽'}부터 금고에 눌러요.`;
  if (!S.vent) return '드라이버로 풀 수 있는 나사… 벽 왼쪽 위 환풍구!';
  if (!S.clockOn) return '배터리는 꺼져 있는 시계에!';
  return '시계에 보이는 숫자 4개가 문 비밀번호예요.';
}
$('hint').onclick = () => {
  if (!S.started || S.done) return;
  const p = profile.load();
  if (p.coins >= HINT_COST) { profile.addCoins(-HINT_COST); toast(`힌트 사용 -${HINT_COST} 코인`); }
  else { S.penalty += 30; toast('코인이 모자라서 +30초'); }
  S.hints++;
  say('💡 ' + hintText(), 'good');
};

// ---------- 탈출 ----------
const BEST_KEY = 'gp-escape-best:' + DAY;
const fmt = s => `${String((s / 60) | 0).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function escape() {
  S.doneAt = (performance.now() - S.t0) / 1000;
  S.done = true; sfx('win');
  const sec = elapsed();
  const score = Math.max(500, Math.round(12000 - sec * 15 - S.hints * 600));
  say('문이 열렸어요! 탈출 성공! 🎉', 'good');
  let best = null; try { best = Number(localStorage.getItem(BEST_KEY)) || null; } catch {}
  const first = best === null;
  try { if (!best || sec < best) localStorage.setItem(BEST_KEY, String(sec)); } catch {}
  $('clear-msg').textContent = `${fmt(sec)} 만에 탈출!${S.hints ? ` (힌트 ${S.hints}번)` : ''}${S.trolls ? ` · 수상한 버튼 ${S.trolls}번 눌림 🤪` : ''}`;
  $('score-box').innerHTML = `${score.toLocaleString()}점`;
  if (first) {
    const coins = profile.record(GAME_ID, { cleared: true, level: 1, time: sec, par: 240, gain: score });
    $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙 (오늘 첫 탈출)</small>`);
  } else $('score-box').insertAdjacentHTML('beforeend', `<small>오늘 최고 기록 ${fmt(Math.min(best, sec))} · 코인은 하루 한 번만</small>`);
  const u = backend.configured && backend.user();
  challenge.resultBox($('vsbox'), GAME_ID, '오늘의 방탈출', VS, score, 1, u ? u.nickname : '');
  recordScore(score);
  setTimeout(() => { $('clear').hidden = false; }, 900);
}
async function recordScore(score) {
  const rec = $('rec'); rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) { rec.innerHTML = '로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/escape/index.html">로그인하기</a>'; return; }
  rec.textContent = '랭킹에 기록하는 중…';
  try { await backend.submitScore(GAME_ID, score); rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!'; }
  catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}

// ---------- 시작 ----------
function start() {
  Object.assign(S, { started: true, done: false, t0: performance.now(), penalty: 0, hints: 0, trolls: 0, items: [], drawer: false, memo: false, pc: false, safe: false, vent: false, clockOn: false });
  renderInv(); say('으… 여긴 어디지? 방 안을 눌러서 조사해 보세요.');
  $('intro').hidden = true; $('clear').hidden = true;
}
$('start').onclick = () => { tone([[0, 400, 800, 0.1]]); start(); };
$('again').onclick = start;
$('room-no').textContent = '#' + DAY.slice(4);
{
  let best = null; try { best = Number(localStorage.getItem(BEST_KEY)) || null; } catch {}
  $('today').textContent = best ? `오늘 내 최고 기록 ${fmt(best)} · 더 빨리 탈출해 볼까요?` : '오늘의 방은 아직 아무도… 아니, 당신은 아직 안 풀었어요!';
}
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) {
    w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/escape/index.html">로그인하면 랭킹에 기록돼요</a>';
    if (u) w.querySelector('b').textContent = u.nickname;
  }
}
pixelizeBigs();

// ---------- 루프 (방 + 우주 배경 + 시계) ----------
let tNow = 0;
{
  const cv = $('bg'), bg = cv.getContext('2d');
  let W = 0, H = 0, last = performance.now();
  const fit = () => { const d = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; bg.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener('resize', fit); fit();
  const PL = [{ x: 0.9, y: 0.1, r: 26, ax: 10, ay: 8, sp: 0.3, ph: 0, body: '#b18cff', shade: '#5b3bb8', ring: C.yel }, { x: 0.9, y: 0.95, r: 16, ax: 14, ay: 6, sp: 0.5, ph: 2, body: '#5ef2ff', shade: '#2a7fb8', ring: null }];
  const f = now => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now; tNow += dt;
    if (!document.hidden) {
      drawSpace(bg, W, H, tNow, dt, { shootEvery: 2.4 }); drawOrbiters(bg, W, H, tNow, PL); drawFlyers(bg, W, H, tNow, dt, 12);
      drawRoom(tNow);
      $('time').textContent = fmt(elapsed());
    }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}

// 개발/테스트용 훅
window.__escape = { ROOM, S, makeRoom, inspect, escape: () => escape(), spots: SPOTS, RW, RH };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
