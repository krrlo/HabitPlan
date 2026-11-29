// 삐딱하게 생각하쥬: 발상을 뒤집어야 풀리는 퍼즐 게임.
// 이 파일은 "엔진"(화면, 입력, 점수, 힌트, 저장)이고, 문제 하나하나는 puzzles.js에 있다.
import * as backend from '../../js/backend.js';
import * as challenge from '../../js/challenge.js';
import * as kit from '../../js/gamekit.js';
import * as buddy from '../../js/buddy.js';
import * as sound from '../../js/sound.js';
import { C, drawSpace, emojiSprite } from '../../js/space.js';
import { PUZZLES, SECRET } from './puzzles.js';

const GAME_ID = 'twist';
const TITLE = '삐딱하게 생각하쥬';
const VS = challenge.incoming(GAME_ID);
buddy.mount();
const $ = id => document.getElementById(id);
const area = $('area');
const TAUNTS = ['ㅋㅋㅋ 아니쥬~', '땡! 킹받쥬?', '그럴 줄 알았쥬', '그거 아니쥬~', '삐딱하게 생각하라니까쥬', '눈물 나쥬?', '한 번 더 해보쥬', '아깝… 지도 않쥬'];
const IDLE = ['모르겠쥬? ㅋㅋ', '힌트 쓰면 편하쥬~', '화면 전부 다 만져봤쥬?', '질문을 다시 읽어보쥬', '보이는 게 다가 아니쥬', '버튼만 버튼이 아니쥬'];

// ---------- 저장 ----------
const SAVE = 'twist-save-v1';
const DEF = { best: {}, hints: {}, bulbs: 3, bonusDay: '', ach: {}, wrongTotal: 0, secret: false, mascotTaps: 0, daily: {}, dailyEver: 0, dailyRuns: 0, submitted: 0, noHint: 0 };
let S = { ...DEF };
try { S = { ...DEF, ...JSON.parse(localStorage.getItem(SAVE) || '{}') }; } catch {}
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch {} };
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const totalStars = () => Object.values(S.best).reduce((a, b) => a + (b.stars || 0), 0);
const totalScore = () => PUZZLES.reduce((a, p) => a + (S.best[p.id] ? S.best[p.id].score : 0), 0);
const cleared = () => PUZZLES.filter(p => S.best[p.id]).length;
const unlocked = i => i === 0 || !!S.best[PUZZLES[i - 1].id];

// ---------- 공통 도구 ----------
const emojiURL = new Map();
function emojiImg(e, cls = '') {
  const img = document.createElement('img');
  img.className = 'emo ' + cls; img.alt = ''; img.draggable = false;
  if (!emojiURL.has(e)) { try { emojiURL.set(e, emojiSprite(e, 16).toDataURL()); } catch { emojiURL.set(e, ''); } }
  img.src = emojiURL.get(e);
  return img;
}
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
let toastT = 0;
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.hidden = false; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms); }

// ---------- 배경 ----------
const bg = $('bg'), bgx = bg.getContext('2d');
let W = 0, H = 0, bgT = 0, lastF = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  bg.width = Math.round(W * dpr); bg.height = Math.round(H * dpr); bgx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = area.getBoundingClientRect();
  area.style.setProperty('--u', (Math.max(1, Math.min(r.width, r.height)) / 100).toFixed(3) + 'px');
}
window.addEventListener('resize', resize);
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastF) / 1000 || 0.016);
  if (now - lastF < 30) return;                 // 배경은 30fps면 충분 (저사양 배려)
  lastF = now; bgT += dt;
  if (!document.hidden) drawSpace(bgx, W, H, bgT, dt, { shootEvery: 3 });
  tickTasks();
}

// ---------- 화면 전환 ----------
const SCREENS = ['title', 'map', 'play'];
function show(name) {
  for (const s of SCREENS) $(s).hidden = s !== name;
  for (const o of ['pause', 'hint', 'solved', 'dres', 'ach', 'setsheet']) $(o).hidden = true;
  if (name !== 'play') teardown();
  sound.music(true);
  if (name === 'title') renderTitle();
  if (name === 'map') renderMap();
}
const overlayOpen = () => ['pause', 'hint', 'solved', 'dres'].some(o => !$(o).hidden);

// ---------- 소리 설정 UI ----------
function buildSoundBoxes() {
  for (const box of document.querySelectorAll('[data-sound-box]')) {
    box.innerHTML = '';
    const row = (label, key) => {
      const l = el('label', 'srow'); const s = el('span', '', label); const i = el('input'); i.type = 'range'; i.min = 0; i.max = 100; i.step = 5; i.dataset.k = key;
      i.setAttribute('aria-label', label + ' 음량');
      i.oninput = () => { sound.unlock(); sound.set({ [key]: i.value / 100, muted: false }); if (key === 'sfx') sound.play('tick'); };
      const v = el('b', 'sval'); l.append(s, i, v); return l;
    };
    const m = el('label', 'srow mute-row'); const cb = el('input'); cb.type = 'checkbox'; cb.dataset.k = 'muted';
    cb.onchange = () => sound.set({ muted: cb.checked });
    m.append(cb, el('span', '', '전체 음소거'));
    box.append(row('🎵 배경음악', 'bgm'), row('🔔 효과음', 'sfx'), m);
  }
  syncSound();
}
function syncSound() {
  const s = sound.settings();
  for (const i of document.querySelectorAll('[data-sound-box] input')) {
    if (i.type === 'range') { i.value = Math.round(s[i.dataset.k] * 100); i.nextElementSibling.textContent = i.value; }
    else i.checked = s.muted;
  }
  for (const b of document.querySelectorAll('[data-snd]')) { b.textContent = s.muted ? '🔇' : '🔊'; b.classList.toggle('off', s.muted); }
}
sound.onChange(syncSound);

