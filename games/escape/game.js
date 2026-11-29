// 오늘의 방탈출: 방 3개를 차례로 탈출하는 이야기. 주제와 정답은 한국 날짜로 매일 바뀐다. (서버 필요 없음)
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { drawSpace, drawOrbiters, drawFlyers, emojiSprite, pixelizeBigs, setPixelEmoji, C } from '../../js/space.js';
import { THEMES } from './themes.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';

const GAME_ID = 'escape';
const VS = challenge.incoming(GAME_ID);
const $ = id => document.getElementById(id);
const HINT_COST = 20, LOCK_MS = 4000;

// ---------- 오늘의 씨앗 ----------
function kstDay(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600e3);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}
const dayNum = day => Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)) / 864e5);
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
const CK = Object.keys(COLORS);
const PET_NAMES = ['MOMO', 'NABI', 'COCO', 'LUNA', 'TOTO', 'BORI', 'KONG', 'DUBU', 'MANDU', 'BAMI', 'KIWI', 'PODO'];
const WORDS = ['STAR', 'MOON', 'NOVA', 'MARS', 'GOLD', 'WAVE', 'FISH', 'CAKE', 'KING', 'ROSE', 'BLUE', 'JAZZ', 'LAMP', 'DUCK', 'PEAR', 'SNOW'];
const TITLES = { A: 'Apple Pie', B: 'Big Bang', C: 'Cat Stories', D: 'Dragon Diary', E: 'Echo Planet', F: 'Funny Fish', G: 'Ghost Party', H: 'Happy Hats', I: 'Ice Castle', J: 'Jelly Jungle', K: 'King of Cats', L: 'Lost Lamp', M: 'Magic Map', N: 'Night Owl', O: 'Orange Ocean', P: 'Pirate Pie', Q: 'Quiet Queen', R: 'Robot Recipes', S: 'Secret Socks', T: 'Tiny Town', U: 'Ugly Unicorn', V: 'Very Vanilla', W: 'Wild Wind', X: 'X-ray Xylo', Y: 'Yawning Yeti', Z: 'Zebra Zoo' };
const SYMS = ['★', '●', '▲', '■', '♥', '◆'];
const ARROWS = ['↑', '↓', '←', '→'];

export function makeRoom(day) {
  const r = rng('escape2-' + day);
  const theme = THEMES[((dayNum(day) % THEMES.length) + THEMES.length) % THEMES.length];
  // 방 1
  const stars = { red: 2 + ((r() * 8) | 0), blue: 2 + ((r() * 8) | 0), yellow: 2 + ((r() * 8) | 0) };
  const lockOrder = shuffle(r, ['red', 'blue', 'yellow']);
  const planets = shuffle(r, CK).slice(0, 4);
  const fromRight = r() < 0.5;
  const shownH = 1 + ((r() * 12) | 0), mm = (r() * 60) | 0, offset = 2 + ((r() * 4) | 0);
  const realH = ((shownH - offset - 1 + 24) % 12) + 1;
  const pet = pick(r, PET_NAMES);
  // 방 2
  const word = pick(r, WORDS);
  const bookCols = shuffle(r, CK).slice(0, 5);                 // 4권은 정답, 1권은 함정
  const order = bookCols.slice(0, 4);
  const books = shuffle(r, bookCols.map((c, i) => ({ c, letter: i < 4 ? word[i] : pick(r, Object.keys(TITLES).filter(l => !word.includes(l))) })));
  const arrows = Array.from({ length: 5 }, () => pick(r, ARROWS));
  const fishCols = shuffle(r, CK).slice(0, 4);
  const fish = fishCols.map(c => ({ c, right: r() < 0.5 }));
  if (fish.every(f => f.right) || fish.every(f => !f.right)) fish[0].right = !fish[0].right;
  const panelOrder = shuffle(r, fishCols);
  // 방 3
  const digitsPool = shuffle(r, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const cipher = Object.fromEntries(SYMS.map((s, i) => [s, digitsPool[i]]));
  const screen = Array.from({ length: 4 }, () => pick(r, SYMS));
  const mapPlanets = shuffle(r, CK).slice(0, 4);
  const freqs = shuffle(r, Array.from({ length: 80 }, (_, i) => i + 20)).slice(0, 4);
  const target = (r() * 4) | 0;
  const launch = shuffle(r, CK).slice(0, 3);
  return {
    day, theme,
    r1: { pet, stars, lockOrder, drawerCode: lockOrder.map(c => stars[c]).join(''), planets, fromRight,
      safeCode: fromRight ? planets.slice().reverse() : planets.slice(),
      clockShown: `${String(shownH).padStart(2, '0')}${String(mm).padStart(2, '0')}`, offset,
      doorCode: `${String(realH).padStart(2, '0')}${String(mm).padStart(2, '0')}`,
      starPos: Object.fromEntries(['red', 'blue', 'yellow'].map(c => [c, placeStars(r, stars[c])])) },
    r2: { word, order, books, arrows: arrows.join(''), fish, panelOrder, switches: panelOrder.map(c => fish.find(f => f.c === c).right) },
    r3: { cipher, screen, code: screen.map(s => cipher[s]).join(''), mapPlanets, freqs, target, freq: freqs[target], launch },
  };
}
function placeStars(r, n) {
  const out = [];
  for (let tries = 0; out.length < n && tries < 500; tries++) {
    const p = { x: 3 + ((r() * 22) | 0), y: 6 + ((r() * 40) | 0) };
    if (out.every(q => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) >= 8)) out.push(p);
  }
  return out;
}

const DAY = kstDay();
const ROOM = makeRoom(DAY);
const TH = ROOM.theme, PAL = TH.pal, N = TH.n;
const nm = k => N[k];
const cn = c => COLORS[c][1];

// ---------- 진행 상태 ----------
const S = { started: false, done: false, room: 1, f: {}, items: [], acc: 0, t0: 0, penalty: 0, hints: 0, trolls: 0, lock: {}, mascotN: 0 };
const ITEM_BASE = { flash: ['🔦', '손전등'], memo: ['📝', '쪽지'], driver: ['🪛', '드라이버'], battery: ['🔋', '배터리'], uv: ['🔦', '자외선 랜턴'],
  fuse: ['⚡', '퓨즈'], card: ['💳', '카드키'], cipher: ['🧾', '암호표'], key: ['🗝️', '열쇠'] };
const ITEMS = Object.fromEntries(Object.keys(ITEM_BASE).map(k => [k, (TH.items && TH.items[k]) || ITEM_BASE[k]]));
const iname = k => ITEMS[k][1];
const has = k => S.items.includes(k);
const F = S.f;
const elapsed = () => S.started ? S.acc + (S.done || S.paused ? 0 : (performance.now() - S.t0) / 1000) + S.penalty : 0;
const RUN_KEY = 'gp-escape-run:' + DAY;
function saveRun() {
  try { localStorage.setItem(RUN_KEY, JSON.stringify({ room: S.room, f: S.f, items: S.items, acc: S.acc + (S.paused ? 0 : (performance.now() - S.t0) / 1000), penalty: S.penalty, hints: S.hints, trolls: S.trolls, done: S.done })); } catch {}
}
function loadRun() { try { return JSON.parse(localStorage.getItem(RUN_KEY)); } catch { return null; } }

