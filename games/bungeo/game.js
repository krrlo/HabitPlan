// 우주 붕어빵 포차: 반죽 → 속 넣기 → 뒤집기 → 꺼내기. 외계인 손님 주문을 맞춰 목표 매출을 채운다.
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { drawAvatar, COLORS as LOOK_COLORS, ITEMS as LOOK_ITEMS } from '../../js/avatar.js';
import { C, PX, drawSpace, drawOrbiters, drawFlyers, drawTopHUD, drawTip, pxBox, pxBar, drawEmoji, pixelizeBigs, setPixelEmoji } from '../../js/space.js';

import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';
const GAME_ID = 'bungeo';
const MODS = [
  { id: 'rush', icon: '🚀', name: '러시아워', desc: '손님이 두 배로 몰려와요. 대신 성격이 급해요 · 1.3배', color: '#ff4fd8', mult: 1.3 },
  { id: 'vip', icon: '👑', name: 'VIP 손님', desc: '가끔 VIP가 3개를 주문해요. 붕어빵 값 2.5배!', color: '#ffe14d', mult: 1 },
  { id: 'hot', icon: '🔥', name: '화력 최대', desc: '철판이 뜨거워서 1.4배 빨리 익어요 · 1.35배', color: '#ff5c7a', mult: 1.35 },
  { id: 'cats', icon: '🐱', name: '고양이 습격', desc: '도둑 고양이가 자꾸 와요. 쟁반을 지켜요! · 1.25배', color: '#b18cff', mult: 1.25 },
  { id: 'tips', icon: '💸', name: '팁 대방출', desc: '빨리 내주면 팁이 세 배!', color: '#7dff8a', mult: 1 },
];
let mod = null, nextMod = null, warnSec = 0;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const KR = 'DotGothic16,system-ui,sans-serif';

let W = 0, H = 0, DPR = 1;
let state = 'intro', level = 1, runScore = 0, over = false;
let t = 0, dayTime = 0, money = 0, frameDt = 0.016;
let selected = 'red', streak = 0, golden = 0, shake = 0, served = 0, perfectN = 0;
let cat = null, catTimer = 12, custTimer = 0, nextId = 1;
const molds = [], tray = [], custs = [], pops = [];

// ---------- 속재료 ----------
const FILL = {
  red:   { name: '팥', col: '#7a2a2a', lv: 1 },
  cream: { name: '슈크림', col: '#ffe08a', lv: 1 },
  pizza: { name: '피자', col: '#ff6a3a', lv: 3 },
  mint:  { name: '민초', col: '#5af0c0', lv: 5 },
};
const fillsNow = () => Object.keys(FILL).filter(k => FILL[k].lv <= level);
const dayLen = () => 70;
const goal = () => 1500 + (level - 1) * 600;
const cookSpeed = () => (0.24 + Math.min(level - 1, 8) * 0.025) * (mod?.id === 'hot' ? 1.4 : 1);      // 1초에 익는 정도 (1.0 = 딱 좋음)
const patience = () => Math.max(13, 26 - level * 1.3) * (mod?.id === 'rush' ? 0.8 : 1);

// ---------- 붕어빵 그림 (22x11 도트) ----------
const FISH = [
  '......xxxxxxx.........',
  '....xxoooooooxx...xx..',
  '..xxoosooosooooxxxoox.',
  '.xoeooosooosooooooooxx',
  'xoooooooooooooooooooox',
  'xoooosoooosoooosoooox.',
  'xoooooooooooooooooooox',
  '.xooooosooosoooooooxx.',
  '..xxoooooooooooxxxoox.',
  '....xxoooooooxx...xx..',
  '......xxxxxxx.........',
];
const lerp = (a, b, k) => a + (b - a) * k;
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const STOPS = [[0, '#f6ebc0'], [0.55, '#f0c870'], [0.9, '#d98a2c'], [1.15, '#9a521c'], [1.5, '#3a2210'], [3, '#1a1008']].map(([d, c]) => [d, hex(c)]);
function doneColor(d, dark = 0) {
  let i = 0; while (i < STOPS.length - 2 && d > STOPS[i + 1][0]) i++;
  const [d0, c0] = STOPS[i], [d1, c1] = STOPS[i + 1], k = Math.max(0, Math.min(1, (d - d0) / (d1 - d0)));
  const f = 1 - dark;
  return `rgb(${lerp(c0[0], c1[0], k) * f | 0},${lerp(c0[1], c1[1], k) * f | 0},${lerp(c0[2], c1[2], k) * f | 0})`;
}
function drawFish(x, y, s, d, { fill = null, batter = false, gold = false, flip = false } = {}) {
  const body = batter ? '#f8f0d0' : doneColor(d), line = batter ? '#d8c890' : doneColor(d + 0.35, 0.15), scale = batter ? '#efe2b0' : doneColor(d + 0.15);
  const w = FISH[0].length, h = FISH.length, x0 = Math.round(x - w * s / 2), y0 = Math.round(y - h * s / 2);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const ch = FISH[r][flip ? w - 1 - c : c]; if (ch === '.') continue;
    ctx.fillStyle = ch === 'x' ? line : ch === 'e' ? (batter ? '#d8c890' : '#2a1608') : ch === 's' ? scale : body;
    ctx.fillRect(x0 + c * s, y0 + r * s, s, s);
  }
  if (fill && batter) { ctx.fillStyle = FILL[fill].col; ctx.fillRect(x0 + 7 * s, y0 + 4 * s, 7 * s, 3 * s); ctx.fillRect(x0 + 8 * s, y0 + 3 * s, 5 * s, 5 * s); }
  if (gold && Math.floor(t * 6) % 2) { ctx.fillStyle = '#fff6a0'; ctx.fillRect(x0 + 4 * s, y0 + 2 * s, s, s); ctx.fillRect(x0 + 15 * s, y0 + 7 * s, s, s); }
}

