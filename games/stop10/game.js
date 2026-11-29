// 딱 10초 멈추쥬: 초시계를 정확히 10.00초에 멈추는 게임. 라운드마다 방해꾼이 시계를 망가뜨린다.
// 점수는 언제나 "진짜 시간"(입력 이벤트의 timeStamp 차이)으로만 계산한다. 화면 숫자는 연출일 뿐.
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, PX, KR, drawSpace, drawTopHUD, pxBox, drawEmoji, pixelizeBigs, setPixelEmoji } from '../../js/space.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';

const GAME_ID = 'stop10', ROUNDS = 15, MAX_HEARTS = 3;
// 방해꾼 목록. min = 처음 나오는 라운드, tolK = 허용 오차 배율(어려운 방해꾼일수록 넉넉하게)
const TROLLS = [
  { id: 'none', icon: '⏱', name: '정직한 시계', desc: '아직은 착한 시계예요. 감을 익혀 두세요!', color: '#5ef2ff', mult: 1, min: 1, tolK: 1 },
  { id: 'vanish', icon: '🙈', name: '숫자 실종', desc: '몇 초 뒤 숫자가 사라져요. 속으로 세요!', color: '#ffe14d', mult: 1.2, min: 2, tolK: 1.1 },
  { id: 'blink', icon: '💡', name: '정전', desc: '시계가 제멋대로 꺼졌다 켜져요', color: '#ffe14d', mult: 1.15, min: 2, tolK: 1 },
  { id: 'liar', icon: '🤥', name: '거짓말 시계', desc: '이 시계는 일부러 틀린 속도로 가요. 진짜 10초에 멈춰요!', color: '#ff4fd8', mult: 1.35, min: 3, tolK: 1.25 },
  { id: 'bait', icon: '🎣', name: '낚시꾼', desc: '가짜 "지금!"이 번쩍여요. 낚이면 킹받쥬', color: '#ff5c7a', mult: 1.25, min: 3, tolK: 1.05 },
  { id: 'speed', icon: '⏩', name: '변속 기어', desc: '5초부터 숫자가 빨라졌다 느려졌다 해요', color: '#ff4fd8', mult: 1.3, min: 4, tolK: 1.2 },
  { id: 'reverse', icon: '⏪', name: '카운트다운', desc: '10에서 내려가다 숨어 버려요. 0이 될 때 멈춰요!', color: '#7dff8a', mult: 1.2, min: 4, tolK: 1.1 },
  { id: 'target', icon: '🎯', name: '목표 변경', desc: '이번 목표는 10초가 아니에요! 숫자는 곧 숨어요', color: '#7dff8a', mult: 1.3, min: 5, tolK: 1.1 },
  { id: 'shake', icon: '🫨', name: '우주 지진', desc: '숫자가 덜덜 떨리고 뒤죽박죽 섞여요', color: '#ffb000', mult: 1.2, min: 5, tolK: 1.05 },
  { id: 'mascot', icon: '😈', name: '훼방꾼 등장', desc: '외계인이 시계를 가리고 거짓말로 약 올려요', color: '#b18cff', mult: 1.3, min: 6, tolK: 1.15 },
  { id: 'tick', icon: '🥁', name: '엇박 메트로놈', desc: '틀린 박자로 똑딱거려요. 숫자는 2초 뒤 숨어요', color: '#ff5c7a', mult: 1.4, min: 7, tolK: 1.3 },
  { id: 'dark', icon: '🌑', name: '완전 암흑', desc: '처음부터 아무것도 안 보여요. 오직 감!', color: '#9a93c9', mult: 1.6, min: 9, tolK: 1.55 },
];
const T = Object.fromEntries(TROLLS.map(x => [x.id, x]));
// 같이 나오면 안 되는 조합 (둘 다 숫자를 숨기거나 의미가 겹치는 것)
const CLASH = [['dark', '*'], ['reverse', 'target'], ['reverse', 'liar'], ['reverse', 'speed'], ['liar', 'speed'], ['vanish', 'tick'], ['vanish', 'blink']];
const clash = (a, b) => CLASH.some(([x, y]) => (x === a && (y === b || y === '*')) || (x === b && (y === a || y === '*')));

const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const LS = 'stop10-v1';
const loadLife = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } };
const saveLife = v => { try { localStorage.setItem(LS, JSON.stringify(v)); } catch {} };