// 받침에 맞춰 조사 고르기: "카드이(가)" -> "카드가"
const PAIRS = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
function josa(txt) {
  return String(txt).replace(/([^\s(])(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)/g, (m, ch, k) => {
    const code = ch.charCodeAt(0) - 0xac00;
    let bat;
    if (code >= 0 && code <= 11171) { const jong = code % 28; bat = jong !== 0 && !(k === '(으)로' && jong === 8); }
    else if (/[0-9]/.test(ch)) bat = '0136781'.includes(ch) && !(k === '(으)로' && ch === '1');
    else bat = /[LMNR]/i.test(ch) && k !== '(으)로';
    return ch + (bat ? PAIRS[k][0] : PAIRS[k][1]);
  });
}
function say(txt, mood = '') { const el = $('talk'); el.textContent = josa(txt); el.className = 'talk ' + mood; }
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}
function give(k, msg) {
  if (has(k)) return;
  S.items.push(k); renderInv(k); saveRun();
  say(msg, 'good'); sfx('item');
}
const USED = { flash: () => F.memo, driver: () => F.vent, battery: () => F.clockOn, uv: () => F.rug, fuse: () => F.power, card: () => S.room > 2, key: () => S.done };
function renderInv(fresh) {
  const box = $('inv'); box.textContent = '';
  for (const k of S.items) {
    const b = document.createElement('button'); b.type = 'button';
    b.className = (k === fresh ? 'new ' : '') + (USED[k] && USED[k]() ? 'used' : '');
    b.title = iname(k); b.setAttribute('aria-label', iname(k));
    const img = document.createElement('img'); img.alt = ''; img.src = emojiSprite(ITEMS[k][0], 16).toDataURL(); b.append(img);
    b.onclick = () => itemInfo(k);
    box.append(b);
  }
}
function itemInfo(k) {
  if (k === 'memo') return open('memo');
  if (k === 'cipher') return open('cipher');
  const used = USED[k] && USED[k]();
  say(`${iname(k)}. ${used ? '이미 썼어요.' : { flash: '어두운 곳을 비춰볼 수 있겠어요.', driver: '나사로 잠긴 곳이 어디 있었더라…', battery: '멈춰 있는 뭔가에 넣어볼까요?', uv: '보통 눈엔 안 보이는 글씨가 보인대요. 바닥 같은 데를 비춰볼까?', fuse: '어딘가 비어 있는 자리에 꽂으면 될 것 같아요.', card: '카드를 대는 곳이 있었는데…', key: '열쇠 구멍을 찾아요.' }[k] || ''}`);
}
function locked(name) {
  const left = (S.lock[name] || 0) - Date.now();
  if (left > 0) { say(`과열됐어요! ${Math.ceil(left / 1000)}초 뒤에 다시 해보세요. 🔥`, 'troll'); sfx('bad'); return true; }
  return false;
}
function wrong(name, msg) { S.lock[name] = Date.now() + LOCK_MS; sfx('bad'); say(msg + ' (4초 동안 잠겨요)', 'troll'); }