// ---------- 효과 ----------
const fx = $('fx');
function burst(x, y, n = 18, colors = [C.yel, C.cyan, C.mag, C.lime]) {
  for (let i = 0; i < n; i++) {
    const p = el('i', 'px'); const s = 4 + (Math.random() * 3 | 0) * 2;
    p.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;background:${colors[i % colors.length]}`;
    fx.append(p);
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 120;
    const anim = p.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d - 50}%,${Math.sin(a) * d + 40}px)`, opacity: 0 }],
      { duration: 600 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.4,1)' });
    anim.onfinish = () => p.remove();
  }
}
function floatText(x, y, text, color = C.yel) {
  const t = el('div', 'float', text); t.style.left = x + 'px'; t.style.top = y + 'px'; t.style.color = color; fx.append(t);
  t.animate([{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: 'translate(-50%,-60px)', opacity: 0 }], { duration: 1000, easing: 'steps(10)' }).onfinish = () => t.remove();
}
function ripple(x, y) {
  const r = el('i', 'ripple'); r.style.left = x + 'px'; r.style.top = y + 'px'; fx.append(r);
  r.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: .8 }, { transform: 'translate(-50%,-50%) scale(1.4)', opacity: 0 }], { duration: 380, easing: 'steps(5)' }).onfinish = () => r.remove();
}

// ---------- 킹받쥬 말풍선 ----------
let sayT = 0;
function say(text, ms = 2600) {
  const b = $('bubble'); b.textContent = text; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  $('talk-face').classList.add('talking'); clearTimeout(sayT);
  sayT = setTimeout(() => $('talk-face').classList.remove('talking'), Math.min(ms, 1600));
}

// ---------- 업적 ----------
const ACH = [
  ['first', '🌱', '첫 삐딱', '첫 문제를 풀었다'],
  ['flash', '⚡', '번뜩!', '3초 안에 정답'],
  ['streak5', '🔥', '연속 한방', '실수·힌트 없이 5문제 연속'],
  ['nohint10', '🧠', '내 머리로만', '힌트 없이 10문제'],
  ['half', '🌗', '반쯤 삐딱', '15문제 클리어'],
  ['all', '🌕', '완전 삐딱', '30문제 전부 클리어'],
  ['perfect', '👑', '별 수집가', '별 90개 전부'],
  ['troll', '🤡', '킹받쥬 인정', '누적 실수 50번'],
  ['beg', '🙇', '굽신굽신', '킹받쥬에게 빌어서 전구 얻기'],
  ['tapper', '💪', '집념의 손가락', '버튼을 진짜로 100번 누르기'],
  ['daily', '🏃', '오늘도 출근', '스피드런 완주'],
  ['secret', '🗝', '진짜 탈출', '비밀 스테이지 클리어'],
];
function achieve(id) {
  if (S.ach[id]) return;
  S.ach[id] = Date.now(); save();
  const a = ACH.find(x => x[0] === id);
  if (a) { sound.play('achieve'); toast(`🏅 업적 달성: ${a[1]} ${a[2]}`, 2800); }
}
function renderAch() {
  const list = $('ach-list'); list.innerHTML = '';
  for (const [id, icon, name, desc] of ACH) {
    const on = !!S.ach[id], hidden = id === 'secret' && !on && !S.secret;
    const r = el('div', 'ach-row' + (on ? ' on' : ''));
    r.append(el('span', 'ach-ic', hidden ? '❔' : icon), el('b', '', hidden ? '???' : name), el('small', '', hidden ? '어딘가 숨겨진 것이 있쥬…' : desc));
    list.append(r);
  }
}

// ---------- 시작 화면 ----------
function renderTitle() {
  const n = cleared(), next = PUZZLES.findIndex((p, i) => unlocked(i) && !S.best[p.id]);
  $('go').textContent = n === 0 ? '▶ 시작하기' : next >= 0 ? `▶ 이어하기 · Q.${String(next + 1).padStart(2, '0')}` : '▶ 스테이지 목록';
  $('progress').textContent = `★ ${totalStars()} / ${PUZZLES.length * 3}   ·   ${n} / ${PUZZLES.length} 클리어` + (S.dailyEver ? `   ·   ⚡ 최고 ${S.dailyEver.toLocaleString()}` : '');
  $('ach-count').textContent = `${Object.keys(S.ach).length}/${ACH.length}`;
  const d = S.daily[kstDay()];
  $('open-daily').textContent = d ? `⚡ 오늘 ${d.toLocaleString()}` : '⚡ 스피드런';
}
const mascotBtn = $('mascot');
mascotBtn.append(emojiImg('😈'));
mascotBtn.onclick = () => {
  sound.play('taunt'); mascotBtn.classList.remove('boing'); void mascotBtn.offsetWidth; mascotBtn.classList.add('boing');
  S.mascotTaps++; save();
  if (!S.secret && S.mascotTaps >= 10) { S.secret = true; save(); toast('🗝 …비밀 스테이지가 열렸쥬. 목록 맨 끝을 봐쥬', 3200); }
  else if (!S.secret && S.mascotTaps >= 5) toast(['그만 찌르쥬', '아프쥬!', '킹받쥬…', '한 번만 더 해보쥬?', '…'][S.mascotTaps - 5] || '…');
};
$('talk-face').append(emojiImg('😈'));