let W = 0, H = 0, DPR = 1, t = 0;
let state = 'intro';          // intro | ready | run | result | over
let round = 0, hearts = MAX_HEARTS, score = 0, combo = 0, bestCombo = 0, perfects = 0;
let tr = [], target = 10, tol = 0.5, readyAt = 0, t0 = 0, runT = 0, resultAt = 0, note = '';
let fx = {};                  // 이번 라운드 방해꾼이 쓰는 값들 (사라지는 시각, 가짜 신호 시각 …)
let last = null;              // 직전 라운드 결과
let nextTroll = null, shake = 0, flash = 0;
const history = [], parts = [];
let mascot = { x: 0, y: 0, say: '', sayT: 0 };

// ---------- 라운드 준비 ----------
const tolFor = (r, list) => {
  const base = Math.max(0.2, 0.55 - (r - 1) * 0.025);
  const k = Math.max(...list.map(id => T[id].tolK)) * (list.length > 1 ? 1.1 : 1);
  return Math.round(base * k * 100) / 100;
};
function pickTrolls(r) {
  if (nextTroll) { const f = nextTroll.split('+'); nextTroll = null; return f; }
  if (r === 1) return ['none'];
  const pool = TROLLS.filter(x => x.id !== 'none' && x.min <= r);
  // 새로 풀린 방해꾼은 그 라운드에 꼭 한 번 보여준다
  const fresh = pool.filter(x => x.min === r);
  const lastIds = history.length ? history[history.length - 1].tr : [];
  let a = fresh.length ? fresh[(Math.random() * fresh.length) | 0] : null;
  if (!a) { const p2 = pool.filter(x => !lastIds.includes(x.id)); a = p2[(Math.random() * p2.length) | 0]; }
  const out = [a.id];
  // 10라운드부터는 방해꾼 두 명이 같이 나올 수 있다
  const pairChance = r >= 13 ? 0.75 : r >= 10 ? 0.45 : 0;
  if (Math.random() < pairChance) {
    const p3 = pool.filter(x => x.id !== a.id && !clash(a.id, x.id));
    if (p3.length) out.push(p3[(Math.random() * p3.length) | 0].id);
  }
  return out;
}
const has = id => tr.includes(id);
function setupFx() {
  const rnd = (a, b) => a + Math.random() * (b - a);
  fx = {
    vanishAt: rnd(2.2, 4.2),
    blinkPh: rnd(0, 2), blinkP: rnd(1.1, 1.6),
    liarK: Math.random() < 0.5 ? rnd(0.78, 0.88) : rnd(1.14, 1.26),
    baits: [rnd(5.6, 7.2), rnd(8.0, 9.3)].concat(round >= 8 ? [rnd(10.6, 11.4)] : []),
    jumpAt: rnd(4, 6.5),
    speedHi: rnd(1.45, 1.75), speedLo: rnd(0.6, 0.75),
    tickP: Math.random() < 0.5 ? rnd(0.8, 0.88) : rnd(1.13, 1.22), tickN: 0,
    fakeNow: [rnd(5.5, 7), rnd(8.2, 9.2)], fakeI: 0,
  };
  target = has('target') ? [7.77, 5.55, 12.34, 8.88, 6.5, 11.11, 13.13][(Math.random() * 7) | 0] : 10;
}
function startRound() {
  round++;
  tr = pickTrolls(round); setupFx();
  tol = tolFor(round, tr);
  state = 'ready'; readyAt = t; runT = 0; note = ''; flash = 0;
  mascot.say = ''; mascot.sayT = 0;
  sound.play('whoosh');
}
const roundMult = () => Math.round(Math.min(2.2, tr.reduce((m, id) => m * T[id].mult, 1)) * 100) / 100;

// ---------- 입력 ----------
function press(ts) {
  if (shell.paused()) return;
  if (state === 'ready') {
    if (t - readyAt < 0.45) return;                 // 직전 탭이 넘어오지 않게
    state = 'run'; t0 = ts; runT = 0; fx.tickN = 0; note = '';
    sound.play('tick');
    return;
  }
  if (state === 'run') {
    const el = (ts - t0) / 1000;
    if (el < 1) return;                             // 실수로 두 번 누른 건 무시
    finishRound(el);
    return;
  }
  if (state === 'result' && t - resultAt > 0.7) {
    if (hearts <= 0 || round >= ROUNDS) endGame(); else startRound();
  }
}
canvas.addEventListener('pointerdown', e => { sound.unlock(); btnPress = 1; press(e.timeStamp || performance.now()); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.repeat || (e.code !== 'Space' && e.code !== 'Enter')) return;
  if (state === 'intro' || state === 'over' || shell.paused()) return;
  e.preventDefault(); press(e.timeStamp || performance.now());
});