// ---------- 소리 ----------
let audio = null;
function tone(seq, type = 'square', vol = 0.1) {
  try {
    if (!audio) audio = sound.context();
    if (!audio) return;
    const now = audio.currentTime;
    for (const [dt, f0, f1, len] of seq) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, now + dt); o.frequency.exponentialRampToValueAtTime(f1, now + dt + len);
      g.gain.setValueAtTime(vol, now + dt); g.gain.exponentialRampToValueAtTime(0.0001, now + dt + len);
      o.connect(g); g.connect(sound.out()); o.start(now + dt); o.stop(now + dt + len + 0.02);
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
function disc(cx, cy, r, c, ctx = g) { ctx.fillStyle = c; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); ctx.fillRect(cx - w, cy + y, w * 2 + 1, 1); } }
const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000' };
function digits(str, x, y, c) {
  g.fillStyle = c;
  for (const ch of str) {
    if (ch === ':') { g.fillRect(x, y + 1, 1, 1); g.fillRect(x, y + 3, 1, 1); x += 2; continue; }
    const m = FONT[ch]; if (m) for (let i = 0; i < 15; i++) if (m[i] === '1') g.fillRect(x + i % 3, y + ((i / 3) | 0), 1, 1);
    x += 4;
  }
}
function base(t) {
  R(0, 0, RW, 96, PAL.wall);
  for (let x = 0; x < RW; x += 20) R(x, 0, 1, 96, PAL.line);
  R(0, 44, RW, 1, PAL.line);
  R(0, 96, RW, RH - 96, PAL.floor);
  for (let y = 96; y < RH; y += 6) for (let x = ((y / 6) % 2) * 6; x < RW; x += 12) R(x, y, 6, 6, PAL.floor2);
  R(0, 95, RW, 2, PAL.trim);
  const blink = Math.floor(t * 1.3) % 7 === 0;
  R(40, 0, 40, 3, blink ? '#5a5490' : '#fff6c8');
  if (!blink) { g.fillStyle = 'rgba(255,246,200,.06)'; g.beginPath(); g.moveTo(40, 3); g.lineTo(80, 3); g.lineTo(100, 96); g.lineTo(20, 96); g.fill(); }
}
function windowShape(x, y, w, h) {
  if (TH.round) { const r = Math.min(w, h) / 2 | 0; disc(x + w / 2 | 0, y + h / 2 | 0, r, PAL.metal); disc(x + w / 2 | 0, y + h / 2 | 0, r - 2, PAL.glass); }
  else { R(x, y, w, h, PAL.metal); R(x + 2, y + 2, w - 4, h - 4, PAL.glass); }
}
function doorShape(x, y, w, h, open, t) {
  R(x, y, w, h, PAL.metal); R(x + 2, y + 2, w - 4, h - 2, open ? '#05041a' : PAL.trim);
  if (!open) { R(x + w / 2 - 1 | 0, y + 2, 2, h - 2, PAL.line); R(x + 4, y + h / 2 | 0, 3, 6, PAL.accent); R(x + 6, y + 10, w - 12, 4, Math.floor(t * 2) % 2 ? '#ff4f6a' : '#7a2030'); }
  else { R(x + 6, y + 10, w - 12, 4, '#7dff8a'); }
}
const SPOTS = {
  1: [
    { id: 'window', x: 6, y: 8, w: 48, h: 34 }, { id: 'poster', x: 60, y: 8, w: 26, h: 36 }, { id: 'clock', x: 92, y: 8, w: 22, h: 16 },
    { id: 'frame', x: 93, y: 28, w: 20, h: 18 }, { id: 'vent', x: 6, y: 48, w: 22, h: 14 }, { id: 'exit', x: 54, y: 50, w: 14, h: 12 },
    { id: 'keypad', x: 80, y: 70, w: 8, h: 14 }, { id: 'door', x: 89, y: 50, w: 26, h: 72 }, { id: 'pc', x: 8, y: 64, w: 30, h: 22 },
    { id: 'drawer', x: 44, y: 82, w: 22, h: 32 }, { id: 'safe', x: 66, y: 98, w: 20, h: 22 }, { id: 'bed', x: 2, y: 112, w: 60, h: 30 },
    { id: 'plant', x: 66, y: 124, w: 18, h: 24 },
  ],
  2: [
    { id: 'shelf', x: 4, y: 8, w: 36, h: 54 }, { id: 'tank', x: 46, y: 26, w: 32, h: 28 }, { id: 'fusebox', x: 82, y: 10, w: 14, h: 20 },
    { id: 'panel', x: 100, y: 10, w: 16, h: 30 }, { id: 'note', x: 50, y: 60, w: 22, h: 10 }, { id: 'printer', x: 74, y: 62, w: 16, h: 24 },
    { id: 'reader', x: 92, y: 74, w: 6, h: 12 }, { id: 'door', x: 99, y: 48, w: 20, h: 74 }, { id: 'cabinet', x: 4, y: 68, w: 26, h: 52 },
    { id: 'chest', x: 42, y: 98, w: 28, h: 22 }, { id: 'mascot', x: 74, y: 98, w: 18, h: 24 }, { id: 'rug', x: 24, y: 124, w: 76, h: 22 },
  ],
  3: [
    { id: 'view', x: 10, y: 6, w: 100, h: 34 }, { id: 'map', x: 4, y: 46, w: 32, h: 34 }, { id: 'screen', x: 42, y: 46, w: 28, h: 20 },
    { id: 'radio', x: 76, y: 50, w: 20, h: 20 }, { id: 'coat', x: 100, y: 44, w: 18, h: 52 }, { id: 'console', x: 32, y: 88, w: 20, h: 14 },
    { id: 'launch', x: 52, y: 88, w: 18, h: 14 }, { id: 'glovebox', x: 70, y: 88, w: 20, h: 14 }, { id: 'red', x: 6, y: 96, w: 18, h: 18 },
    { id: 'chair', x: 48, y: 108, w: 26, h: 30 },
  ],
};
let flash = null;
function drawRoom1(t) {
  const d = ROOM.r1;
  windowShape(6, 8, 48, 34);
  for (let i = 0; i < 14; i++) { const sx = 9 + ((i * 37) % 42), sy = 11 + ((i * 23) % 27); if ((Math.floor(t * 2 + i) % 5) > 0) R(sx, sy, 1, 1, '#c8c8ff'); }
  d.planets.forEach((c, i) => disc(13 + i * 11, 25 + Math.round(Math.sin(t * 0.8 + i) * 1.5) + (i % 2 ? 3 : -2), 3, COLORS[c][0]));
  if (!TH.round) R(29, 10, 2, 30, PAL.metal);
  R(60, 8, 26, 36, PAL.accent); R(61, 9, 24, 34, '#0d0a33');
  for (const [c, x0] of [['red', 62], ['blue', 70], ['yellow', 78]]) for (const p of d.starPos[c]) R(x0 + (p.x / 4 | 0), 11 + (p.y * 0.62 | 0), 1, 1, COLORS[c][0]);
  R(92, 8, 22, 16, PAL.accent); R(93, 9, 20, 14, '#07061a');
  if (F.clockOn) digits(`${d.clockShown.slice(0, 2)}:${d.clockShown.slice(2)}`, 94, 13, '#ff5b5b');
  else if (Math.floor(t * 2) % 2) digits('--:--', 94, 13, '#5a3040');
  R(93, 28, 20, 18, PAL.wood2); R(95, 30, 16, 14, '#ffd8a8');
  R(99, 35, 8, 6, '#7dff8a'); R(99, 33, 2, 2, '#7dff8a'); R(105, 33, 2, 2, '#7dff8a'); R(100, 37, 1, 1, '#07061a'); R(105, 37, 1, 1, '#07061a');
  R(6, 48, 22, 14, PAL.metal); R(8, 50, 18, 10, F.vent ? '#07061a' : PAL.trim);
  if (!F.vent) { for (let y = 51; y < 60; y += 2) R(8, y, 18, 1, PAL.line); for (const [x, y] of [[7, 49], [26, 49], [7, 60], [26, 60]]) R(x, y, 1, 1, '#ffe14d'); }
  else if (!has('battery')) R(14, 54, 5, 3, '#7dff8a');
  R(54, 50, 14, 12, PAL.trim); disc(61, 56, 4, Math.floor(t * 3) % 2 ? '#ff4f6a' : '#c0304a'); R(59, 55, 4, 1, '#ffd0d8');
  doorShape(89, 50, 26, 72, S.room > 1, t);
  R(80, 70, 8, 14, PAL.metal); for (let i = 0; i < 6; i++) R(81 + (i % 2) * 4, 72 + ((i / 2) | 0) * 4, 2, 2, '#07061a');
  R(4, 86, 40, 4, PAL.wood); R(6, 90, 3, 22, PAL.wood); R(39, 90, 3, 22, PAL.wood);
  R(10, 64, 26, 20, PAL.metal); R(12, 66, 22, 15, F.pc ? '#0d3a24' : '#05041a'); R(21, 84, 4, 2, PAL.metal);
  if (F.pc) { for (let i = 0; i < 4; i++) R(14, 68 + i * 3, 8 + ((i * 5) % 10), 1, '#7dff8a'); }
  else if (Math.floor(t * 2) % 2) R(14, 68, 3, 1, '#7dff8a');
  R(44, 82, 22, 32, PAL.wood); R(46, 84, 18, 13, PAL.wood2); R(46, 99, 18, 13, PAL.wood2);
  if (F.drawer) R(46, 84, 18, 4, '#3a2410');
  d.lockOrder.forEach((c, i) => R(50 + i * 4, 90, 2, 2, COLORS[c][0]));
  R(53, 106, 4, 1, '#3a2410');
  R(66, 98, 20, 22, '#7a7f9a'); R(68, 100, 16, 18, F.safe ? '#202436' : '#5c6178');
  if (!F.safe) { disc(76, 109, 3, '#c9cde0'); R(76, 106, 1, 3, '#202436'); }
  R(2, 112, 60, 22, '#e8e2ff'); R(2, 112, 14, 10, '#ffffff'); R(16, 116, 46, 18, PAL.bedA); for (let x = 18; x < 62; x += 6) R(x, 116, 2, 18, PAL.bedB);
  R(2, 134, 60, 8, '#05041a'); R(3, 134, 2, 8, PAL.wood); R(59, 134, 2, 8, PAL.wood);
  if (F.memo) R(26, 137, 6, 3, '#3a3460');
  R(68, 138, 14, 9, PAL.wood2); R(70, 132, 2, 6, '#3fae58'); R(77, 130, 2, 8, '#3fae58');
  disc(74, 128, 5, '#7dff8a'); const look = Math.floor(t * 0.5) % 2;
  R(71 + look, 127, 2, 2, '#ffffff'); R(76 + look, 127, 2, 2, '#ffffff'); R(72 + look, 128, 1, 1, '#07061a'); R(77 + look, 128, 1, 1, '#07061a');
}
function drawRoom2(t) {
  const d = ROOM.r2;
  // 책장
  R(4, 8, 36, 54, PAL.wood); for (let y = 10; y < 60; y += 13) R(6, y, 32, 11, '#2a1a10');
  let bx = 7;
  d.books.forEach(b => { R(bx, 11, 5, 10, COLORS[b.c][0]); R(bx, 13, 5, 1, '#00000055'); bx += 6; });
  for (let row = 1; row < 4; row++) for (let i = 0; i < 6; i++) R(7 + i * 5, 11 + row * 13 + (i % 2), 4, 10 - (i % 2), ['#6a5a8a', '#8a6a4a', '#4a6a5a'][(i + row) % 3]);
  // 수조
  R(46, 26, 32, 28, PAL.metal); R(48, 28, 28, 24, '#1a5a8a'); R(48, 28, 28, 3, '#3a8aba');
  d.fish.forEach((f, i) => { const fx = 51 + (i % 2) * 12 + Math.round(Math.sin(t * 1.5 + i) * 2), fy = 33 + ((i / 2) | 0) * 9; R(fx, fy, 5, 3, COLORS[f.c][0]); R(f.right ? fx - 2 : fx + 5, fy, 2, 3, COLORS[f.c][0]); R(f.right ? fx + 3 : fx + 1, fy, 1, 1, '#07061a'); });
  for (let i = 0; i < 3; i++) R(70, 50 - ((t * 10 + i * 7) % 20) | 0, 1, 1, '#bfe8ff');
  R(44, 54, 36, 3, PAL.wood);
  // 퓨즈 상자, 스위치 패널
  R(82, 10, 14, 20, '#7a7f9a'); R(84, 12, 10, 16, F.power ? '#2a3a2a' : '#3a3a4a'); R(87, 15, 4, 2, F.power ? '#7dff8a' : '#ff4f6a');
  if (F.power) R(87, 19, 4, 6, '#ffe14d');
  R(100, 10, 16, 30, PAL.metal); d.panelOrder.forEach((c, i) => { R(103, 13 + i * 7, 2, 2, COLORS[c][0]); const on = F.panel ? d.switches[i] : (S.sw ? S.sw[i] : false); R(107, 12 + i * 7, 6, 4, '#202436'); R(on ? 110 : 107, 12 + i * 7, 3, 4, on ? '#7dff8a' : '#9aa0d8'); });
  // 책상 + 메모
  R(42, 70, 34, 4, PAL.wood); R(44, 74, 3, 20, PAL.wood); R(71, 74, 3, 20, PAL.wood);
  R(52, 64, 14, 6, '#fff6d8'); R(54, 66, 8, 1, '#8a7a6a'); R(54, 68, 6, 1, '#8a7a6a');
  // 프린터 + 카드 리더 + 문
  R(74, 66, 16, 20, '#c9cde0'); R(76, 70, 12, 4, '#202436'); R(77, 82, 10, 2, F.panel ? '#7dff8a' : '#5c6178');
  if (F.panel && !has('card')) R(78, 62, 8, 5, PAL.accent);
  doorShape(99, 48, 20, 74, S.room > 2, t);
  R(92, 74, 6, 12, '#202436'); R(93, 76, 4, 3, F.card ? '#7dff8a' : (Math.floor(t * 2) % 2 ? '#ff4f6a' : '#5a2030'));
  // 캐비닛 (화살표 자물쇠)
  R(4, 68, 26, 52, PAL.wood2); R(6, 70, 22, 48, PAL.wood); R(16, 70, 1, 48, '#2a1a10');
  R(12, 88, 10, 8, '#c9cde0'); R(16, 89, 2, 2, '#202436'); R(14, 92, 2, 2, '#202436'); R(18, 92, 2, 2, '#202436'); R(16, 94, 2, 1, '#202436');
  if (F.cabinet) R(17, 70, 11, 48, '#1a1010');
  // 상자
  R(42, 98, 28, 22, PAL.wood); R(42, 98, 28, 7, PAL.wood2); R(42, 104, 28, 2, PAL.metal);
  if (F.chest) R(44, 94, 24, 4, '#2a1a10'); else { R(53, 104, 6, 6, PAL.metal); R(55, 106, 2, 2, '#202436'); }
  // 마스코트
  const bob = Math.floor(t * 2) % 2;
  R(76, 102 - bob, 14, 14, '#c9cde0'); R(78, 105 - bob, 3, 3, '#07061a'); R(85, 105 - bob, 3, 3, '#07061a'); R(80, 111 - bob, 6, 1, '#07061a');
  R(77, 116, 4, 6, '#9aa0d8'); R(85, 116, 4, 6, '#9aa0d8');
  // 카펫
  R(24, 124, 76, 22, PAL.rug); R(26, 126, 72, 18, PAL.rug); for (let x = 26; x < 98; x += 4) R(x, 145, 2, 2, '#e8e2ff');
  R(28, 128, 68, 1, '#ffffff22'); R(28, 141, 68, 1, '#ffffff22');
  if (F.rug) { g.fillStyle = '#c08cff'; for (let i = 0; i < 5; i++) R(32 + i * 13, 133, 6, 4, '#c08cff'); }
}
function drawRoom3(t) {
  const d = ROOM.r3;
  // 큰 창
  R(10, 6, 100, 34, PAL.metal); R(12, 8, 96, 30, PAL.glass);
  for (let i = 0; i < 30; i++) { const sx = 12 + ((i * 37 + Math.floor(t * 6)) % 96), sy = 9 + ((i * 17) % 28); R(sx, sy, 1, 1, i % 4 ? '#8a8ad8' : '#ffffff'); }
  disc(90, 24, 8, COLORS[d.mapPlanets[d.target]][0]); R(82, 24, 17, 1, '#ffffff55');
  // 지도
  R(4, 46, 32, 34, '#e8dcb8'); R(6, 48, 28, 30, '#d8c8a0');
  d.mapPlanets.forEach((c, i) => { const px = 11 + (i % 2) * 14, py = 54 + ((i / 2) | 0) * 13; disc(px, py, 3, COLORS[c][0]); if (i === d.target) { R(px - 3, py - 3, 1, 1, '#c0304a'); R(px + 3, py + 3, 1, 1, '#c0304a'); R(px + 3, py - 3, 1, 1, '#c0304a'); R(px - 3, py + 3, 1, 1, '#c0304a'); } });
  // 보조 모니터
  R(42, 46, 28, 20, PAL.metal); R(44, 48, 24, 14, '#05041a');
  for (let i = 0; i < 4; i++) R(46 + i * 6, 53, 3, 3, Math.floor(t * 2 + i) % 3 ? '#7dff8a' : '#2a6a3a');
  // 무전기
  R(76, 50, 20, 20, '#5c6178'); R(78, 52, 16, 6, F.radio ? '#7dff8a' : '#202436'); disc(82, 64, 3, '#c9cde0'); disc(90, 64, 3, '#c9cde0'); R(93, 44, 1, 6, '#c9cde0');
  // 코트걸이
  R(108, 44, 2, 52, PAL.wood); R(102, 44, 14, 2, PAL.wood);
  if (!has('cipher')) { R(102, 48, 14, 30, '#6a3a3a'); R(104, 60, 4, 4, '#4a2a2a'); } else { R(102, 48, 14, 30, '#5a3030'); }
  // 콘솔
  R(28, 86, 66, 20, '#5c6178'); R(30, 88, 62, 16, '#3a3f58');
  R(33, 89, 18, 12, '#202436'); for (let i = 0; i < 9; i++) R(35 + (i % 3) * 5, 90 + ((i / 3) | 0) * 4, 3, 2, F.console ? '#7dff8a' : '#9aa0d8');
  R(53, 89, 16, 12, '#202436'); d.launch.forEach((c, i) => disc(57 + i * 4, 95, 1, Math.floor(t * 3 + i) % 2 ? '#ffffff' : '#9aa0d8'));
  R(71, 89, 18, 12, F.console ? '#1a1a28' : '#4a4f68'); R(78, 94, 4, 2, PAL.accent);
  // 빨간 버튼
  R(10, 104, 10, 14, '#3a3f58'); disc(15, 100, 5, Math.floor(t * 4) % 2 ? '#ff2a4a' : '#c0102a'); R(13, 98, 3, 1, '#ffd0d8');
  // 의자
  R(50, 108, 22, 16, '#3a2f8a'); R(52, 110, 18, 12, '#4a3fa0'); R(58, 124, 6, 10, '#202436'); R(52, 134, 18, 2, '#202436');
}
function drawRoom(t) {
  base(t);
  if (S.room === 1) drawRoom1(t); else if (S.room === 2) drawRoom2(t); else drawRoom3(t);
  if (flash && t - flash.t < 0.35) {
    g.strokeStyle = Math.floor((t - flash.t) * 16) % 2 ? '#ffe14d' : '#ff4fd8'; g.lineWidth = 1;
    g.strokeRect(flash.x + 0.5, flash.y + 0.5, flash.w - 1, flash.h - 1);
  }
  if (S.shake > 0) { S.shake -= 0.016; g.fillStyle = `rgba(255,40,60,${Math.min(0.35, S.shake)})`; g.fillRect(0, 0, RW, RH); }
}

