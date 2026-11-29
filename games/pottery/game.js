// 우주 도자기 공방: 돌아가는 물레 위 점토를 "내 손"으로 빚는다.
// 점토 모델: 높이를 N칸으로 나눈 반지름 배열 + 키 h. 부피(Σr²·dy)는 늘 같게 유지한다.
//  - 옆에서 조이면 그 높이가 가늘어지고, 빠진 부피만큼 키가 자란다
//  - 위에서 누르면 키가 줄고 전체가 넓적해진다
//  - 위 가운데를 누르면 입구(구멍)가 뚫리고, 입구 안에서 바깥으로 밀면 넓어진다
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { COLORS } from '../../js/avatar.js';
import { C, PX, KR, drawSpace, drawTopHUD, drawTip, pxBox, pxBar, drawEmoji, drawPlanet, pixelizeBigs, setPixelEmoji } from '../../js/space.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';

const GAME_ID = 'pottery', MAX_LIVES = 3;
const MODS = [
  { id: 'fast', icon: '⚡', name: '고속 물레', desc: '물레가 빨라서 점토가 1.7배 빨리 변해요. 살살! · 1.3배', color: '#ffe14d', mult: 1.3 },
  { id: 'dry', icon: '🏜', name: '건조한 날', desc: '손이 두 배 빨리 말라요. 물통을 자주! · 1.25배', color: '#ff9a3a', mult: 1.25 },
  { id: 'wobble', icon: '🌀', name: '삐뚤 점토', desc: '중심이 크게 틀어진 채 시작해요. 먼저 꽉 잡아요 · 1.3배', color: '#b18cff', mult: 1.3 },
  { id: 'blind', icon: '🙈', name: '기억력 테스트', desc: '밑그림이 4초 뒤 사라져요. 잘 봐 두세요! · 1.5배', color: '#5ef2ff', mult: 1.5, min: 3 },
  { id: 'cat', icon: '🐈', name: '우주 고양이', desc: '고양이가 도자기를 콕 찔러요. 보이면 탭! · 1.4배', color: '#ff4fd8', mult: 1.4, min: 3 },
];
let mod = null, nextMod = null;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const LS = 'pottery-v1';
const loadLife = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } };
const saveLife = v => { try { localStorage.setItem(LS, JSON.stringify(v)); } catch {} };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const pick = a => a[(Math.random() * a.length) | 0];

// ---------- 목표 도자기 모양 (높이 비율 t → 반지름 비율, 키/최대반지름, 입구 깊이 비율) ----------
const SHAPES = [
  { id: 'cup', name: '컵', pts: [[0, .84], [.5, .92], [1, 1]], hr: 2.3, open: .82 },
  { id: 'bowl', name: '사발', pts: [[0, .42], [.35, .76], [.7, .95], [1, 1]], hr: .85, open: .78 },
  { id: 'flower', name: '화분', pts: [[0, .66], [.85, .95], [.9, 1], [1, 1]], hr: 1.5, open: .8 },
  { id: 'jar', name: '항아리', pts: [[0, .56], [.2, .84], [.45, 1], [.72, .82], [.87, .5], [1, .6]], hr: 1.5, open: .72 },
  { id: 'vase', name: '꽃병', pts: [[0, .5], [.25, 1], [.5, .72], [.7, .36], [.87, .3], [1, .55]], hr: 2.6, open: .7 },
  { id: 'plate', name: '넓은 접시', pts: [[0, .55], [.5, .88], [1, 1]], hr: .38, open: .55 },
  { id: 'moon', name: '달항아리', pts: [[0, .42], [.15, .78], [.5, 1], [.85, .78], [.95, .55], [1, .58]], hr: 1.95, open: .7 },
  { id: 'gourd', name: '호리병', pts: [[0, .62], [.22, 1], [.45, .56], [.55, .42], [.72, .72], [.88, .46], [1, .33]], hr: 2.4, open: .35 },
  { id: 'rocket', name: '우주 로켓', pts: [[0, .95], [.14, .62], [.6, .56], [.84, .4], [1, .1]], hr: 3.1, open: 0 },
  { id: 'ufo', name: 'UFO 그릇', pts: [[0, .36], [.3, .52], [.56, 1], [.72, .64], [1, .44]], hr: .75, open: .5 },
];
const ORDER = ['cup', 'bowl', 'flower', 'jar', 'vase', 'plate', 'moon', 'gourd', 'rocket', 'ufo'];
// 점(t, f)들을 부드럽게 잇는 곡선 (Hermite)
function curve(pts, t) {
  t = clamp(t, 0, 1);
  let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const [t0, f0] = pts[i], [t1, f1] = pts[i + 1];
  const slope = k => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; return (b[1] - a[1]) / Math.max(1e-6, b[0] - a[0]); };
  const d = t1 - t0, u = (t - t0) / d, m0 = slope(i) * d, m1 = slope(i + 1) * d;
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * f0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * f1 + (u3 - u2) * m1;
}

// ---------- 점토 ----------
const N = 64, MINR = 7, MAXR = 160, MINH = 26, MAXH = 330, WALL = 11, FLOOR = 14;
let clay = null;   // { r: Float32Array(N), h, hole, rid: Float32Array(N) }
let V0 = 0, target = null;
const slY = i => (i + 0.5) / N * clay.h;
function vol(c = clay) { let s = 0; for (let i = 0; i < N; i++) s += c.r[i] * c.r[i]; return s * c.h / N; }
function rAt(y, c = clay) {
  if (y < 0 || y > c.h) return 0;
  const f = clamp(y / c.h * N - 0.5, 0, N - 1), i = Math.floor(f), k = f - i;
  return lerp(c.r[i], c.r[Math.min(N - 1, i + 1)], k);
}
const innerAt = (y, c = clay) => (c.hole > 0 && y > c.h - c.hole) ? Math.max(2, rAt(y, c) - WALL) : 0;
function newClay(lump = 1) {
  const r = new Float32Array(N), rid = new Float32Array(N);
  const ph = Math.random() * 6;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    r[i] = 64 * curve([[0, 1], [.55, .9], [.85, .7], [1, .38]], t) * (1 + Math.sin(t * 9 + ph) * 0.05 * lump);
    rid[i] = Math.random();
  }
  clay = { r, h: 92, hole: 0, rid };
  V0 = vol();
}
// 부피를 V0으로 되돌린다: 반지름 모양은 그대로 두고 키로 맞추고, 키가 한계면 반지름을 키우거나 줄인다
function conserve() {
  const v = vol();
  if (v <= 0) return;
  let h = clay.h * V0 / v;
  const hc = clamp(h, MINH, MAXH);
  clay.h = hc;
  if (hc !== h) { const k = Math.sqrt(h / hc); for (let i = 0; i < N; i++) clay.r[i] = clamp(clay.r[i] * k, MINR, MAXR); }
  clay.hole = Math.min(clay.hole, clay.h - FLOOR);
  if (clay.hole < 4 && clay.hole > 0 && !opened) clay.hole = 0;
}
let opened = false;
function makeTarget(shape, level) {
  const pts = level >= 10 ? shape.pts.map(([t, f], i) => [t, clamp(f * (1 + (Math.random() - 0.5) * 0.18 * (i > 0)), 0.08, 1.15)]) : shape.pts;
  let s2 = 0; for (let i = 0; i < 200; i++) { const f = curve(pts, (i + 0.5) / 200); s2 += f * f; }
  s2 /= 200;
  const R = Math.cbrt(V0 / (shape.hr * s2)), H = R * shape.hr;
  return { ...shape, pts, R, H, depth: shape.open ? H * shape.open : 0, rAt: y => (y < 0 || y > H) ? 0 : R * curve(pts, y / H) };
}
// 밑그림과 얼마나 같은가: 옆모습 넓이의 겹침(IoU) → 0~100점
function matchScore(c = clay, tg = target) {
  if (!tg) return 0;
  const top = Math.max(c.h, tg.H), M = 90;
  let mn = 0, mx = 0;
  for (let k = 0; k < M; k++) {
    const y = (k + 0.5) / M * top, a = rAt(y, c), b = tg.rAt(y);
    mn += Math.min(a, b); mx += Math.max(a, b);
  }
  const iou = mx ? mn / mx : 0;
  let pct = Math.pow(clamp((iou - 0.62) / 0.34, 0, 1), 0.85) * 100;
  if (tg.open) pct *= 0.78 + 0.22 * clamp(c.hole / (tg.depth * 0.8), 0, 1);
  else if (c.hole > 6) pct *= 0.85;
  pct *= 1 - clamp(wob / 90, 0, 0.18);
  return clamp(pct, 0, 100);
}

