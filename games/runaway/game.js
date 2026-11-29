// 도망가는 확인 버튼: 장난꾸러기 신청서 8장을 시간 안에 제출하는 게임.
// 모든 시간 장치(체크 풀림, 슬라이더 흔들림, 행성 섞기, 팝업)는 setTimeout 대신 갱신 루프에서 돌려서 일시정지가 정확히 먹는다.
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import * as challenge from '../../js/challenge.js';
import { C, drawSpace, drawTopHUD, pixelizeBigs, setPixelEmoji, emojiSprite } from '../../js/space.js';
import * as shell from '../../js/shell.js';
import * as sound from '../../js/sound.js';

const GAME_ID = 'runaway';
const MODS = [
  { id: 'flip', icon: '🙃', name: '뒤집힌 화면', desc: '신청서가 거꾸로 뒤집혔어요 · 1.45배', color: '#ff4fd8', mult: 1.45 },
  { id: 'blur', icon: '🌫', name: '흐린 눈', desc: '눈이 침침해서 가끔 흐려져요 · 1.25배', color: '#9a93c9', mult: 1.25 },
  { id: 'mixed', icon: '🎨', name: '색깔 뒤죽박죽', desc: '버튼 색이 마구 바뀌어요. 글자를 읽어요! · 1.2배', color: '#ffe14d', mult: 1.2 },
  { id: 'quake', icon: '📳', name: '우주 지진', desc: '신청서가 덜덜 떨려요 · 1.25배', color: '#ff9a3a', mult: 1.25 },
  { id: 'rush', icon: '⏱', name: '급한 공무원', desc: '제한 시간이 50초뿐이에요 · 1.4배', color: '#ff5c7a', mult: 1.4 },
];
const STAGES = [
  { title: '전입 신청서', ws: [['check', { label: '우주 이용약관에 동의합니다', uncheck: 0 }], ['check', { label: '우주 개인정보 수집에 동의합니다', uncheck: 1 }]], btn: { dodge: 2 } },
  { title: '닉네임 등록', ws: [['nick', { dupes: 2 }], ['check', { label: '닉네임은 절대 못 바꾼다는 것에 동의', uncheck: 1 }]], btn: { dodge: 3 } },
  { title: '약관 정독', ws: [['terms', { grow: 2 }], ['check', { label: '약관을 끝까지 다 읽었습니다 (진짜로)', uncheck: 1 }]], btn: { dodge: 2, swap: true } },
  { title: '비밀번호 설정', ws: [['pw', {}]], btn: { dodge: 4 } },
  { title: '로봇 검사', ws: [['robot', { chain: 4 }]], pop: 1.6, btn: { dodge: 3 } },
  { title: '나이 확인', ws: [['slider', {}]], cookie: true, btn: { dodge: 3, swap: true } },
  { title: '출발 행성 선택', ws: [['planet', {}], ['check', { label: '우주 멀미약을 챙겼습니다', uncheck: 2 }]], btn: { dodge: 4 } },
  { title: '최종 제출', ws: [['nick', { dupes: 1 }], ['terms', { grow: 1 }], ['check', { label: '위 내용이 모두 사실입니다', uncheck: 2 }], ['robot', { chain: 2 }]], pop: 5, btn: { dodge: 5, swap: true, final: true } },
];
let mod = null, nextMod = null;
const VS = challenge.incoming(GAME_ID);
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pick = a => a[(Math.random() * a.length) | 0];

let W = 0, H = 0, DPR = 1, t = 0;
let state = 'intro';            // intro | play | done | over
let stage = 0, score = 0, gain = 0, mistakes = 0, totalMistakes = 0, elapsed = 0, limit = 90, widgets = [], sayT = 0;
let btn = null, cfg = null, popT = -1, pop = null, cookie = null, cookieWait = 0, blurT = 0, finalAsk = false, swapT = 0, mixT = 0;
const sayEl = $('say') || $('rw-say');

// ---------- 말풍선 ----------
let alienImg = '';
try { alienImg = emojiSprite('👾', 16).toDataURL(); } catch {}
function say(text, ms = 2.2) {
  sayEl.innerHTML = alienImg ? `<img alt="" src="${alienImg}">` : '';
  sayEl.append(document.createTextNode(text));
  sayEl.hidden = false; sayT = ms;
}