// ---------- 조사하기 ----------
let trollN = 0;
room.addEventListener('click', e => {
  if (!S.started || S.done) return;
  const r = room.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * RW, y = (e.clientY - r.top) / r.height * RH;
  const s = SPOTS[S.room].find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
  if (!s) { say(pick(Math.random, ['여긴 그냥 벽이에요.', '아무것도 없어요.', '바닥이 차가워요.', '먼지만 날려요.', '여기 말고요. 진짜로.'])); return; }
  flash = { ...s, t: tNow }; sfx('click');
  inspect(s.id);
});
function inspect(id) {
  const d1 = ROOM.r1;
  if (S.room === 1) switch (id) {
    case 'window': case 'poster': case 'frame': case 'pc': case 'keypad': return open(id);
    case 'clock':
      if (!F.clockOn && has('battery')) { F.clockOn = true; renderInv(); saveRun(); sfx('open'); say(`${iname('battery')}을(를) 넣었더니 ${nm('clock')}가 켜졌어요!`, 'good'); }
      return open('clock');
    case 'vent':
      if (F.vent) return open('ventnote');
      if (has('driver')) { F.vent = true; renderInv(); give('battery', `나사를 풀었더니… ${nm('vent')} 안에서 ${iname('battery')}과(와) 쪽지 한 장 발견!`); setTimeout(() => open('ventnote'), 400); return; }
      return say(`${nm('vent')}이(가) 나사 4개로 꽉 조여 있어요. 손으로는 안 돼요.`);
    case 'exit': return troll(10);
    case 'door': return (say(`${nm('door')}은(는) 꿈쩍도 안 해요. 옆에 ${nm('keypad')}이(가) 있어요.`), open('keypad'));
    case 'drawer': return F.drawer ? say('빈 서랍이에요. 먼지 한 톨과 누군가의 양말 한 짝.') : open('drawer');
    case 'safe': return F.safe ? say(`${nm('safe')}은(는) 비어 있어요.`) : open('safe');
    case 'bed':
      if (F.memo) return say(`${nm('bed')} 밑은 이미 봤어요. 거미가 이사 갔어요.`);
      if (has('flash')) { F.memo = true; give('memo', `${iname('flash')}(으)로 ${nm('bed')} 밑을 비추니… 쪽지 📝 발견!`); return open('memo'); }
      return say(`${nm('bed')} 밑이 너무 어두워서 하나도 안 보여요. 빛이 있으면 좋을 텐데…`);
    case 'plant': return say(TH.troll.plant[trollN++ % TH.troll.plant.length], 'troll');
  }
  if (S.room === 2) switch (id) {
    case 'shelf': case 'note': case 'tank': return open(id);
    case 'fusebox':
      if (F.power) return say(`${nm('fusebox')}에 전기가 잘 흐르고 있어요. 지지직.`);
      if (has('fuse')) { F.power = true; renderInv(); saveRun(); sfx('open'); return say(`${iname('fuse')}을(를) 꽂았더니 불이 들어왔어요! ${nm('panel')}이(가) 켜졌어요.`, 'good'); }
      return say(`${nm('fusebox')}을(를) 열어보니 ${iname('fuse')} 꽂는 자리가 비어 있어요.`);
    case 'panel': return F.power ? (F.panel ? say('스위치는 이미 맞춰 놨어요.') : open('panel')) : say(`${nm('panel')}에 전기가 안 들어와요. 어딘가 전원이 끊긴 것 같아요.`);
    case 'printer':
      if (!F.panel) return say(`${nm('printer')}이(가) 꺼져 있어요. "스위치 인증 필요"라고 적혀 있어요.`);
      if (!has('card')) return give('card', `${nm('printer')}에서 ${iname('card')}이(가) 출력됐어요!`);
      return say(`${nm('printer')}: "카드는 1인 1장입니다."`);
    case 'reader': case 'door':
      if (has('card')) { F.card = true; sfx('open'); return nextRoom(); }
      return say(`${nm('door')}… 아니 이 문은 ${iname('card')}로만 열려요. ${nm('reader')}에 빨간 불이 깜빡여요.`);
    case 'cabinet': return F.cabinet ? say(`${nm('cabinet')}은(는) 비어 있어요.`) : open('cabinet');
    case 'chest': return F.chest ? say(`${nm('chest')}은(는) 비어 있어요.`) : open('chest');
    case 'rug':
      if (F.rug) return open('rug');
      if (has('uv')) { F.rug = true; renderInv(); saveRun(); sfx('open'); say(`${iname('uv')}(으)로 비추자 ${nm('rug')}에 숨겨진 화살표가 나타났어요!`, 'good'); return open('rug'); }
      return say(`평범한 ${nm('rug')}… 같은데, 뭔가 지워진 자국이 있어요.`);
    case 'mascot': {
      S.mascotN++;
      if (S.mascotN % 7 === 0) return say(`${nm('mascot')}: "…자, 공짜 힌트다. ${hintText()}"`, 'good');
      return say(TH.troll.mascot[(S.mascotN - 1) % TH.troll.mascot.length], 'troll');
    }
  }
  if (S.room === 3) switch (id) {
    case 'map': case 'screen': case 'radio': case 'console': return open(id);
    case 'view': return say(`${nm('view')} 밖으로 목적지가 보여요. ${cn(ROOM.r3.mapPlanets[ROOM.r3.target])}색으로 빛나고 있어요.`);
    case 'coat':
      if (!has('cipher')) return give('cipher', `${nm('coat')} 주머니에서 ${iname('cipher')} 🧾 발견! (아이템을 누르면 다시 볼 수 있어요)`);
      return say(`${nm('coat')} 주머니엔 이제 사탕 껍질뿐이에요.`);
    case 'glovebox':
      if (has('key')) return say(`${nm('glovebox')}은(는) 비어 있어요.`);
      return say(`${nm('glovebox')}이(가) 잠겨 있어요. ${nm('console')}과(와) 연결된 것 같아요.`);
    case 'launch':
      if (!has('key')) return say(`${nm('launch')}에 열쇠 구멍이 비어 있어요.`);
      return open('launch');
    case 'red': return troll(15);
    case 'chair': return say(pick(Math.random, ['의자에 앉아봤어요. 푹신하다. …지금 앉아 있을 때가 아니에요!', '의자가 빙글빙글 돌아요. 어지러워요.', '의자 밑에 껌이 붙어 있어요. 우웩.']));
  }
}
function troll(sec) {
  S.trolls++; S.penalty += sec; sfx('troll'); S.shake = 0.6; saveRun();
  const lines = [`속았쥬? 킹받쥬? 🤪 (+${sec}초)`, `진짜라며!! …라고 할 줄 알았쥬? (+${sec}초)`, `버튼이 웃고 있어요. 또 누를 거예요? (+${sec}초)`, `이쯤 되면 일부러 누르는 거쥬? (+${sec}초)`];
  say(lines[Math.min(S.trolls - 1, lines.length - 1)], 'troll');
  room.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 240, iterations: 2 });
}