// ---------- 스테이지 목록 ----------
function renderMap() {
  const g = $('grid'); g.innerHTML = '';
  $('map-stars').textContent = `★ ${totalStars()}/${PUZZLES.length * 3}`;
  PUZZLES.forEach((p, i) => {
    const b = S.best[p.id], open = unlocked(i);
    const t = el('button', 'tile' + (b ? ' done' : '') + (open ? '' : ' locked'));
    t.type = 'button';
    t.append(el('span', 'tn', String(i + 1).padStart(2, '0')), el('span', 'ts', b ? '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars) : open ? 'NEW' : '🔒'));
    t.setAttribute('aria-label', `${i + 1}번 문제${b ? ` 별 ${b.stars}개` : open ? '' : ' 잠김'}`);
    t.onclick = () => { if (!open) { sound.play('wrong'); toast('앞 문제를 먼저 풀어야 열리쥬'); return; } startStage(i); };
    g.append(t);
  });
  if (S.secret) {
    const t = el('button', 'tile secret' + (S.best[SECRET.id] ? ' done' : '')); t.type = 'button';
    t.append(el('span', 'tn', '??'), el('span', 'ts', S.best[SECRET.id] ? '🗝' : 'SECRET'));
    t.onclick = () => startStage(-1);
    g.append(t);
  }
}

// ---------- 진행 상태 ----------
let run = null;    // { mode:'stage'|'daily', idx, list, i, results:[], sess }
let cur = null;    // 지금 문제
let paused = false;

function gameNow() { return cur ? cur.sess.elapsed() : 0; }
function tickTasks() {
  if (!cur || paused || cur.done || overlayOpen()) return;
  const t = gameNow();
  for (const k of [...cur.tasks]) {
    if (t >= k.at) {
      if (k.every) k.at = t + k.every / 1000; else cur.tasks.delete(k);
      try { k.fn(); } catch (e) { console.error(e); }
      if (!cur || cur.done) return;
    }
  }
  const sub = $('hud-sub');
  if (run.mode === 'daily') sub.textContent = `⏱ ${(run.results.reduce((a, r) => a + r.time, 0) + t).toFixed(1)}s`;
  else sub.textContent = `⏱ ${t.toFixed(0)}s` + (cur.wrong ? `  ·  ✖ ${cur.wrong}` : '');
  if (t - cur.lastAct > 14 && !cur.idleSaid) { cur.idleSaid = true; say(IDLE[(Math.random() * IDLE.length) | 0]); }
}

function startStage(i) {
  run = { mode: 'stage', idx: i, streak: run && run.mode === 'stage' ? run.streak : 0 };
  load(i < 0 ? SECRET : PUZZLES[i], i < 0 ? 'SECRET' : `Q.${String(i + 1).padStart(2, '0')}`);
}
function startDaily() {
  const day = kstDay(), r = mulberry(hash('twist-daily' + day));
  const pool = PUZZLES.filter((p, i) => !p.noDaily && (i < 8 || S.best[p.id]));
  const list = [];
  while (list.length < 5 && pool.length) list.push(pool.splice((r() * pool.length) | 0, 1)[0]);
  run = { mode: 'daily', list, i: 0, results: [], day, streak: 0, sess: kit.start(GAME_ID, { mode: 'daily' }) };
  load(list[0], 'DAILY 1/5');
}

function load(p, label) {
  teardown();
  show('play');
  paused = false;
  const seed = run.mode === 'daily' ? hash(run.day + p.id) : hash(p.id) + (S.best[p.id] ? 7 : 0);
  cur = { p, label, wrong: 0, hint: 0, done: false, tasks: new Set(), offs: [], extras: [], hud: {}, hudDrag: {}, lastAct: 0, idleSaid: false, rand: mulberry(seed), sess: kit.start(GAME_ID, { mode: run.mode, level: run.idx + 1 }) };
  $('hud-stage').textContent = run.mode === 'daily' ? `⚡ ${run.i + 1} / 5` : label === 'SECRET' ? '🗝 SECRET' : `STAGE ${label.slice(2)}`;
  $('qnum').textContent = label;
  updateHud();
  renderQ(p.q);
  area.className = 'area' + (p.areaClass ? ' ' + p.areaClass : '');
  area.innerHTML = '';
  $('keypad').hidden = true;
  $('qcard').style.transform = '';
  resize();
  area.classList.remove('enter'); void area.offsetWidth; area.classList.add('enter');
  const api = makeApi();
  try { p.setup(api); } catch (e) { console.error('퍼즐 준비 실패', p.id, e); }
  say(p.intro || (run.mode === 'daily' ? '빨리빨리 풀쥬! ⚡' : label === 'Q.01' && !S.best[p.id] ? '보이는 건 전부 눌러보고 끌어볼 수 있쥬. 질문 글자까지도!' : ['이번 건 쉽쥬?', '이것도 풀 수 있쥬?', '킹받을 준비 됐쥬?', '후후… 어려울걸쥬'][(cur.rand() * 4) | 0]), 4000);
}

function teardown() {
  if (!cur) return;
  for (const off of cur.offs) { try { off(); } catch {} }
  for (const x of cur.extras) x.remove();
  cur.tasks.clear();
  cur.done = true;
  $('qcard').style.transform = ''; $('qcard').classList.remove('dragging');
  document.body.classList.remove('dark');
  area.innerHTML = '';
  cur = null;
}

function updateHud() {
  $('hud-star-n').textContent = totalStars();
  $('hud-bulb-n').textContent = S.bulbs;
}

// ---------- 질문 글자 ----------
// "지구 옆에 [달:moon]을 놓아줘" → [ ] 안의 글자는 퍼즐이 만질 수 있는 조각이 된다 (겉보기엔 그냥 글자)
function renderQ(text) {
  const q = $('q'); q.innerHTML = '';
  const re = /\[([^\]:]+):([\w-]+)\]/g; let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) q.append(document.createTextNode(text.slice(last, m.index)));
    const s = el('span', 'tok', m[1]); s.dataset.id = m[2]; q.append(s);
    last = re.lastIndex;
  }
  if (last < text.length) q.append(document.createTextNode(text.slice(last)));
}