// ---------- 상태 ----------
let W = 0, H = 0, DPR = 1, S = 1, HS = 1, t = 0, spin = 0, spinV = 8;
let state = 'intro';               // intro | play | fire | potres | over
let level = 1, lives = MAX_LIVES, score = 0, timeLeft = 0, timeMax = 0, match = 0, levelT = 0;
let water = 1, mud = 0, wetGlow = 0, wob = 0, wob0 = 1, mode = null, prevRegion = 'side', contactAmt = 0;
let parts = [], pops = [], gallery = [], fireT = 0, potResult = null, cat = null, catT = 8, tipStep = 0, shake = 0;
let squeakT = 0, warnT = 0, matches = [];
const hand = { vx: 0, vy: 0, x: 0, y: 0, tx: 0, ty: 0, ang: Math.PI, flip: true, pressed: false, touch: false, curl: 0, seen: false };
const sleeve = (() => { try { const p = profile.load(), c = COLORS[p.look?.color]; return c ? [c.b, c.s] : ['#ffb3d1', '#e07aa8']; } catch { return ['#ffb3d1', '#e07aa8']; } })();

const passLine = () => Math.min(80, 50 + (level - 1) * 3);
const levelTime = () => Math.max(32, 55 - (level - 1) * 2.2);
const rate = () => (mod?.id === 'fast' ? 1.7 : 1) * (water < 0.22 ? 0.45 : 1);

// ---------- 화면 좌표 ----------
let CX = 0, BY = 0;
const sx = x => CX + x * S;
let lift = 0;
const sy = y => BY - lift - y * S;
const wx = px => (px - CX) / S;
const wy = py => (BY - lift - py) / S;
const potOX = () => wob * Math.sin(spin * 0.5) * 0.9;   // 중심이 안 잡히면 흔들린다
const bucket = () => { const land = W > H * 1.15; return { x: land ? 64 : 52, y: H - (land ? 60 : 64), r: land ? 40 : 38 }; };

// ---------- 흐름 ----------
function newGame() {
  level = 1; lives = MAX_LIVES; score = 0; gallery = []; matches = [];
  $('intro').hidden = true; $('clear').hidden = true;
  startLevel();
}
function startLevel() {
  mod = nextMod ? MODS.find(m => m.id === nextMod) || null : shell.pickMod(MODS, level); nextMod = null;
  newClay(mod?.id === 'wobble' ? 2 : 1);
  opened = false;
  const shape = level <= ORDER.length ? SHAPES.find(s => s.id === ORDER[level - 1]) : pick(SHAPES);
  target = makeTarget(shape, level);
  wob0 = wob = mod?.id === 'wobble' ? 34 : Math.max(6, 12 + Math.min(10, level));
  water = 1; mud *= 0.4; mode = null; contactAmt = 0;
  timeMax = timeLeft = levelTime(); levelT = 0; spinV = 8; fireT = 0; potResult = null;
  cat = null; catT = 5 + Math.random() * 3; parts = []; pops = []; tipStep = 0;
  state = 'play';
  $('potres').hidden = true; $('done').hidden = false; $('done').classList.remove('ready');
  if (mod) shell.showMod(mod, level);
  else shell.banner(`🎯 ${target.name}`, level === 1 ? '점선 밑그림처럼 빚어 보세요!' : `${Math.round(passLine())}% 이상 똑같으면 성공`, { kicker: `LV.${String(level).padStart(2, '0')}`, color: C.cyan });
  if (!hand.seen) { hand.x = hand.tx = sx(140); hand.y = hand.ty = sy(60); }
  sound.play('whoosh');
}
function finish() {
  if (state !== 'play') return;
  state = 'fire'; fireT = 0; mode = null;
  $('done').hidden = true;
  match = matchScore();
  const pass = match >= passLine();
  const stars = !pass ? 0 : match >= 93 ? 3 : match >= 85 ? 2 : 1;
  const glaze = pass ? pickGlaze(stars, match) : null;
  const m = mod?.mult || 1;
  const pts = pass ? Math.round((match * 10 + Math.round(timeLeft) * 6 + [0, 100, 250, 500][stars]) * m) : Math.round(match * 2);
  potResult = { pass, stars, pct: Math.round(match), pts, glaze, name: target.name };
  sound.play('drop');
}
function showPotResult() {
  state = 'potres';
  const r = potResult;
  score += r.pts; matches.push(r.pct);
  if (r.pass) gallery.push({ r: Float32Array.from(clay.r), h: clay.h, hole: clay.hole, glaze: r.glaze, name: `${r.glaze.name} ${r.name}`, stars: r.stars });
  else lives--;
  $('pr-stars').textContent = r.pass ? '⭐'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : '💔';
  $('pr-pct').textContent = `${r.pct}%`; $('pr-pct').className = 'pr-pct' + (r.pass ? '' : ' bad');
  $('pr-title').textContent = r.pass ? `${r.glaze.name} ${r.name} 완성!` : '쩍! 가마에서 깨졌쥬…';
  $('pr-msg').textContent = r.pass
    ? (r.stars === 3 ? pick(['장인의 손길! 박물관 가야겠쥬?', '이건 국보급이쥬…', '손이 금손이쥬!']) : r.stars === 2 ? pick(['꽤 그럴싸하쥬!', '조금만 더 매끈하게!', '시장에 내놔도 팔리겠쥬']) : pick(['아슬아슬 합격!', '삐뚤빼뚤해도 내 작품!', '쓸 수는 있겠쥬…?']))
    : `${Math.round(passLine())}%는 넘어야 해요 · 남은 목숨 ${'♥'.repeat(Math.max(0, lives))}${lives > 0 ? '' : ' 없음'}`;
  $('pr-pts').innerHTML = `+${r.pts.toLocaleString()}점 <small>총 ${score.toLocaleString()}점</small>`;
  $('next').textContent = lives > 0 ? '다음 도자기 ▶' : '결과 보기';
  $('potres').hidden = false;
  if (r.pass) sound.play(r.stars === 3 ? 'win' : 'ok'); else { sound.play('wrong'); setTimeout(() => sound.play('taunt'), 260); }
}
function nextPot() {
  if (state !== 'potres') return;
  $('potres').hidden = true;
  if (lives <= 0) return endGame();
  level++; startLevel();
}
const GLAZES = [
  { name: '청자', c: '#8fc4a8', pat: 'wave', pc: '#5f9a80' },
  { name: '백자', c: '#efece2', pat: 'blue', pc: '#3a63b8' },
  { name: '분청', c: '#bfa88c', pat: 'brush', pc: '#f3ede0' },
  { name: '흑유', c: '#2e2624', pat: 'drip', pc: '#a8572e' },
  { name: '하늘 유약', c: '#7fc8f0', pat: 'bands', pc: '#3b84c4' },
  { name: '딸기 유약', c: '#f4a3c0', pat: 'dots', pc: '#ffffff' },
];
function pickGlaze(stars, pct) {
  if (stars === 3 && pct >= 96) return { name: '황금', c: '#f0c948', pat: 'bands', pc: '#b8861c', shine: 1 };
  if (stars === 3) return { name: '은하수', c: '#3a2d85', pat: 'stars', pc: '#ffffff', shine: 1 };
  return pick(GLAZES);
}

