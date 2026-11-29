// 시키는 대로 하쥬: 위에 뜨는 명령을 읽고 맞는 칸을 빨리 누르는 반응 게임.
// 스테이지가 오를수록 글자-색 엇갈림, "누르지 마", 두 번 누르기, 가짜 명령(쥬쥬님 사칭)이 섞인다.
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, PX, KR, drawSpace, drawTopHUD, pxBox, pxBar, drawEmoji, pixelizeBigs, setPixelEmoji } from '../../js/space.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';

const GAME_ID = 'order', STAGES = 10, PER = 10, MAX_HEARTS = 3;
const MODS = [
  { id: 'shuffle', icon: '🔀', name: '셔플', desc: '명령이 뜨고 나서 칸들이 자리를 바꿔요 · 1.3배', color: '#5ef2ff', mult: 1.3 },
  { id: 'fast', icon: '⚡', name: '번개 모드', desc: '시간이 25% 짧아요 · 1.4배', color: '#ffe14d', mult: 1.4 },
  { id: 'opposite', icon: '🙃', name: '반대의 날', desc: '오늘은 모든 명령을 반대로! "빨간 거" = 빨간 것만 빼고 · 1.5배', color: '#ff4fd8', mult: 1.5, min: 3 },
  { id: 'fog', icon: '🌫', name: '우주 안개', desc: '칸이 안개에 가렸다 보였다 해요 · 1.25배', color: '#9a93c9', mult: 1.25 },
  { id: 'tiny', icon: '🐜', name: '개미 버튼', desc: '칸이 작아지고 꼬물꼬물 움직여요 · 1.3배', color: '#7dff8a', mult: 1.3 },
  { id: 'fakeboss', icon: '👀', name: '사칭 주의', desc: '"쥬주님", "쮸쮸님"… 가짜 쥬쥬님이 나타나요 · 1.4배', color: '#ff5c7a', mult: 1.4, min: 5 },
];
let mod = null, nextMod = null;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

// ---------- 재료 ----------
const COLS = [
  { id: 'red', hex: '#ff5c7a', adj: '빨간', word: '빨강', ink: '#2a0712' },
  { id: 'blue', hex: '#4f8bff', adj: '파란', word: '파랑', ink: '#06122e' },
  { id: 'yel', hex: '#ffe14d', adj: '노란', word: '노랑', ink: '#2e2600' },
  { id: 'green', hex: '#5fe07a', adj: '초록색', word: '초록', ink: '#062810' },
  { id: 'pur', hex: '#b18cff', adj: '보라색', word: '보라', ink: '#1a0a3a' },
  { id: 'ora', hex: '#ff9a3a', adj: '주황색', word: '주황', ink: '#2e1400' },
];
const EMO = [['🐷', '돼지'], ['🐱', '고양이'], ['👽', '외계인'], ['🚀', '로켓'], ['🌙', '달'], ['⭐', '별'], ['🍩', '도넛'], ['🐟', '물고기'], ['🪐', '행성'], ['🦄', '유니콘'], ['🍕', '피자'], ['👻', '유령']];
const POS9 = ['왼쪽 위', '위 가운데', '오른쪽 위', '왼쪽 가운데', '한가운데', '오른쪽 가운데', '왼쪽 아래', '아래 가운데', '오른쪽 아래'];
const POS4 = ['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래'];
const FAKE = ['👑 쥬주님 명령', '👑 쮸쮸님 명령', '👑 쥬쥬님 멍령', '👑 주주님 명령', '👑 쥬쥬닝 명령'];
const OTHERS = ['👾 외계인이 말하길', '🐷 돼지가 말하길', '🤖 로봇이 말하길', '🙂 지나가던 사람'];
const rnd = n => (Math.random() * n) | 0;
// 받침 있으면 "이라고", 없으면 "라고" (파랑 → 파랑이라고, 보라 → 보라라고)
const josaRago = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '이라고' : '라고'; };
const pick = a => a[rnd(a.length)];
const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let W = 0, H = 0, DPR = 1, t = 0;
let state = 'intro';            // intro | gap | order | fb | over
let stage = 1, idx = 0, hearts = MAX_HEARTS, score = 0, combo = 0, bestCombo = 0, okN = 0, missN = 0, reactSum = 0;
let cur = null, tiles = [], timeLeft = 0, timeMax = 1, gapT = 0, fbT = 0, shake = 0, flash = 0, lastFb = null;
const pops = [], parts = [];
let say = '', sayT = 0, stageCard = null;