// ---------- 입력: 탭 / 끌기 / 꾹 누르기 / 문지르기 ----------
// gesture(el, cfg): cfg는 { tap, drag:{mode:'move'|'ghost'|'custom', drop, move, start, bound}, hold:{ms, done, progress, cancel}, rub:{need, done, progress} }
function gesture(node, getCfg) {
  const down = e => {
    if (e.button > 0) return;
    const g = typeof getCfg === 'function' ? getCfg() : getCfg;
    if (!g || !cur || cur.done || paused || overlayOpen()) return;
    e.preventDefault(); e.stopPropagation();
    sound.unlock();
    cur.lastAct = gameNow(); cur.idleSaid = false;
    const sx = e.clientX, sy = e.clientY, t0 = performance.now(), id = e.pointerId;
    let dragging = false, ghost = null, lx = sx, ly = sy, rubbed = 0, holdDone = false, raf = 0;
    const r0 = node.getBoundingClientRect(), ar = area.getBoundingClientRect();
    const offX = sx - (r0.left + r0.width / 2), offY = sy - (r0.top + r0.height / 2);
    const startPct = { x: node._x, y: node._y };
    try { node.setPointerCapture(id); } catch {}
    node.classList.add('pressing');
    if (g.hold) {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / g.hold.ms);
        g.hold.progress?.(k);
        if (k >= 1) { holdDone = true; g.hold.done(); return; }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    const move = ev => {
      if (ev.pointerId !== id || !cur || cur.done) return;
      const x = ev.clientX, y = ev.clientY, dist = Math.hypot(x - sx, y - sy);
      if (g.rub) {
        const r = node.getBoundingClientRect();
        if (x > r.left - 10 && x < r.right + 10 && y > r.top - 10 && y < r.bottom + 10) {
          rubbed += Math.hypot(x - lx, y - ly); g.rub.progress?.(Math.min(1, rubbed / g.rub.need));
          if (rubbed >= g.rub.need) { const f = g.rub.done; g.rub = null; f(); }
        }
      }
      if (g.hold && dist > 14 && !holdDone) { cancelAnimationFrame(raf); g.hold.cancel?.(); g.hold = null; }
      if (g.drag && !dragging && dist > 6) {
        dragging = true; node.classList.add('dragging'); sound.play('pick');
        if (g.drag.mode === 'ghost') {
          ghost = node.cloneNode(true); ghost.classList.add('dragghost'); ghost.classList.remove('pressing');
          ghost.style.cssText = `position:fixed;left:${r0.left}px;top:${r0.top}px;width:${r0.width}px;height:${r0.height}px;margin:0`;
          document.body.append(ghost); node.classList.add('lifted');
        }
        g.drag.start?.();
      }
      if (dragging) {
        if (g.drag.mode === 'move') {
          let px = (x - offX - ar.left) / ar.width * 100, py = (y - offY - ar.top) / ar.height * 100;
          if (g.drag.bound !== false) { px = Math.max(2, Math.min(98, px)); py = Math.max(2, Math.min(98, py)); }
          if (g.drag.lockY) py = startPct.y; if (g.drag.lockX) px = startPct.x;
          place(node, px, py);
        } else if (ghost) { ghost.style.left = (x - offX - r0.width / 2) + 'px'; ghost.style.top = (y - offY - r0.height / 2) + 'px'; }
        g.drag.move?.({ x, y, dx: x - sx, dy: y - sy, node });
      }
      lx = x; ly = y;
    };
    const end = (ev, cancelled) => {
      if (ev.pointerId !== id) return;
      node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', cancel);
      node.classList.remove('pressing', 'dragging', 'lifted');
      cancelAnimationFrame(raf);
      if (g.hold && !holdDone) g.hold.cancel?.();
      if (!cur || cur.done) { ghost?.remove(); return; }
      const x = ev.clientX, y = ev.clientY;
      if (dragging) {
        const ok = !cancelled && g.drag.drop ? g.drag.drop({ x, y, node, ghost }) : (g.drag.mode !== 'ghost');
        sound.play('drop');
        if (g.drag.mode === 'move' && ok === false) { node.classList.add('snap'); place(node, startPct.x, startPct.y); setTimeout(() => node.classList.remove('snap'), 260); }
        if (ghost) {
          if (ok === true) ghost.remove();
          else { ghost.classList.add('snap'); ghost.style.left = r0.left + 'px'; ghost.style.top = r0.top + 'px'; setTimeout(() => ghost.remove(), 260); }
        }
      } else if (!cancelled && !holdDone && g.tap && performance.now() - t0 < 900) g.tap({ x, y, node });
    };
    const up = ev => end(ev, false), cancel = ev => end(ev, true);
    node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', cancel);
  };
  node.addEventListener('pointerdown', down);
  return () => node.removeEventListener('pointerdown', down);
}
function place(node, x, y) { node._x = x; node._y = y; node.style.left = x + '%'; node.style.top = y + '%'; }

// 빈 곳을 눌러도 반응은 보이게 (벌점 없음)
area.addEventListener('pointerdown', e => { if (e.target === area && cur && !cur.done) { ripple(e.clientX, e.clientY); sound.play('click'); cur.lastAct = gameNow(); } });
// 질문 글자 중 일반 글자를 눌렀을 때도 살짝 반응
$('q').addEventListener('pointerdown', e => { if (e.target === $('q') && cur && !cur.done) ripple(e.clientX, e.clientY); });