// ---------- 화면 배치 ----------
let L = {};
function layout() {
  const land = W > H * 1.15;          // 가로 화면: 왼쪽에 손님·쟁반·속재료, 오른쪽에 철판
  L.land = land;
  if (land) {
    const top = 84, lw = Math.round(Math.min(W * 0.46, 460)), lx = 8;
    const custH = Math.max(96, Math.min(150, (H - top) * 0.42));
    L.cust = { x: lx, w: lw, y: top + 4, h: custH };
    L.tray = { x: lx, w: lw, y: L.cust.y + custH + 10, h: 42 };
    L.tools = { x: lx, w: lw, y: Math.max(L.tray.y + 56, H - 64), h: 54 };
    const gx = lx + lw + 16, gy = top, gw = Math.min(W - gx - 66, 520), gh = H - gy - 14;
    L.grill = { x: gx + (W - gx - 66 - gw) / 2, y: gy + 4, w: gw, h: gh - 26 };
  } else {
    const top = 116, custH = Math.min(150, H * 0.19);
    L.cust = { x: 0, w: W, y: top + 6, h: custH };
    L.tray = { x: 8, w: W - 16, y: top + custH + 14, h: 46 };
    const gy = L.tray.y + L.tray.h + 16, bottom = H - 86;
    const gw = Math.min(W - 24, 420), gh = Math.max(200, bottom - gy);
    L.grill = { x: (W - gw) / 2, y: gy, w: gw, h: gh };
    L.tools = { x: 12, w: W - 84, y: H - 74, h: 58 };
  }
  const G = L.grill, cols = land ? 3 : 2, rws = land ? 2 : 3;
  const cw = G.w / cols, ch = G.h / rws;
  molds.forEach((m, i) => { m.cx = G.x + cw * (i % cols) + cw / 2; m.cy = G.y + ch * ((i / cols) | 0) + ch / 2 - 6; m.w = cw; m.h = ch; });
  L.fishS = Math.max(2, Math.min(Math.floor((cw - 40) / 22), Math.floor((ch - 46) / 11)));
}
// 쟁반 칸 i의 가운데 x
const trayX = i => L.tray.x + 4 + (i + 0.5) * (L.tray.w - 8) / 6;
const trayIdx = x => Math.floor((x - L.tray.x - 4) / ((L.tray.w - 8) / 6));
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  layout();
}
window.addEventListener('resize', resize);
for (let i = 0; i < 6; i++) molds.push({ st: 'empty', a: 0, b: 0, fill: null, smoke: 0 });

// ---------- 소리 ----------
let audio = null, sizzle = null;
function initAudio() {
  if (audio) return;
  try {
    audio = sound.context();
    if (!audio) return;
    const len = audio.sampleRate, buf = audio.createBuffer(1, len, len), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.25);
    const src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
    const hp = audio.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
    sizzle = audio.createGain(); sizzle.gain.value = 0;
    src.connect(hp); hp.connect(sizzle); sizzle.connect(sound.out()); src.start();
  } catch { audio = null; }
}
function tone(seq, type = 'square', vol = 0.1) {
  if (!audio) return;
  const now = audio.currentTime;
  for (const [dt, f0, f1, len] of seq) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, now + dt); o.frequency.exponentialRampToValueAtTime(f1, now + dt + len);
    g.gain.setValueAtTime(vol, now + dt); g.gain.exponentialRampToValueAtTime(0.0001, now + dt + len);
    o.connect(g); g.connect(sound.out()); o.start(now + dt); o.stop(now + dt + len + 0.02);
  }
}
const sfx = {
  pour: () => tone([[0, 300, 200, 0.12]], 'triangle', 0.1),
  fill: () => tone([[0, 500, 700, 0.06]], 'square', 0.06),
  flip: () => tone([[0, 400, 900, 0.08]], 'square', 0.08),
  perfect: () => tone([[0, 880, 880, 0.06], [0.06, 1320, 1320, 0.12]], 'square', 0.1),
  coin: () => tone([[0, 988, 988, 0.05], [0.05, 1319, 1319, 0.18]], 'square', 0.1),
  bad: () => tone([[0, 200, 120, 0.25]], 'sawtooth', 0.08),
  meow: () => tone([[0, 600, 900, 0.12], [0.12, 900, 500, 0.2]], 'triangle', 0.15),
  win: () => tone([[0, 523, 523, 0.12], [0.12, 659, 659, 0.12], [0.24, 784, 784, 0.12], [0.36, 1046, 1046, 0.3]]),
};