const cols = () => tiles.length === 9 ? 3 : tiles.length === 6 ? 3 : 2;
const tileCount = () => stage >= 8 ? 9 : stage >= 4 ? 6 : 4;
const baseTime = () => Math.max(1.3, 3.2 - (stage - 1) * 0.21) * (mod?.id === 'fast' ? 0.75 : 1);

// ---------- 명령 만들기 ----------
// 돌려주는 값: { text, sub, kind, ok(i) → 이 칸이 정답인가, none: 누르면 안 됨, taps: 몇 번 눌러야 하나 }
function makeTiles(n, content) {
  const cs = shuffled(COLS), es = shuffled(EMO);
  const nums = shuffled(Array.from({ length: 30 }, (_, i) => i + 1)).slice(0, n);
  return Array.from({ length: n }, (_, i) => ({ col: cs[i % cs.length], emo: es[i], num: nums[i], word: null, show: content, slot: i, x: 0, y: 0, s: 0, hit: 0, bad: 0, taps: 0 }));
}
const KINDS = [
  { id: 'color', min: 1, w: 3 }, { id: 'emoji', min: 1, w: 3 }, { id: 'bignum', min: 2, w: 2 }, { id: 'not', min: 2, w: 2 },
  { id: 'nothing', min: 3, w: 1 }, { id: 'word', min: 3, w: 2 }, { id: 'ink', min: 4, w: 2 }, { id: 'double', min: 4, w: 1.5 },
  { id: 'math', min: 6, w: 1.5 }, { id: 'pos', min: 6, w: 1.5 },
];
let forceKind = null;
function makeOrder() {
  const n = tileCount();
  const pool = KINDS.filter(k => k.min <= stage && !(k.id === 'pos' && mod?.id === 'shuffle'));
  let kind = forceKind;
  if (!kind) { let r = Math.random() * pool.reduce((s, k) => s + k.w, 0); kind = pool[0].id; for (const k of pool) { r -= k.w; if (r <= 0) { kind = k.id; break; } } }
  forceKind = null;
  let o;
  if (kind === 'color' || kind === 'not' || kind === 'double') {
    tiles = makeTiles(n, 'emo');
    const tgt = pick(tiles.slice(0, Math.min(n, COLS.length)));
    // 6칸 넘으면 같은 색이 두 번 나올 수 있으니 같은 색은 모두 정답
    if (kind === 'color') o = { text: `${tgt.col.adj} 거 누르세요!`, ok: i => tiles[i].col.id === tgt.col.id };
    else if (kind === 'not') o = { text: `${tgt.col.adj} 거 빼고 아무거나!`, ok: i => tiles[i].col.id !== tgt.col.id };
    else { o = { text: `${tgt.col.adj} 거 두 번 톡톡!`, ok: i => tiles[i].col.id === tgt.col.id, taps: 2 }; }
  } else if (kind === 'emoji') {
    tiles = makeTiles(n, 'emo');
    const tgt = pick(tiles);
    o = { text: `${tgt.emo[1]} 누르세요!`, ok: i => i === tiles.indexOf(tgt) };
  } else if (kind === 'bignum') {
    tiles = makeTiles(n, 'num');
    const big = Math.random() < 0.6, v = big ? Math.max(...tiles.map(x => x.num)) : Math.min(...tiles.map(x => x.num));
    o = { text: big ? '가장 큰 숫자!' : '가장 작은 숫자!', ok: i => tiles[i].num === v };
  } else if (kind === 'math') {
    tiles = makeTiles(n, 'num');
    const tgt = pick(tiles), a = 1 + rnd(Math.max(1, tgt.num - 1)), b = tgt.num - a;
    o = Math.random() < 0.5 || b <= 0 ? { text: `${tgt.num + 3} − 3 = ?`, ok: i => tiles[i].num === tgt.num } : { text: `${a} + ${b} = ?`, ok: i => tiles[i].num === tgt.num };
    o.extra = 0.8;
  } else if (kind === 'word' || kind === 'ink') {
    // 글자와 칸 색이 서로 다르게: 글자 "파랑"이 빨간 칸에 쓰여 있는 식
    tiles = makeTiles(Math.min(n, 6), 'word');
    // 글자 배정: 어떤 칸도 자기 색 이름이 쓰이지 않게 (섞어서 다시 뽑기)
    let words;
    do { words = shuffled(tiles.map(tl => tl.col)); } while (words.some((w, i) => w.id === tiles[i].col.id));
    tiles.forEach((tl, i) => { tl.word = words[i]; });
    const tgt = pick(tiles);
    if (kind === 'word') o = { text: `"${tgt.word.word}"${josaRago(tgt.word.word)} 쓰인 거!`, sub: '칸 색깔 말고 글자!', ok: i => tiles[i].word.id === tgt.word.id };
    else o = { text: `${tgt.col.adj} 칸 누르세요!`, sub: '글자 말고 칸 색깔!', ok: i => tiles[i].col.id === tgt.col.id };
  } else if (kind === 'pos') {
    tiles = makeTiles(n === 6 ? 9 : n, 'emo');
    const names = tiles.length === 9 ? POS9 : POS4, k = rnd(tiles.length);
    o = { text: `${names[k]} 칸!`, ok: i => tiles[i].slot === k };
  } else {                                    // nothing
    tiles = makeTiles(n, 'emo');
    o = { text: '아무것도 누르지 마세요!', none: true };
  }
  o.kind = kind; o.taps = o.taps || 1;
  // 반대의 날: 누르라는 건 빼고, 누르지 말라는 건 아무거나
  if (mod?.id === 'opposite') {
    if (o.none) { o.none = false; o.ok = () => true; o.sub = '🙃 반대의 날: 아무거나 눌러요!'; }
    else if (kind !== 'double') { const f = o.ok; o.ok = i => !f(i); o.sub = '🙃 반대의 날: 명령과 반대로!'; }
  }
  // 스테이지 5부터: 쥬쥬님 명령만 따른다
  o.speaker = null;
  if (stage >= 5 && mod?.id !== 'opposite') {
    const real = Math.random() < 0.68 || o.none;
    if (real) o.speaker = '👑 쥬쥬님 명령';
    else {
      o.speaker = mod?.id === 'fakeboss' && Math.random() < 0.6 ? pick(FAKE) : pick(OTHERS);
      o.fake = true; o.none = true; o.sub = null;
    }
  }
  return o;
}
function nextOrder() {
  idx++; stageCard = null;
  cur = makeOrder();
  timeMax = cur.none ? Math.max(1.3, baseTime() * 0.75) : baseTime() + (cur.extra || 0) + (cur.taps > 1 ? 0.5 : 0);
  timeLeft = timeMax;
  state = 'order';
  layout(true);
  if (mod?.id === 'shuffle') cur.shuffleAt = 0.45;
  sound.play('tick');
}