// ---------- 가까이 보기 ----------
const zoom = $('zoom'), zbody = $('zoom-body');
zoom.addEventListener('click', e => { if (e.target === zoom || e.target.closest('[data-close]')) zoom.hidden = true; });
addEventListener('keydown', e => { if (e.key === 'Escape') zoom.hidden = true; });
function zc(w = 96, h = 64) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'zcanvas'; return [c, c.getContext('2d')]; }
const P = (txt, cls = '') => { const p = document.createElement('p'); p.className = 'zt ' + cls; p.innerHTML = josa(txt); return p; };
const dot = c => `<i class="cdot" style="background:${COLORS[c][0]}"></i>`;
function open(kind) {
  zbody.textContent = '';
  const V = VIEWS[kind]; $('zoom-title').textContent = V.title();
  V.build(zbody);
  for (const n of zbody.querySelectorAll('.screen small')) n.innerHTML = josa(n.innerHTML);
  zoom.hidden = false;
}
function pline(x, a, b, c) {
  x.fillStyle = c; const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 0; i <= n; i += 2) x.fillRect(Math.round(a.x + (b.x - a.x) * i / n), Math.round(a.y + (b.y - a.y) * i / n), 1, 1);
}
// 숫자/문자 다이얼 자물쇠
function dialLock(el, { labels, chars, answer, name, onOk }) {
  const box = document.createElement('div'); box.className = 'dials';
  const vals = labels.map(() => 0);
  const check = () => {
    const v = vals.map(i => chars[i]).join('');
    if (v !== answer) return;
    sfx('open'); zoom.hidden = true; onOk();
  };
  labels.forEach((lab, i) => {
    const d = document.createElement('div'); d.className = 'dial';
    d.innerHTML = `${lab}<button type="button" aria-label="올리기">▲</button><b>${chars[0]}</b><button type="button" aria-label="내리기">▼</button>`;
    const [up, dn] = d.querySelectorAll('button'), b = d.querySelector('b');
    const set = v => { if (locked(name)) return; vals[i] = (v + chars.length) % chars.length; b.textContent = chars[vals[i]]; sfx('click'); check(); };
    up.onclick = () => set(vals[i] + 1); dn.onclick = () => set(vals[i] - 1);
    box.append(d);
  });
  el.append(box);
}
// 버튼을 순서대로 누르는 자물쇠 (색, 화살표, 숫자)
function seqLock(el, { buttons, answer, name, onOk, failMsg, cls = 'colors', showDots = true }) {
  const dots = document.createElement('div'); dots.className = 'dots';
  dots.innerHTML = '<i></i>'.repeat(answer.length);
  const grid = document.createElement('div'); grid.className = cls;
  const seq = [];
  for (const btn of buttons) {
    const b = document.createElement('button'); b.type = 'button';
    if (btn.color) b.style.background = btn.color; else b.textContent = btn.label;
    b.setAttribute('aria-label', btn.aria || btn.label || btn.v);
    b.onclick = () => {
      if (locked(name)) return;
      seq.push(btn.v); sfx('click');
      const dd = dots.children[seq.length - 1]; if (btn.color) dd.style.background = btn.color; else { dd.textContent = btn.label; dd.className = 'txt'; }
      if (seq.length < answer.length) return;
      if (seq.join('|') === answer.join('|')) { sfx('open'); zoom.hidden = true; onOk(); return; }
      wrong(name, failMsg);
      setTimeout(() => { seq.length = 0; for (const d of dots.children) { d.style.background = ''; d.textContent = ''; d.className = ''; } }, 400);
    };
    grid.append(b);
  }
  if (showDots) el.append(dots);
  el.append(grid);
}
function keypad(el, { answer, name, onOk, failMsg }) {
  const sc = document.createElement('div'); sc.className = 'screen'; sc.textContent = '_'.repeat(answer.length);
  const keys = document.createElement('div'); keys.className = 'keys';
  let v = '';
  const show = () => { sc.className = 'screen'; sc.textContent = (v + '_'.repeat(answer.length)).slice(0, answer.length); };
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = k;
    b.onclick = () => {
      sfx('click');
      if (k === 'C') v = '';
      else if (k === 'OK') {
        if (locked(name)) return;
        if (v === answer) { zoom.hidden = true; return onOk(); }
        sc.className = 'screen bad'; sc.textContent = 'ERROR'; v = '';
        return wrong(name, failMsg);
      } else if (v.length < answer.length) v += k;
      show();
    };
    keys.append(b);
  }
  el.append(sc, keys);
}
const VIEWS = {
  // ----- 방 1 -----
  window: { title: () => nm('window'), build(el) {
    const [c, x] = zc(96, 48); x.fillStyle = PAL.glass; x.fillRect(0, 0, 96, 48);
    for (let i = 0; i < 40; i++) { x.fillStyle = i % 5 ? '#6a6aa8' : '#ffffff'; x.fillRect((i * 53) % 96, (i * 29) % 48, 1, 1); }
    ROOM.r1.planets.forEach((k, i) => { disc(14 + i * 22, 24 + (i % 2 ? 5 : -4), 7, COLORS[k][0], x); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(14 + i * 22, 17 + (i % 2 ? 5 : -4), 8, 15); });
    el.append(c, P('밖에 동그란 것 4개가 나란히 떠 있어요. 색깔이 다 달라요.', 'dim'));
  } },
  poster: { title: () => nm('poster'), build(el) {
    const [c, x] = zc(96, 56); x.fillStyle = '#0d0a33'; x.fillRect(0, 0, 96, 56);
    ['red', 'blue', 'yellow'].forEach((k, i) => {
      const ox = 4 + i * 31, pts = ROOM.r1.starPos[k].map(p => ({ x: ox + p.x, y: p.y }));
      for (let j = 1; j < pts.length; j++) pline(x, pts[j - 1], pts[j], 'rgba(200,200,255,.35)');
      for (const p of pts) { x.fillStyle = COLORS[k][0]; x.fillRect(p.x - 1, p.y, 3, 1); x.fillRect(p.x, p.y - 1, 1, 3); }
    });
    el.append(c, P('"세 별자리" 그림. 빨강, 파랑, 노랑 별자리가 그려져 있어요.', 'dim'));
  } },
  frame: { title: () => nm('frame'), build(el) {
    const [c, x] = zc(64, 56); x.fillStyle = PAL.wood2; x.fillRect(0, 0, 64, 56); x.fillStyle = '#ffd8a8'; x.fillRect(4, 4, 56, 40);
    const cat = ['..y......y..', '...y....y...', '.gg......gg.', '.gggggggggg.', 'ggewggggewgg', 'ggeeggggeegg', 'gggggnnggggg', '.gggggggggg.', '..g.g..g.g..'];
    const pal = { y: '#ffe14d', g: '#7dff8a', e: '#07061a', w: '#ffffff', n: '#ff4fd8' };
    cat.forEach((row, yy) => [...row].forEach((ch, xx) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(14 + xx * 3, 12 + yy * 3, 3, 3); } }));
    x.fillStyle = '#7a4a26'; x.fillRect(10, 47, 44, 7);
    el.append(c, P(`아래 이름표: <b>♥ 세상에서 제일 좋아하는 ${ROOM.r1.pet} ♥</b>`));
  } },
  clock: { title: () => nm('clock'), build(el) {
    const sc = document.createElement('div'); sc.className = 'screen' + (F.clockOn ? '' : ' bad');
    const cs = ROOM.r1.clockShown; sc.textContent = F.clockOn ? `${cs.slice(0, 2)}:${cs.slice(2)}` : '--:--';
    el.append(sc, P(F.clockOn ? '시계가 이 시간에서 멈춰 있어요. 그런데… 이 시계, 믿어도 될까요?' : `꺼져 있어요. 뒤에 ${iname('battery')} 넣는 곳이 비어 있어요.`, 'dim'));
  } },
  memo: { title: () => '구겨진 쪽지', build(el) {
    el.append(P('"비밀번호 까먹을까 봐 적어둠.<br><b>비번 = 내가 세상에서 제일 좋아하는 것의 이름을 거꾸로!</b> (영어 대문자)<br>p.s. 사람 아님 ㅋ"'));
  } },
  ventnote: { title: () => `${nm('vent')} 속 쪽지`, build(el) {
    el.append(P(`"${nm('clock')}가 고장 나서 <b>${ROOM.r1.offset}시간 빨라요</b>. 진짜 시간으로 문을 열 것! (분은 그대로)"`));
  } },
  drawer: { title: () => `${nm('drawer')} 자물쇠`, build(el) {
    el.append(P('숫자 3개짜리 자물쇠. 각 칸 위에 <b>색 점</b>이 찍혀 있어요.', 'dim'));
    dialLock(el, { labels: ROOM.r1.lockOrder.map(c => `<i style="background:${COLORS[c][0]}"></i>`), chars: '0123456789', answer: ROOM.r1.drawerCode, name: 'drawer',
      onOk: () => { F.drawer = true; give('flash', `찰칵! 서랍이 열렸어요. 안에서 ${iname('flash')} 발견!`); } });
  } },
  pc: { title: () => nm('pc'), build(el) {
    const sc = document.createElement('div'); sc.className = 'screen';
    const done = () => { sc.className = 'screen'; sc.innerHTML = `ACCESS OK<small>📂 금고_비밀.txt<br>"${nm('safe')}은(는) ${nm('window')} 밖 색깔을 <b>${ROOM.r1.fromRight ? '오른쪽' : '왼쪽'}부터</b> 순서대로."<br>📂 바이러스.exe … 열지 마세요 (진짜)</small>`; };
    if (F.pc) { done(); el.append(sc); return; }
    sc.textContent = 'PASSWORD?';
    const f = document.createElement('form'); f.className = 'pcform';
    f.innerHTML = '<input id="pw" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="비밀번호 입력"><button type="submit" class="primary">확인</button>';
    f.onsubmit = e => {
      e.preventDefault();
      if (locked('pc')) return;
      const v = f.querySelector('input').value.trim().toUpperCase();
      if (v === [...ROOM.r1.pet].reverse().join('')) { F.pc = true; saveRun(); sfx('open'); done(); f.remove(); say(`${nm('pc')}이(가) 열렸어요! ${nm('safe')} 단서가 보여요.`, 'good'); return; }
      sc.className = 'screen bad'; sc.innerHTML = `WRONG<small>${v === ROOM.r1.pet ? '아깝다! 근데 쪽지에 뭐라고 써 있었더라?' : pick(Math.random, ['비번 틀림. 혹시 1234 눌렀쥬?', '땡! 비웃음 소리가 들려요. 😏', '틀렸어요. 쪽지를 다시 읽어볼까요?'])}</small>`;
      wrong('pc', '비밀번호가 틀렸어요.');
    };
    el.append(sc, f);
    setTimeout(() => f.querySelector('input').focus(), 50);
  } },
  safe: { title: () => nm('safe'), build(el) {
    el.append(P('색깔 버튼 6개. <b>4번</b> 눌러야 열려요.', 'dim'));
    seqLock(el, { buttons: CK.map(k => ({ v: k, color: COLORS[k][0], aria: cn(k) })), answer: ROOM.r1.safeCode, name: 'safe', failMsg: '삐빅! 틀렸어요.',
      onOk: () => { F.safe = true; give('driver', `띠리링! ${nm('safe')}이(가) 열렸어요. 안에서 ${iname('driver')} 발견!`); } });
  } },
  keypad: { title: () => nm('keypad'), build(el) {
    el.append(P('숫자 4자리를 넣으면 문이 열려요.', 'dim'));
    keypad(el, { answer: ROOM.r1.doorCode, name: 'door1', failMsg: pick(Math.random, ['문이 "응 아니야"라고 했어요.', '틀렸어요. 문이 비웃은 것 같아요.']), onOk: () => { sfx('open'); nextRoom(); } });
  } },
  // ----- 방 2 -----
  shelf: { title: () => nm('shelf'), build(el) {
    const ul = document.createElement('ul'); ul.className = 'books';
    for (const b of ROOM.r2.books) { const li = document.createElement('li'); li.innerHTML = `<i style="background:${COLORS[b.c][0]}"></i><span></span>`; li.querySelector('span').textContent = TITLES[b.letter]; ul.append(li); }
    el.append(P('맨 윗칸에 색깔 책 다섯 권이 꽂혀 있어요. 나머지는 다 먼지투성이.', 'dim'), ul);
  } },
  note: { title: () => nm('note'), build(el) {
    el.append(P(`"상자 비밀번호는 책 제목 첫 글자!<br>순서: <b>${ROOM.r2.order.map(c => `${dot(c)}${cn(c)}`).join(' → ')}</b><br>p.s. 책 한 권은 내가 그냥 꽂아둔 거임"`));
  } },
  chest: { title: () => `${nm('chest')} 자물쇠`, build(el) {
    el.append(P('알파벳 4글자 자물쇠예요.', 'dim'));
    dialLock(el, { labels: ['', '', '', ''], chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', answer: ROOM.r2.word, name: 'chest',
      onOk: () => { F.chest = true; give('uv', `${nm('chest')}이(가) 열렸어요! 안에 ${iname('uv')}이(가) 들어 있어요.`); } });
  } },
  rug: { title: () => nm('rug'), build(el) {
    const sc = document.createElement('div'); sc.className = 'screen uv'; sc.textContent = [...ROOM.r2.arrows].join(' ');
    el.append(P(`${iname('uv')} 빛 아래 보라색 화살표가 나타났어요.`, 'dim'), sc, P('"이 방향을 기억해. 찬장이 열린다."', 'dim'));
  } },
  cabinet: { title: () => `${nm('cabinet')} 자물쇠`, build(el) {
    el.append(P('화살표 버튼이 달린 자물쇠. <b>5번</b> 눌러야 해요.', 'dim'));
    seqLock(el, { buttons: ARROWS.map(a => ({ v: a, label: a })), answer: [...ROOM.r2.arrows], name: 'cabinet', failMsg: '철컥! 안 열려요.', cls: 'colors arrows',
      onOk: () => { F.cabinet = true; give('fuse', `${nm('cabinet')}이(가) 열렸어요! 안에서 ${iname('fuse')} 발견!`); } });
  } },
  tank: { title: () => nm('tank'), build(el) {
    const [c, x] = zc(96, 48); x.fillStyle = '#1a5a8a'; x.fillRect(0, 0, 96, 48); x.fillStyle = '#3a8aba'; x.fillRect(0, 0, 96, 4);
    ROOM.r2.fish.forEach((f, i) => {
      const fx = 10 + (i % 2) * 46, fy = 10 + ((i / 2) | 0) * 20, col = COLORS[f.c][0];
      x.fillStyle = col; x.fillRect(fx, fy, 18, 9); x.fillRect(f.right ? fx - 6 : fx + 18, fy - 2, 6, 13);
      x.fillStyle = '#07061a'; x.fillRect(f.right ? fx + 13 : fx + 3, fy + 2, 2, 2);
    });
    el.append(c, P('물고기 4마리가 각자 다른 쪽을 보고 있어요.', 'dim'));
  } },
  panel: { title: () => nm('panel'), build(el) {
    el.append(P('스위치마다 색 점이 있고, 옆에 작은 그림: <b>🐟 오른쪽을 보면 ON, 왼쪽을 보면 OFF</b>', 'dim'));
    S.sw = S.sw || ROOM.r2.panelOrder.map(() => false);
    const box = document.createElement('div'); box.className = 'switches';
    ROOM.r2.panelOrder.forEach((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sw' + (S.sw[i] ? ' on' : '');
      b.innerHTML = `<i style="background:${COLORS[c][0]}"></i><span>${S.sw[i] ? 'ON' : 'OFF'}</span>`;
      b.onclick = () => { S.sw[i] = !S.sw[i]; b.classList.toggle('on', S.sw[i]); b.querySelector('span').textContent = S.sw[i] ? 'ON' : 'OFF'; sfx('click'); };
      box.append(b);
    });
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'primary'; ok.textContent = '확인';
    ok.onclick = () => {
      if (locked('panel')) return;
      if (S.sw.every((v, i) => v === ROOM.r2.switches[i])) { F.panel = true; saveRun(); sfx('open'); zoom.hidden = true; say(`위잉~ ${nm('printer')}이(가) 움직이기 시작했어요!`, 'good'); return; }
      wrong('panel', '지지직! 스위치가 틀렸어요.');
    };
    el.append(box, ok);
  } },
  // ----- 방 3 -----
  cipher: { title: () => iname('cipher'), build(el) {
    const tb = document.createElement('div'); tb.className = 'cipher';
    for (const s of SYMS) { const d = document.createElement('div'); d.innerHTML = `<b>${s}</b><span>${ROOM.r3.cipher[s]}</span>`; tb.append(d); }
    el.append(P('기호마다 숫자가 하나씩 적혀 있어요.', 'dim'), tb);
  } },
  screen: { title: () => nm('screen'), build(el) {
    const sc = document.createElement('div'); sc.className = 'screen sym'; sc.textContent = ROOM.r3.screen.join(' ');
    el.append(sc, P(`"${nm('console')} 비밀번호. 기호를 아는 사람만 읽을 수 있음."`, 'dim'));
  } },
  console: { title: () => nm('console'), build(el) {
    if (F.console) return el.append(P(`${nm('console')}은(는) 이미 열려 있어요.`, 'dim'));
    el.append(P('숫자 4자리 비밀번호.', 'dim'));
    keypad(el, { answer: ROOM.r3.code, name: 'console', failMsg: '삐-! 틀렸어요.', onOk: () => { F.console = true; sfx('open'); give('key', `딸깍! ${nm('glovebox')}이(가) 열리면서 ${iname('key')}이(가) 떨어졌어요!`); } });
  } },
  map: { title: () => nm('map'), build(el) {
    const [c, x] = zc(96, 56); x.fillStyle = '#d8c8a0'; x.fillRect(0, 0, 96, 56);
    const d = ROOM.r3;
    d.mapPlanets.forEach((k, i) => {
      const px = 18 + (i % 2) * 48, py = 14 + ((i / 2) | 0) * 26;
      disc(px, py, 7, COLORS[k][0], x);
      if (i === d.target) { x.fillStyle = '#c0304a'; for (let j = -9; j <= 9; j++) { x.fillRect(px + j, py + j, 2, 2); x.fillRect(px + j, py - j, 2, 2); } }
    });
    const legend = document.createElement('p'); legend.className = 'zt';
    legend.innerHTML = '주파수표: ' + d.mapPlanets.map((k, i) => `${dot(k)}${d.freqs[i]}`).join(' &nbsp; ');
    el.append(c, P('빨간 X 표시가 된 곳이 목적지래요.', 'dim'), legend);
  } },
  radio: { title: () => nm('radio'), build(el) {
    if (F.radio) { el.append(radioMsg()); return; }
    let v = 50;
    const sc = document.createElement('div'); sc.className = 'screen'; sc.textContent = 'CH 50';
    const row = document.createElement('div'); row.className = 'tuner';
    for (const [lab, dv] of [['-10', -10], ['-1', -1], ['+1', 1], ['+10', 10]]) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = lab;
      b.onclick = () => { v = Math.max(20, Math.min(99, v + dv)); sc.textContent = 'CH ' + v; sfx('click'); };
      row.append(b);
    }
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'primary'; ok.textContent = '맞추기';
    ok.onclick = () => {
      if (locked('radio')) return;
      if (v === ROOM.r3.freq) { F.radio = true; saveRun(); sfx('open'); el.textContent = ''; el.append(radioMsg()); return; }
      sc.className = 'screen bad'; sc.textContent = '지지직…'; wrong('radio', pick(Math.random, ['지지직… 옆집 라디오 노래만 나와요.', '지지직… 누가 코 고는 소리만 들려요.']));
      setTimeout(() => { sc.className = 'screen'; sc.textContent = 'CH ' + v; }, 900);
    };
    el.append(P('목적지 주파수에 맞추면 뭔가 들릴 거예요.', 'dim'), sc, row, ok);
  } },
  launch: { title: () => nm('launch'), build(el) {
    el.append(P(`${iname('key')}을(를) 꽂았어요. 이제 색깔 버튼을 <b>3번</b> 누르세요.`, 'dim'));
    seqLock(el, { buttons: CK.map(k => ({ v: k, color: COLORS[k][0], aria: cn(k) })), answer: ROOM.r3.launch, name: 'launch', failMsg: '부-웅… 시동이 꺼졌어요.', onOk: () => finish() });
  } },
};
function radioMsg() {
  const sc = document.createElement('div'); sc.className = 'screen';
  sc.innerHTML = `CH ${ROOM.r3.freq}<small>"…들리나? 여기는 구조대. ${nm('launch')} 순서는 <b>${ROOM.r3.launch.map(cn).join(' → ')}</b>. 반복한다…"</small>`;
  return sc;
}