function pop(txt, x, y, c = '#fff', size = 18) { x = Math.max(txt.length * size * 0.3 + 6, Math.min(W - txt.length * size * 0.3 - 6, x)); pops.push({ k: 't', txt, x, y, vy: -40, life: 1.1, c, size }); }

// ---------- 굽기 판정 ----------
const judge = d => d < 0.6 ? 'raw' : d > 1.25 ? 'burnt' : (d >= 0.8 && d <= 1.08) ? 'perfect' : 'ok';
const RANK = { perfect: 3, ok: 2, raw: 0, burnt: 0 };
function bunQuality(m) {
  const a = judge(m.a), b = judge(m.b);
  if (a === 'burnt' || b === 'burnt') return 'burnt';
  if (a === 'raw' || b === 'raw') return 'raw';
  return a === 'perfect' && b === 'perfect' ? 'perfect' : 'ok';
}

// ---------- 손님 ----------
const LINES = {
  hi: ['붕어빵 주세요~', '배고파요!', '빨리요 빨리!', '여기 맛집이라던데', '우주 최고 붕어빵?'],
  angry: ['흥! 딴 데 갈래', '너무 느려!', '별점 1개 드림', '배고파서 행성 날아감'],
  happy: ['맛있다!!', '금붕어빵이다!', '또 올게요~', '바삭바삭!', '최고야!'],
  raw: ['흐물흐물해…', '아직 반죽이잖아!'],
  burnt: ['탔잖아!!', '숯 시킨 적 없어요'],
  mint: ['민초?! …사실 좋아해', '민초는 진리지'],
  change: ['아 그냥 다른 걸로 바꿀래', '음… 마음 바뀜 ㅎ'],
};
const randLook = () => {
  const cols = Object.keys(LOOK_COLORS), r = a => a[(Math.random() * a.length) | 0];
  return { color: r(cols), hat: Math.random() < 0.6 ? r(Object.keys(LOOK_ITEMS.hat)) : null, face: Math.random() < 0.4 ? r(Object.keys(LOOK_ITEMS.face)) : null, body: Math.random() < 0.3 ? r(Object.keys(LOOK_ITEMS.body)) : null };
};
function spawnCust() {
  if (custs.length >= 3) return;
  const fills = fillsNow(), n = 1 + (Math.random() < 0.35 + level * 0.04 ? 1 : 0) + (level >= 3 && Math.random() < 0.25 ? 1 : 0);
  const order = Array.from({ length: n }, () => fills[(Math.random() * fills.length) | 0]);
  const slot = [0, 1, 2].find(s => !custs.some(c => c.slot === s));
  const picky = level >= 2 && Math.random() < 0.18;
  const vip = mod?.id === 'vip' && !custs.some(c => c.vip) && Math.random() < 0.45;
  if (vip) { while (order.length < 3) order.push(fills[(Math.random() * fills.length) | 0]); sound.play('achieve'); }
  custs.push({ vip, id: nextId++, slot, order, got: [], pat: patience(), max: patience(), look: randLook(), say: LINES.hi[(Math.random() * LINES.hi.length) | 0], sayT: 2, picky, changed: false, enter: 0, leave: 0, mood: '' });
}
function custX(c) { const w = L.cust.w / 3; return L.cust.x + w * c.slot + w / 2; }