// ---------- 판정 ----------
const TAUNT = {
  early: ['성격 급하쥬? {e}초 빨랐쥬~', '벌써요? 마음만 앞섰쥬 😏', '시계보다 손이 빠르쥬~ {e}초!'],
  late: ['졸았쥬? {e}초 늦었쥬~', '시계 고장 아니쥬. 손이 느리쥬 😝', '느긋하쥬~ {e}초 지각!'],
  good: ['오 제법이쥬?', '흠… 운이 좋았쥬?', '이 정도는 기본이쥬~'],
  perfect: ['…헐. 사람 맞쥬?', 'PERFECT!! 킹받게 잘하쥬?', '말도 안 되쥬… 다시 해 봐요'],
};
const pickT = (k, e) => TAUNT[k][(Math.random() * TAUNT[k].length) | 0].replace('{e}', e.toFixed(2));
function finishRound(el) {
  const diff = el - target, e = Math.abs(diff);
  let grade, base = 0, miss = false;
  if (e <= 0.01) { grade = 'PERFECT'; base = 1000; }
  else if (e <= tol) {
    base = Math.round(900 * Math.pow(1 - e / tol, 1.6)) + 30;
    grade = e <= 0.05 ? 'GREAT' : e <= 0.15 ? 'GOOD' : '아슬아슬';
  } else { grade = diff < 0 ? '너무 빨라요' : '너무 늦어요'; miss = true; }
  if (!miss && e < 0.1) { combo++; bestCombo = Math.max(bestCombo, combo); } else combo = 0;
  const comboMult = combo >= 2 ? 1 + Math.min(combo - 1, 10) * 0.1 : 1;
  const mult = roundMult();
  const pts = Math.round(base * mult * comboMult);
  score += pts;
  let healed = false;
  if (miss) { hearts--; shake = 1; sound.play('wrong'); setTimeout(() => sound.play('taunt'), 260); }
  else if (grade === 'PERFECT') {
    perfects++; sound.play('win'); burst(lay().cx, clockBox().y + clockBox().h / 2, 60);
    if (hearts < MAX_HEARTS) { hearts++; healed = true; }
  } else if (grade === 'GREAT') { sound.play('ok'); burst(lay().cx, clockBox().y + clockBox().h / 2, 24); }
  else sound.play('pop');
  last = { el, diff, e, grade, pts, miss, healed, comboMult, mult, tr: tr.slice(), target, tol };
  history.push(last);
  mascot.say = miss ? pickT(diff < 0 ? 'early' : 'late', e) : grade === 'PERFECT' ? pickT('perfect', e) : e < 0.05 ? pickT('good', e) : '';
  mascot.sayT = mascot.say ? 3 : 0;
  const life = loadLife();
  life.plays = (life.plays || 0) + 1;
  if (life.bestErr == null || e < life.bestErr) { life.bestErr = e; last.lifeBest = true; }
  if (grade === 'PERFECT') life.perfects = (life.perfects || 0) + 1;
  saveLife(life);
  state = 'result'; resultAt = t; flash = 1;
}
function burst(x, y, n) {
  const cols = [C.yel, C.cyan, C.mag, C.lime, '#fff'];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 320;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 1 + Math.random() * 0.6, c: cols[i % cols.length], s: 3 + (Math.random() * 3 | 0) });
  }
}