// ---------- 손으로 빚기 ----------
function regionOf(lx, y) {
  if (y > clay.h) return 'above';
  if (y < 0) return 'side';
  const ax = Math.abs(lx), r = rAt(y);
  if (ax >= r) return 'side';
  if (clay.hole > 0 && y > clay.h - clay.hole && ax < innerAt(y)) return 'hole';
  return 'solid';
}
function enterMode(prev, lx, y) {
  const ax = Math.abs(lx), rTop = rAt(clay.h - 1);
  if (prev === 'side') return 'squeeze';
  if (prev === 'hole') return (y < clay.h - clay.hole + 2 && ax < innerAt(clay.h - clay.hole + 3) + 2) ? 'drill' : 'widen';
  // 위에서 들어옴: 가운데면 구멍, 가장자리면 누르기
  if (clay.hole > 0) return ax < innerAt(clay.h - 1) + 2 ? 'drill' : 'press';
  return ax < Math.max(12, rTop * 0.42) ? 'drill' : 'press';
}
function gauss(i, yc, sig) { const d = (slY(i) - yc) / sig; return Math.exp(-d * d); }
function shape(dt) {
  const lx = wx(hand.x) - potOX(), y = wy(hand.y);
  const reg = regionOf(lx, y), ax0 = Math.abs(lx), rTop = rAt(clay.h - 1);
  if (!hand.pressed) { mode = null; prevRegion = reg === 'solid' ? 'side' : reg; contactAmt = 0; return; }
  // 손바닥은 넓다: 꼭대기 근처를 위에서 누르면 점토 옆으로 살짝 벗어나도 누르기
  const onTop = y <= clay.h + 5 && y > clay.h - 24 && ax0 < rTop + 32;
  const goingDown = hand.vy < -25 && -hand.vy > Math.abs(hand.vx) * 0.7;
  if (mode === 'press' && !(y <= clay.h + 6 && ax0 < rTop + 36)) mode = null;
  if (!mode && reg === 'side' && onTop && goingDown && (prevRegion === 'above' || prevRegion === null)) { mode = 'press'; sound.play('pick'); }
  if (reg !== 'solid' && mode !== 'press' && !(mode === 'drill' && reg === 'hole')) {
    mode = null; prevRegion = reg; contactAmt = Math.max(0, contactAmt - dt * 6);
    // 물통에 손 넣기
    const b = bucket();
    if (Math.hypot(hand.x - b.x, hand.y - b.y) < b.r + 10) wetHands(dt);
    return;
  }
  if (!mode) {
    if (prevRegion === null) {
      // 점토 위에서 바로 눌렀을 때: 가까운 쪽(옆/위)에서 들어온 걸로
      const r = rAt(y);
      prevRegion = (clay.h - y) < (r - ax0) ? 'above' : 'side';
    } else if (prevRegion === 'side' && goingDown && y > clay.h * 0.6) prevRegion = 'above';   // 위에서 내려오다 옆구리로 들어와도 위에서 누른 걸로
    mode = enterMode(prevRegion, lx, y);
    sound.play('pick');
  }
  const ax = Math.abs(lx), k = 1 - Math.exp(-6.5 * rate() * dt), sig = Math.max(9, clay.h * 0.075);
  let moved = 0;
  const dry = water < 0.22;
  if (mode === 'squeeze' || mode === 'press') wob = Math.max(0, wob - dt * (wob0 / 1.6 + 4) * (dry ? 0.5 : 1));
  const lumpy = clamp((wob - 3) / 25, 0, 1) + (dry ? 0.5 : 0);
  if (mode === 'squeeze') {
    const minIn = clay.hole > 0 ? WALL + 4 : MINR;
    for (let i = 0; i < N; i++) {
      const w = gauss(i, y, sig); if (w < 0.01) continue;
      const tr = Math.max(minIn * ((clay.hole > 0 && slY(i) > clay.h - clay.hole) ? 1 : 0.6), ax);
      if (clay.r[i] > tr) { const d = (tr - clay.r[i]) * k * w; clay.r[i] += d; moved -= d; }
      if (lumpy > 0) clay.r[i] += (Math.random() - 0.5) * lumpy * 1.6 * w;
      clay.rid[i] = lerp(clay.rid[i], Math.random(), 0.25 * w);
    }
    conserve();
  } else if (mode === 'press') {
    const want = clamp(y, Math.max(MINH, clay.hole > 0 ? FLOOR + 6 : MINH), clay.h);
    if (want < clay.h) {
      const h0 = clay.h, h1 = Math.max(lerp(h0, want, k * 0.8), h0 - 75 * rate() * dt);
      const s = Math.sqrt(h0 / h1);
      for (let i = 0; i < N; i++) {
        // 위쪽이 더 많이 퍼진다 (누르는 손 아래)
        const tt = (i + 0.5) / N, kk = lerp(1, s * s, 0.35 + 0.65 * tt);
        clay.r[i] = clamp(clay.r[i] * Math.sqrt(kk), MINR, MAXR);
      }
      clay.h = h1; moved = (h0 - h1) * 3;
      conserve();
      if (clay.hole > 0) clay.hole = Math.max(0, clay.hole - (h0 - clay.h));
    }
  } else if (mode === 'drill') {
    const rTop = rAt(clay.h - 1);
    if (rTop < WALL + 6) { if (warnT <= 0) { pops.push({ x: hand.x, y: hand.y - 40, txt: '입구가 너무 좁아요!', life: 1.2, c: C.red }); warnT = 1.4; } }
    else {
      const want = clamp(clay.h - y, 0, clay.h - FLOOR);
      if (want > clay.hole) { const d = (want - clay.hole) * Math.min(1, k * 1.4); clay.hole += d; moved = d * 2; if (!opened && clay.hole > 4) { opened = true; sound.play('pop'); } }
    }
  } else if (mode === 'widen') {
    const tr = ax + WALL;
    for (let i = 0; i < N; i++) {
      if (slY(i) < clay.h - clay.hole - 2) continue;
      const w = gauss(i, y, sig); if (w < 0.01) continue;
      if (clay.r[i] < tr) { const d = (Math.min(tr, MAXR) - clay.r[i]) * k * w * 0.8; clay.r[i] += d; moved += d; }
      clay.rid[i] = lerp(clay.rid[i], Math.random(), 0.25 * w);
    }
    conserve();
  }
  // 손이 점토에 닿아 있는 동안: 물이 마르고 손에 흙이 묻는다
  water = Math.max(0, water - dt * (mod?.id === 'dry' ? 0.07 : 0.034));
  mud = Math.min(1, mud + dt * 0.12);
  contactAmt = Math.min(1, contactAmt + dt * 5);
  if (dry) {
    wob = Math.min(wob0 + 6, wob + dt * 3);
    squeakT -= dt; if (squeakT <= 0) { sound.tone(700 + Math.random() * 300, 0.12, { type: 'sawtooth', vol: 0.12, slide: 200 }); squeakT = 0.45; }
  }
  if (moved > 0.4 && Math.random() < 0.6) slip(lx, y);
  if (level === 1) progressTips();
}
function wetHands(dt) {
  if (water < 0.98 && Math.random() < 0.5) {
    const b = bucket();
    for (let i = 0; i < 3; i++) parts.push({ x: b.x + (Math.random() - 0.5) * 30, y: b.y - 10, vx: (Math.random() - 0.5) * 140, vy: -120 - Math.random() * 160, life: 0.6, c: '#8fd8ff', sz: 3, g: 600, screen: true });
  }
  if (water < 0.95 && wetGlow < 0.5) sound.play('splash');
  water = Math.min(1, water + dt * 2.5); mud = Math.max(0, mud - dt * 0.8); wetGlow = 1;
}
function slip(lx, y) {
  const side = lx < 0 ? -1 : 1, px = sx(potOX() + side * rAt(y)), py = sy(y);
  parts.push({ x: px, y: py, vx: side * (60 + Math.random() * 120) + (Math.random() - 0.5) * 40, vy: -40 - Math.random() * 90, life: 0.5 + Math.random() * 0.4, c: Math.random() < 0.5 ? '#9a5a3a' : '#c98a62', sz: 2 + Math.random() * 3, g: 500, screen: true });
}
function progressTips() {
  if (tipStep === 0 && wob < 4) { tipStep = 1; sound.play('star'); pops.push({ x: sx(0), y: sy(clay.h + 30), txt: '중심 잡기 완료!', life: 1.4, c: C.lime }); }
  if (tipStep === 1 && clay.h > 118) tipStep = 2;
  if (tipStep === 2 && clay.hole > 30) tipStep = 3;
}

// ---------- 고양이 방해꾼 ----------
function updateCat(dt) {
  if (mod?.id !== 'cat') return;
  if (!cat) { catT -= dt; if (catT <= 0) { const side = Math.random() < 0.5 ? -1 : 1; cat = { side, x: side * (W / S / 2 + 60), phase: 'come', t: 0 }; sound.play('taunt'); } return; }
  cat.t += dt;
  const tx = cat.side * (rAt(clay.h * 0.4) + 34);
  if (cat.phase === 'come') { cat.x += (tx - cat.x) * Math.min(1, dt * 1.6); if (Math.abs(cat.x - tx) < 4) { cat.phase = 'wind'; cat.t = 0; } }
  else if (cat.phase === 'wind' && cat.t > 1.3) {
    const yc = clay.h * (0.25 + Math.random() * 0.6);
    for (let i = 0; i < N; i++) clay.r[i] = Math.max(MINR, clay.r[i] - 13 * gauss(i, yc, clay.h * 0.07));
    conserve(); wob = Math.min(wob0, wob + 8); shake = 0.6;
    sound.play('crack'); setTimeout(() => sound.play('taunt'), 200);
    pops.push({ x: sx(cat.x), y: sy(yc) - 30, txt: '냥! 콕 찔렀쥬~ 😼', life: 1.4, c: C.mag });
    cat.phase = 'leave';
  } else if (cat.phase === 'leave') { cat.x += cat.side * 420 * dt; if (Math.abs(cat.x) > W / S / 2 + 80) { cat = null; catT = 6 + Math.random() * 4; } }
}
function shooCat(px, py) {
  if (!cat || cat.phase === 'leave') return false;
  if (Math.hypot(px - sx(cat.x), py - sy(14)) > 52) return false;
  cat.phase = 'leave'; cat.side *= -1;
  const p = Math.round(60 * (mod?.mult || 1)); score += p;
  pops.push({ x: px, y: py - 40, txt: `훠이! +${p}`, life: 1.1, c: C.lime });
  sound.play('ok');
  return true;
}