// ---------- 입력 ----------
function hit(x, y) {
  // 도구 (속재료 선택)
  if (y >= L.tools.y && y <= L.tools.y + L.tools.h && x >= L.tools.x && x <= L.tools.x + L.tools.w) {
    const fs = Object.keys(FILL), bw = L.tools.w / fs.length;
    const i = Math.floor((x - L.tools.x) / bw);
    if (i >= 0 && i < fs.length) {
      if (FILL[fs[i]].lv > level) { pop(`Lv.${FILL[fs[i]].lv}부터 써요`, x, L.tools.y - 10, C.dim, 15); return; }
      selected = fs[i]; sfx.fill();
    }
    return;
  }
  // 고양이 쫓기
  if (cat && !cat.flee && Math.hypot(x - cat.x, y - cat.y) < 40) { cat.flee = true; money += 50; pop('저리 가! +50', cat.x, cat.y - 30, C.lime, 18); sfx.meow(); return; }
  // 쟁반
  if (y >= L.tray.y && y <= L.tray.y + L.tray.h && x >= L.tray.x && x <= L.tray.x + L.tray.w) {
    const i = trayIdx(x);
    if (i >= 0 && i < 6 && tray[i]) serve(i);
    return;
  }
  // 틀
  for (const m of molds) if (Math.abs(x - m.cx) < m.w / 2 && Math.abs(y - m.cy - 6) < m.h / 2) return tapMold(m);
}
function tapMold(m) {
  if (m.st === 'empty') { m.st = 'batter'; m.a = 0; m.b = 0; m.fill = null; sfx.pour(); return; }
  if (m.st === 'batter') {
    if (!m.fill) { m.fill = selected; sfx.fill(); return; }
    // 속 넣은 뒤 다시 누르면 뒤집기
    m.st = 'flipped'; sfx.flip(); shake = 2;
    const j = judge(m.a);
    pop(j === 'perfect' ? '완벽한 뒤집기!' : j === 'raw' ? '너무 빨라요' : j === 'burnt' ? '탔다…' : '좋아요', m.cx, m.cy - 30, j === 'perfect' ? C.yel : j === 'ok' ? C.cyan : C.red, 15);
    if (j === 'perfect') sfx.perfect();
    return;
  }
  if (m.st === 'flipped') {
    if (tray.filter(Boolean).length >= 6) { pop('쟁반이 꽉 찼어요!', m.cx, m.cy - 30, C.red, 15); sfx.bad(); return; }
    const q = m.fill ? bunQuality(m) : 'empty';
    const i = tray.findIndex(v => !v); const idx = i < 0 ? tray.length : i;
    tray[idx] = { fill: m.fill, q, gold: golden > 0 && q === 'perfect' };
    if (q === 'perfect') { streak++; perfectN++; if (streak > 0 && streak % 5 === 0) { golden = 7; pop('황금 붕어빵 타임!', W / 2, L.grill.y - 4, C.yel, 26); sfx.win(); } }
    else streak = 0;
    pop(q === 'perfect' ? '금빛 완벽!' : q === 'ok' ? '굿' : q === 'raw' ? '덜 익음' : q === 'burnt' ? '숯…' : '앙꼬 없는 붕어빵?!', m.cx, m.cy - 30, q === 'perfect' ? C.yel : q === 'ok' ? C.lime : C.red, 16);
    m.st = 'empty'; m.a = m.b = 0; m.fill = null;
  }
}
function serve(i) {
  const b = tray[i];
  if (b.q === 'burnt' || b.q === 'raw' || b.q === 'empty') {
    tray[i] = null; pop(b.q === 'empty' ? '앙꼬 없는 건 버려요 ㅠ' : '버렸어요', trayX(i), L.tray.y - 6, C.dim, 14); sfx.bad(); return;
  }
  const c = custs.filter(c => !c.leave && c.enter >= 1).sort((a, b) => a.slot - b.slot).find(c => {
    const need = c.order.slice(); for (const g of c.got) need.splice(need.indexOf(g), 1);
    return need.includes(b.fill);
  });
  if (!c) { pop(`${FILL[b.fill].name} 시킨 손님이 없어요`, trayX(i), L.tray.y - 6, C.dim, 14); sfx.bad(); return; }
  tray[i] = null;
  c.got.push(b.fill);
  const price = Math.round((b.q === 'perfect' ? 160 : 110) * (b.gold ? 2 : 1) * (c.vip ? 2.5 : 1));
  money += price; served++;
  pops.push({ k: 'c', x: trayX(i), y: L.tray.y + 20, tx: custX(c), ty: L.cust.y + 40, life: 0.5 });
  pop(`+${price}`, custX(c), L.cust.y + 20, b.gold ? C.yel : C.lime, 18); sfx.coin();
  if (b.fill === 'mint') { c.say = LINES.mint[(Math.random() * 2) | 0]; c.sayT = 1.6; }
  if (c.got.length >= c.order.length) {
    const tip = Math.round(c.pat / c.max * 120 * (mod?.id === 'tips' ? 3 : 1) * (c.vip ? 2 : 1));
    money += tip; c.leave = 0.01; c.mood = 'happy';
    c.say = LINES.happy[(Math.random() * LINES.happy.length) | 0]; c.sayT = 1.5;
    if (tip > 10) pop(`팁 +${tip}`, custX(c), L.cust.y + 44, C.yel, 16);
    sound.play(c.vip ? 'win' : 'ok');
  }
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  initAudio(); if (audio && audio.state === 'suspended') audio.resume();
  const r = canvas.getBoundingClientRect();
  hit(e.clientX - r.left, e.clientY - r.top);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 흐름 ----------
function startDay() {
  mod = nextMod ? MODS.find(m => m.id === nextMod) : shell.pickMod(MODS, level); nextMod = null; warnSec = 0;
  state = 'play'; dayTime = 0; money = 0; streak = 0; golden = 0; served = 0; perfectN = 0; shake = 0;
  for (const m of molds) Object.assign(m, { st: 'empty', a: 0, b: 0, fill: null, smoke: 0 });
  tray.length = 0; custs.length = 0; pops.length = 0; cat = null; catTimer = 10 + Math.random() * 6; custTimer = 0.6;
  selected = 'red';
  $('next').hidden = false; $('intro').hidden = true; $('clear').hidden = true;
  layout();
  if (mod?.id === 'cats') catTimer = 5;
  if (mod) shell.showMod(mod, level);
  else shell.banner(`DAY ${String(level).padStart(2, '0')}`, `목표 매출 ${goal().toLocaleString()}원!`, { kicker: '오늘 장사 시작', ms: 1600 });
  sound.play('whoosh');
}
function finishDay() {
  state = 'clear'; over = false; sfx.win();
  const left = Math.max(0, dayLen() - dayTime);
  const gain = Math.round((money + Math.round(left * 20) + perfectN * 30) * (mod?.mult || 1));
  runScore += gain;
  const stars = left >= 20 ? 3 : left >= 8 ? 2 : 1;
  $('clear').querySelector('h2').textContent = '오늘 장사 끝!';
  setPixelEmoji($('clear').querySelector('.big'), '🐟');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${dayTime.toFixed(1)}초 만에 매출 ${money.toLocaleString()} 달성! 붕어빵 ${served}개, 금빛 ${perfectN}개${mod && mod.mult > 1 ? ` · ${mod.icon} ${mod.name} ×${mod.mult}` : ''}`;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const coins = profile.record(GAME_ID, { cleared: true, level, time: dayTime, par: 45, timeLeft: left, acc: served ? perfectN / served : undefined, gain });
  $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs(); shell.best(runScore, $('score-box')); recordScore();
  setTimeout(() => { if (state === 'clear') $('clear').hidden = false; }, 700);
}
function gameOver() {
  state = 'clear'; over = true; sfx.bad();
  $('clear').querySelector('h2').textContent = 'TIME OVER';
  setPixelEmoji($('clear').querySelector('.big'), '⏰');
  $('stars').textContent = '';
  $('clear-msg').textContent = `Lv.${level} 목표 ${goal().toLocaleString()} 중 ${money.toLocaleString()} 벌었어요. 손님들이 배고파 해요 😢`;
  $('score-box').innerHTML = `이번 판 총 ${runScore.toLocaleString()}점`;
  profile.record(GAME_ID, { cleared: false, level });
  showVs(); shell.best(runScore, $('score-box')); $('next').hidden = true;
  if (runScore > 0) recordScore(); else $('rec').textContent = '';
  setTimeout(() => { $('clear').hidden = false; }, 500);
}
async function recordScore() {
  const rec = $('rec'); rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) { rec.innerHTML = '로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/bungeo/index.html">로그인하기</a>'; return; }
  rec.textContent = '랭킹에 기록하는 중…';
  try { await backend.submitScore(GAME_ID, runScore); rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!'; }
  catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}
function showVs() { const u = backend.configured && backend.user(); challenge.resultBox($('vsbox'), GAME_ID, '우주 붕어빵 포차', VS, runScore, level, u ? u.nickname : ''); }
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/bungeo/index.html">로그인하면 랭킹에 기록돼요</a>'; if (u) w.querySelector('b').textContent = u.nickname; }
}
pixelizeBigs();
$('start').onclick = () => { initAudio(); level = 1; runScore = 0; startDay(); };
$('next').onclick = () => { level++; startDay(); };
$('retry').onclick = () => { if (over) { level = 1; runScore = 0; over = false; } startDay(); };
shell.init({ buddy: 'tr',
  game: GAME_ID, track: 'cozy', countdown: true,
  isPlaying: () => state === 'play',
  onRestart: () => $('retry').onclick(),
  restartLabel: '오늘 장사 다시',
  info: () => `LV.${level} · 매출 ${money.toLocaleString()} / ${goal().toLocaleString()} · 남은 ${Math.max(0, Math.ceil(dayLen() - dayTime))}초${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
shell.onPause(on => { if (on && sizzle && audio) sizzle.gain.setTargetAtTime(0, audio.currentTime, 0.05); });

// ---------- 갱신 ----------
function update(dt) {
  t += dt; frameDt = dt; shake = Math.max(0, shake - dt * 20);
  let cooking = 0;
  if (state === 'play') {
    dayTime += dt;
    if (golden > 0) golden -= dt;
    if (money >= goal()) { finishDay(); return; }
    if (dayTime >= dayLen()) { gameOver(); return; }
    const leftS = Math.ceil(dayLen() - dayTime);
    if (leftS <= 5 && leftS !== warnSec) { warnSec = leftS; sound.play('tick'); }
    const sp = cookSpeed();
    for (const m of molds) {
      if (m.st === 'batter') { m.a += sp * dt; cooking++; }
      else if (m.st === 'flipped') { m.b += sp * dt; cooking++; }
      const d = m.st === 'batter' ? m.a : m.b;
      if (m.st !== 'empty' && d > 1.25) m.smoke += dt;
      if (m.st !== 'empty' && d > 2.1) {      // 너무 오래 두면 불!
        Object.assign(m, { st: 'empty', a: 0, b: 0, fill: null }); m.fire = 1.2; shake = 8; streak = 0;
        pop('불났다!! 🔥', m.cx, m.cy - 20, C.red, 22); sfx.bad();
      }
      if (m.fire > 0) m.fire -= dt;
    }
    custTimer -= dt;
    if (custTimer <= 0) { spawnCust(); custTimer = (Math.max(2.2, 6 - level * 0.4) + Math.random() * 2.5) * (mod?.id === 'rush' ? 0.5 : 1); }
    for (let i = custs.length - 1; i >= 0; i--) {
      const c = custs[i];
      c.enter = Math.min(1, c.enter + dt * 3); c.sayT -= dt;
      if (c.leave) { c.leave += dt; if (c.leave > 0.8) custs.splice(i, 1); continue; }
      c.pat -= dt;
      if (c.picky && !c.changed && c.pat < c.max * 0.55 && c.got.length < c.order.length) {      // 진상: 주문 바꾸기
        c.changed = true;
        const need = c.order.findIndex((o, k) => k >= c.got.length);
        const fs = fillsNow().filter(f => f !== c.order[need]);
        if (fs.length && need >= 0) { const rest = c.order.slice(); for (const g of c.got) rest.splice(rest.indexOf(g), 1); const old = rest[0]; c.order.splice(c.order.lastIndexOf(old), 1, fs[(Math.random() * fs.length) | 0]); c.say = LINES.change[(Math.random() * 2) | 0]; c.sayT = 2; pop('주문 변경?!', custX(c), L.cust.y + 10, C.mag, 16); }
      }
      if (c.pat <= 0) { c.leave = 0.01; c.mood = 'angry'; c.say = LINES.angry[(Math.random() * LINES.angry.length) | 0]; c.sayT = 1.5; money = Math.max(0, money - 80); pop('-80', custX(c), L.cust.y + 30, C.red, 18); sfx.bad(); }
    }
    // 우주 고양이: 쟁반의 붕어빵을 노린다
    if (!cat && (level >= 2 || mod?.id === 'cats')) { catTimer -= dt; if (catTimer <= 0 && tray.some(Boolean)) { const left = Math.random() < 0.5; cat = { x: left ? L.tray.x - 30 : L.tray.x + L.tray.w + 30, y: L.tray.y + L.tray.h / 2, dir: left ? 1 : -1, flee: false, t: 0 }; } }
    if (cat) {
      cat.t += dt;
      const target = tray.findIndex(Boolean);
      if (cat.flee || target < 0) { cat.x -= cat.dir * 420 * dt; if (cat.x < L.tray.x - 60 || cat.x > L.tray.x + L.tray.w + 60) { cat = null; catTimer = (Math.max(7, 16 - level) + Math.random() * 5) * (mod?.id === 'cats' ? 0.35 : 1); } }
      else {
        const tx = trayX(target);
        cat.dir = tx > cat.x ? 1 : -1;
        cat.x += cat.dir * (70 + level * 8) * dt;
        if (Math.abs(cat.x - tx) < 6) { tray[target] = null; cat.flee = true; pop('냠! 도둑맞음', tx, L.tray.y - 8, C.red, 16); sfx.meow(); }
      }
    }
  }
  if (sizzle && audio) sizzle.gain.setTargetAtTime(Math.min(0.05, cooking * 0.012), audio.currentTime, 0.1);
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.life -= dt;
    if (p.life <= 0) { pops.splice(i, 1); continue; }
    if (p.k === 'c') { p.x += (p.tx - p.x) * Math.min(1, dt * 10); p.y += (p.ty - p.y) * Math.min(1, dt * 10); }
    else p.y += p.vy * dt;
  }
}

// ---------- 그리기 ----------
const BG_PLANETS = [{ x: 0.9, y: 0.06, r: 22, ax: 8, ay: 6, sp: 0.3, ph: 0, body: '#ffb36b', shade: '#b8603a', ring: C.cyan }];
function drawCusts() {
  const y = L.cust.y, h = L.cust.h;
  // 포장마차 지붕
  for (let x = L.cust.x, k = 0; x < L.cust.x + L.cust.w; x += 24, k++) { ctx.fillStyle = k % 2 ? '#ff4f6a' : '#fff1f4'; ctx.fillRect(x, y - 6, 24, 14); }
  ctx.fillStyle = '#c03050'; for (let x = L.cust.x; x < L.cust.x + L.cust.w; x += 24) ctx.fillRect(x + 4, y + 8, 16, 4);
  for (const c of custs) {
    const x = custX(c), slide = (1 - c.enter) * -40 + (c.leave ? c.leave * 80 : 0);
    ctx.globalAlpha = c.leave ? Math.max(0, 1 - c.leave / 0.8) : 1;
    const s = Math.max(2, Math.floor(h / 40)), ay = y + h - 12 * s + slide * 0;
    drawAvatar(ctx, c.look, x + slide, ay, s, t + c.id);
    if (c.vip && !c.leave) { ctx.font = `10px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = Math.floor(t * 4) % 2 ? C.yel : '#ffb000'; ctx.fillText('VIP', x, y + h - 2); }
    if (c.mood === 'angry') { ctx.fillStyle = C.red; ctx.font = `14px ${PX}`; ctx.textAlign = 'center'; ctx.fillText('💢', x + 10 * s, ay - 10 * s); }
    // 주문 말풍선
    const need = c.order.slice(); for (const g of c.got) need.splice(need.indexOf(g), 1);
    if (!c.leave) {
      const bw = Math.min(L.cust.w / 3 - 8, Math.max(60, need.length * 40 + 10)), bx = x - bw / 2, by = y + 14;
      pxBox(ctx, bx, by, bw, 30, '#fffdf4', c.vip ? C.yel : c.picky ? C.mag : '#c9b88a', 3);
      need.forEach((f, k) => {
        const step = (bw - 10) / need.length, fx = bx + 5 + step * (k + 0.5), fy = by + 15;
        ctx.fillStyle = FILL[f].col; ctx.fillRect(Math.round(fx - step / 2 + 3), by + 5, Math.round(step - 6), 20);
        ctx.font = `12px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = f === 'cream' || f === 'mint' ? '#3a2a10' : '#fff'; ctx.fillText(FILL[f].name, fx, fy + 1);
      });
      pxBar(ctx, bx, by + 32, bw, 6, Math.max(0, c.pat / c.max), c.pat / c.max < 0.3 ? C.red : c.pat / c.max < 0.6 ? C.yel : C.lime);
    }
    if (c.sayT > 0) {
      ctx.font = `13px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = '#07061a'; ctx.strokeText(c.say, x, y + 62); ctx.fillStyle = C.ink; ctx.fillText(c.say, x, y + 62);
    }
    ctx.globalAlpha = 1;
  }
}
function drawTray() {
  const y = L.tray.y, h = L.tray.h, sw = (L.tray.w - 8) / 6;
  pxBox(ctx, L.tray.x, y - 4, L.tray.w, h + 8, '#5a3a22', '#c9864a', 3);
  for (let i = 0; i < 6; i++) {
    const x = L.tray.x + 4 + i * sw;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 3, y + 3, sw - 6, h - 6);
    const b = tray[i]; if (!b) continue;
    const d = b.q === 'perfect' ? 0.95 : b.q === 'ok' ? 0.7 : b.q === 'raw' ? 0.3 : b.q === 'burnt' ? 1.7 : 0.9;
    drawFish(x + sw / 2, y + h / 2, Math.max(1, Math.floor((sw - 8) / 22)), d, { gold: b.gold });
    if (b.fill) { ctx.fillStyle = FILL[b.fill].col; ctx.fillRect(x + sw / 2 - 4, y + h - 10, 8, 6); }
    if (b.q === 'burnt' || b.q === 'raw' || b.q === 'empty') { ctx.fillStyle = C.red; ctx.font = `8px ${PX}`; ctx.textAlign = 'center'; ctx.fillText('X', x + sw - 8, y + 10); }
  }
}
function drawGrill() {
  const G = L.grill;
  // 불꽃
  for (let i = 0; i < 14; i++) { const fx = G.x + (i + 0.5) * G.w / 14, fh = 10 + Math.abs(Math.sin(t * 9 + i * 1.7)) * 12; ctx.fillStyle = i % 2 ? '#ff9a3c' : '#ffe14d'; ctx.fillRect(fx - 4, G.y + G.h + 2, 8, fh * 0.6); ctx.fillStyle = '#ff4f3a'; ctx.fillRect(fx - 2, G.y + G.h + 2, 4, fh); }
  pxBox(ctx, G.x - 6, G.y - 6, G.w + 12, G.h + 12, '#2a2630', '#6a6478', 4);
  const s = L.fishS;
  for (const m of molds) {
    // 틀 자국
    ctx.fillStyle = '#18161e'; ctx.fillRect(m.cx - m.w / 2 + 6, m.cy - m.h / 2 + 8, m.w - 12, m.h - 6);
    const fw = 22 * s, fh = 11 * s;
    ctx.fillStyle = '#0c0b10'; ctx.fillRect(m.cx - fw / 2 - 3, m.cy - fh / 2 - 3, fw + 6, fh + 6);
    if (m.st === 'batter') drawFish(m.cx, m.cy, s, m.a, { batter: true, fill: m.fill });
    else if (m.st === 'flipped') drawFish(m.cx, m.cy, s, m.a, { flip: true, fill: m.fill });
    // 반죽 보글보글
    if (m.st === 'batter' && Math.floor(t * 4 + m.cx) % 3 === 0) { ctx.fillStyle = '#fffbe6'; ctx.fillRect(m.cx - fw / 3 + ((t * 40 + m.cy) % (fw / 1.5)), m.cy - 2, s, s); }
    // 연기, 불
    if (m.smoke > 0 && m.st !== 'empty') { for (let k = 0; k < 4; k++) { const sy = (t * 30 + k * 12) % 40; ctx.fillStyle = `rgba(80,80,90,${0.6 - sy / 70})`; ctx.fillRect(m.cx - 10 + k * 7, m.cy - fh / 2 - sy, 6, 6); } }
    if (m.fire > 0) drawEmoji(ctx, '🔥', m.cx, m.cy, fh * 1.6, 12);
    // 게이지: 지금 익는 면
    if (m.st !== 'empty') {
      const d = m.st === 'batter' ? m.a : m.b, gx = m.cx - fw / 2, gy = m.cy + fh / 2 + 7, gw = fw;
      ctx.fillStyle = '#07061a'; ctx.fillRect(gx - 2, gy - 2, gw + 4, 10);
      ctx.fillStyle = 'rgba(255,225,77,.35)'; ctx.fillRect(gx + gw * 0.8 / 1.5, gy, gw * 0.28 / 1.5, 6);
      ctx.fillStyle = d > 1.25 ? C.red : d >= 0.8 && d <= 1.08 ? C.yel : C.cyan; ctx.fillRect(gx, gy, Math.min(gw, gw * d / 1.5), 6);
      const label = m.st === 'batter' ? (m.fill ? (d >= 0.8 && d <= 1.08 ? '지금 뒤집어!' : '뒤집기') : '속 넣기') : (d >= 0.8 && d <= 1.08 ? '지금 꺼내!' : '꺼내기');
      const hot = d >= 0.8 && d <= 1.08 && (m.fill || m.st === 'flipped');
      ctx.font = `${hot ? 12 : 11}px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = hot ? (Math.floor(t * 6) % 2 ? C.yel : C.mag) : C.dim; ctx.fillText(label, m.cx, m.cy - fh / 2 - 9);
    } else { ctx.font = `11px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#5a5470'; ctx.fillText('눌러서 반죽', m.cx, m.cy); }
  }
}
function drawTools() {
  const fs = Object.keys(FILL), bw = L.tools.w / fs.length, y = L.tools.y, h = L.tools.h;
  fs.forEach((k, i) => {
    const x = L.tools.x + i * bw, lock = FILL[k].lv > level, on = selected === k;
    pxBox(ctx, x + 3, y, bw - 6, h - 4, on ? 'rgba(255,225,77,.18)' : 'rgba(23,18,74,.92)', lock ? '#3a3460' : on ? C.yel : '#3a3470', 3);
    ctx.fillStyle = lock ? '#3a3460' : FILL[k].col; ctx.fillRect(x + bw / 2 - 9, y + 10, 18, 14);
    ctx.font = `13px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = lock ? '#5a5490' : on ? C.yel : C.ink; ctx.fillText(lock ? `Lv.${FILL[k].lv}` : FILL[k].name, x + bw / 2, y + h - 16);
  });
}
function drawCat() {
  if (!cat) return;
  const s = 3, x = Math.round(cat.x), y = Math.round(cat.y - 10 + Math.abs(Math.sin(cat.t * 14)) * -3);
  const map = ['y.....y', 'gg...gg', 'ggggggg', 'gewgewg', 'ggggggg', '.g.g.g.'];
  const pal = { y: C.yel, g: '#c08cff', e: '#07061a', w: '#fff' };
  map.forEach((row, r) => [...row].forEach((ch, c) => { if (pal[ch]) { ctx.fillStyle = pal[ch]; ctx.fillRect(x + (cat.dir > 0 ? c : 6 - c) * s - 10, y + r * s - 9, s, s); } }));
  if (!cat.flee) { ctx.fillStyle = C.red; ctx.font = `9px ${PX}`; ctx.textAlign = 'center'; ctx.fillText('!', x, y - 16); }
}
function drawPops() {
  for (const p of pops) {
    ctx.globalAlpha = Math.min(1, p.life * 2);
    if (p.k === 'c') { ctx.fillStyle = C.yel; ctx.fillRect(Math.round(p.x) - 4, Math.round(p.y) - 4, 8, 8); }
    else {
      ctx.font = `${p.size}px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = '#07061a'; ctx.strokeText(p.txt, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.txt, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
  drawSpace(ctx, W, H, t, frameDt, { shootEvery: 2 });
  drawOrbiters(ctx, W, H, t, BG_PLANETS);
  drawFlyers(ctx, W, H, t, frameDt, 12);
  if (state === 'intro') return;
  ctx.save(); if (shake > 0) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  drawCusts(); drawTray(); drawGrill(); drawTools(); drawCat(); drawPops();
  ctx.restore();
  if (golden > 0) { ctx.strokeStyle = Math.floor(t * 8) % 2 ? C.yel : '#ffb000'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, H - 6); }
  const left = Math.max(0, Math.ceil(dayLen() - dayTime));
  drawTopHUD(ctx, W, { level, sub: `남은 ${left}초 · 목표 ${goal().toLocaleString()}`, pct: Math.min(1, money / goal()), label: golden > 0 ? `황금 타임 ${Math.ceil(golden)}` : `${mod ? mod.icon + ' ' : ''}매출 ${money.toLocaleString()}`, color: golden > 0 ? C.yel : C.lime });
  if (state === 'play') {
    if (dayTime < 6) drawTip(ctx, W, L.grill.y + L.grill.h / 2, '틀을 눌러 반죽 → 한 번 더 눌러 속 넣기 → 노란 칸에서 뒤집기!');
    else if (left <= 8 && Math.floor(t * 4) % 2) drawTip(ctx, W, L.grill.y + L.grill.h / 2, `서둘러요! ${left}초`);
  }
}
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
requestAnimationFrame(loop);

window.__game = {
  get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; mod = MODS.find(m => m.id === id) || null; }, startLevel: () => startDay(),
  get state() { return state; }, get level() { return level; }, get money() { return money; }, get tray() { return tray; }, get custs() { return custs; },
  get molds() { return molds; }, get cat() { return cat; }, get golden() { return golden; }, get selected() { return selected; }, get layout() { return L; },
  startDay, spawnCust, setTime: v => { dayTime = v; }, setMoney: v => { money = v; }, spawnCat: () => { catTimer = 0; level = Math.max(level, 2); }, FILL, cookSpeed,
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