// ---------- 퍼즐에게 주는 도구 ----------
function makeApi() {
  const c = cur;
  const live = () => cur === c && !c.done;
  const off = f => { c.offs.push(f); return f; };
  const api = {
    area, rand: c.rand, mode: run.mode,
    hud: { bulb: $('hud-bulb'), star: $('hud-star'), snd: $('hud-snd'), stage: $('hud-stage'), pause: $('pause-btn'), card: $('qcard') },
    stars: totalStars,
    sound,
    // 물건 놓기: { e:이모지 | text | html, x, y(%), s(크기, 화면 짧은 변의 %), cls, z, rot, id }
    add(o) {
      const n = el('div', 'obj' + (o.cls ? ' ' + o.cls : ''));
      if (o.e) n.append(emojiImg(o.e)); else if (o.html) n.innerHTML = o.html; else if (o.text != null) { n.textContent = o.text; n.classList.add('txt'); }
      if (o.id) n.dataset.id = o.id;
      if (o.e) n.dataset.e = o.e;
      n.style.setProperty('--s', o.s ?? 12);
      if (o.z != null) n.style.zIndex = o.z;
      if (o.rot) n.style.setProperty('--rot', o.rot + 'deg');
      if (o.h) n.style.height = o.h + '%';
      place(n, o.x ?? 50, o.y ?? 50);
      (o.parent || area).append(n);
      return n;
    },
    emoji(n, e) { const img = n.querySelector('img.emo'); if (img) img.replaceWith(emojiImg(e)); else n.prepend(emojiImg(e)); },
    tok: id => $('q').querySelector(`.tok[data-id="${id}"]`),
    setQ: text => renderQ(text),
    place, pos: n => ({ x: n._x, y: n._y }),
    tap(n, fn) { return off(gesture(n, () => ({ tap: fn }))); },
    drag(n, opt) { return off(gesture(n, () => ({ drag: opt, tap: opt.tap }))); },
    gesture(n, cfg) { return off(gesture(n, cfg)); },
    hold(n, ms, done, extra = {}) { return off(gesture(n, () => ({ hold: { ms, done, ...extra }, tap: extra.tap }))); },
    rub(n, need, done, extra = {}) { return off(gesture(n, () => ({ rub: { need, done, progress: extra.progress }, tap: extra.tap }))); },
    on(target, ev, fn, opt) { target.addEventListener(ev, fn, opt); off(() => target.removeEventListener(ev, fn, opt)); },
    after(ms, fn) { const k = { at: gameNow() + ms / 1000, fn }; c.tasks.add(k); return () => c.tasks.delete(k); },
    every(ms, fn) { const k = { at: gameNow() + ms / 1000, every: ms, fn }; c.tasks.add(k); return () => c.tasks.delete(k); },
    extra(n) { c.extras.push(n); $('play').append(n); return n; },
    sfx: name => sound.play(name),
    say,
    burst: (x, y, n) => burst(x, y, n),
    center(n) { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
    hit(n, x, y, pad = 0) { const r = n.getBoundingClientRect(); return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; },
    overlap(a, b) {
      const r = a.getBoundingClientRect(), s = b.getBoundingClientRect();
      const w = Math.max(0, Math.min(r.right, s.right) - Math.max(r.left, s.left)), h = Math.max(0, Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top));
      return (w * h) / Math.max(1, Math.min(r.width * r.height, s.width * s.height));
    },
    dist(a, b) { const p = api.center(a), q = api.center(b); return Math.hypot(p.x - q.x, p.y - q.y); },
    unit: () => parseFloat(getComputedStyle(area).getPropertyValue('--u')) || 3,
    // 질문 카드도 끌 수 있게
    dragCard(opt = {}) {
      const card = $('qcard'); let bx = 0, by = 0;
      return off(gesture(card, () => ({ drag: { mode: 'custom', start: () => { card.classList.add('dragging'); const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(card.style.transform); bx = m ? +m[1] : 0; by = m ? +m[2] : 0; },
        move: ({ dx, dy }) => { card.style.transform = `translate(${bx + dx}px, ${by + dy}px)`; opt.move?.(); },
        drop: () => { card.classList.remove('dragging'); opt.drop?.(); return true; } } })));
    },
    // 상단 HUD의 버튼(별, 전구, ← 등)을 이 문제에서만 끌 수 있게
    dragHud(name, drop) { c.hudDrag[name] = drop; },
    // HUD 버튼 탭을 가로채기 (true를 돌려주면 원래 동작 안 함)
    interceptHud(name, fn) { c.hud[name] = fn; },
    keypad(answer, opt = {}) { openKeypad(String(answer), opt); },
    win(why) { if (live()) solve(why); },
    wrong(msg) { if (live()) miss(msg); },
    alive: live,
    now: gameNow,
    toPct(x, y) { const r = area.getBoundingClientRect(); return { x: (x - r.left) / r.width * 100, y: (y - r.top) / r.height * 100 }; },
    cleanup(fn) { off(fn); },
    achieve,
  };
  return api;
}

// ---------- 숫자 입력 ----------
function openKeypad(answer, opt) {
  const kp = $('keypad'); kp.hidden = false; kp.innerHTML = '';
  const disp = el('div', 'kp-disp', ''); const max = opt.max || Math.max(2, answer.length + 1);
  let v = '';
  const upd = () => { disp.textContent = v || (opt.placeholder || '?'); disp.classList.toggle('empty', !v); };
  const press = k => {
    if (!cur || cur.done || paused || overlayOpen()) return;
    sound.play('tap'); cur.lastAct = gameNow();
    if (k === '⌫') v = v.slice(0, -1);
    else if (k === 'OK') {
      if (!v) return;
      if (v === answer) { solve(); return; }
      miss(opt.wrong ? opt.wrong(v) : null); v = '';
    } else if (v.length < max) v += k;
    upd();
  };
  const keys = el('div', 'kp-keys');
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK']) {
    const b = el('button', 'kp' + (k === 'OK' ? ' ok' : ''), k); b.type = 'button'; b.onclick = () => press(k); keys.append(b);
  }
  kp.append(disp, keys); upd();
  const onKey = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); else if (e.key === 'Enter') { e.preventDefault(); press('OK'); } };
  window.addEventListener('keydown', onKey);
  cur.offs.push(() => { window.removeEventListener('keydown', onKey); kp.hidden = true; kp.innerHTML = ''; });
  resize();
}