// ---------- 배치 ----------
let G = { x: 0, y: 0, w: 0, h: 0 }, panel = { x: 0, y: 0, w: 0, h: 0 };
function layout(snap) {
  const land = W > H * 1.2;
  if (land) {
    panel = { x: 70, y: 84, w: Math.min(360, W * 0.42), h: H - 84 - 24 };
    G = { x: panel.x + panel.w + 20, y: 84, w: W - panel.x - panel.w - 40, h: H - 84 - 24 };
  } else {
    panel = { x: 16, y: 82, w: W - 32, h: 112 };
    G = { x: 16, y: panel.y + panel.h + 16, w: W - 32, h: H - panel.y - panel.h - 16 - 74 };
  }
  const c = cols(), r = Math.ceil(tiles.length / c), gap = 10;
  const s = Math.floor(Math.min((G.w - gap * (c - 1)) / c, (G.h - gap * (r - 1)) / r, 150));
  const ox = G.x + (G.w - (s * c + gap * (c - 1))) / 2, oy = G.y + (G.h - (s * r + gap * (r - 1))) / 2;
  for (const tl of tiles) {
    const tx = ox + (tl.slot % c) * (s + gap), ty = oy + Math.floor(tl.slot / c) * (s + gap);
    tl.tx = tx; tl.ty = ty; tl.s = s;
    if (snap) { tl.x = tx; tl.y = ty; }
  }
}