// ---------- 입력: 손이 포인터를 따라온다 ----------
const TOUCH_LIFT = 46;   // 폰에서는 손가락에 가리지 않게 살짝 위로
function setTarget(e) {
  const r = canvas.getBoundingClientRect();
  hand.touch = e.pointerType === 'touch' || e.pointerType === 'pen';
  hand.tx = e.clientX - r.left; hand.ty = e.clientY - r.top - (hand.touch ? TOUCH_LIFT : 0);
  hand.seen = true;
}
canvas.addEventListener('pointerdown', e => {
  sound.unlock();
  if (state !== 'play' || shell.paused()) return;
  const r = canvas.getBoundingClientRect();
  if (shooCat(e.clientX - r.left, e.clientY - r.top)) return;
  setTarget(e);
  hand.x = hand.tx; hand.y = hand.ty;
  hand.pressed = true; prevRegion = null;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener('pointermove', e => { setTarget(e); });
const release = () => { hand.pressed = false; mode = null; };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (state === 'play' && !shell.paused() && e.code === 'Enter' && !e.repeat) { e.preventDefault(); finish(); }
  else if (state === 'potres' && (e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); nextPot(); }
});
$('done').onclick = () => finish();
$('next').onclick = () => nextPot();

// ---------- 끝 ----------
function endGame() {
  state = 'over';
  $('done').hidden = true; $('potres').hidden = true;
  const life = loadLife(), made = gallery.length;
  const newBest = made > (life.bestPots || 0);
  if (newBest) life.bestPots = made;
  life.total = (life.total || 0) + made;
  saveLife(life);
  const avg = matches.length ? Math.round(matches.reduce((a, b) => a + b, 0) / matches.length) : 0;
  const stars = made >= 8 ? 3 : made >= 5 ? 2 : made >= 2 ? 1 : 0;
  $('clear').querySelector('h2').textContent = made ? `도자기 ${made}점 완성!` : '하나도 못 구웠쥬…';
  setPixelEmoji($('clear').querySelector('.big'), made >= 5 ? '🏆' : '🏺');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${level}단계까지 · 평균 일치율 ${avg}%${newBest ? ' · 🎉 인생 최다 작품!' : life.bestPots ? ` · 최고 ${life.bestPots}점` : ''}`;
  const shelf = $('shelf'); shelf.innerHTML = '';
  for (const g of gallery.slice(-12)) {
    const f = document.createElement('figure'), img = document.createElement('img'), cap = document.createElement('figcaption');
    img.src = potThumb(g); img.alt = g.name; cap.textContent = g.name;
    f.append(img, cap); shelf.append(f);
  }
  $('score-box').innerHTML = `${score.toLocaleString()}점`;
  const coins = profile.record(GAME_ID, { cleared: made >= 2, level, acc: avg / 100, gain: score });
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
function showVs() { const u = backend.configured && backend.user(); challenge.resultBox($('vsbox'), GAME_ID, '우주 도자기 공방', VS, score, level, u ? u.nickname : ''); }
function lifeLine() { const l = loadLife(); $('lifebest').textContent = l.bestPots ? `🏺 한 판 최다 ${l.bestPots}점 · 지금까지 구운 도자기 ${l.total || 0}점` : ''; }
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`; if (u) w.querySelector('b').textContent = u.nickname; }
}
lifeLine();
pixelizeBigs();
$('start').onclick = () => { sound.unlock(); newGame(); };
$('retry').onclick = () => newGame();
shell.init({
  game: GAME_ID, track: 'clay', countdown: true, buddy: 'tr',
  isPlaying: () => state === 'play' || state === 'fire',
  onRestart: () => { $('potres').hidden = true; newGame(); }, restartLabel: '처음부터 다시 빚기',
  info: () => `${level}단계 · 🎯 ${target?.name || ''} · 일치 ${Math.round(match)}% · 목숨 ${'♥'.repeat(Math.max(0, lives))} · ${score.toLocaleString()}점${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
shell.onPause(p => { if (p) release(); });

// ---------- 물레 소리 (게임이 직접 만든 소리도 공용 음량 버스로) ----------
let hum = null;
function ensureHum() {
  if (hum) return hum;
  const ac = sound.context(), out = sound.out();
  if (!ac || !out) return null;
  const g = ac.createGain(); g.gain.value = 0; g.connect(out);
  const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = 58;
  const og = ac.createGain(); og.gain.value = 0.35; o.connect(og).connect(g); o.start();
  // 젖은 점토 문지르는 소리: 낮게 거른 잡음
  const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 6; }
  const n = ac.createBufferSource(); n.buffer = buf; n.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.8;
  const ng = ac.createGain(); ng.gain.value = 0; n.connect(f).connect(ng).connect(g); n.start();
  hum = { ac, g, o, ng, f };
  return hum;
}
function updateHum() {
  const h = (state === 'play' || state === 'fire') ? ensureHum() : hum;
  if (!h) return;
  const now = h.ac.currentTime, on = state === 'play' || (state === 'fire' && fireT < 0.6);
  h.g.gain.setTargetAtTime(on ? 0.5 : 0, now, 0.15);
  h.o.frequency.setTargetAtTime(40 + spinV * 2.6, now, 0.2);
  h.ng.gain.setTargetAtTime(mode ? 0.9 * contactAmt : 0, now, 0.05);
  h.f.frequency.setTargetAtTime(mode === 'squeeze' ? 380 + clay.h : 300, now, 0.1);
}

// ---------- 갱신 ----------
function update(dt) {
  t += dt; levelT += dt; shake = Math.max(0, shake - dt * 2);
  warnT -= dt; wetGlow = Math.max(0, wetGlow - dt * 0.5);
  // 손: 포인터를 살짝 늦게 따라와서 묵직한 느낌
  const f = 1 - Math.exp(-(hand.pressed ? 22 : 16) * dt);
  const ox = hand.x, oy = hand.y;
  hand.x += (hand.tx - hand.x) * f; hand.y += (hand.ty - hand.y) * f;
  if (dt > 0) { const kv = 1 - Math.exp(-14 * dt); hand.vx += ((hand.x - ox) / dt / S - hand.vx) * kv; hand.vy += (-(hand.y - oy) / dt / S - hand.vy) * kv; }
  if (state === 'play') {
    spin += dt * spinV * (mod?.id === 'fast' ? 1.5 : 1);
    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = 0; finish(); }
    else {
      shape(dt);
      if (!hand.pressed) water = Math.max(0, water - dt * 0.006);
      updateCat(dt);
      match = matchScore();
      $('done').classList.toggle('ready', match >= passLine());
      if (timeLeft < 6 && Math.ceil(timeLeft) !== Math.ceil(timeLeft + dt)) sound.play('tick');
    }
  } else if (state === 'fire') {
    fireT += dt;
    spinV = Math.max(0, spinV - dt * 14); spin += dt * spinV;
    if (fireT > 0.6 && fireT < 2.1 && Math.random() < 0.8) {
      for (let i = 0; i < 2; i++) parts.push({ x: sx((Math.random() - 0.5) * 2 * (rAt(5) + 30)), y: sy(0) + 4, vx: (Math.random() - 0.5) * 30, vy: -80 - Math.random() * 140, life: 0.6 + Math.random() * 0.5, c: pick(['#ffe14d', '#ff9a3a', '#ff5c3a']), sz: 3 + Math.random() * 4, g: -40, screen: true, fire: true });
    }
    if (fireT > 0.6 && fireT - dt <= 0.6) sound.play('whoosh');
    if (fireT > 2.1 && fireT - dt <= 2.1) {
      if (potResult.pass) { shake = 0.3; sparkle(); sound.play('star'); }
      else { shake = 1.2; sound.play('crack'); setTimeout(() => sound.play('crack'), 90); shards(); }
    }
    if (fireT > 2.8) showPotResult();
  }
  if (state !== 'play' && state !== 'fire') hand.pressed = false;
  // 다 구운 도자기는 들어 올려 보여준다 (결과 카드에 가리지 않게)
  const wantLift = state === 'potres' && W <= H * 1.15 ? Math.max(0, BY - H * 0.52 - clay.h * S * 0.3) : 0;
  lift += (wantLift - lift) * (1 - Math.exp(-5 * dt));
  hand.curl = lerp(hand.curl, hand.pressed ? (mode ? 1 : 0.6) : 0, 1 - Math.exp(-12 * dt));
  // 손 방향: 위에서는 아래를 향하고, 옆에서는 도자기 쪽을 향한다
  if (clay) {
    const lx = wx(hand.x) - potOX(), y = wy(hand.y), top = clay.h;
    const rTop = rAt(top - 1);
    let want;
    const fromTop = (mode === 'drill' || mode === 'press' || mode === 'widen') || (!mode && y > top + 4 && Math.abs(lx) < rTop + 26);
    if (fromTop) want = Math.PI / 2 + (mode === 'widen' ? -Math.sign(lx) * 0.5 : -Math.sign(lx) * 0.12);
    else want = lx < 0 ? 0 : Math.PI;
    let d = want - hand.ang; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    hand.ang += d * (1 - Math.exp(-10 * dt));
    hand.flip = lx > 0;
  }
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g ?? 400) * dt; p.life -= dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  for (const p of pops) { p.y -= 26 * dt; p.life -= dt; }
  for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
  updateHum();
}
function sparkle() {
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 180; parts.push({ x: sx(0), y: sy(clay.h * 0.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.6 + Math.random() * 0.6, c: pick([C.yel, '#fff', C.cyan]), sz: 3, g: 120, screen: true }); }
}
function shards() {
  for (let i = 0; i < 22; i++) { const a = -Math.random() * Math.PI, v = 120 + Math.random() * 220; parts.push({ x: sx((Math.random() - 0.5) * 60), y: sy(clay.h * Math.random()), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 + Math.random() * 0.5, c: pick(['#c9a184', '#a87656', '#e0c0a0']), sz: 4 + Math.random() * 5, g: 900, screen: true }); }
}

// ---------- 그리기: 도자기 ----------
const shadeCache = new Map();
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
// 원통에 빛이 왼쪽 위에서 비칠 때의 가로 명암 띠 (한 줄짜리 그림을 늘여 쓴다)
function shadeTex(hex, gloss = 0) {
  const key = hex + gloss;
  if (shadeCache.has(key)) return shadeCache.get(key);
  const c = document.createElement('canvas'); c.width = 128; c.height = 1;
  const x = c.getContext('2d'), img = x.createImageData(128, 1), [r, g, b] = hexRgb(hex);
  for (let i = 0; i < 128; i++) {
    const u = (i + 0.5) / 128 * 2 - 1, n = Math.sqrt(Math.max(0, 1 - u * u));   // 원통 단면의 법선
    const light = clamp(0.35 + 0.75 * (n * 0.8 + -u * 0.45), 0.15, 1.25);
    const spec = Math.pow(Math.max(0, 1 - Math.abs(u + 0.42) * 3.2), 3) * (0.25 + gloss * 0.65);
    const rim = Math.pow(Math.abs(u), 10) * 0.25;
    img.data[i * 4] = clamp(r * light + 255 * spec - rim * 80, 0, 255);
    img.data[i * 4 + 1] = clamp(g * light + 255 * spec - rim * 80, 0, 255);
    img.data[i * 4 + 2] = clamp(b * light + 255 * spec - rim * 60, 0, 255);
    img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  shadeCache.set(key, c);
  return c;
}
const TILT = 0.24;
// pot = { r, h, hole, glaze?, wet?, fire? } 를 (cx, by) 기준, 배율 k로 그린다
function drawPot(g, pot, cx, by, k, { spinA = 0, wet = 0.6, fire = 0, glazeK = 1, crack = 0, ghost = false } = {}) {
  const P = { r: pot.r, h: pot.h, hole: pot.hole };
  const ra = y => rAt(y, P), rin = y => innerAt(y, P);
  const glazed = pot.glaze && glazeK > 0;
  const baseCol = glazed ? pot.glaze.c : fire > 0 ? mixHex('#a8653f', '#d9a27c', fire) : '#a8653f';
  const tex = shadeTex(baseCol, glazed ? (pot.glaze.shine ? 1 : 0.7) : wet * 0.55);
  g.save();
  g.imageSmoothingEnabled = true;
  const top = by - pot.h * k, rows = Math.max(2, Math.round(pot.h * k));
  // 바닥 그림자
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath(); g.ellipse(cx + 4, by + 2, (ra(1) + 8) * k, (ra(1) + 8) * k * TILT, 0, 0, Math.PI * 2); g.fill();
  // 몸통: 한 줄씩 명암 띠를 늘여 그린다
  const step = k > 0.7 ? 1 : 1;
  for (let py = 0; py < rows; py += step) {
    const y = (rows - py - 0.5) / rows * pot.h, r = ra(y) * k;
    if (r <= 0.3) continue;
    g.drawImage(tex, cx - r, top + py, r * 2, step + 0.6);
  }
  // 밑동 둥근 면 (원근)
  const r0 = ra(0.5) * k;
  g.save(); g.beginPath(); g.ellipse(cx, by, r0, r0 * TILT, 0, 0, Math.PI); g.clip();
  g.drawImage(tex, cx - r0, by - 2, r0 * 2, r0 * TILT + 4); g.restore();
  // 물레 자국(가로 줄) + 회전하는 흙 알갱이
  if (!glazed) {
    for (let i = 0; i < N; i++) {
      const y = (i + 0.5) / N * pot.h, r = ra(y) * k, yy = by - y * k;
      const v = (pot.rid?.[i] ?? 0.5) - 0.5;
      g.fillStyle = v > 0 ? `rgba(255,230,200,${(v * 0.22 * (0.5 + wet)).toFixed(3)})` : `rgba(60,25,10,${(-v * 0.3).toFixed(3)})`;
      g.fillRect(cx - r * 0.96, yy, r * 1.92, Math.max(1, k));
    }
    g.fillStyle = 'rgba(70,32,14,.55)';
    for (let j = 0; j < 46; j++) {
      const u = ((j * 0.6180339) % 1), th = j * 2.399 + spinA;
      const c = Math.cos(th); if (c < 0.1) continue;
      const y = u * pot.h, r = ra(y) * k;
      g.fillRect(cx + Math.sin(th) * r * 0.96 - 1, by - y * k - 1, 2 * c + 0.5, 2);
    }
  } else drawPattern(g, pot, cx, by, k, ra, glazeK);
  // 위 단면 (입구)
  const rt = ra(pot.h - 0.5) * k, ty = top;
  g.fillStyle = glazed ? mixHex(pot.glaze.c, '#ffffff', 0.18) : mixHex(baseCol, '#ffe0c0', 0.22 + wet * 0.1);
  g.beginPath(); g.ellipse(cx, ty, rt, Math.max(1.5, rt * TILT), 0, 0, Math.PI * 2); g.fill();
  if (pot.hole > 0) {
    const ri = rin(pot.h - 0.5) * k, depth = pot.hole * k;
    const gr = g.createLinearGradient(0, ty - ri * TILT, 0, ty + ri * TILT);
    gr.addColorStop(0, glazed ? mixHex(pot.glaze.c, '#000000', 0.25) : '#6a3a22');
    gr.addColorStop(1, glazed ? mixHex(pot.glaze.c, '#000000', 0.6) : '#2b130a');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(cx, ty, ri, Math.max(1, ri * TILT), 0, 0, Math.PI * 2); g.fill();
    // 안쪽 벽 (뒤쪽이 보인다)
    g.save(); g.beginPath(); g.ellipse(cx, ty, ri, Math.max(1, ri * TILT), 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = glazed ? mixHex(pot.glaze.c, '#000000', 0.12) : '#8a4e30';
    g.beginPath(); g.ellipse(cx, ty - Math.min(depth, ri * 0.6) * 0.18, ri * 0.98, ri * TILT * 0.9, 0, Math.PI, 0); g.fill();
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.beginPath(); g.ellipse(cx, ty + ri * TILT * 0.5, ri * 0.8, ri * TILT * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,240,220,.45)'; g.lineWidth = Math.max(1, 1.5 * k);
    g.beginPath(); g.ellipse(cx, ty, (rt + ri) / 2, (rt + ri) / 2 * TILT, 0, Math.PI * 0.05, Math.PI * 0.95); g.stroke();
  }
  // 가마 불빛
  if (fire > 0 && fire < 1 && !ghost) {
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(255,120,30,${(Math.sin(fire * Math.PI) * 0.45).toFixed(3)})`;
    for (let py = 0; py < rows; py += 2) { const y = (rows - py) / rows * pot.h, r = ra(y) * k; g.fillRect(cx - r, top + py, r * 2, 2); }
    g.globalCompositeOperation = 'source-over';
  }
  // 깨짐
  if (crack > 0) {
    g.strokeStyle = `rgba(20,8,4,${Math.min(1, crack * 2)})`; g.lineWidth = Math.max(1.5, 2.2 * k); g.lineCap = 'round';
    const seed = [0.2, -0.35, 0.1, 0.4, -0.15, 0.3, -0.4, 0.05];
    for (const [sx0, n] of [[0.1, 8], [-0.45, 5], [0.5, 5]]) {
      g.beginPath(); let x = cx + sx0 * ra(pot.h) * k, y = top;
      g.moveTo(x, y);
      for (let i = 0; i < n * crack; i++) { y += pot.h * k / n; x += seed[(i + Math.round(sx0 * 10) + 8) % 8] * 26 * k; x = clamp(x, cx - ra((by - y) / k) * k * 0.9, cx + ra((by - y) / k) * k * 0.9); g.lineTo(x, y); }
      g.stroke();
    }
  }
  g.restore();
}
function drawPattern(g, pot, cx, by, k, ra, a) {
  const gl = pot.glaze; g.save(); g.globalAlpha = a;
  const at = (u, th) => { const y = u * pot.h, r = ra(y) * k; return [cx + Math.sin(th) * r * 0.95, by - y * k, Math.cos(th)]; };
  if (gl.pat === 'bands' || gl.pat === 'blue') {
    g.fillStyle = gl.pc;
    for (const u of gl.pat === 'blue' ? [0.12, 0.16, 0.86] : [0.22, 0.5, 0.78]) { const y = u * pot.h, r = ra(y) * k; g.fillRect(cx - r * 0.97, by - y * k, r * 1.94, Math.max(1.5, 3 * k)); }
    if (gl.pat === 'blue') {   // 청화: 파란 넝쿨
      g.strokeStyle = gl.pc; g.lineWidth = Math.max(1, 1.6 * k); g.beginPath();
      for (let i = 0; i <= 40; i++) { const th = -1.3 + i / 40 * 2.6, u = 0.5 + Math.sin(i * 0.7) * 0.12, [x, y] = at(u, th); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      for (let i = 0; i < 6; i++) { const [x, y] = at(0.5 + Math.sin(i * 2.1) * 0.15, -1.1 + i * 0.44); g.beginPath(); g.ellipse(x, y, 4 * k, 2.2 * k, i, 0, Math.PI * 2); g.fillStyle = gl.pc; g.fill(); }
    }
  } else if (gl.pat === 'wave') {
    g.strokeStyle = gl.pc; g.lineWidth = Math.max(1, 2 * k);
    for (const u0 of [0.35, 0.62]) { g.beginPath(); for (let i = 0; i <= 40; i++) { const th = -1.45 + i / 40 * 2.9, [x, y] = at(u0 + Math.sin(i * 0.9) * 0.025, th); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  } else if (gl.pat === 'dots' || gl.pat === 'stars') {
    g.fillStyle = gl.pc;
    for (let j = 0; j < 40; j++) { const u = 0.08 + ((j * 0.618) % 1) * 0.86, th = j * 2.399; if (Math.cos(th) < 0.15) continue; const [x, y, c] = at(u, th); const s = (gl.pat === 'stars' ? 1.6 : 3.2) * k * c; g.fillRect(x - s / 2, y - s / 2, s, s); }
  } else if (gl.pat === 'brush') {
    g.fillStyle = gl.pc; g.globalAlpha = a * 0.55;
    for (let i = 0; i < 9; i++) { const u = 0.3 + i * 0.05, y = u * pot.h, r = ra(y) * k; g.fillRect(cx - r * (0.9 - i * 0.04), by - y * k, r * (1.4 + Math.sin(i) * 0.3), Math.max(1.5, 3 * k)); }
  } else if (gl.pat === 'drip') {
    g.fillStyle = gl.pc;
    for (let j = 0; j < 9; j++) { const th = -1.3 + j * 0.33; const [x, y] = at(1, th), len = (0.12 + ((j * 0.37) % 0.2)) * pot.h * k; g.fillRect(x - 2 * k, y, 4 * k, len); g.beginPath(); g.arc(x, y + len, 2.6 * k, 0, Math.PI * 2); g.fill(); }
  }
  // 반짝
  g.globalAlpha = a * 0.5; g.fillStyle = '#fff';
  const y = pot.h * 0.62, r = ra(y) * k; g.fillRect(cx - r * 0.55, by - y * k - pot.h * k * 0.2, Math.max(2, 3 * k), pot.h * k * 0.32);
  g.restore();
}
function mixHex(a, b, k) { const A = hexRgb(a), B = hexRgb(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], clamp(k, 0, 1)))).join(',')})`; }
function potThumb(p) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 152;
  const g = c.getContext('2d');
  const k = Math.min(100 / p.h, 54 / Math.max(...p.r));
  drawPot(g, p, 64, 140, k, { wet: 0 });
  return c.toDataURL();
}

// ---------- 그리기: 물레 ----------
function drawWheel() {
  const R = Math.min(185, (W / S) * 0.46), cx = sx(0), y0 = sy(0);
  // 받침 물통(튀는 흙 받는 통)
  const pr = R * 1.2 * S;
  ctx.fillStyle = '#1d1748'; ctx.beginPath(); ctx.ellipse(cx, y0 + 30 * S, pr, pr * TILT, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a2266'; ctx.fillRect(cx - pr, y0 + 30 * S, pr * 2, 60 * S);
  ctx.fillStyle = '#1d1748'; ctx.beginPath(); ctx.ellipse(cx, y0 + 90 * S, pr, pr * TILT, 0, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, y0 + 30 * S, pr, pr * TILT, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#0f0b2c'; ctx.beginPath(); ctx.ellipse(cx, y0 + 32 * S, pr - 8, (pr - 8) * TILT, 0, 0, Math.PI * 2); ctx.fill();
  // 기둥
  ctx.fillStyle = '#4a4580'; ctx.fillRect(cx - 14 * S, y0 + 6 * S, 28 * S, 30 * S);
  // 물레 판 옆면 + 윗면
  const r = R * S, th = 12 * S;
  const sg = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
  sg.addColorStop(0, '#3a3f5e'); sg.addColorStop(0.35, '#9aa3c8'); sg.addColorStop(1, '#2a2e48');
  ctx.fillStyle = sg; ctx.fillRect(cx - r, y0, r * 2, th);
  ctx.beginPath(); ctx.ellipse(cx, y0 + th, r, r * TILT, 0, 0, Math.PI); ctx.fill();
  const tg = ctx.createRadialGradient(cx - r * 0.3, y0 - r * TILT * 0.4, 4, cx, y0, r);
  tg.addColorStop(0, '#d8deef'); tg.addColorStop(0.6, '#8e95b8'); tg.addColorStop(1, '#5b6188');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.ellipse(cx, y0, r, r * TILT, 0, 0, Math.PI * 2); ctx.fill();
  // 젖은 흙물 고리
  ctx.strokeStyle = 'rgba(140,80,50,.55)'; ctx.lineWidth = 5 * S;
  ctx.beginPath(); ctx.ellipse(cx, y0, (rAt(1) + 16) * S, (rAt(1) + 16) * S * TILT, 0, 0, Math.PI * 2); ctx.stroke();
  // 회전 표시 (흙 묻은 자국)
  for (let i = 0; i < 6; i++) {
    const a = spin + i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
    const rr = r * 0.86, x = cx + ca * rr, y = y0 + sa * rr * TILT;
    ctx.fillStyle = sa > 0 ? 'rgba(90,50,30,.6)' : 'rgba(90,50,30,.3)';
    ctx.fillRect(x - 5 * S, y - 1.5 * S, 10 * S, 3 * S);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(cx, y0, r - 2, (r - 2) * TILT, 0, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke();
}

// ---------- 그리기: 사람 손 ----------
const SKIN = '#f3c9a6', SKIN_D = '#d99c78', SKIN_L = '#ffe2cc', LINE = '#7a4532', NAIL = '#f9dcd5';
const FINGERS = [
  { y: -19, len: 58, w: 17, tip: -5 },   // 검지
  { y: 0, len: 62, w: 18, tip: 0 },      // 중지 (끝이 손 위치)
  { y: 18, len: 57, w: 17, tip: -6 },    // 약지
  { y: 33, len: 45, w: 14, tip: -20 },   // 새끼
];
function fingerPts(fg, i, curl) {
  const bx = fg.tip - fg.len, by = fg.y * (1 - curl * 0.06);
  const j = bx + fg.len * 0.56, c = curl * (0.28 + i * 0.05);
  const l2 = fg.len * 0.44 * (1 - curl * 0.05);
  return [[bx - 12, by], [j, by], [j + Math.cos(c) * l2, by + Math.sin(c) * l2]];
}
function strokePoly(g, pts, w, col) {
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
}
function drawHand(g, x, y, ang, flip, k, { curl = 0, mudA = 0, wetA = 0, lifted = false, jitter = 0 } = {}) {
  g.save();
  g.translate(x + (Math.random() - 0.5) * jitter, y + (Math.random() - 0.5) * jitter);
  g.rotate(ang); if (flip) g.scale(1, -1);
  g.scale(k, k);
  if (lifted) { // 공중에 뜬 손 그림자
    g.save(); g.globalAlpha = 0.18; g.fillStyle = '#000'; g.translate(10, 14);
    g.beginPath(); g.ellipse(-90, 6, 70, 46, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  // 팔뚝 + 소매
  strokePoly(g, [[-110, 8], [-760, 18]], 70, LINE);
  strokePoly(g, [[-110, 8], [-760, 18]], 66, SKIN);
  strokePoly(g, [[-112, -6], [-300, -2]], 10, 'rgba(255,255,255,.25)');
  g.fillStyle = sleeve[1]; g.beginPath(); g.moveTo(-230, -40); g.lineTo(-900, -40); g.lineTo(-900, 68); g.lineTo(-228, 60); g.closePath(); g.fill();
  g.fillStyle = sleeve[0]; g.beginPath(); g.moveTo(-238, -36); g.lineTo(-900, -36); g.lineTo(-900, 50); g.lineTo(-236, 54); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-250, -36, 12, 90);
  // 손바닥 (손등)
  const palm = () => { g.beginPath(); g.moveTo(-58, -30); g.bezierCurveTo(-40, -20, -42, 34, -56, 44); g.bezierCurveTo(-80, 54, -122, 48, -134, 30); g.bezierCurveTo(-142, 6, -138, -24, -122, -34); g.bezierCurveTo(-104, -42, -74, -40, -58, -30); g.closePath(); };
  const fp = FINGERS.map((fg, i) => fingerPts(fg, i, curl));
  // 외곽선 먼저
  palm(); g.lineWidth = 4; g.strokeStyle = LINE; g.stroke();
  for (let i = 3; i >= 0; i--) strokePoly(g, fp[i], FINGERS[i].w + 3.5, LINE);
  palm(); const pg = g.createLinearGradient(0, -40, 0, 50); pg.addColorStop(0, SKIN_L); pg.addColorStop(0.5, SKIN); pg.addColorStop(1, SKIN_D); g.fillStyle = pg; g.fill();
  for (let i = 3; i >= 0; i--) {
    const fg = FINGERS[i], p = fp[i];
    strokePoly(g, p, fg.w + 3, LINE);
    strokePoly(g, p, fg.w, SKIN);
    strokePoly(g, p.map(([a, b]) => [a, b + fg.w * 0.22]), fg.w * 0.35, 'rgba(200,130,100,.35)');
    strokePoly(g, p.map(([a, b]) => [a, b - fg.w * 0.2]), fg.w * 0.28, 'rgba(255,240,228,.55)');
    // 마디 주름
    g.strokeStyle = 'rgba(122,69,50,.45)'; g.lineWidth = 1.5;
    const [jx, jy] = p[1];
    g.beginPath(); g.moveTo(jx - 2, jy - fg.w * 0.3); g.quadraticCurveTo(jx + 1, jy, jx - 2, jy + fg.w * 0.3); g.stroke();
    // 손톱
    const [tx, ty] = p[2], [ux, uy] = p[1], da = Math.atan2(ty - uy, tx - ux);
    g.save(); g.translate(tx - Math.cos(da) * 6, ty - Math.sin(da) * 6); g.rotate(da);
    g.fillStyle = NAIL; g.strokeStyle = 'rgba(180,110,100,.7)'; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(0, -fg.w * 0.08, 7, fg.w * 0.3, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(3, -fg.w * 0.25, 2.5, fg.w * 0.34);
    g.restore();
  }
  // 손등 뼈 + 엄지
  g.strokeStyle = 'rgba(200,130,100,.35)'; g.lineWidth = 3;
  for (const fy of [-17, 0, 17]) { g.beginPath(); g.moveTo(-118, fy * 0.6); g.lineTo(-66, fy); g.stroke(); }
  const th = [[-118, -20], [-86, -42], [-56, -48 + curl * 6], [-34, -46 + curl * 10]];
  strokePoly(g, th, 24, LINE); strokePoly(g, th, 20, SKIN);
  strokePoly(g, th.map(([a, b]) => [a, b - 4]), 6, 'rgba(255,240,228,.6)');
  { const [tx, ty] = th[3], [ux, uy] = th[2], da = Math.atan2(ty - uy, tx - ux);
    g.save(); g.translate(tx - Math.cos(da) * 4, ty - Math.sin(da) * 4); g.rotate(da);
    g.fillStyle = NAIL; g.strokeStyle = 'rgba(180,110,100,.7)'; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(0, -2, 7, 6, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); }
  // 흙 묻음
  if (mudA > 0.02) {
    g.fillStyle = `rgba(150,82,48,${(mudA * 0.75).toFixed(3)})`;
    for (let i = 0; i < 4; i++) { const [tx, ty] = fp[i][2]; g.beginPath(); g.ellipse(tx - 8, ty + 2, 11, FINGERS[i].w * 0.48, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = `rgba(150,82,48,${(mudA * 0.45).toFixed(3)})`;
    g.beginPath(); g.ellipse(-30, 10, 14, 26, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(-70, 30, 16, 8, 0.4, 0, Math.PI * 2); g.fill();
  }
  // 젖은 손 반짝
  if (wetA > 0.05) {
    g.fillStyle = `rgba(255,255,255,${(wetA * 0.8).toFixed(3)})`;
    for (const [px, py, s] of [[-20, -22, 3], [-8, -4, 2.5], [-30, 14, 3], [-90, -20, 4], [-70, 6, 2.5], [-100, 20, 3]]) { g.beginPath(); g.arc(px, py, s, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
}

// ---------- 그리기: 전체 ----------
function drawGhost() {
  if (!target) return;
  let a = 0.75 + Math.sin(t * 3) * 0.15;
  if (mod?.id === 'blind') a *= clamp((4 - levelT) / 1, 0, 1);
  if (state !== 'play') a *= 0.35;
  if (a <= 0.01) return;
  const cx = sx(0), M = 60, Lp = [], Rp = [];
  for (let k = 0; k <= M; k++) { const y = k / M * target.H, r = target.rAt(Math.min(target.H - 0.01, Math.max(0.01, y))); Lp.push([cx - r * S, sy(y)]); Rp.push([cx + r * S, sy(y)]); }
  ctx.save(); ctx.globalAlpha = a;
  ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t * 18;
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 5;
  const path = () => { ctx.beginPath(); Lp.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); for (let i = Rp.length - 1; i >= 0; i--) ctx.lineTo(Rp[i][0], Rp[i][1]); ctx.closePath(); };
  path(); ctx.stroke();
  ctx.strokeStyle = C.cyan; ctx.lineWidth = 2.5; path(); ctx.stroke();
  const rt = target.rAt(target.H - 0.01) * S;
  ctx.beginPath(); ctx.ellipse(cx, sy(target.H), rt, rt * TILT, 0, 0, Math.PI * 2); ctx.stroke();
  if (target.depth) {   // 입구 깊이 표시
    ctx.strokeStyle = C.yel; ctx.lineWidth = 2; ctx.setLineDash([3, 5]);
    const ri = Math.max(3, rt - WALL * S);
    ctx.beginPath(); ctx.ellipse(cx, sy(target.H), ri, ri * TILT, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
function drawBucket() {
  const b = bucket(), low = water < 0.3;
  const x = b.x, y = b.y, r = b.r;
  ctx.fillStyle = '#3b3f78'; ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.4); ctx.lineTo(x + r, y - r * 0.4); ctx.lineTo(x + r * 0.8, y + r * 0.7); ctx.lineTo(x - r * 0.8, y + r * 0.7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5a60a8'; ctx.fillRect(x - r * 0.92, y - r * 0.05, r * 1.84, 4);
  ctx.fillStyle = '#4fb6ff'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.4, r * 0.92, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x - r * 0.4 + Math.sin(t * 2) * 6, y - r * 0.45, r * 0.4, 2);
  ctx.strokeStyle = low && Math.floor(t * 4) % 2 ? C.red : C.cyan; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.4, r, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.font = `11px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = low ? C.red : C.ink;
  ctx.fillText(low ? '손이 말랐어요!' : '💧 물통', x, y + r * 0.95);
  pxBar(ctx, x - r, y - r - 22, r * 2, 14, water, water < 0.3 ? C.red : '#4fb6ff');
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpace(ctx, W, H, t);
  drawPlanet(ctx, W - 50, 120, 9, { body: '#ff9a3a', shade: '#b8561c', ring: C.yel });
  // 작업대 바닥 빛
  const fl = ctx.createRadialGradient(sx(0), sy(0) + 40, 10, sx(0), sy(0) + 40, Math.max(W, H) * 0.6);
  fl.addColorStop(0, 'rgba(255,180,120,.16)'); fl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fl; ctx.fillRect(0, 0, W, H);
  if (!clay) { newClay(); }
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 6 * shake);
  drawWheel();
  if (state === 'play') drawGhost();
  const fireK = state === 'fire' ? clamp((fireT - 0.6) / 1.5, 0, 1) : state === 'potres' || state === 'over' ? 1 : 0;
  const glazeK = potResult?.pass ? clamp((fireT - 2.1) / 0.25, 0, 1) : 0;
  const pot = { r: clay.r, h: clay.h, hole: clay.hole, rid: clay.rid, glaze: potResult?.pass && fireT > 2.1 ? potResult.glaze : null };
  const crack = potResult && !potResult.pass ? clamp((fireT - 2.1) / 0.4, 0, 1) : 0;
  drawPot(ctx, pot, sx(potOX()), sy(0), S, { spinA: spin, wet: clamp(water, 0.2, 1), fire: fireK, glazeK, crack });
  if (state === 'fire' && fireT > 0.6 && fireT < 2.2) {   // 가마 불빛
    const a = Math.sin(clamp((fireT - 0.6) / 1.6, 0, 1) * Math.PI) * 0.35;
    ctx.fillStyle = `rgba(255,110,30,${a.toFixed(3)})`; ctx.fillRect(0, 0, W, H);
  }
  if (state === 'fire' && fireT > 2.1 && fireT < 2.3 && potResult?.pass) { ctx.fillStyle = `rgba(255,255,255,${((2.3 - fireT) * 4).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  // 고양이
  if (cat) { drawEmoji(ctx, cat.phase === 'wind' ? '😼' : '🐈', sx(cat.x), sy(14) + Math.sin(t * 14) * (cat.phase === 'come' ? 2 : 0), 46); if (cat.phase === 'wind') { pxBox(ctx, sx(cat.x) - 44, sy(14) - 62, 88, 24, '#fff', C.mag, 2); ctx.fillStyle = '#2a1640'; ctx.font = `12px ${KR}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('콕 할 거쥬~', sx(cat.x), sy(14) - 50); } }
  // 입자
  for (const p of parts) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c;
    if (p.fire) { ctx.globalCompositeOperation = 'lighter'; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * p.life, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    else ctx.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz);
  }
  ctx.globalAlpha = 1;
  const nearB = Math.hypot(hand.x - bucket().x, hand.y - bucket().y) < bucket().r * 1.7;
  if ((state === 'play' || state === 'intro') && !nearB) drawBucket();
  // 손
  if (state === 'play' || state === 'intro') {
    const touching = hand.pressed && mode;
    drawHand(ctx, hand.x, hand.y, hand.ang, hand.flip, HS, { curl: hand.curl, mudA: mud, wetA: Math.max(wetGlow, water > 0.6 ? 0.25 : 0), lifted: !hand.pressed, jitter: touching ? 1.6 * contactAmt : 0 });
    if (state === 'play' && !hand.touch && !hand.pressed) { ctx.strokeStyle = 'rgba(94,242,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hand.x, hand.y, 6, 0, Math.PI * 2); ctx.stroke(); }
    if (touching) {
      const label = { squeeze: '조이기 · 키가 쑥', press: '누르기 · 납작하게', drill: '입구 뚫기', widen: '넓히기' }[mode];
      ctx.font = `12px ${KR}`; const tw = ctx.measureText(label).width + 18;
      const lx = clamp(hand.x, tw / 2 + 6, W - tw / 2 - 6), ly = hand.y - 54 * HS;
      pxBox(ctx, lx - tw / 2, ly - 12, tw, 24, C.panel, mode === 'squeeze' ? C.lime : mode === 'press' ? C.yel : C.mag, 2);
      ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, lx, ly + 1);
    }
  }
  if ((state === 'play' || state === 'intro') && nearB) drawBucket();   // 손이 물통 안으로 쏙
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of pops) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c; ctx.font = `15px ${KR}`; ctx.fillText(p.txt, clamp(p.x, 90, W - 90), p.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (state === 'intro') return;
  // 중심 잡기 게이지
  if (state === 'play' && wob > 3) {
    const bw = Math.min(180, W * 0.42), bx = sx(0) - bw / 2, by = tipY() + (level === 1 ? 46 : -10);
    ctx.font = `12px ${KR}`; ctx.fillStyle = C.yel; ctx.textAlign = 'center'; ctx.fillText(`🌀 중심 잡기 ${Math.round((1 - wob / Math.max(wob0, 1)) * 100)}%`, sx(0), by - 10);
    pxBar(ctx, bx, by, bw, 14, 1 - wob / Math.max(wob0, 1), C.yel);
  }
  // 목표 카드
  if (state === 'play' || state === 'fire') {
    const blindA = mod?.id === 'blind' ? clamp((4 - levelT) / 1, 0, 1) : 1;
    const cw = 142, ch = 70, x = 14, y = 84;
    pxBox(ctx, x, y, cw, ch, C.panel, C.cyan, 3);
    ctx.fillStyle = C.cyan; ctx.font = `11px ${KR}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('🎯 목표', x + 10, y + 15);
    ctx.fillStyle = C.ink; ctx.font = `14px ${KR}`; ctx.fillText(target.name, x + 10, y + 36);
    ctx.fillStyle = C.dim; ctx.font = `10px ${KR}`; ctx.fillText(`${Math.round(passLine())}% 넘으면 성공`, x + 10, y + 56);
    if (blindA > 0) {   // 작은 실루엣
      const k = Math.min(46 / target.H, 15 / target.R), mx = x + cw - 24, my = y + ch - 12;
      ctx.globalAlpha = blindA; ctx.fillStyle = C.cyan;
      for (let py = 0; py < target.H * k; py++) { const r = target.rAt((py + 0.5) / k) * k; ctx.fillRect(mx - r, my - py - 1, r * 2, 1); }
      ctx.globalAlpha = 1;
    }
  }
  if (state === 'play' && level === 1 && levelT > 2.3) {
    const tips = ['✋ 점토 옆에 손을 대고 꾹 누르고 있으면 중심이 잡혀요', '↔ 옆에서 조이면 가늘어지고 키가 쑥 자라요', '👇 위 가운데를 누른 채 아래로! 입구가 뚫려요', '🎯 점선에 맞춰 다듬고 완성! 버튼'];
    drawTip(ctx, W, tipY(), tips[tipStep]);
  } else if (state === 'play' && water < 0.22 && Math.floor(t * 2) % 2) {
    drawTip(ctx, W, tipY(), '💧 손이 말랐어요! 왼쪽 아래 물통에 손을 넣어요');
  }
  const pl = passLine();
  drawTopHUD(ctx, W, { level, sub: `${'♥'.repeat(Math.max(0, lives))}${'♡'.repeat(MAX_LIVES - Math.max(0, lives))} · ⏱ ${Math.ceil(timeLeft)}초`, pct: match / 100, label: `일치 ${Math.round(match)}% · ${score.toLocaleString()}점`, color: match >= pl ? C.lime : timeLeft < 8 ? C.red : C.yel });
}
const tipY = () => W > H * 1.15 ? 100 : 196;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const land = W > H * 1.15;
  BY = land ? H - 70 : H * 0.72;
  S = clamp(Math.min(W / 300, (BY - 110) / 235), 0.45, 1.9);
  CX = W / 2;
  HS = S * 0.82;
}
window.addEventListener('resize', resize);
let lastF = performance.now();
function loop(now) {
  const dt = Math.min((now - lastF) / 1000, 0.05); lastF = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
newClay();
hand.x = hand.tx = sx(150); hand.y = hand.ty = sy(70);
requestAnimationFrame(loop);

window.__game = {
  get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; }, startLevel: () => { if (state === 'intro' || state === 'over') newGame(); else { level++; startLevel(); } },
  get state() { return state; }, get clay() { return clay; }, get target() { return target; }, get match() { return match; }, get lives() { return lives; }, get score() { return score; },
  get level() { return level; }, get wob() { return wob; }, get water() { return water; }, get mode() { return mode; }, get gallery() { return gallery; }, get potResult() { return potResult; },
  matchScore, finish, nextPot, newGame,
  // 테스트용: 점토를 목표 모양으로 (k=1이면 똑같이)
  solve(k = 1) { for (let i = 0; i < N; i++) { const y = (i + 0.5) / N * target.H; clay.r[i] = lerp(clay.r[i], target.rAt(y), k); } clay.h = lerp(clay.h, target.H, k); if (target.depth) { clay.hole = target.depth * k; opened = true; } wob = 0; },
  toScreen: (x, y) => [sx(x), sy(y)], setTime(v) { timeLeft = v; }, setWater(v) { water = v; }, setLives(n) { lives = n; },
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