// ---------- 위젯들 ----------
// 각 위젯: { row: 화면 요소, task: 할 일 이름, done(): 끝났나, tick(dt), force(): 테스트용 완료 }
const W_ = {};
W_.check = ({ label, uncheck }) => {
  const row = el('div', 'rw-row');
  const b = el('button', 'rw-check'); b.type = 'button';
  b.append(el('i'), el('span', '', label));
  row.append(b);
  let on = false, left = uncheck, timer = -1;
  b.onclick = () => {
    on = !on; b.classList.toggle('on', on); sound.play(on ? 'pick' : 'drop');
    timer = on && left > 0 ? 0.9 + Math.random() * 0.7 : -1;
  };
  return {
    row, task: label.length > 12 ? label.slice(0, 11) + '…' : label, done: () => on,
    tick(dt) {
      if (timer < 0) return;
      timer -= dt;
      if (timer <= 0) { timer = -1; if (on) { on = false; left--; b.classList.remove('on'); b.classList.remove('slip'); void b.offsetWidth; b.classList.add('slip'); sound.play('wrong'); say(pick(['앗! 체크가 미끄러졌쥬~ 😏', '어라? 체크가 풀렸쥬?', '다시 체크해 보쥬~ 킥킥'])); } }
    },
    force() { on = true; left = 0; timer = -1; b.classList.add('on'); },
  };
};
const NICK_SUG = ['우주먼지12', '킹받는감자', '외계인아님', '붕어빵도둑', '쥬쥬팬클럽'];
W_.nick = ({ dupes }) => {
  const row = el('div', 'rw-row');
  row.append(el('b', '', '닉네임 (2~12자)'));
  const line = el('div', 'rw-line');
  const inp = el('input', 'rw-in'); inp.maxLength = 12; inp.placeholder = '닉네임'; inp.setAttribute('aria-label', '닉네임');
  const chk = el('button', 'rw-mini', '중복 확인'); chk.type = 'button';
  const msg = el('small', '', '중복 확인을 눌러 주세요');
  line.append(inp, chk); row.append(line, msg);
  let left = dupes, ok = null;
  inp.oninput = () => { if (ok !== null && inp.value !== ok) { ok = null; msg.textContent = '닉네임이 바뀌었어요. 다시 중복 확인!'; msg.style.color = ''; } };
  chk.onclick = () => {
    const v = inp.value.trim();
    if (v.length < 2) { msg.textContent = '두 글자 이상 써 주세요'; sound.play('wrong'); return; }
    if (left > 0) { left--; msg.textContent = `"${v}"은(는) 이미 있는 닉네임이에요 😏 (추천: ${pick(NICK_SUG)})`; msg.style.color = 'var(--red)'; sound.play('taunt'); say('그 이름 벌써 누가 쓰쥬~ 다른 거!'); return; }
    ok = inp.value; msg.textContent = '✔ 쓸 수 있는 닉네임이에요!'; msg.style.color = 'var(--lime)'; sound.play('ok');
  };
  return { row, task: '닉네임', done: () => ok !== null && inp.value === ok, tick() {}, force() { inp.value = '테스트'; ok = inp.value; left = 0; } };
};
const CLAUSES = [
  '제1조 (목적) 이 약관은 우주 이민국이 마음대로 정한 규칙을 설명합니다.',
  '제2조 (정의) "신청자"란 지금 이 글을 대충 넘기려는 사람을 말합니다.',
  '제3조 (의무) 신청자는 매일 별을 세 개 이상 바라봐야 합니다.',
  '제4조 (금지) 우주선 안에서 붕어빵 냄새를 풍기면 안 됩니다. 단, 나눠 주면 괜찮습니다.',
  '제5조 (책임) 버튼이 도망가는 것은 버튼의 자유 의지이며 이민국은 책임지지 않습니다.',
  '제6조 (변경) 이 약관은 읽는 도중에도 늘어날 수 있습니다.',
];
const MORE = [
  '제6조의 2 (추가) 방금 약관이 늘어났습니다. 놀라셨나요?',
  '제6조의 3 (추가) 외계인에게 먹이를 줄 때는 반드시 줄을 서야 합니다.',
  '제6조의 4 (추가) 무중력 상태에서 라면을 끓이지 마세요. 진짜로요.',
  '제7조 (진짜 마지막) 이번엔 진짜 끝입니다. …아마도요.',
  '제7조의 2 (거짓말) 마지막이라는 말은 농담이었습니다.',
  '제8조 (부칙) 여기까지 읽은 당신은 꽤 끈기 있는 사람입니다. 👏',
];
W_.terms = ({ grow }) => {
  const row = el('div', 'rw-row');
  const head = el('b', '', `약관 끝까지 읽기 (0/${grow + 1})`);
  const box = el('div', 'rw-terms'); box.tabIndex = 0; box.setAttribute('aria-label', '약관');
  for (const c of CLAUSES) box.append(el('p', '', c));
  row.append(head, box, el('small', '', '맨 아래까지 스크롤하면 읽은 걸로 쳐요'));
  let left = grow, read = false, n = 0, mi = 0;
  box.onscroll = () => {
    if (read || box.scrollTop + box.clientHeight < box.scrollHeight - 6) return;
    n++;
    if (left > 0) {
      left--;
      for (let k = 0; k < 2; k++) box.append(el('p', 'new', MORE[mi++ % MORE.length]));
      head.textContent = `약관 끝까지 읽기 (${n}/${grow + 1})`;
      say('앗, 약관이 방금 업데이트됐쥬~ 📜'); sound.play('taunt');
    } else { read = true; head.textContent = '✔ 약관을 다 읽었어요'; sound.play('ok'); }
  };
  return { row, task: '약관 읽기', done: () => read, tick() {}, force() { read = true; } };
};
const RULES = [
  ['6글자 이상', v => v.length >= 6],
  ['숫자 넣기', v => /\d/.test(v)],
  ['특수문자 넣기 (! @ # $ %)', v => /[!@#$%^&*]/.test(v)],
  ['"쥬" 넣기', v => v.includes('쥬')],
  ['숫자를 모두 더하면 10', v => [...v].filter(c => /\d/.test(c)).reduce((s, c) => s + +c, 0) === 10],
];
W_.pw = () => {
  const row = el('div', 'rw-row');
  row.append(el('b', '', '비밀번호 (보이게 써도 괜찮아요)'));
  const inp = el('input', 'rw-in'); inp.placeholder = '비밀번호'; inp.setAttribute('aria-label', '비밀번호'); inp.maxLength = 24;
  const ul = el('ul', 'rw-rules');
  row.append(inp, ul);
  let shown = 1;
  const draw = () => {
    const v = inp.value;
    // 앞의 규칙을 다 지키면 다음 규칙이 새로 튀어나온다
    while (shown < RULES.length && RULES.slice(0, shown).every(([, f]) => f(v))) { shown++; if (v) { say(pick(['규칙이 하나 더 생겼쥬~ 😝', '보안 강화! 하나 더!', '아직 약하쥬~'])); sound.play('taunt'); } }
    ul.textContent = '';
    RULES.slice(0, shown).forEach(([txt, f]) => ul.append(el('li', f(v) ? 'ok' : '', txt)));
  };
  inp.oninput = draw; draw();
  return { row, task: '비밀번호', done: () => shown === RULES.length && RULES.every(([, f]) => f(inp.value)), tick() {}, force() { inp.value = '쥬!55aa'; shown = RULES.length; draw(); } };
};
const ROBOT = ['저는 로봇이 아닙니다', '정말요?', '진짜 진짜요?', '새끼손가락 걸고?', '우주에 맹세?'];
W_.robot = ({ chain }) => {
  const row = el('div', 'rw-row');
  row.append(el('b', '', '🤖 로봇 검사'));
  let n = 0;
  const add = () => {
    const b = el('button', 'rw-check'); b.type = 'button'; b.append(el('i'), el('span', '', ROBOT[n]));
    b.onclick = () => {
      if (b.classList.contains('on')) return;
      b.classList.add('on'); n++; sound.play('pick');
      if (n < chain) { const nb = add(); nb.scrollIntoView({ block: 'nearest' }); if (n === 1) say('흠… 수상하쥬. 한 번 더!'); }
    };
    row.append(b);
    return b;
  };
  add();
  return { row, task: '로봇 아님', done: () => n >= chain, tick() {}, force() { n = chain; } };
};
W_.slider = () => {
  const target = pick([17, 20, 23, 30, 42]);
  const row = el('div', 'rw-row');
  row.append(el('b', '', `우주 나이를 딱 ${target}살로 맞춰 주세요`));
  const big = el('div', 'rw-big', '50살');
  const r = el('input', 'rw-range'); r.type = 'range'; r.min = 0; r.max = 100; r.value = 50; r.setAttribute('aria-label', '나이');
  const line = el('div', 'rw-line');
  const minus = el('button', 'rw-mini', '−1'), plus = el('button', 'rw-mini', '+1'); minus.type = plus.type = 'button';
  line.append(minus, big, plus); big.style.flex = '1';
  row.append(line, r, el('small', '', '슬라이더가 조금… 이상할 수도 있어요 😏'));
  const val = () => 100 - +r.value;                 // 거꾸로 가는 슬라이더
  const draw = () => { big.textContent = `${val()}살`; big.style.color = val() === target ? 'var(--lime)' : ''; };
  let grab = false, jit = 1.6;
  r.oninput = draw;
  r.onpointerdown = () => { grab = true; }; r.onpointerup = r.onpointercancel = () => { grab = false; jit = 1.6; };
  // ±1 버튼은 정직하다 (거꾸로 가는 슬라이더를 정확히 맞추는 비상구)
  minus.onclick = () => { r.value = Math.min(100, +r.value + 1); draw(); sound.play('tick'); };
  plus.onclick = () => { r.value = Math.max(0, +r.value - 1); draw(); sound.play('tick'); };
  draw();
  return {
    row, task: `나이 ${target}살`, done: () => val() === target,
    tick(dt) {                                      // 가만히 두면 가끔 1살씩 흔들린다
      if (grab) return;
      jit -= dt;
      if (jit <= 0) { jit = 1.8 + Math.random(); if (Math.random() < 0.5) { r.value = Math.max(0, Math.min(100, +r.value + (Math.random() < 0.5 ? -1 : 1))); draw(); if (val() !== target) say('어? 나이가 바뀌었쥬? 😝', 1.4); } }
    },
    force() { r.value = 100 - target; draw(); jit = 99; },
  };
};
const PLANETS = [['🌏', '지구'], ['🌍', '지구2'], ['🌎', '지구?'], ['🐭', '쥐구'], ['🪐', '토성'], ['🔴', '화성'], ['🌕', '달'], ['☀️', '태양'], ['🌑', '명왕성'], ['💫', '은하수'], ['🧀', '치즈별'], ['🍩', '도넛성']];
W_.planet = () => {
  const row = el('div', 'rw-row');
  row.append(el('b', '', '출발 행성: "지구"를 골라 주세요'));
  const grid = el('div', 'rw-planets');
  row.append(grid);
  let order = PLANETS.slice(), chosen = false, shuf = 2;
  const draw = () => {
    grid.textContent = '';
    for (const [e, n] of order) {
      const b = el('button'); b.type = 'button'; b.append(el('em', '', e), el('span', '', n));
      if (chosen && n === '지구') b.classList.add('on');
      b.onclick = () => {
        if (n === '지구') { chosen = true; sound.play('ok'); draw(); }
        else { mistakes++; sound.play('wrong'); say(`"${n}"은(는) 함정이쥬~ 😏`); }
      };
      grid.append(b);
    }
  };
  draw();
  return {
    row, task: '행성 고르기', done: () => chosen,
    tick(dt) { if (chosen) return; shuf -= dt; if (shuf <= 0) { shuf = 2.2; order = order.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]); draw(); } },
    force() { chosen = true; draw(); },
  };
};