// ---------- HUD 버튼 ----------
function hudTap(name) {
  if (!cur || cur.done) return;
  if (cur.hud[name] && cur.hud[name]() === true) return;
  if (name === 'bulb') openHint();
  else if (name === 'star') { sound.play('star'); toast(`지금까지 모은 별 ${totalStars()}개`); }
  else if (name === 'snd') { sound.unlock(); sound.toggleMute(); }
  else if (name === 'pause') pause(true);
  else if (name === 'stage') { sound.play('click'); }
}
for (const [name, id] of [['bulb', 'hud-bulb'], ['star', 'hud-star'], ['snd', 'hud-snd'], ['pause', 'pause-btn'], ['stage', 'hud-stage']]) {
  const n = $(id);
  gesture(n, () => {
    if (!cur) return null;
    const drop = cur.hudDrag[name];
    return { tap: () => hudTap(name), drag: drop ? { mode: 'ghost', drop } : null };
  });
  n.addEventListener('click', e => { if (e.detail === 0) hudTap(name); });   // 키보드로 누른 경우
}
// 시작 화면의 소리 버튼
for (const b of document.querySelectorAll('#title [data-snd]')) b.onclick = () => { sound.unlock(); sound.toggleMute(); };

// ---------- 정답 / 오답 ----------
function miss(msg) {
  cur.wrong++; S.wrongTotal++; save();
  if (run) run.streak = 0;
  sound.play('wrong');
  area.classList.remove('shake'); void area.offsetWidth; area.classList.add('shake');
  document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash');
  if (navigator.vibrate) try { navigator.vibrate(60); } catch {}
  say(msg || TAUNTS[(Math.random() * TAUNTS.length) | 0]);
  if (S.wrongTotal >= 50) achieve('troll');
}

function solve(why) {
  const c = cur; c.done = true;
  const p = c.p, time = Math.round(c.sess.elapsed() * 10) / 10;
  for (const o of ['pause', 'hint']) $(o).hidden = true;
  paused = false;
  const clean = c.wrong === 0 && c.hint === 0;
  run.streak = clean ? (run.streak || 0) + 1 : 0;
  const stars = c.hint >= 1 ? 1 : c.wrong <= 1 ? 3 : 2;
  const par = p.par || 20;
  let score = 1000 + Math.max(0, 1 - time / par) * 800 - c.wrong * 120;
  if (c.hint >= 1) score *= 0.6;
  if (c.hint >= 2) score *= 0.5;
  score = Math.max(100, Math.round(score * (1 + 0.1 * Math.min(5, Math.max(0, run.streak - 1)))));
  const r = area.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, 28);
  sound.play('win');
  say(p.taunt || ['헉… 풀었쥬?!', '킹받쥬… 내가', '운이 좋았쥬', '이걸 푸네쥬?'][(Math.random() * 4) | 0]);
  area.classList.add('solved');
  if (time <= 3) achieve('flash');
  if (run.streak >= 5) achieve('streak5');
  if (c.hint === 0) { S.noHint++; if (S.noHint >= 10) achieve('nohint10'); }

  if (run.mode === 'daily') {
    run.results.push({ id: p.id, time, score, wrong: c.wrong, hint: c.hint });
    floatText(r.left + r.width / 2, r.top + r.height / 2, `+${score.toLocaleString()}`);
    const r0 = run;
    setTimeout(() => {
      if (run !== r0) return;          // 그사이 다른 판을 시작했으면 무시
      run.i++;
      if (run.i < run.list.length) load(run.list[run.i], `DAILY ${run.i + 1}/5`);
      else finishDaily();
    }, 900);
    return;
  }

  // 스테이지 모드: 최고 기록 저장
  const prev = S.best[p.id], first = !prev;
  const best = { score: Math.max(score, prev ? prev.score : 0), stars: Math.max(stars, prev ? prev.stars : 0), time: Math.min(time, prev ? prev.time : Infinity) };
  if (stars === 3 && (!prev || prev.stars < 3)) { S.bulbs++; setTimeout(() => toast('⭐⭐⭐ 첫 별 셋! 전구 +1 💡'), 1200); }
  S.best[p.id] = best; save();
  if (p === SECRET) achieve('secret');
  const n = cleared();
  if (n >= 1) achieve('first');
  if (n >= 15) achieve('half');
  if (n >= PUZZLES.length) achieve('all');
  if (totalStars() >= PUZZLES.length * 3) achieve('perfect');
  updateHud();

  // 플랫폼 기록: 처음 풀 때만 코인, 랭킹은 총점이 올랐을 때만 저장
  const total = totalScore(), improved = total > (S.submitted || 0);
  const rec = $('sv-rec'); rec.className = 'rec'; rec.textContent = '';
  c.sess.end({ score, cleared: true, level: (run.idx < 0 ? 31 : run.idx + 1), par, acc: 1 / (1 + c.wrong), coins: first ? undefined : false, submit: improved && p !== SECRET, submitScore: total, extra: { id: p.id, stars, hint: c.hint } })
    .then(res => {
      if (res.coins) rec.textContent = `🪙 코인 +${res.coins}`;
      if (res.saved) { S.submitted = total; save(); rec.className = 'rec ok'; rec.textContent += `${res.coins ? '  ·  ' : ''}🏆 랭킹 총점 ${total.toLocaleString()}`; }
      else if (improved && !backend.user() && backend.configured) rec.innerHTML += `${res.coins ? '<br>' : ''}<a href="../../index.html">로그인</a>하면 총점이 랭킹에 올라가요`;
    }).catch(() => {});

  setTimeout(() => { if (cur === c) showSolved(p, { time, score, stars, prevBest: prev, first, wrong: c.wrong, hint: c.hint }); }, 650);
}