// ---------- 입력 ----------
function tileAt(x, y) {
  for (let i = 0; i < tiles.length; i++) {
    const tl = tiles[i], k = mod?.id === 'tiny' ? 0.62 : 1, s = tl.s * k, ox = tl.x + (tl.s - s) / 2 + (tl.wx || 0), oy = tl.y + (tl.s - s) / 2 + (tl.wy || 0);
    if (x >= ox - 4 && x <= ox + s + 4 && y >= oy - 4 && y <= oy + s + 4) return i;
  }
  return -1;
}
function tap(i) {
  if (state !== 'order' || shell.paused() || i < 0) return;
  if (timeMax - timeLeft < 0.12) return;          // 명령 뜨자마자 누른 건 앞 명령의 손가락
  const tl = tiles[i];
  if (cur.none || !cur.ok(i)) { tl.bad = 1; fail(cur.none ? (cur.fake ? `${cur.speaker.replace(/^\S+ /, '')}… 쥬쥬님 아니쥬? 😏` : '누르지 말라니까요~ 😝') : wrongTaunt()); return; }
  tl.taps++; tl.hit = 1; sound.play('pop');
  if (tl.taps < cur.taps) return;
  succeed(i);
}
canvas.addEventListener('pointerdown', e => {
  sound.unlock();
  const r = canvas.getBoundingClientRect();
  tap(tileAt(e.clientX - r.left, e.clientY - r.top));
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
// PC: 숫자 키 1~9로 칸 누르기
window.addEventListener('keydown', e => {
  if (e.repeat || state !== 'order') return;
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= tiles.length) { e.preventDefault(); const i = tiles.findIndex(tl => tl.slot === n - 1); tap(i); }
});

// ---------- 판정 ----------
const TAUNTS = ['킹받쥬? 글 좀 읽쥬~', '손이 머리보다 빠르쥬? 😏', '그거 아니쥬~ 진짜 아니쥬~', '시키는 대로 하랬쥬!', '눈 감고 했쥬?'];
const wrongTaunt = () => pick(TAUNTS);
function succeed(i) {
  const used = timeMax - timeLeft;
  combo++; bestCombo = Math.max(bestCombo, combo); okN++; reactSum += used;
  const cm = 1 + Math.min(combo - 1, 20) * 0.1;
  const pts = Math.round((100 + 100 * Math.max(0, timeLeft / timeMax)) * cm * (mod?.mult || 1));
  score += pts;
  const tl = tiles[i];
  pops.push({ x: tl.x + tl.s / 2, y: tl.y + tl.s / 2, txt: `+${pts}`, life: 0.9, c: combo >= 10 ? C.yel : C.lime });
  burst(tl.x + tl.s / 2, tl.y + tl.s / 2, combo >= 10 ? 18 : 8);
  if (combo > 0 && combo % 10 === 0) { sound.play('star'); say = `콤보 ${combo}! …좀 하쥬?`; sayT = 1.6; }
  lastFb = { ok: true }; state = 'fb'; fbT = 0.28;
}
function fail(msg) {
  hearts--; combo = 0; missN++; shake = 1; flash = 1;
  sound.play('wrong'); setTimeout(() => sound.play('taunt'), 220);
  say = msg; sayT = 1.8;
  lastFb = { ok: false };
  state = 'fb'; fbT = 1.0;
}
function onTimeout() {
  if (cur.none) {                                 // 잘 참았다!
    combo++; bestCombo = Math.max(bestCombo, combo); okN++;
    const pts = Math.round(150 * (1 + Math.min(combo - 1, 20) * 0.1) * (mod?.mult || 1));
    score += pts; pops.push({ x: G.x + G.w / 2, y: G.y + G.h / 2, txt: `잘 참았쥬 +${pts}`, life: 1, c: C.cyan });
    sound.play('ok'); lastFb = { ok: true }; state = 'fb'; fbT = 0.4;
    return;
  }
  for (let i = 0; i < tiles.length; i++) if (cur.ok(i)) tiles[i].hint = 1;
  fail(pick(['늦었쥬~ 잠들었쥬? 💤', '시간 다 됐쥬~', '생각이 너무 길쥬?']));
}
function burst(x, y, n) {
  const cs = [C.yel, C.cyan, C.mag, C.lime, '#fff'];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 80 + Math.random() * 240; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.6 + Math.random() * 0.5, c: cs[i % cs.length] }); }
}