// ---------- 확인 · 취소 버튼 ----------
function makeButtons() {
  const arena = $('rw-arena'); arena.textContent = '';
  const ok = el('button', 'rw-btn', '확인'), no = el('button', 'rw-btn no', '취소');
  ok.type = no.type = 'button';
  arena.append(no, ok);
  btn = { ok, no, dodge: cfg.btn.dodge, cool: 0, swapped: false };
  placeDefault();
  const dodge = (px, py, force = false) => {
    if (btn.dodge <= 0 || (btn.cool > 0 && !force)) return false;
    btn.dodge--; btn.cool = 0.22;
    const aw = arena.clientWidth, ah = arena.clientHeight, bw = ok.offsetWidth, bh = ok.offsetHeight;
    let best = null, bd = -1;
    for (let i = 0; i < 12; i++) {
      const x = 6 + Math.random() * Math.max(1, aw - bw - 12), y = 6 + Math.random() * Math.max(1, ah - bh - 12);
      const d = Math.hypot(x + bw / 2 - px, y + bh / 2 - py) + (overlap(x, y, bw, bh) ? -999 : 0);
      if (d > bd) { bd = d; best = [x, y]; }
    }
    ok.style.left = best[0] + 'px'; ok.style.top = best[1] + 'px';
    sound.play('whoosh');
    if (btn.dodge === 0) { ok.classList.add('tired'); ok.textContent = '확인 (헥헥)'; say('헥헥… 이제 못 도망가쥬…', 1.6); }
    else if (Math.random() < 0.6) say(pick(['어딜 누르쥬~ 🏃', '잡아 보쥬~', '느리쥬~ 킥킥', '여기쥬~ 여기!']), 1.2);
    return true;
  };
  const overlap = (x, y, w, h) => { const nx = parseFloat(no.style.left), ny = parseFloat(no.style.top); return !(x + w < nx || x > nx + no.offsetWidth || y + h < ny || y > ny + no.offsetHeight); };
  // 마우스: 가까이 오면 도망 / 터치: 누르는 순간 도망 (횟수는 같다)
  arena.onpointermove = e => {
    if (e.pointerType !== 'mouse' || state !== 'play') return;
    const r = arena.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const bx = ok.offsetLeft + ok.offsetWidth / 2, by = ok.offsetTop + ok.offsetHeight / 2;
    if (Math.hypot(px - bx, py - by) < 70 && !cfg.btn.flipFix) dodge(px, py);
  };
  ok.onpointerdown = e => {
    if (state !== 'play') return;
    const r = arena.getBoundingClientRect();
    if (btn.dodge > 0 && dodge(e.clientX - r.left, e.clientY - r.top, true)) { e.preventDefault(); btn.ate = true; }
  };
  ok.onclick = () => { if (btn.ate) { btn.ate = false; return; } submit(); };
  no.onclick = () => cancel();
}
function placeDefault() {
  const arena = $('rw-arena'), aw = arena.clientWidth || 400, ah = arena.clientHeight || 118;
  const { ok, no } = btn;
  const l = 14, r = aw - 14 - (ok.offsetWidth || 100), y = (ah - (ok.offsetHeight || 46)) / 2;
  ok.style.left = (btn.swapped ? l : r) + 'px'; ok.style.top = y + 'px';
  no.style.left = (btn.swapped ? Math.max(14, aw - 14 - (no.offsetWidth || 100)) : l) + 'px'; no.style.top = ((ah - (no.offsetHeight || 46)) / 2) + 'px';
  if (cfg.btn.swap) { no.className = 'rw-btn fancy'; no.textContent = '취소 (추천!)'; }
}
function submit() {
  if (state !== 'play' || pop || cookie) return;
  const left = widgets.find(w => !w.done());
  if (left) { mistakes++; sound.play('wrong'); shakeWin(); say(`아직 "${left.task}" 안 했쥬? 😏`); return; }
  if (cfg.btn.final && !finalAsk) { finalAsk = true; showFinal(); return; }
  stageClear();
}
function cancel() {
  if (state !== 'play' || pop || cookie) return;
  mistakes++; sound.play('wrong'); sound.play('taunt');
  say('취소했쥬? 처음부터 다시 쓰쥬~ 😝', 2.4);
  buildForm(false);
}
function shakeWin() { const w = $('win'); w.classList.remove('quake'); void w.offsetWidth; w.classList.add('quake'); setTimeout(() => { if (mod?.id !== 'quake') w.classList.remove('quake'); }, 360); }