// ---------- 끝 ----------
function endGame() {
  state = 'over';
  const cleared = history.filter(h => !h.miss).length;
  const survived = hearts > 0 && round >= ROUNDS;
  const bonus = survived ? hearts * 1000 : 0;
  score += bonus;
  const avg = history.length ? history.reduce((s, h) => s + h.e, 0) / history.length : 0;
  const stars = survived ? 3 : round >= 10 ? 2 : round >= 5 ? 1 : 0;
  $('clear').querySelector('h2').textContent = survived ? '15라운드 완주!' : 'GAME OVER';
  setPixelEmoji($('clear').querySelector('.big'), survived ? '🏆' : '⏰');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  const bestE = Math.min(...history.map(h => h.e));
  $('clear-msg').textContent = `${round}라운드까지 · 성공 ${cleared}번 · PERFECT ${perfects}번 · 평균 오차 ${avg.toFixed(3)}초 · 최고 ${bestE.toFixed(3)}초${bestCombo >= 2 ? ` · 최대 콤보 ${bestCombo}` : ''}${bonus ? ` · 남은 목숨 보너스 +${bonus.toLocaleString()}` : ''}`;
  $('score-box').innerHTML = `${score.toLocaleString()}점`;
  const coins = profile.record(GAME_ID, { cleared: round >= 5, level: round, acc: Math.max(0, 1 - avg / 0.5), timeLeft: survived && hearts === 1 ? 1 : undefined, gain: score });
  if (coins) $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  showVs(); shell.best(score, $('score-box'));
  if (score > 0) recordScore(); else $('rec').textContent = '';
  sound.play(survived ? 'achieve' : 'drop');
  setTimeout(() => { if (state === 'over') $('clear').hidden = false; }, 300);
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
function showVs() { const u = backend.configured && backend.user(); challenge.resultBox($('vsbox'), GAME_ID, '딱 10초 멈추쥬', VS, score, round, u ? u.nickname : ''); }
function lifeLine() {
  const l = loadLife();
  $('lifebest').textContent = l.bestErr != null ? `🎯 인생 최고 오차 ${l.bestErr.toFixed(3)}초 · PERFECT 누적 ${l.perfects || 0}번` : '';
}
function newGame() {
  round = 0; hearts = MAX_HEARTS; score = 0; combo = 0; bestCombo = 0; perfects = 0; history.length = 0; parts.length = 0; last = null;
  $('intro').hidden = true; $('clear').hidden = true;
  startRound();
}
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`; if (u) w.querySelector('b').textContent = u.nickname; }
}
lifeLine();
pixelizeBigs();
$('start').onclick = () => { sound.unlock(); newGame(); };
$('retry').onclick = () => newGame();
shell.init({ buddy: 'tr',
  game: GAME_ID, track: 'troll',
  isPlaying: () => state === 'ready' || state === 'run' || state === 'result',
  onRestart: () => newGame(),
  restartLabel: '처음부터 다시',
  info: () => `ROUND ${round}/${ROUNDS} · 목숨 ${'♥'.repeat(Math.max(0, hearts))} · ${score.toLocaleString()}점`,
});
// 멈춘 동안엔 시간이 공정하지 않으니 진행 중인 라운드는 처음부터
shell.onPause(on => { if (on && state === 'run') { state = 'ready'; readyAt = t; note = '일시정지해서 이번 라운드는 처음부터! 다시 탭해서 시작'; } });

// ---------- 화면에 보일 숫자 ----------
function shown(el) {
  let v = el, vis = true, fake = null;
  if (has('liar')) v = el * fx.liarK;
  if (has('speed') && el > 5) {
    const a = Math.min(el, 7.5) - 5, b = Math.max(0, el - 7.5);
    v = 5 + a * fx.speedHi + b * fx.speedLo;
  }
  if (has('bait') && el > fx.jumpAt && el < fx.jumpAt + 0.5) v += 0.7;          // 숫자가 잠깐 앞으로 튄다
  if (has('reverse')) v = target - v;
  if (has('dark')) vis = false;
  if (has('vanish') && el > fx.vanishAt) vis = false;
  if (has('tick') && el > 2) vis = false;
  if (has('reverse') && el > 4) vis = false;
  if (has('target') && el > 3.2) vis = false;
  if (has('blink') && ((el + fx.blinkPh) % fx.blinkP) > fx.blinkP * (el > 6 ? 0.32 : 0.55)) vis = false;
  if (has('bait')) for (const b of fx.baits) if (el > b && el < b + 0.35) fake = Math.random() < 0.5 ? '지금!!' : 'NOW';
  return { v, vis, fake };
}
const fmt = v => { const neg = v < 0; v = Math.min(99.99, Math.abs(v)); const s = v.toFixed(2).padStart(5, '0'); return neg ? '-' + s.slice(1) : s; };

// ---------- 갱신 ----------
function update(dt) {
  btnPress = Math.max(0, btnPress - dt * 5);
  t += dt; shake = Math.max(0, shake - dt * 2.5); flash = Math.max(0, flash - dt * 2);
  if (state === 'run') {
    runT = (performance.now() - t0) / 1000;
    // 엇박 메트로놈
    if (has('tick')) { const n = Math.floor(runT / fx.tickP); if (n > fx.tickN) { fx.tickN = n; sound.play('tick'); } }
    // 낚시꾼의 가짜 신호음
    if (has('bait')) for (let i = 0; i < fx.baits.length; i++) if (!fx['b' + i] && runT > fx.baits[i]) { fx['b' + i] = 1; sound.play('click'); flash = 0.6; }
    // 훼방꾼: 가짜 "지금!"
    if (has('mascot') && fx.fakeI < fx.fakeNow.length && runT > fx.fakeNow[fx.fakeI]) {
      mascot.say = ['지금이야!! 눌러!', '10초 됐쥬? 눌러요!', '아직이쥬~ 기다려~'][fx.fakeI % 3]; mascot.sayT = 1.1; fx.fakeI++; sound.play('taunt');
    }
    // 너무 오래 안 누르면 자동 실패 (목표 + 6초)
    if (runT > target + 6) finishRound(runT);
  }
  mascot.sayT = Math.max(0, mascot.sayT - dt);
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; p.life -= dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
}

// ---------- 그리기 ----------
// 7세그먼트 도트 숫자
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', '?': 'abeg', E: 'adefg', r: 'eg' };
function drawDigits(str, cx, cy, h, color, ghost = true) {
  const w = h * 0.52, th = Math.max(3, Math.round(h * 0.11)), gap = h * 0.16, dotW = th * 2.2;
  let total = 0;
  for (const ch of str) total += ch === '.' ? dotW : w + gap;
  total -= gap;
  let x = cx - total / 2;
  const y = cy - h / 2;
  const seg = (s, x0, on) => {
    ctx.fillStyle = on ? color : 'rgba(94,242,255,.07)';
    const hh = (h - th) / 2;
    if (s === 'a') ctx.fillRect(x0 + th, y, w - th * 2, th);
    if (s === 'g') ctx.fillRect(x0 + th, y + hh, w - th * 2, th);
    if (s === 'd') ctx.fillRect(x0 + th, y + h - th, w - th * 2, th);
    if (s === 'f') ctx.fillRect(x0, y + th, th, hh - th);
    if (s === 'b') ctx.fillRect(x0 + w - th, y + th, th, hh - th);
    if (s === 'e') ctx.fillRect(x0, y + hh + th, th, hh - th);
    if (s === 'c') ctx.fillRect(x0 + w - th, y + hh + th, th, hh - th);
  };
  for (const ch of str) {
    if (ch === '.') { ctx.fillStyle = color; ctx.fillRect(Math.round(x + (dotW - th) / 2), Math.round(y + h - th), th, th); x += dotW; continue; }
    const on = SEG[ch] || '';
    for (const s of 'abcdefg') { if (on.includes(s)) seg(s, Math.round(x), true); else if (ghost) seg(s, Math.round(x), false); }
    x += w + gap;
  }
}
// 세로 화면: 시계 위 · 설명 아래 / 가로 화면: 시계 왼쪽 · 설명 오른쪽
function lay() {
  const land = W > H * 1.2;
  if (land) {
    const w = Math.round(Math.min(W * 0.5, (H - 150) / 0.42, 560)), h = Math.round(w * 0.42);
    const cx = W * 0.29, y = Math.round(Math.max(84, (82 + H - 44) / 2 - h / 2));
    return { B: { x: Math.round(cx - w / 2), y, w, h }, cx, ix: W * 0.29 + w / 2 + (W - (W * 0.29 + w / 2)) / 2, iy: Math.max(92, y - 4), iw: Math.min(380, W - (W * 0.29 + w / 2) - 30), land };
  }
  const w = Math.round(Math.min(W - 32, 520)), h = Math.round(w * 0.42);
  const y = Math.round(Math.max(130, Math.min(H * 0.33 - h / 2, 200)));
  return { B: { x: Math.round(W / 2 - w / 2), y, w, h }, cx: W / 2, ix: W / 2, iy: y + h + 16, iw: Math.min(W - 32, 440), land };
}
const clockBox = () => lay().B;
function wrap(text, maxW) {
  const out = []; let line = '';
  for (const word of String(text).split(' ')) {
    const tl = line ? line + ' ' + word : word;
    if (line && ctx.measureText(tl).width > maxW) { out.push(line); line = word; } else line = tl;
  }
  if (line) out.push(line);
  return out;
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpace(ctx, W, H, t);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * 14 * shake, (Math.random() - 0.5) * 10 * shake);
  if (state === 'intro') { ctx.restore(); return; }
  const LY = lay(), B = LY.B, CX = LY.cx, IX = LY.ix, IW = LY.iw;
  const run = state === 'run', res = state === 'result' || state === 'over';
  // 시계 몸통
  pxBox(ctx, B.x, B.y, B.w, B.h, '#06051a', res && last ? (last.miss ? C.red : last.grade === 'PERFECT' ? C.yel : C.lime) : C.cyan, 5);
  ctx.fillStyle = 'rgba(94,242,255,.05)';
  for (let yy = B.y + 8; yy < B.y + B.h - 8; yy += 4) ctx.fillRect(B.x + 8, yy, B.w - 16, 1);  // 화면 줄무늬
  const dh = B.h * 0.58, cy = B.y + B.h * 0.5;
  let str = '00.00', col = C.lime, vis = true, fake = null;
  if (state === 'ready') { str = has('reverse') ? fmt(target) : '00.00'; col = C.dim; }
  else if (run) {
    const s = shown(runT); vis = s.vis; fake = s.fake; str = fmt(s.v);
    if (has('shake')) {
      const p = Math.min(0.85, 0.15 + runT * 0.07);
      str = [...str].map(ch => /\d/.test(ch) && Math.random() < p * 0.35 ? String((Math.random() * 10) | 0) : ch).join('');
    }
  } else if (res && last) { str = fmt(last.el); col = last.miss ? C.red : last.grade === 'PERFECT' ? C.yel : C.lime; }
  let dx = 0, dy = 0;
  if (run && has('shake')) { const k = Math.min(1, runT / 8); dx = (Math.random() - 0.5) * 18 * k; dy = (Math.random() - 0.5) * 12 * k; }
  if (vis && !fake) drawDigits(str, CX + dx, cy + dy, dh, col);
  else if (fake) { drawDigits('88.88', CX, cy, dh, 'rgba(255,92,122,.12)'); ctx.fillStyle = Math.floor(t * 20) % 2 ? C.yel : C.red; ctx.font = `${Math.round(dh * 0.5)}px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(fake, CX, cy); }
  else {
    drawDigits('88.88', CX, cy, dh, 'rgba(94,242,255,.08)', false);
    ctx.fillStyle = C.dim; ctx.font = `${Math.round(dh * 0.26)}px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(has('dark') ? '· · ·' : '??.??', CX, cy);
  }
  // 위쪽 작은 글씨: 목표
  ctx.font = `11px ${PX}`; ctx.fillStyle = C.yel; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(`TARGET ${target.toFixed(2)}`, B.x + 14, B.y + 12);
  ctx.textAlign = 'right'; ctx.fillStyle = run ? (Math.floor(t * 3) % 2 ? C.red : '#7a2a3a') : C.dim;
  ctx.fillText(run ? '● REC' : res ? 'STOP' : 'READY', B.x + B.w - 14, B.y + 12);
  // 훼방꾼 외계인
  if (has('mascot') && (run || state === 'ready')) {
    const k = run ? Math.min(1, runT / 3) : 0;
    const mx = CX + Math.sin(t * 1.7) * B.w * 0.32 * (1 - k * 0.5), my = cy + Math.sin(t * 2.3) * 10 - (1 - k) * (B.h * 0.9);
    mascot.x = mx; mascot.y = my;
    drawEmoji(ctx, '👾', mx, my, Math.round(B.h * (0.5 + k * 0.45)));
  } else { mascot.x = CX + B.w * 0.36; mascot.y = B.y - 4; }
  // 말풍선
  if (mascot.sayT > 0 && mascot.say) {
    ctx.font = `14px ${KR}`;
    const tw = Math.min(W - 24, ctx.measureText(mascot.say).width + 28);
    const bx = Math.max(12, Math.min(W - 12 - tw, mascot.x - tw / 2)), by = Math.max(78, mascot.y - 48);
    pxBox(ctx, bx, by, tw, 32, '#fff', C.mag, 3);
    ctx.fillStyle = '#2a1640'; ctx.textAlign = 'center'; ctx.fillText(mascot.say, bx + tw / 2, by + 16);
    if (!has('mascot') || !run) drawEmoji(ctx, '👾', Math.min(W - 26, bx + tw + 4), by + 16, 34);
  }
  // 안내 / 결과
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let y = LY.iy;
  if (state === 'ready' || run) {
    // 이번 라운드 방해꾼 카드
    const info = tr.map(id => T[id]);
    ctx.font = `13px ${KR}`;
    const lines = info.flatMap(x => wrap(x.desc, IW - 28));
    const ch = 48 + lines.length * 18 + 22;
    pxBox(ctx, IX - IW / 2, y, IW, ch, C.panel, info[info.length - 1].color, 3);
    ctx.fillStyle = C.dim; ctx.font = `10px ${PX}`; ctx.fillText(`ROUND ${round}/${ROUNDS}`, IX, y + 16);
    ctx.fillStyle = C.ink; ctx.font = `17px ${KR}`; ctx.fillText(info.map(x => `${x.icon} ${x.name}`).join(' + '), IX, y + 36);
    ctx.fillStyle = C.dim; ctx.font = `13px ${KR}`;
    lines.forEach((l, i) => ctx.fillText(l, IX, y + 58 + i * 18));
    ctx.fillStyle = C.yel; ctx.font = `12px ${KR}`;
    ctx.fillText(`허용 오차 ±${tol.toFixed(2)}초 · 점수 ×${roundMult()}${combo >= 2 ? ` · 콤보 ${combo}` : ''}`, IX, y + ch - 14);
    y += ch + 26;
    if (state === 'ready') {
      if (Math.floor(t * 2.2) % 2 || t - readyAt < 0.45) { ctx.fillStyle = C.yel; ctx.font = `14px ${PX}`; ctx.fillText('TAP TO START', IX, y); }
      ctx.fillStyle = C.ink; ctx.font = `13px ${KR}`;
      for (const [i, l] of wrap(note || `탭해서 시작 → 딱 ${target.toFixed(2)}초에 한 번 더 탭!`, IW).entries()) ctx.fillText(l, IX, y + 28 + i * 18);
    } else {
      ctx.fillStyle = C.ink; ctx.font = `15px ${KR}`;
      ctx.fillText(runT < 1.2 ? '속으로 세요… 하나, 둘, 셋…' : '지금이다 싶으면 탭!', IX, y);
    }
  } else if (res && last) {
    y += 14;
    const gc = last.miss ? C.red : last.grade === 'PERFECT' ? C.yel : last.grade === 'GREAT' ? C.cyan : C.lime;
    ctx.fillStyle = gc; ctx.font = `${last.grade.length > 6 ? 18 : 22}px ${last.miss || last.grade === '아슬아슬' ? KR : PX}`;
    const pop = 1 + flash * 0.25;
    ctx.save(); ctx.translate(IX, y); ctx.scale(pop, pop); ctx.fillText(last.grade, 0, 0); ctx.restore();
    ctx.fillStyle = C.ink; ctx.font = `14px ${KR}`;
    const sign = last.diff >= 0 ? '+' : '−';
    ctx.fillText(`멈춘 시간 ${last.el.toFixed(3)}초`, IX, y + 30);
    ctx.fillText(`오차 ${sign}${last.e.toFixed(3)}초${last.lifeBest ? ' · 🎯 인생 기록!' : ''}`, IX, y + 50);
    ctx.fillStyle = last.miss ? C.red : C.yel; ctx.font = `13px ${KR}`;
    for (const [i, l] of wrap(last.miss ? `허용 오차 ±${last.tol.toFixed(2)}초를 넘었어요 · 목숨 −1` : `+${last.pts.toLocaleString()}점${last.mult > 1 ? ` (×${last.mult})` : ''}${last.comboMult > 1 ? ` · 콤보 ×${last.comboMult.toFixed(1)}` : ''}${last.healed ? ' · ❤️ 목숨 회복!' : ''}`, IW).entries()) ctx.fillText(l, IX, y + 74 + i * 18);
    drawRuler(IX, Math.min(IW, 420), y + 100);
    if (LY.land && t - resultAt > 0.7 && Math.floor(t * 2.2) % 2) {
      ctx.fillStyle = C.dim; ctx.font = `12px ${PX}`;
      ctx.fillText(hearts <= 0 ? 'TAP · 결과 보기' : round >= ROUNDS ? 'TAP · 완주!' : 'TAP · NEXT ROUND', IX, y + 150);
    }
  }
  if (!LY.land) drawBigButton();
  drawHistory();
  for (const p of parts) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life)); ctx.fillStyle = p.c; ctx.fillRect(p.x | 0, p.y | 0, p.s, p.s); }
  ctx.globalAlpha = 1;
  if (flash > 0 && run) { ctx.fillStyle = `rgba(255,225,77,${flash * 0.25})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
  drawTopHUD(ctx, W, { level: round, sub: `목숨 ${'♥'.repeat(Math.max(0, hearts))}${'♡'.repeat(MAX_HEARTS - Math.max(0, hearts))} · 목표 ${target.toFixed(2)}초`, pct: (round - (state === 'result' || state === 'over' ? 0 : 1)) / ROUNDS, label: `${score.toLocaleString()}점${combo >= 2 ? ` · 콤보${combo}` : ''}`, color: C.lime });
}
// 세로 화면 아래쪽의 커다란 버튼 (화면 어디를 눌러도 되지만 누르는 맛)
let btnPress = 0;
function drawBigButton() {
  const w = Math.min(260, W - 80), h = Math.min(84, H * 0.1), x = W / 2 - w / 2, y = H - 14 - 22 - 26 - h - 8;
  if (y < lay().B.y + lay().B.h + 190) return;            // 공간이 모자라면 안 그림
  const run = state === 'run', res = state === 'result' || state === 'over';
  const ready = res ? t - resultAt > 0.7 : true;
  const col = run ? C.red : res ? C.cyan : C.lime, lab = run ? 'STOP' : res ? (hearts <= 0 ? 'RESULT' : round >= ROUNDS ? 'FINISH' : 'NEXT') : 'START';
  const off = Math.round(btnPress * 6);
  ctx.globalAlpha = ready ? 1 : 0.45;
  pxBox(ctx, x, y + 8, w, h, 'rgba(0,0,0,.6)', null, 6);
  pxBox(ctx, x, y + off, w, h, col, '#000', 6);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + 10, y + off + 8, w - 20, 5);
  ctx.fillStyle = '#14102e'; ctx.font = `${Math.round(h * 0.3)}px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(lab, W / 2, y + off + h / 2 + 3);
  ctx.globalAlpha = 1;
}
// 목표 근처를 보여 주는 눈금자: 초록 = 허용 범위, 노랑 = 목표, 분홍 = 내가 멈춘 곳
function drawRuler(cx, w, y) {
  const x = cx - w / 2, span = Math.max(1, last.tol * 2.2);
  const px = v => x + w / 2 + Math.max(-1, Math.min(1, v / span)) * (w / 2 - 6);
  pxBox(ctx, x, y, w, 18, 'rgba(0,0,0,.5)', C.dim, 2);
  ctx.fillStyle = 'rgba(125,255,138,.35)';
  ctx.fillRect(px(-last.tol), y + 4, px(last.tol) - px(-last.tol), 10);
  ctx.fillStyle = C.yel; ctx.fillRect(px(0) - 1, y - 3, 3, 24);
  ctx.fillStyle = last.miss ? C.red : C.mag; ctx.fillRect(px(last.diff) - 3, y - 6, 6, 30);
  ctx.font = `10px ${KR}`; ctx.fillStyle = C.dim; ctx.textAlign = 'left'; ctx.fillText('빨리', x, y + 30); ctx.textAlign = 'right'; ctx.fillText('늦게', x + w, y + 30); ctx.textAlign = 'center';
}
function drawHistory() {
  const n = ROUNDS, s = Math.min(22, (W - 40) / n - 4), tot = n * (s + 4) - 4, x0 = W / 2 - tot / 2, y = H - s - 14;
  for (let i = 0; i < n; i++) {
    const h = history[i], x = x0 + i * (s + 4);
    const c = !h ? (i === round - 1 && state !== 'over' ? C.cyan : 'rgba(154,147,201,.25)') : h.miss ? C.red : h.grade === 'PERFECT' ? C.yel : h.grade === 'GREAT' ? C.cyan : C.lime;
    pxBox(ctx, x, y, s, s, h ? c : 'rgba(0,0,0,.4)', c, 2);
    if (h && h.grade === 'PERFECT') { ctx.fillStyle = '#000'; ctx.font = `${Math.round(s * 0.5)}px ${PX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('P', x + s / 2, y + s / 2 + 1); }
  }
}

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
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
  get t() { return t; }, get mod() { return tr.join('+'); }, setMod(id) { nextTroll = id; }, startLevel: () => { if (state === 'intro' || state === 'over') newGame(); else { round--; startRound(); } },
  get state() { return state; }, get round() { return round; }, get hearts() { return hearts; }, get score() { return score; }, get target() { return target; }, get tol() { return tol; },
  get last() { return last; }, get history() { return history; }, press, shown, TROLLS, newGame,
  setRound(r) { round = r - 1; }, setHearts(h) { hearts = h; },
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