function showSolved(p, r) {
  if ($('play').hidden) return;
  $('sv-icon').textContent = ''; $('sv-icon').append(emojiImg(p.icon || '🎉'));
  $('sv-title').textContent = r.stars === 3 ? ['정답!', '삐딱 성공!', '그걸 푸네!', '천재쥬?'][(Math.random() * 4) | 0] : '정답!';
  $('sv-why').textContent = p.why || '';
  const st = $('sv-stars'); st.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const s = el('span', 'sv-star' + (i < r.stars ? ' on' : ''), i < r.stars ? '★' : '☆'); st.append(s);
    if (i < r.stars) setTimeout(() => { s.classList.add('pop'); sound.play('star'); }, 250 + i * 220);
  }
  const pb = r.prevBest;
  const statsBits = [pb ? (r.time < pb.time ? `⏱ ${r.time}초 <em>최고 기록! (전 ${pb.time}초)</em>` : `⏱ ${r.time}초 <small>(최고 ${pb.time}초)</small>`) : `⏱ ${r.time}초`];
  if (r.wrong) statsBits.push(`✖ 실수 ${r.wrong}번` + (r.stars < 3 && !r.hint ? ' <small>(실수 1번까지 별 3개)</small>' : ''));
  if (r.hint) statsBits.push('💡 힌트 사용');
  if (run.streak >= 2) statsBits.push(`🔥 ${run.streak}연속 한방! 점수 x${(1 + 0.1 * Math.min(5, run.streak - 1)).toFixed(1)}`);
  $('sv-stats').innerHTML = statsBits.join('<br>');
  const newBest = !pb || r.score > pb.score;
  $('sv-score').innerHTML = `<b>+${r.score.toLocaleString()}</b>` + (newBest && pb ? ' <span class="nb">NEW BEST</span>' : '') + `<small>총점 ${totalScore().toLocaleString()}</small>`;
  const isLast = run.idx === PUZZLES.length - 1 || run.idx < 0;
  $('sv-next').textContent = isLast ? (run.idx < 0 ? '스테이지 목록' : '🎉 엔딩 보기') : '다음 문제 ▶';
  $('solved').hidden = false;
  $('sv-next').focus({ preventScroll: true });
}

function nextStage() {
  if (run.idx < 0) { show('map'); return; }
  if (run.idx >= PUZZLES.length - 1) { showEnding(); return; }
  startStage(run.idx + 1);
}
function showEnding() {
  show('map');
  toast(`🎉 30문제 완주! 총점 ${totalScore().toLocaleString()} · 별 ${totalStars()}/90. 별 3개가 아닌 문제에 다시 도전해보쥬`, 4500);
}

// ---------- 스피드런 끝 ----------
async function finishDaily() {
  const total = run.results.reduce((a, r) => a + r.score, 0), time = run.results.reduce((a, r) => a + r.time, 0);
  const prevDay = S.daily[run.day] || 0, prevEver = S.dailyEver || 0, firstToday = !prevDay;
  S.daily[run.day] = Math.max(prevDay, total); S.dailyEver = Math.max(prevEver, total); S.dailyRuns++;
  const keep = Object.keys(S.daily).sort().slice(-14); S.daily = Object.fromEntries(keep.map(k => [k, S.daily[k]]));
  save(); achieve('daily');
  show('play'); teardown();
  $('dr-score').innerHTML = `<b>${total.toLocaleString()}</b><small>총 ${time.toFixed(1)}초</small>`;
  const list = $('dr-list'); list.innerHTML = '';
  run.results.forEach((r, i) => {
    const row = el('div', 'dr-row');
    row.append(el('span', '', `${i + 1}`), el('span', 'dr-t', `${r.time.toFixed(1)}s`), el('span', 'dr-m', r.hint ? '💡' : r.wrong ? `✖${r.wrong}` : '✔'), el('b', '', r.score.toLocaleString()));
    list.append(row);
  });
  const cmp = [];
  if (total > prevDay && prevDay) cmp.push(`<em>오늘 기록 갱신! (+${(total - prevDay).toLocaleString()})</em>`);
  else if (prevDay) cmp.push(`오늘 최고 ${prevDay.toLocaleString()}`);
  if (total > prevEver && prevEver) cmp.push(`<em>역대 최고 기록!</em>`); else if (prevEver) cmp.push(`역대 최고 ${prevEver.toLocaleString()}`);
  $('dr-cmp').innerHTML = cmp.join('<br>');
  $('dres').hidden = false;
  const u = backend.user();
  challenge.resultBox($('dr-vs'), GAME_ID, `${TITLE} 스피드런`, VS, total, 5, u ? u.nickname : '');
  const res = await run.sess.end({ score: total, gain: Math.round(total / 2), cleared: true, level: 5, par: 60, coins: firstToday ? undefined : false, submit: false, extra: { daily: run.day } });
  $('dr-rec').textContent = res.coins ? `🪙 오늘 첫 완주 코인 +${res.coins}` : '';
}