// ---------- 힌트 ----------
function hintText() {
  if (S.room === 1) {
    if (!has('flash')) return `${nm('poster')}의 별자리마다 별이 몇 개인지 세어 보세요. ${nm('drawer')} 자물쇠의 색 점 순서대로!`;
    if (!F.memo) return `${iname('flash')}이(가) 생겼어요. 제일 어두운 곳은… ${nm('bed')} 밑!`;
    if (!F.pc) return `${nm('frame')}에 적힌 이름을 거꾸로 써보세요.`;
    if (!F.safe) return `${nm('pc')} 말대로 ${nm('window')} 밖 색깔을 ${ROOM.r1.fromRight ? '오른쪽' : '왼쪽'}부터 ${nm('safe')}에 눌러요.`;
    if (!F.vent) return `${iname('driver')}로 풀 수 있는 나사… 왼쪽 벽 ${nm('vent')}!`;
    if (!F.clockOn) return `${iname('battery')}은(는) 꺼져 있는 ${nm('clock')}에!`;
    return `${nm('clock')} 시간에서 ${ROOM.r1.offset}시간을 빼면 진짜 시간. 그게 문 비밀번호예요. (예: 01시에서 2시간 빼면 11시)`;
  }
  if (S.room === 2) {
    if (!F.chest) return `${nm('note')}의 색깔 순서대로 ${nm('shelf')}의 책 제목 첫 글자를 모아요. 한 권은 함정!`;
    if (!F.rug) return `${iname('uv')}(으)로 바닥의 ${nm('rug')}을(를) 비춰보세요.`;
    if (!F.cabinet) return `${nm('rug')}의 화살표 순서대로 ${nm('cabinet')} 자물쇠를 눌러요.`;
    if (!F.power) return `${iname('fuse')}은(는) 오른쪽 위 ${nm('fusebox')}에!`;
    if (!F.panel) return `${nm('tank')}의 물고기가 보는 방향을 스위치 색에 맞춰요. 오른쪽=ON.`;
    if (!has('card')) return `${nm('printer')}을(를) 눌러 ${iname('card')}을(를) 받아요.`;
    return `${iname('card')}을(를) ${nm('reader')}에!`;
  }
  if (!has('cipher')) return `오른쪽 ${nm('coat')} 주머니를 뒤져보세요.`;
  if (!F.console) return `${nm('screen')}의 기호를 ${iname('cipher')}로 숫자로 바꿔서 ${nm('console')}에 넣어요.`;
  if (!F.radio) return `${nm('map')}에서 X 표시 행성의 주파수를 ${nm('radio')}에 맞춰요.`;
  return `${nm('radio')}에서 들은 색깔 순서대로 ${nm('launch')} 버튼을!`;
}
$('hint').onclick = () => {
  if (!S.started || S.done) return;
  const p = profile.load();
  if (p.coins >= HINT_COST) { profile.addCoins(-HINT_COST); toast(`힌트 사용 -${HINT_COST} 코인`); }
  else { S.penalty += 30; toast('코인이 모자라서 +30초'); }
  S.hints++; saveRun();
  say('💡 ' + hintText(), 'good');
};