// ---------- 흐름 ----------
function startStage() {
  mod = nextMod ? MODS.find(m => m.id === nextMod) : shell.pickMod(MODS, stage); nextMod = null;
  idx = 0;
  // 스테이지 안내는 명령판 안에 (배너가 명령을 가리지 않게)
  stageCard = { title: `STAGE ${stage}`, sub: stageHint(), mod };
  state = 'gap'; gapT = mod ? 2.6 : 2.0;
  sound.play('whoosh');
  $('intro').hidden = true; $('clear').hidden = true;
}
function stageHint() {
  return ({ 1: '색깔 · 그림부터 몸풀기!', 2: '숫자와 "빼고"가 나와요', 3: '"누르지 마세요"는 정말 가만히!', 4: '글자랑 색이 달라요 · 두 번 톡톡', 5: '이제 👑 쥬쥬님 명령만 따라요!', 6: '계산 · 위치 명령 추가', 8: '칸이 9개로!' })[stage] || '점점 빨라져요!';
}
function afterFb() {
  if (hearts <= 0) return endGame(false);
  if (idx >= PER) {
    const bonus = Math.round(300 * stage * (mod?.mult || 1));
    score += bonus;
    if (stage >= STAGES) return endGame(true);
    stage++;
    sound.play('achieve');
    pops.push({ x: W / 2, y: H / 2, txt: `스테이지 클리어 +${bonus}`, life: 1.4, c: C.yel });
    startStage();
    return;
  }
  state = 'gap'; gapT = 0.3;
}
function endGame(all) {
  state = 'over';
  const stars = all ? 3 : stage >= 7 ? 2 : stage >= 4 ? 1 : 0;
  $('clear').querySelector('h2').textContent = all ? '명령 100개 완수!' : 'GAME OVER';
  setPixelEmoji($('clear').querySelector('.big'), all ? '👑' : '😵');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  const avg = okN ? reactSum / Math.max(1, okN) : 0;
  $('clear-msg').textContent = `스테이지 ${stage} · ${(stage - 1) * PER + idx}번째 명령까지 · 성공 ${okN}번 · 최대 콤보 ${bestCombo}${avg ? ` · 평균 반응 ${avg.toFixed(2)}초` : ''}`;
  $('score-box').innerHTML = `${score.toLocaleString()}점`;
  const coins = profile.record(GAME_ID, { cleared: stage >= 3, level: stage, acc: okN / Math.max(1, okN + missN), par: 1.2, time: avg || undefined, gain: score });
  if (coins) $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs(); shell.best(score, $('score-box'));
  if (score > 0) recordScore(); else $('rec').textContent = '';
  sound.play(all ? 'win' : 'drop');
  setTimeout(() => { if (state === 'over') $('clear').hidden = false; }, 400);
}
async function recordScore() {
  const rec = $('rec'); rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) { rec.innerHTML = `로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하기</a>`; return; }
  rec.textContent = '랭킹에 기록하는 중…';
  try { await backend.submitScore(GAME_ID, score); rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!'; }
  catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}
