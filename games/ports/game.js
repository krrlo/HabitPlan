// 포트 외우쥬: 알려진 포트를 꿀팁 카드 + 간격 반복 복습 + 60초 타임어택으로 외우는 게임
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, drawSpace, drawTopHUD, pixelizeBigs, setPixelEmoji } from '../../js/space.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';
import { PORTS, CONFUSE, byPort } from './ports.js';

const GAME_ID = 'ports', TA_TIME = 60, REVIEW_N = 12, LEARN_N = 4;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pick = a => a[(Math.random() * a.length) | 0];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- 기억 상자 (간격 반복) ----------
// box 0 = 처음, 1 = 보는 중, 2 = 익숙, 3~4 = 외움, 5 = 완벽. 맞히면 다음 상자로 가고 다음 복습이 늦어진다.
const LS = 'ports-v1';
const MIN = 60e3, DAY = 864e5;
const GAP = [0, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 16 * DAY];
let mem = load();
function load() { try { return { box: {}, due: {}, seen: {}, days: [], ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch { return { box: {}, due: {}, seen: {}, days: [] }; } }
function save() { try { localStorage.setItem(LS, JSON.stringify(mem)); } catch {} }
const boxOf = p => mem.box[p] || 0;
function grade(p, ok) {
  const b = boxOf(p);
  mem.box[p] = ok ? Math.min(5, b + 1) : Math.min(b, 1);
  mem.due[p] = Date.now() + GAP[ok ? mem.box[p] : 0];
  mem.seen[p] = true;
  const today = new Date().toISOString().slice(0, 10);
  if (!mem.days.includes(today)) { mem.days.push(today); mem.days = mem.days.slice(-60); }
  save();
}
const mastered = () => PORTS.filter(p => boxOf(p.port) >= 3).length;
function streak() {
  let n = 0; const d = new Date();
  for (;;) { const k = d.toISOString().slice(0, 10); if (!mem.days.includes(k)) break; n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------- 문제 만들기 ----------
// 종류: p2n 포트→이름, n2p 이름→포트, type 번호 직접 입력, proto TCP/UDP, what 하는 일 보고 포트
function confusers(port, n) {
  const pool = new Set();
  for (const g of shuffle(CONFUSE)) if (g.includes(port)) g.forEach(x => x !== port && pool.add(x));
  const list = shuffle([...pool]);
  const rest = shuffle(PORTS.map(p => p.port).filter(x => x !== port && !pool.has(x)));
  return [...list, ...rest].slice(0, n);
}
function makeQ(p, type) {
  const q = { p, type, port: p.port };
  if (type === 'p2n') {
    const opts = shuffle([p.port, ...confusers(p.port, 12).filter(x => byPort[x]).slice(0, 3)]);
    q.html = `포트 <em>${p.port}</em>번은?`; q.kicker = '포트 → 이름';
    q.opts = opts.map(x => ({ label: byPort[x].name, sub: '', ok: x === p.port }));
  } else if (type === 'n2p' || type === 'what') {
    const opts = shuffle([p.port, ...confusers(p.port, 3)]);
    if (type === 'n2p') { q.html = `<em>${p.name}</em> 포트는?`; q.kicker = '이름 → 포트 번호'; }
    else { q.html = `"${p.what}"<br>하는 포트는?`; q.kicker = '하는 일 보고 맞히기'; }
    q.opts = opts.map(x => ({ label: String(x), sub: type === 'what' && byPort[x] ? '' : '', ok: x === p.port, num: true }));
  } else if (type === 'proto') {
    q.html = `<em>${p.name}</em> (${p.port})은<br>주로 무엇을 쓸까요?`; q.kicker = 'TCP? UDP?';
    q.opts = ['TCP', 'UDP', 'TCP/UDP'].map(x => ({ label: x === 'TCP/UDP' ? '둘 다' : x, ok: x === p.proto }));
    q.three = true;
  } else {
    q.html = `<em>${p.name}</em> 포트 번호를<br>직접 입력하세요`; q.kicker = '번호 입력';
  }
  return q;
}
function typeFor(p, mode) {
  const b = boxOf(p.port);
  if (mode === 'learn') return pick(['p2n', 'n2p']);
  const types = b <= 1 ? ['p2n', 'n2p', 'n2p', 'what'] : b <= 3 ? ['p2n', 'n2p', 'type', 'what', 'proto'] : ['type', 'type', 'n2p', 'what', 'proto'];
  if (mode === 'ta') return pick(['p2n', 'n2p', 'n2p', 'what', 'proto', 'type']);
  return pick(types);
}

// ---------- 상태 ----------
let W = 0, H = 0, DPR = 1, t = 0;
let mode = 'home', state = 'idle';        // mode: home | learn | review | ta | map,  state: idle | card | q | fb | done
let queue = [], qi = 0, cur = null, typed = '', fbT = 0, qStart = 0;
let learnSet = [], li = 0;
let score = 0, combo = 0, bestCombo = 0, okN = 0, badN = 0, taLeft = TA_TIME, wrongs = [], gained = 0;

function show(view) {
  $('app').hidden = view === null;
  for (const v of ['v-learn', 'v-quiz', 'v-map']) $(v).hidden = v !== view;
  $('intro').hidden = view !== null; $('clear').hidden = true;
}
function home() {
  mode = 'home'; state = 'idle'; show(null); renderIntro(); sound.music(false);
}
function renderIntro() {
  const m = mastered(), seen = PORTS.filter(p => mem.seen[p.port]).length, due = PORTS.filter(p => mem.seen[p.port] && (mem.due[p.port] || 0) <= Date.now()).length, s = streak();
  $('mastery').innerHTML = `외운 포트 <b>${m}</b> / ${PORTS.length} · 본 포트 ${seen}개${s ? ` · 🔥 ${s}일 연속` : ''}<div class="bar"><i style="width:${(m / PORTS.length) * 100}%"></i></div>${seen ? (due ? `🧠 지금 복습할 포트 <b>${due}</b>개` : '✨ 지금은 복습할 포트가 없어요') : '📖 외우기부터 시작해 보세요!'}`;
  const tb = shell.bestOf(GAME_ID);
  $('go-ta').querySelector('small').textContent = tb ? `랭킹 도전! · 내 최고 ${tb.toLocaleString()}점` : '랭킹 도전!';
}

// ---------- 카드 ----------
function card(p, { box = true } = {}) {
  const c = el('div', 'pt-card');
  c.append(el('div', 'num', String(p.port)), el('div', 'nm', p.name), el('div', 'full', p.full));
  const pr = el('span', 'proto' + (p.proto === 'UDP' ? ' udp' : ''), p.proto); c.append(pr);
  c.append(el('p', 'what', p.what), el('div', 'tip', p.tip));
  if (box) c.append(el('div', 'box', ['처음 보는 포트', '보는 중', '익숙해요', '외웠어요 ✔', '외웠어요 ✔✔', '완벽해요 🏅'][boxOf(p.port)]));
  return c;
}

// ---------- 외우기 ----------
function startLearn() {
  mode = 'learn'; show('v-learn');
  const fresh = PORTS.filter(p => !mem.seen[p.port]);
  learnSet = fresh.length ? fresh.slice(0, LEARN_N) : shuffle(PORTS).sort((a, b) => boxOf(a.port) - boxOf(b.port)).slice(0, LEARN_N);
  li = 0; state = 'card';
  if (!fresh.length) say(null, '새 포트를 다 봤어요! 약한 포트 4개를 다시 볼게요.');
  showLearnCard();
}
function showLearnCard() {
  const p = learnSet[li];
  $('learn-step').textContent = `카드 ${li + 1}/${learnSet.length} · 다 보면 바로 퀴즈!`;
  const w = $('learn-card'); w.textContent = ''; w.append(card(p));
  $('learn-next').textContent = li < learnSet.length - 1 ? '외웠어요 ▶' : '퀴즈로 확인하기 ▶';
  sound.play('pick');
}
$('learn-next').onclick = () => {
  if (li < learnSet.length - 1) { li++; showLearnCard(); return; }
  // 방금 본 4개를 두 번씩 (종류를 바꿔서) 물어본다
  const qs = [];
  for (const p of shuffle(learnSet)) qs.push(makeQ(p, 'n2p'));
  for (const p of shuffle(learnSet)) qs.push(makeQ(p, 'p2n'));
  startQuiz('learn', qs);
};

// ---------- 퀴즈 공통 ----------
function startReview() {
  const seen = PORTS.filter(p => mem.seen[p.port]);
  let pool = seen.slice().sort((a, b) => (mem.due[a.port] || 0) - (mem.due[b.port] || 0) || boxOf(a.port) - boxOf(b.port));
  if (pool.length < REVIEW_N) pool = pool.concat(PORTS.filter(p => !mem.seen[p.port]).slice(0, REVIEW_N - pool.length));
  const pick12 = shuffle(pool.slice(0, REVIEW_N));
  startQuiz('review', pick12.map(p => makeQ(p, typeFor(p, 'review'))));
}
function startTA() {
  taLeft = TA_TIME;
  startQuiz('ta', []);
  shell.banner('60초 타임어택', '틀리면 −3초 · 연속으로 맞히면 콤보!', { kicker: '포트 외우쥬', ms: 1600 });
  sound.music(true, 'drive');
}
function nextTA() {
  // 약한 포트가 더 자주 나오게 가중치
  const w = PORTS.map(p => 6 - boxOf(p.port) + (cur && cur.port === p.port ? -99 : 0));
  let r = Math.random() * w.reduce((s, x) => s + Math.max(0, x), 0), p = PORTS[0];
  for (let i = 0; i < PORTS.length; i++) { r -= Math.max(0, w[i]); if (r <= 0) { p = PORTS[i]; break; } }
  return makeQ(p, typeFor(p, 'ta'));
}
function startQuiz(m, qs) {
  mode = m; queue = qs; qi = 0; score = 0; combo = 0; bestCombo = 0; okN = 0; badN = 0; wrongs = []; gained = 0;
  show('v-quiz');
  if (m === 'ta') queue.push(nextTA());
  ask();
}
function ask() {
  cur = queue[qi]; state = 'q'; typed = ''; qStart = t;
  $('quiz-step').textContent = mode === 'ta' ? `${okN}개 맞힘 · 콤보 ${combo}` : `${qi + 1} / ${queue.length}`;
  $('q-kicker').textContent = cur.kicker;
  $('q-text').innerHTML = cur.html;
  $('q-fb').hidden = true;
  const box = $('q-choices');
  box.textContent = ''; box.className = 'pt-choices' + (cur.three ? ' three' : '');
  if (cur.type === 'type') {
    box.hidden = true; $('q-type').hidden = false; drawInput();
  } else {
    box.hidden = false; $('q-type').hidden = true;
    cur.opts.forEach((o, i) => {
      const b = el('button', o.num ? 'num' : '', o.label); b.type = 'button';
      if (o.sub) b.append(el('small', '', o.sub));
      b.onclick = () => answer(i);
      box.append(b);
    });
  }
}
function drawInput() { $('q-input').textContent = typed; }
const PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '확인'];
for (const k of PAD) {
  const b = el('button', k === '확인' ? 'go' : '', k); b.type = 'button';
  b.onclick = () => key(k);
  $('q-pad').append(b);
}
function key(k) {
  if (state !== 'q' || cur.type !== 'type') return;
  if (k === '⌫') typed = typed.slice(0, -1);
  else if (k === '확인') { if (typed) answer(+typed); return; }
  else if (typed.length < 5) typed += k;
  sound.play('click'); drawInput();
  // 정답 자릿수를 다 쳤고 맞으면 바로 채점 (확인 안 눌러도)
  if (typed === String(cur.port)) answer(+typed);
}
window.addEventListener('keydown', e => {
  if (e.repeat || mode === 'home' || mode === 'map' || shell.paused()) return;
  if (state === 'q') {
    if (cur.type === 'type') {
      if (/^\d$/.test(e.key)) { e.preventDefault(); key(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); key('⌫'); }
      else if (e.key === 'Enter') { e.preventDefault(); key('확인'); }
    } else { const n = +e.key; if (n >= 1 && n <= cur.opts.length) { e.preventDefault(); answer(n - 1); } }
  } else if (state === 'fb' && (e.key === 'Enter' || e.code === 'Space')) { e.preventDefault(); $('q-fb').querySelector('button')?.click(); }
  else if (state === 'card' && (e.key === 'Enter' || e.code === 'Space')) { e.preventDefault(); $('learn-next').click(); }
});

const OK_MSG = ['정답! 👏', '딩동댕!', '외웠쥬? 👍', '완벽하쥬!'];
const BAD_MSG = ['킹받쥬? 다시 외워 봐요', '앗, 아깝쥬~', '틀렸쥬? 꿀팁을 보세요!'];
function answer(v) {
  if (state !== 'q' || shell.paused()) return;
  const isType = cur.type === 'type';
  const ok = isType ? v === cur.port : cur.opts[v].ok;
  const used = t - qStart;
  state = 'fb';
  if (!isType) [...$('q-choices').children].forEach((b, i) => { b.disabled = true; if (cur.opts[i].ok) b.classList.add('right'); else if (i === v) b.classList.add('wrong'); });
  else $('q-input').style.boxShadow = `0 0 0 3px ${ok ? C.lime : C.red}`;
  const before = boxOf(cur.port);
  // 타임어택은 기억 상자를 맞을 때 조금만 올린다 (찍기로 상자가 쭉 올라가지 않게): 틀린 것만 반영
  if (mode !== 'ta' || !ok) grade(cur.port, ok);
  if (mode !== 'ta' && ok && boxOf(cur.port) >= 3 && before < 3) gained++;
  if (ok) {
    okN++; combo++; bestCombo = Math.max(bestCombo, combo);
    if (mode === 'ta') {
      const speed = Math.max(0, Math.min(1, (6 - used) / 4.5));
      const pts = Math.round((100 + 100 * speed) * (1 + Math.min(combo - 1, 20) * 0.1) * (isType ? 1.5 : 1));
      score += pts;
    }
    sound.play(combo > 0 && combo % 10 === 0 ? 'star' : 'pop');
  } else {
    badN++; combo = 0; if (!wrongs.includes(cur.port)) wrongs.push(cur.port);
    if (mode === 'ta') taLeft = Math.max(0, taLeft - 3);
    sound.play('wrong');
    // 복습·외우기에서 틀린 문제는 뒤에 한 번 더 (다른 종류로)
    if (mode !== 'ta' && queue.filter(q => q.port === cur.port).length < 3) queue.push(makeQ(cur.p, cur.type === 'p2n' ? 'n2p' : 'p2n'));
  }
  const fb = $('q-fb'); fb.hidden = false; fb.textContent = '';
  const p = cur.p;
  fb.append(el('div', 'msg ' + (ok ? 'ok' : 'bad'), `${ok ? pick(OK_MSG) : pick(BAD_MSG)}  ${p.port} = ${p.name} (${p.proto})`));
  if (mode === 'ta') {
    if (!ok) fb.append(el('div', 'tipline', '💡 ' + p.tip));
    fbT = ok ? 0.45 : 1.6;
    if (!isType || !ok) {}
  } else {
    if (!ok) { const w = el('div', 'pt-cardwrap'); w.append(card(p, { box: false })); fb.append(w); }
    else fb.append(el('div', 'tipline', '💡 ' + p.tip));
    const nb = el('button', 'btn', qi < queue.length - 1 ? '다음 ▶' : '결과 보기'); nb.type = 'button';
    nb.onclick = () => next();
    fb.append(nb);
    fbT = ok ? 1.6 : -1;                             // 맞으면 잠깐 뒤 자동으로 넘어가고, 틀리면 꿀팁 읽고 직접 넘기기
    setTimeout(() => fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30);
  }
}
function next() {
  if (state !== 'fb') return;
  $('q-input').style.boxShadow = '';
  if (mode === 'ta') { if (taLeft <= 0) return finish(); queue.push(nextTA()); qi++; ask(); return; }
  if (qi < queue.length - 1) { qi++; ask(); } else finish();
}

// ---------- 결과 ----------
function finish() {
  state = 'done';
  const total = okN + badN;
  $('wrong-list').innerHTML = '';
  if (wrongs.length) {
    $('wrong-list').append(el('div', '', '다시 볼 포트:'));
    for (const w of wrongs.slice(0, 8)) { const p = byPort[w]; const d = el('div'); d.innerHTML = `<b>${p.port}</b> ${p.name} — `; d.append(document.createTextNode(p.tip)); $('wrong-list').append(d); }
  }
  $('rec').textContent = ''; $('vsbox').textContent = '';
  if (mode === 'ta') {
    sound.music(false);
    const stars = score >= 9000 ? 3 : score >= 5000 ? 2 : score >= 2000 ? 1 : 0;
    $('clear').querySelector('h2').textContent = '타임어택 끝!';
    setPixelEmoji($('clear').querySelector('.big'), '⚡');
    $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
    $('clear-msg').textContent = `${total}문제 중 ${okN}개 정답 · 정답률 ${total ? Math.round(okN / total * 100) : 0}% · 최대 콤보 ${bestCombo}`;
    $('score-box').innerHTML = `${score.toLocaleString()}점`;
    const coins = profile.record(GAME_ID, { cleared: okN >= 10, level: Math.max(1, Math.floor(okN / 5)), acc: total ? okN / total : 0, gain: score });
    if (coins) $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
    const u = backend.configured && backend.user();
    challenge.resultBox($('vsbox'), GAME_ID, '포트 외우쥬', VS, score, Math.max(1, Math.floor(okN / 5)), u ? u.nickname : '');
    shell.best(score, $('score-box'));
    if (score > 0) recordScore();
  } else {
    const pct = total ? okN / total : 0;
    const stars = pct >= 0.95 ? 3 : pct >= 0.75 ? 2 : pct >= 0.5 ? 1 : 0;
    $('clear').querySelector('h2').textContent = mode === 'learn' ? '외우기 끝!' : '복습 끝!';
    setPixelEmoji($('clear').querySelector('.big'), stars === 3 ? '🏅' : '🔌');
    $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
    $('clear-msg').textContent = `${total}문제 중 ${okN}개 정답${gained ? ` · 새로 외운 포트 +${gained}` : ''} · 지금까지 외운 포트 ${mastered()}/${PORTS.length}`;
    $('score-box').textContent = mode === 'learn' ? (PORTS.some(p => !mem.seen[p.port]) ? '다음 4개도 외워 볼까요?' : '모든 포트를 다 봤어요! 이제 복습으로 굳히기') : (wrongs.length ? '틀린 포트는 10분 뒤 다시 물어볼게요' : '완벽! 다음 복습은 며칠 뒤예요');
    profile.record(GAME_ID, { cleared: pct >= 0.75, level: 1, acc: pct, gain: 0 });
  }
  $('again').textContent = mode === 'learn' ? '다음 포트 외우기 ▶' : mode === 'ta' ? '한 판 더!' : '한 번 더 복습';
  $('clear').hidden = false;
  sound.play(okN > badN ? 'win' : 'drop');
}
async function recordScore() {
  const rec = $('rec'); rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) { rec.innerHTML = `로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하기</a>`; return; }
  rec.textContent = '랭킹에 기록하는 중…';
  try { await backend.submitScore(GAME_ID, score); rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!'; }
  catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}

// ---------- 지도 ----------
function startMap() {
  mode = 'map'; state = 'idle'; show('v-map');
  $('map-sum').textContent = `외운 포트 ${mastered()}/${PORTS.length}`;
  const g = $('map-grid'); g.textContent = ''; $('map-card').hidden = true;
  for (const p of PORTS) {
    const b = el('button', 'b' + boxOf(p.port)); b.type = 'button';
    b.append(el('b', '', String(p.port)), el('span', '', p.name));
    b.onclick = () => { const c = $('map-card'); c.hidden = false; c.textContent = ''; c.append(card(p)); c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); sound.play('pick'); };
    g.append(b);
  }
}

// ---------- 말풍선 (외우기 안내 등) ----------
function say(_, text) { shell.banner(text, '', { ms: 2200 }); }

// ---------- 버튼 ----------
for (const b of document.querySelectorAll('.pt-home')) b.onclick = () => { if (mode === 'ta' && state !== 'done') sound.music(false); home(); };
$('start').onclick = () => { sound.unlock(); startLearn(); };
$('go-review').onclick = () => { sound.unlock(); if (!PORTS.some(p => mem.seen[p.port])) { startLearn(); return; } startReview(); };
$('go-ta').onclick = () => { sound.unlock(); startTA(); };
$('go-map').onclick = () => startMap();
$('again').onclick = () => { $('clear').hidden = true; if (mode === 'learn') startLearn(); else if (mode === 'ta') startTA(); else startReview(); };
$('to-home').onclick = () => home();
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 공부 중 · 타임어택 점수는 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 타임어택 랭킹에 기록돼요</a>`; if (u) w.querySelector('b').textContent = u.nickname; }
}
renderIntro();
pixelizeBigs();
shell.init({
  game: GAME_ID, track: 'mystery',
  isPlaying: () => mode === 'ta' && (state === 'q' || state === 'fb'),
  onRestart: () => { if (mode === 'ta') startTA(); else if (mode === 'review') startReview(); else if (mode === 'learn') startLearn(); },
  restartLabel: '처음부터 다시',
  info: () => mode === 'ta' ? `타임어택 · 남은 ${Math.ceil(taLeft)}초 · ${score.toLocaleString()}점` : `외운 포트 ${mastered()}/${PORTS.length}`,
});
shell.onPause(on => { $('app').style.visibility = on && mode === 'ta' ? 'hidden' : ''; });   // 멈춘 동안 문제 미리 보기 금지

// ---------- 갱신 ----------
function update(dt) {
  t += dt;
  if (state === 'fb' && fbT > 0) { fbT -= dt; if (fbT <= 0) next(); }
  if (mode === 'ta' && (state === 'q' || state === 'fb')) {
    taLeft -= dt;
    if (taLeft <= 0) { taLeft = 0; if (state === 'q') { state = 'fb'; finish(); } }
    $('quiz-step').textContent = `${okN}개 맞힘 · 콤보 ${combo}`;
  }
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpace(ctx, W, H, t);
  if (mode === 'home') return;
  const m = mastered();
  if (mode === 'ta') drawTopHUD(ctx, W, { level: Math.max(1, Math.floor(okN / 5) + 1), sub: `남은 ${Math.ceil(taLeft)}초${combo >= 2 ? ` · 콤보 ${combo}` : ''}`, pct: taLeft / TA_TIME, label: `${score.toLocaleString()}점`, color: taLeft < 10 ? C.red : C.lime });
  else drawTopHUD(ctx, W, { level: Math.max(1, m), sub: mode === 'learn' ? '📖 외우기' : mode === 'review' ? '🧠 복습 퀴즈' : '🗺 포트 지도', pct: m / PORTS.length, label: `외운 포트 ${m}/${PORTS.length}`, color: C.lime });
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
  get t() { return t; }, get mod() { return null; }, setMod() {}, startLevel: () => startTA(),
  get mode() { return mode; }, get state() { return state; }, get cur() { return cur; }, get score() { return score; }, get okN() { return okN; },
  get queue() { return queue; }, get mem() { return mem; }, get taLeft() { return taLeft; }, answer, key, next,
  rightIndex: () => cur.opts ? cur.opts.findIndex(o => o.ok) : -1, setTaLeft(v) { taLeft = v; }, PORTS,
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