// ---------- 일시 정지 ----------
function pause(on) {
  if (on && (!cur || cur.done || overlayOpen())) return;
  paused = on;
  if (cur) on ? cur.sess.pause() : cur.sess.resume();
  $('pause').hidden = !on;
  if (on) { $('pause-info').textContent = cur ? `${cur.label} · ${cur.sess.elapsed().toFixed(0)}초째 고민 중` : ''; sound.play('click'); $('resume').focus({ preventScroll: true }); }
}
$('resume').onclick = () => pause(false);
$('restart').onclick = () => { const c = cur; if (!c) return; pause(false); load(c.p, c.label); };
$('to-map').onclick = () => { paused = false; show('map'); };
document.addEventListener('visibilitychange', () => { if (document.hidden && cur && !cur.done && !overlayOpen()) pause(true); });
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('pause').hidden) pause(false);
    else if (!$('hint').hidden) closeHint();
    else if (!$('play').hidden && cur && !cur.done) pause(true);
  } else if (e.key === 'Enter' && !$('solved').hidden && document.activeElement?.tagName !== 'BUTTON') nextStage();
});

// ---------- 힌트 ----------
function openHint() {
  if (!cur || cur.done) return;
  cur.sess.pause(); paused = true;
  renderHint();
  $('hint').hidden = false; sound.play('hint');
}
function closeHint() { $('hint').hidden = true; if (cur) { cur.sess.resume(); paused = false; } }
function renderHint() {
  const p = cur.p, owned = S.hints[p.id] || 0, lv = Math.max(owned, cur.hint);
  const body = $('hint-body'); body.innerHTML = '';
  if (lv >= 1) { cur.hint = Math.max(cur.hint, 1); body.append(el('p', 'h1', '💭 ' + p.hint)); }
  if (lv >= 2) { cur.hint = 2; body.append(el('p', 'h2', '🔑 ' + p.answer)); }
  if (!lv) body.append(el('p', 'h0', '힌트를 보면 이 문제는 별이 1개만 나와요. 그래도 볼래요?'));
  const buy = $('hint-buy'), beg = $('hint-beg');
  if (lv >= 2) { buy.hidden = true; beg.hidden = true; return; }
  buy.hidden = false;
  buy.textContent = lv === 0 ? `💡 1개로 힌트 보기 (남은 전구 ${S.bulbs})` : `💡 1개로 정답 보기 (남은 전구 ${S.bulbs})`;
  buy.disabled = S.bulbs <= 0;
  beg.hidden = S.bulbs > 0;
}
$('hint-buy').onclick = () => {
  if (!cur || S.bulbs <= 0) return;
  S.bulbs--; S.hints[cur.p.id] = Math.max(S.hints[cur.p.id] || 0, cur.hint) + 1; cur.hint = S.hints[cur.p.id]; save();
  sound.play('hint'); updateHud(); renderHint();
};
// 전구가 없으면 킹받쥬에게 빌기: 6초 동안 꾹 누르고 있어야 한다 (그동안 킹받쥬가 놀림)
(() => {
  const b = $('hint-beg'), fill = b.querySelector('.beg-fill'), txt = b.querySelector('.beg-txt');
  const lines = ['더 간절하게쥬~', '좀 더 숙여보쥬', '진심이쥬?', '조금만 더쥬…', '거의 다 왔쥬'];
  let t0 = 0, raf = 0, li = -1;
  const reset = () => { cancelAnimationFrame(raf); fill.style.width = '0'; txt.textContent = '😈 킹받쥬에게 빌기 (꾹 누르기)'; li = -1; };
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / 6000); fill.style.width = (k * 100) + '%';
    const i = Math.floor(k * lines.length); if (i !== li && i < lines.length) { li = i; txt.textContent = '🙇 ' + lines[i]; sound.play('taunt'); }
    if (k >= 1) { S.bulbs++; save(); updateHud(); achieve('beg'); toast('…알겠쥬. 전구 1개 줬쥬 💡'); reset(); renderHint(); return; }
    raf = requestAnimationFrame(step);
  };
  b.addEventListener('pointerdown', e => { e.preventDefault(); t0 = performance.now(); try { b.setPointerCapture(e.pointerId); } catch {} raf = requestAnimationFrame(step); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, reset);
})();

// ---------- 버튼 연결 ----------
$('go').onclick = () => {
  sound.unlock();
  const next = PUZZLES.findIndex((p, i) => unlocked(i) && !S.best[p.id]);
  if (next >= 0) startStage(next); else show('map');
};
$('open-map').onclick = () => show('map');
$('open-daily').onclick = () => { sound.unlock(); startDaily(); };
$('open-ach').onclick = () => { renderAch(); $('ach').hidden = false; };
$('open-set').onclick = () => { $('setsheet').hidden = false; };
$('sv-next').onclick = () => nextStage();
$('sv-retry').onclick = () => { if (run.idx < 0) startStage(-1); else startStage(run.idx); };
$('sv-map').onclick = () => show('map');
$('dr-again').onclick = () => startDaily();
for (const b of document.querySelectorAll('[data-home]')) b.onclick = () => show('title');
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { const o = b.closest('.overlay'); if (o.id === 'hint') closeHint(); else o.hidden = true; };
document.addEventListener('pointerdown', () => sound.unlock(), { once: true });

// ---------- 시작 ----------
if (S.bonusDay !== kstDay()) {
  const firstEver = !S.bonusDay; S.bonusDay = kstDay();
  if (!firstEver) { S.bulbs++; setTimeout(() => toast('☀️ 오늘의 출석 전구 +1 💡'), 600); }
  save();
}
if (VS) challenge.showBanner($('vs-slot'), VS);
buildSoundBoxes();
show('title');
resize();
requestAnimationFrame(frame);

// 테스트용 (자동 QA에서 사용)
window.__twist = { get cur() { return cur; }, get run() { return run; }, get S() { return S; }, PUZZLES, SECRET, startStage, startDaily, sound };