// ---------- 방 이동 / 탈출 ----------
function nextRoom() {
  const from = S.room;
  showStory(from === 1 ? TH.story.after1 : TH.story.after2, `${TH.rooms[from - 1]} 탈출!`, `${TH.rooms[from]}(으)로 →`, () => {
    S.room = from + 1; S.sw = null; S.items = []; renderInv(); saveRun(); updateRoomName();   // 새 방에선 빈손으로 (지난 방 물건은 다 썼어요)
    say(`${TH.rooms[S.room - 1]}에 들어왔어요. 어디부터 볼까요?`);
  });
}
function showStory(text, head, btn, then) {
  $('story-head').textContent = josa(head); $('story-text').textContent = text; $('story-go').textContent = josa(btn);
  $('story-go').onclick = () => { $('story').hidden = true; then(); };
  $('story').hidden = false;
}
const BEST_KEY = 'gp-escape-best:' + DAY;
const fmt = s => `${String((s / 60) | 0).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function finish() {
  S.acc += (performance.now() - S.t0) / 1000;
  S.done = true; sfx('win'); saveRun();
  const sec = elapsed();
  const score = Math.max(1000, Math.round(30000 - sec * 12 - S.hints * 800));
  say(TH.story.ending, 'good');
  let best = null; try { best = Number(localStorage.getItem(BEST_KEY)) || null; } catch {}
  const first = best === null;
  try { if (!best || sec < best) localStorage.setItem(BEST_KEY, String(sec)); } catch {}
  $('clear-ending').textContent = TH.story.ending;
  $('clear-msg').textContent = `${fmt(sec)} 만에 방 3개 탈출!${S.hints ? ` (힌트 ${S.hints}번)` : ''}${S.trolls ? ` · 수상한 버튼 ${S.trolls}번 눌림 🤪` : ''}`;
  $('score-box').innerHTML = `${score.toLocaleString()}점`;
  shell.best(score, $('score-box'));
  if (first) {
    const coins = profile.record(GAME_ID, { cleared: true, level: 3, time: sec, par: 900, gain: Math.round(score / 2) });
    $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙 (오늘 첫 탈출)</small>`);
  } else $('score-box').insertAdjacentHTML('beforeend', `<small>오늘 최고 기록 ${fmt(Math.min(best, sec))} · 코인은 하루 한 번만</small>`);
  const u = backend.configured && backend.user();
  challenge.resultBox($('vsbox'), GAME_ID, `오늘의 방탈출 (${TH.title})`, VS, score, 3, u ? u.nickname : '');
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
function updateRoomName() { $('room-name').textContent = `${TH.emoji} ${TH.rooms[S.room - 1]} (${S.room}/3)`; }
function begin(saved) {
  for (const k of Object.keys(F)) delete F[k];
  Object.assign(S, { started: true, done: false, paused: false, room: 1, items: [], acc: 0, penalty: 0, hints: 0, trolls: 0, lock: {}, sw: null, mascotN: 0 });
  if (saved) { Object.assign(F, saved.f || {}); Object.assign(S, { room: saved.room || 1, items: saved.items || [], acc: saved.acc || 0, penalty: saved.penalty || 0, hints: saved.hints || 0, trolls: saved.trolls || 0 }); }
  S.t0 = performance.now();
  renderInv(); updateRoomName();
  $('intro').hidden = true; $('clear').hidden = true;
  if (saved) say(`이어서 시작! 지금은 ${TH.rooms[S.room - 1]}이에요.`);
  else showStory(TH.story.intro, `${TH.emoji} ${TH.title}`, '조사 시작', () => say(`${TH.rooms[0]}이에요. 방 안을 눌러서 조사해 보세요.`));
  saveRun();
}
$('start').onclick = () => { tone([[0, 400, 800, 0.1]]); begin(null); };
document.querySelector('.esc-top a.back')?.remove();
shell.init({
  game: GAME_ID, track: 'mystery', inline: document.querySelector('.esc-top'),
  isPlaying: () => S.started && !S.done && $('intro').hidden,
  info: () => `${TH.rooms[S.room - 1]} (${S.room}/3) · ${fmt(elapsed())} · 멈춘 동안 시간도 멈춰요`,
});
shell.onPause(on => {
  if (!S.started || S.done) return;
  if (on && !S.paused) { S.acc += (performance.now() - S.t0) / 1000; S.paused = true; saveRun(); }
  else if (!on && S.paused) { S.t0 = performance.now(); S.paused = false; }
});
$('resume').onclick = () => { tone([[0, 400, 800, 0.1]]); begin(loadRun()); };
$('again').onclick = () => begin(null);
addEventListener('pagehide', () => { if (S.started && !S.done) saveRun(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && S.started && !S.done) saveRun(); });