function showVs() { const u = backend.configured && backend.user(); challenge.resultBox($('vsbox'), GAME_ID, '시키는 대로 하쥬', VS, score, stage, u ? u.nickname : ''); }
function newGame() {
  stage = 1; hearts = MAX_HEARTS; score = 0; combo = 0; bestCombo = 0; okN = 0; missN = 0; reactSum = 0; tiles = []; cur = null; pops.length = 0; parts.length = 0; say = ''; sayT = 0;
  startStage();
}
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`; if (u) w.querySelector('b').textContent = u.nickname; }
}
pixelizeBigs();
$('start').onclick = () => { sound.unlock(); newGame(); };
$('retry').onclick = () => newGame();
shell.init({
  game: GAME_ID, track: 'drive', countdown: true,
  isPlaying: () => state === 'order' || state === 'gap' || state === 'fb',
  onRestart: () => newGame(), restartLabel: '처음부터 다시',
  info: () => `STAGE ${stage} · 명령 ${idx}/${PER} · 목숨 ${'♥'.repeat(Math.max(0, hearts))} · ${score.toLocaleString()}점${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});

// ---------- 갱신 ----------
function update(dt) {
  t += dt; shake = Math.max(0, shake - dt * 3); flash = Math.max(0, flash - dt * 2.5); sayT = Math.max(0, sayT - dt);
  for (const tl of tiles) {
    tl.x += (tl.tx - tl.x) * Math.min(1, dt * 14); tl.y += (tl.ty - tl.y) * Math.min(1, dt * 14);
    tl.hit = Math.max(0, tl.hit - dt * 3); tl.bad = Math.max(0, tl.bad - dt * 1.5);
    if (mod?.id === 'tiny') { tl.wx = Math.sin(t * 2.1 + tl.slot * 1.7) * tl.s * 0.16; tl.wy = Math.cos(t * 1.7 + tl.slot) * tl.s * 0.16; } else { tl.wx = 0; tl.wy = 0; }
  }
  if (state === 'gap') { gapT -= dt; if (gapT <= 0) nextOrder(); }
  else if (state === 'order') {
    timeLeft -= dt;
    if (cur.shuffleAt != null && timeMax - timeLeft > cur.shuffleAt) {   // 셔플: 자리 바꾸기
      cur.shuffleAt = null;
      const slots = shuffled(tiles.map(tl => tl.slot));
      tiles.forEach((tl, i) => { tl.slot = slots[i]; });
      layout(false); sound.play('whoosh');
    }
    if (timeLeft <= 0) { timeLeft = 0; onTimeout(); }
  } else if (state === 'fb') { fbT -= dt; if (fbT <= 0) afterFb(); }
  for (const p of pops) { p.y -= 40 * dt; p.life -= dt; }
  for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
}