// ---------- 팝업 · 쿠키 ----------
function showAd() {
  const p = $('rw-pop'); p.hidden = false; p.textContent = '';
  p.append(el('h3', '', '🎉 축하합니다!'), el('p', '', '우주 복권 1등에 당첨되셨어요!\n지금 바로 받으세요!'));
  const grab = el('button', 'grab', '💰 당첨금 받기'); grab.type = 'button';
  const x = el('button', 'x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '닫기');
  const tiny = el('button', 'tiny', '괜찮아요, 안 받을래요'); tiny.type = 'button';
  p.append(grab, tiny, x);
  let xs = 2;
  const spots = [['6px', '6px'], ['calc(100% - 26px)', '6px'], ['6px', 'calc(100% - 26px)'], ['calc(100% - 26px)', 'calc(100% - 26px)']];
  const put = i => { x.style.left = spots[i][0]; x.style.top = spots[i][1]; };
  put(1);
  pop = { kind: 'ad', wait: 0 };
  x.onpointerdown = e => { if (xs > 0) { e.preventDefault(); xs--; put((Math.random() * 4) | 0); sound.play('whoosh'); pop.ate = true; } };
  x.onclick = () => { if (pop?.ate) { pop.ate = false; return; } closePop(); };
  tiny.onclick = () => { closePop(); say('오, 작은 글씨를 읽었쥬? 똑똑하쥬~'); };
  grab.onclick = () => {
    mistakes++; sound.play('taunt');
    p.textContent = ''; p.append(el('h3', '', '💸 당첨금 받는 중…'), el('p', '', '…사실 광고였쥬 😝\n3초만 기다려요'));
    pop = { kind: 'wait', wait: 3 };
  };
}
function showFinal() {
  const p = $('rw-pop'); p.hidden = false; p.textContent = '';
  p.append(el('h3', '', '정말 제출할까요?'), el('p', '', '한 번 내면 되돌릴 수 없어요.'));
  const yes = el('button', 'grab', '네, 낼래요'), no = el('button', 'tiny', '아니요, 다시 볼래요');
  yes.type = no.type = 'button'; yes.style.position = 'relative'; yes.style.transition = 'left .15s steps(2),top .15s steps(2)';
  no.className = 'grab'; no.style.background = '#4f8bff'; no.textContent = '아니요 (추천!)';
  p.append(no, yes);
  let left = 2;
  pop = { kind: 'final' };
  yes.onpointerdown = e => { if (left > 0) { e.preventDefault(); left--; yes.style.left = `${(Math.random() - 0.5) * 140}px`; yes.style.top = `${(Math.random() - 0.5) * 40}px`; sound.play('whoosh'); say('마지막까지 도망가쥬~', 1.2); pop.ate = true; } };
  yes.onclick = () => { if (pop?.ate) { pop.ate = false; return; } closePop(); stageClear(); };
  no.onclick = () => { closePop(); mistakes++; finalAsk = false; say('다시 보쥬? 그럼 확인 버튼 또 잡아요~ 😝'); btn.dodge = 2; btn.ok.classList.remove('tired'); btn.ok.textContent = '확인'; };
}
function closePop() { $('rw-pop').hidden = true; pop = null; sound.play('click'); }
function showCookie() {
  const c = el('div', 'rw-cookie');
  c.append(el('span', '', '🍪 우주 쿠키를 허용할까요?'));
  const yes = el('button', 'yes', '모두 허용 (추천!)'), nope = el('button', 'nope', '필수만 허용');
  yes.type = nope.type = 'button';
  c.append(yes, nope);
  $('rw-arena').append(c);
  cookie = c;
  yes.onclick = () => { c.textContent = ''; c.append(el('span', '', '🍪 쿠키 굽는 중… 4초만요 (킥킥)')); cookieWait = 4; mistakes++; sound.play('taunt'); };
  nope.onclick = () => { c.remove(); cookie = null; sound.play('click'); say('작은 글씨 버튼을 찾았쥬? 👍'); };
}

// ---------- 흐름 ----------
function buildForm(fresh) {
  const form = $('rw-form'); form.textContent = '';
  widgets = cfg.ws.map(([k, o]) => W_[k](o));
  for (const w of widgets) form.append(w.row);
  makeButtons();
  if (fresh) { popT = cfg.pop ?? -1; finalAsk = false; }
  drawTasks();
}
function startStage() {
  cfg = STAGES[stage];
  mod = nextMod ? MODS.find(m => m.id === nextMod) || null : shell.pickMod(MODS, stage + 1); nextMod = null;
  limit = mod?.id === 'rush' ? 50 : 90;
  elapsed = 0; mistakes = 0; state = 'play'; pop = null; cookie = null; cookieWait = 0; blurT = 2; swapT = 2.2; mixT = 0;
  const w = $('win');
  w.hidden = false; w.className = 'rw-win' + (mod?.id === 'flip' ? ' flip' : '') + (mod?.id === 'quake' ? ' quake' : '') + (mod?.id === 'mixed' ? ' rw-mixed' : '');
  $('rw-pop').hidden = true; sayEl.hidden = true;
  $('rw-title').textContent = `🛸 우주 이민국 · ${cfg.title} (${stage + 1}/${STAGES.length})`;
  $('intro').hidden = true; $('clear').hidden = true;
  buildForm(true);
  requestAnimationFrame(() => { if (btn) placeDefault(); });
  if (cfg.cookie) showCookie();
  // 배너는 신청서를 가리니까, 이번 판 변수는 외계인 말풍선으로 알려준다
  if (mod) say(`${mod.icon} 이번 판 변수: ${mod.name}! ${mod.desc}`, 3.2);
  else if (stage === 0) say('할 일을 다 하고 확인을 눌러요. 잡을 수 있으면 말이쥬~ 😏', 3);
  sound.play('whoosh');
}
function drawTasks() {
  const box = $('rw-tasks'); box.textContent = '';
  for (const w of widgets) box.append(el('span', w.done() ? 'ok' : '', (w.done() ? '✔ ' : '☐ ') + w.task));
  const b = el('span', '', '☐ 확인 누르기'); box.append(b);
}
function stageClear() {
  state = 'done';
  const left = Math.max(0, limit - elapsed);
  gain = Math.max(100, Math.round((500 + left * 30 - mistakes * 80) * (mod?.mult || 1)));
  score += gain; totalMistakes += mistakes;
  sound.play(stage === STAGES.length - 1 ? 'win' : 'ok');
  const last = stage === STAGES.length - 1;
  const stars = left >= limit * 0.5 ? 3 : left >= limit * 0.22 ? 2 : 1;
  $('clear').querySelector('h2').textContent = last ? '🎉 이민 신청 완료!' : `신청서 ${stage + 1}/${STAGES.length} 제출!`;
  setPixelEmoji($('clear').querySelector('.big'), last ? '🏆' : '📮');
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `${elapsed.toFixed(1)}초 걸렸어요 · 실수 ${mistakes}번${mod && mod.mult > 1 ? ` · ${mod.icon} ${mod.name} ×${mod.mult}` : ''}${last ? ` · 총 실수 ${totalMistakes}번` : ''}`;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>지금까지 총 ${score.toLocaleString()}점</small>`;
  $('next').hidden = last;
  $('rec').textContent = ''; $('vsbox').textContent = '';
  if (last) finish(true);
  $('win').hidden = true;
  setTimeout(() => { if (state === 'done' || state === 'over') $('clear').hidden = false; }, 250);
}
function timeUp() {
  state = 'over';
  sound.play('wrong'); setTimeout(() => sound.play('taunt'), 250);
  $('clear').querySelector('h2').textContent = '시간 초과! 공무원 퇴근 🏃';
  setPixelEmoji($('clear').querySelector('.big'), '⏰');
  $('stars').textContent = '';
  $('clear-msg').textContent = `신청서 ${stage + 1}장째에서 멈췄어요 · "${cfg.title}"`;
  $('score-box').innerHTML = `총 ${score.toLocaleString()}점`;
  $('next').hidden = true;
  $('win').hidden = true;
  finish(false);
  $('clear').hidden = false;
}
function finish(all) {
  state = 'over';
  const coins = profile.record(GAME_ID, { cleared: all, level: stage + 1, acc: Math.max(0, 1 - totalMistakes / 20), gain: score });
  if (coins) $('score-box').insertAdjacentHTML('beforeend', `<small class="coin">+${coins} 코인 🪙</small>`);
  const u = backend.configured && backend.user();
  challenge.resultBox($('vsbox'), GAME_ID, '도망가는 확인 버튼', VS, score, stage + 1, u ? u.nickname : '');
  shell.best(score, $('score-box'));
  if (score > 0) recordScore(); else $('rec').textContent = '';
}
async function recordScore() {
  const rec = $('rec'); rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) { rec.innerHTML = `로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하기</a>`; return; }
  rec.textContent = '랭킹에 기록하는 중…';
  try { await backend.submitScore(GAME_ID, score); rec.className = 'rec ok'; rec.textContent = '🏆 랭킹에 기록했어요!'; }
  catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
}
function newGame() { stage = 0; score = 0; totalMistakes = 0; startStage(); }
challenge.showBanner(document.querySelector('#intro .card'), VS);
{
  const w = $('who'), u = backend.configured ? backend.user() : null;
  if (backend.configured) { w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : `로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/${GAME_ID}/index.html">로그인하면 랭킹에 기록돼요</a>`; if (u) w.querySelector('b').textContent = u.nickname; }
}
pixelizeBigs();
$('rw-form').onsubmit = e => e.preventDefault();
$('start').onclick = () => { sound.unlock(); newGame(); };
$('next').onclick = () => { stage++; startStage(); };
$('retry').onclick = () => newGame();
shell.init({ buddy: 'tr',
  game: GAME_ID, track: 'troll',
  isPlaying: () => state === 'play',
  onRestart: () => { score -= 0; startStage(); }, restartLabel: '이 신청서 다시 쓰기',
  info: () => `신청서 ${stage + 1}/${STAGES.length} · 남은 ${Math.max(0, Math.ceil(limit - elapsed))}초 · 실수 ${mistakes}번${mod ? ` · ${mod.icon} ${mod.name}` : ''}`,
});
shell.onPause(on => { $('win').style.visibility = on ? 'hidden' : ''; });   // 멈춘 동안 신청서를 몰래 쓰지 못하게

// ---------- 갱신 ----------
let taskT = 0;
function update(dt) {
  t += dt;
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) sayEl.hidden = true; }
  if (state !== 'play') return;
  elapsed += dt;
  if (elapsed >= limit) { timeUp(); return; }
  for (const w of widgets) w.tick(dt);
  if (btn) {
    btn.cool = Math.max(0, btn.cool - dt);
    // 바꿔치기: 확인과 취소가 자리를 바꾼다 (취소가 더 눈에 띄게)
    if (cfg.btn.swap && btn.dodge > 0) { swapT -= dt; if (swapT <= 0) { swapT = 2.4; btn.swapped = !btn.swapped; placeDefault(); } }
  }
  if (popT > 0) { popT -= dt; if (popT <= 0 && !pop) showAd(); }
  if (pop && pop.kind === 'wait') { pop.wait -= dt; if (pop.wait <= 0) closePop(); }
  if (cookie && cookieWait > 0) { cookieWait -= dt; if (cookieWait <= 0) { cookie.remove(); cookie = null; } }
  if (mod?.id === 'blur') { blurT -= dt; if (blurT <= 0) { const w = $('win'); const on = !w.classList.contains('blur'); w.classList.toggle('blur', on); blurT = on ? 1.1 : 2.2; } }
  if (mod?.id === 'mixed') { mixT -= dt; if (mixT <= 0) { mixT = 0.9; const w = $('win'); w.style.setProperty('--h1', (Math.random() * 360) | 0); w.style.setProperty('--h2', (Math.random() * 360) | 0); } }
  taskT -= dt; if (taskT <= 0) { taskT = 0.2; drawTasks(); }
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpace(ctx, W, H, t);
  if (state === 'intro') return;
  const left = Math.max(0, limit - elapsed);
  drawTopHUD(ctx, W, { level: stage + 1, sub: `남은 ${Math.ceil(left)}초 · 실수 ${mistakes}`, pct: left / limit, label: `${score.toLocaleString()}점`, color: left < 15 ? C.red : C.lime });
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  if (btn && state === 'play') placeDefault();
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
  get t() { return t; }, get mod() { return mod; }, setMod(id) { nextMod = id; }, startLevel: () => startStage(),
  get state() { return state; }, get stage() { return stage; }, set stageN(v) { stage = v; }, get widgets() { return widgets; }, get btn() { return btn; },
  get mistakes() { return mistakes; }, get score() { return score; }, get pop() { return pop; }, get cookie() { return cookie; }, get elapsed() { return elapsed; },
  forceAll() { widgets.forEach(w => w.force()); }, submit, cancel, setElapsed(v) { elapsed = v; }, newGame,
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