$('room-no').textContent = '#' + DAY.slice(4);
$('theme-name').textContent = `${TH.emoji} 오늘의 주제: ${TH.title}`;
document.title = `오늘의 방탈출 · ${TH.title}`;
{
  const saved = loadRun();
  if (saved && !saved.done && (saved.room > 1 || Object.keys(saved.f || {}).length)) { $('resume').hidden = false; $('resume').textContent = `이어하기 (${TH.rooms[(saved.room || 1) - 1]}, ${fmt((saved.acc || 0) + (saved.penalty || 0))})`; }
  let best = null; try { best = Number(localStorage.getItem(BEST_KEY)) || null; } catch {}
  $('today').textContent = best ? `오늘 내 최고 기록 ${fmt(best)} · 더 빨리 탈출해 볼까요?` : '방 3개, 단서 15개 이상. 보통 15~25분 걸려요.';
}
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) {
    w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/escape/index.html">로그인하면 랭킹에 기록돼요</a>';
    if (u) w.querySelector('b').textContent = u.nickname;
  }
}
setPixelEmoji(document.querySelector('#intro .big'), TH.emoji);
pixelizeBigs();
updateRoomName();

// ---------- 루프 ----------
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

window.__escape = { ROOM, S, F, makeRoom, inspect, spots: SPOTS, RW, RH, THEMES, finish: () => finish(), nextRoom: () => nextRoom() };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