// ---------- 그리기 ----------
function wrap(text, maxW) {
  const out = []; let line = '';
  for (const w of String(text).split(' ')) { const tl = line ? line + ' ' + w : w; if (line && ctx.measureText(tl).width > maxW) { out.push(line); line = w; } else line = tl; }
  if (line) out.push(line);
  return out;
}
function drawPanel() {
  const P = panel, land = W > H * 1.2;
  const urgent = state === 'order' && timeLeft / timeMax < 0.3;
  pxBox(ctx, P.x, P.y, P.w, land ? Math.min(P.h, 200) : P.h, C.panel, flash > 0 ? C.red : urgent ? C.mag : C.cyan, 3);
  const ph = land ? Math.min(P.h, 200) : P.h;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const cx = P.x + P.w / 2;
  ctx.fillStyle = C.dim; ctx.font = `10px ${PX}`;
  if (!stageCard) ctx.fillText(`ORDER ${Math.max(1, idx)}/${PER}`, cx, P.y + 16);
  if (cur && (state === 'order' || state === 'fb')) {
    let y = P.y + 38;
    if (cur.speaker) {
      ctx.font = `14px ${KR}`; ctx.fillStyle = cur.speaker === '👑 쥬쥬님 명령' ? C.yel : '#ffb3c6';
      ctx.fillText(cur.speaker + ':', cx, y); y += 22;
    }
    const big = Math.min(26, Math.max(18, P.w / 13));
    ctx.font = `${big}px ${KR}`; ctx.fillStyle = C.ink;
    const lines = wrap(cur.text, P.w - 24);
    lines.forEach((l, i) => ctx.fillText(l, cx, y + 6 + i * (big + 4)));
    y += 6 + lines.length * (big + 4);
    if (cur.sub) { ctx.font = `12px ${KR}`; ctx.fillStyle = C.mag; ctx.fillText(cur.sub, cx, Math.min(y + 2, P.y + ph - 26)); }
    pxBar(ctx, P.x + 12, P.y + ph - 22, P.w - 24, 14, timeLeft / timeMax, urgent ? C.red : C.lime);
  } else if (state === 'gap' && stageCard) {
    const m = stageCard.mod;
    ctx.fillStyle = C.yel; ctx.font = `14px ${PX}`; ctx.fillText(stageCard.title, cx, P.y + 22);
    ctx.fillStyle = C.ink; ctx.font = `15px ${KR}`; ctx.fillText(wrap(stageCard.sub, P.w - 24)[0], cx, P.y + 46);
    if (m) {
      ctx.fillStyle = m.color; ctx.font = `14px ${KR}`; ctx.fillText(`${m.icon} 이번 판 변수: ${m.name}`, cx, P.y + 70);
      ctx.fillStyle = C.dim; ctx.font = `12px ${KR}`; ctx.fillText(wrap(m.desc, P.w - 24)[0], cx, P.y + 91);
    }
  } else if (state === 'gap') {
    ctx.font = `20px ${KR}`; ctx.fillStyle = C.dim; ctx.fillText('준비…', cx, P.y + ph / 2 + 4);
  }
}
function drawTile(tl, i) {
  const k = mod?.id === 'tiny' ? 0.62 : 1, s = tl.s * k * (1 + tl.hit * 0.08 - tl.bad * 0.06);
  const x = tl.x + (tl.s - s) / 2 + (tl.wx || 0) + (tl.bad ? (Math.random() - 0.5) * 8 * tl.bad : 0), y = tl.y + (tl.s - s) / 2 + (tl.wy || 0);
  const show = cur && (state === 'order' || state === 'fb');
  const fill = show ? (tl.show === 'num' ? '#2a2368' : tl.col.hex) : '#1c1650';
  pxBox(ctx, x, y, s, s, fill, tl.bad ? C.red : tl.hint ? C.yel : tl.hit ? '#fff' : 'rgba(0,0,0,.55)', 4);
  if (!show) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const cx = x + s / 2, cy = y + s / 2;
  if (tl.show === 'emo') drawEmoji(ctx, tl.emo[0], cx, cy, Math.round(s * 0.5));
  else if (tl.show === 'num') { ctx.fillStyle = C.yel; ctx.font = `${Math.round(s * 0.32)}px ${PX}`; ctx.fillText(String(tl.num), cx, cy + 2); }
  else if (tl.show === 'word') {
    ctx.font = `${Math.round(s * 0.28)}px ${KR}`;
    ctx.fillStyle = tl.col.ink; ctx.fillText(tl.word.word, cx + 2, cy + 3);
    ctx.fillStyle = '#fff'; ctx.fillText(tl.word.word, cx, cy);
  }
  if (cur.taps > 1 && tl.taps) { ctx.fillStyle = '#000'; ctx.font = `${Math.round(s * 0.2)}px ${PX}`; ctx.fillText(`${tl.taps}/${cur.taps}`, cx, y + s - s * 0.16); }
  if (mod?.id === 'fog' && state === 'order') {
    const a = 0.9 * Math.max(0, Math.sin(t * 2.6 + tl.slot * 1.3));
    ctx.fillStyle = `rgba(140,135,190,${a})`; ctx.fillRect(x + 4, y + 4, s - 8, s - 8);
  }
  if (tl.bad) { ctx.strokeStyle = C.red; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x + s * 0.25, y + s * 0.25); ctx.lineTo(x + s * 0.75, y + s * 0.75); ctx.moveTo(x + s * 0.75, y + s * 0.25); ctx.lineTo(x + s * 0.25, y + s * 0.75); ctx.stroke(); }
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpace(ctx, W, H, t);
  if (state === 'intro') return;
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * 12 * shake, (Math.random() - 0.5) * 8 * shake);
  drawPanel();
  tiles.forEach(drawTile);
  for (const p of parts) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); ctx.fillStyle = p.c; ctx.fillRect(p.x | 0, p.y | 0, 4, 4); }
  ctx.globalAlpha = 1;
  for (const p of pops) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c; ctx.font = `16px ${KR}`; ctx.textAlign = 'center'; ctx.fillText(p.txt, p.x, p.y); }
  ctx.globalAlpha = 1;
  // 놀리는 외계인
  if (sayT > 0 && say) {
    ctx.font = `15px ${KR}`;
    const tw = Math.min(W - 70, ctx.measureText(say).width + 28), bx = W / 2 - tw / 2 + 20, by = H - 66;
    drawEmoji(ctx, '👾', bx - 24, by + 16, 40);
    pxBox(ctx, bx, by, tw, 34, '#fff', C.mag, 3);
    ctx.fillStyle = '#2a1640'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(say, bx + tw / 2, by + 17);
  }
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(255,92,122,${flash * 0.18})`; ctx.fillRect(0, 0, W, H); }
  const done = (stage - 1) * PER + Math.max(0, idx - (state === 'order' ? 1 : 0));
  drawTopHUD(ctx, W, { level: stage, sub: `목숨 ${'♥'.repeat(Math.max(0, hearts))}${'♡'.repeat(MAX_HEARTS - Math.max(0, hearts))}${mod ? ` · ${mod.icon}` : ''}`, pct: done / (STAGES * PER), label: `${score.toLocaleString()}점${combo >= 2 ? ` · 콤보 ${combo}` : ''}`, color: combo >= 10 ? C.yel : C.lime });
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  layout(true);
}
window.addEventListener('resize', resize);
let lastF = performance.now();
function loop(now) {
  const dt = Math.min((now - lastF) / 1000, 0.05); lastF = now;
  if (!document.hidden) { if (!shell.paused()) update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
requestAnimationFrame(loop);

window.__game = {
  get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; mod = MODS.find(m => m.id === id) || null; }, startLevel: () => startStage(),
  get state() { return state; }, get stage() { return stage; }, get idx() { return idx; }, get hearts() { return hearts; }, get score() { return score; }, get combo() { return combo; },
  get cur() { return cur; }, get tiles() { return tiles; }, get age() { return timeMax - timeLeft; },
  answers: () => cur ? tiles.map((_, i) => !cur.none && cur.ok(i)) : [],
  tap, setStage(s) { stage = s; }, setHearts(h) { hearts = h; }, forceKind(k) { forceKind = k; }, newGame,
  tilePos: i => { const tl = tiles[i]; return { x: tl.x + tl.s / 2 + (tl.wx || 0), y: tl.y + tl.s / 2 + (tl.wy || 0) }; },
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
