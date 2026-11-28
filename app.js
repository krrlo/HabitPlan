const KEY = 'habit-garden-v1';

// ---- 날짜 유틸 (로컬 시간, 주는 월요일 시작) ----
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));
const DOW = ['월', '화', '수', '목', '금', '토', '일'];
const todayStr = () => fmt(new Date());

// ---- 아이콘: 이름의 키워드로 자동 고르기, 직접 고를 수도 있음 ----
const ICONS = [
  [/산책|걷기|걸어|공원/, '🌲'], [/책|독서|읽/, '📚'],
  [/물|water|수분/i, '💧'], [/운동|헬스|러닝|달리기|조깅|workout/i, '🏃'], [/스트레칭|요가|명상/, '🧘'],
  [/영양제|약|비타민/, '💊'], [/일어|기상|알람|아침/, '⏰'],
  [/침대|이불|잠|수면|자기/, '🛏️'], [/커피|카페/, '☕'],
  [/공부|코딩|강의|스터디|과제/, '💻'], [/게임/, '🎮'], [/밥|점심|저녁|식사|샐러드|요리/, '🥗'],
  [/청소|정리|빨래|설거지/, '🧹'], [/일기|기록|쓰기|글/, '✏️'], [/영어|단어|외국어/, '🔤'],
  [/샤워|세수|양치|씻/, '🪥'], [/돈|저축|가계|지출/, '💰'], [/음악|노래|악기|피아노|기타/, '🎵'],
];
const FALLBACK = ['✨', '🌟', '🍀', '🎯', '🌈', '🍓'];
const PICKER = ['💧', '🏃', '🧘', '📚', '💊', '⏰', '🛏️', '🌲', '☕', '💻', '🎮', '🥗', '🧹', '✏️', '🔤', '🪥', '💰', '🎵', '🍎', '🐶', '🌱', '🎨', '🚴', '😴', '✨', '🎯'];
function pickIcon(name) {
  for (const [re, ic] of ICONS) if (re.test(name)) return ic;
  let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}
const TINTS = ['#fbf8ee', '#eef6fc', '#f4fbef', '#fcf2f6', '#f5f1fb'];

// ---- 저장 ----
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(habits)); } catch {} }

let habits = load();
let selected = todayStr();
let weekStart = mondayOf(new Date());
let newIcon = null;       // 새 루틴에 직접 고른 아이콘 (없으면 이름으로 자동)
let openPicker = null;    // 아이콘 선택창이 열린 루틴 id

// 등록한 루틴은 모든 날에 똑같이 나타난다
function progressOn(ds) {
  const total = habits.length;
  const done = habits.filter(h => h.checks.includes(ds)).length;
  return { done, total };
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2000);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// ---- 홈 ----
function renderWeek() {
  const week = document.getElementById('week');
  week.textContent = '';
  const today = todayStr();
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i), ds = fmt(d);
    const { done, total } = progressOn(ds);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const future = ds > today;

    const btn = el('button', 'day' + (ds === today ? ' today' : '') + (ds === selected ? ' sel' : '') + (future ? ' future' : ''));
    btn.type = 'button';
    btn.setAttribute('aria-label', `${d.getMonth() + 1}월 ${d.getDate()}일 ${done}/${total} 완료`);
    btn.append(el('div', 'dow', ds === today ? '오늘' : DOW[i]));
    const c = el('div', 'circle' + (pct === 100 ? ' full' : ''));
    const water = el('div', 'water' + (pct ? '' : ' empty'));
    water.style.height = pct + '%';
    c.append(water, el('span', '', String(d.getDate())));
    if (pct === 100) c.style.color = '#fff';
    btn.append(c);
    btn.onclick = () => { selected = ds; renderHome(); };
    week.append(btn);
  }
  const first = weekStart, last = addDays(weekStart, 6);
  document.getElementById('year').textContent =
    first.getMonth() === last.getMonth()
      ? `${first.getFullYear()}. ${first.getMonth() + 1}월`
      : `${first.getFullYear()}. ${first.getMonth() + 1}월 – ${last.getMonth() + 1}월`;
}

function renderGrid() {
  const grid = document.getElementById('grid');
  grid.textContent = '';
  document.getElementById('home-empty').hidden = habits.length > 0;
  grid.hidden = habits.length === 0;

  habits.forEach((h, i) => {
    const done = h.checks.includes(selected);
    const card = el('div', 'card' + (done ? ' done' : ''));
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', String(done));
    card.tabIndex = 0;
    card.style.setProperty('--tint', TINTS[i % TINTS.length]);
    card.append(el('div', 'name', h.name), el('div', 'icon', h.icon || pickIcon(h.name)), el('div', 'badge', '✓'));
    const act = () => toggle(h.id);
    card.onclick = act;
    card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } };
    grid.append(card);
  });
  // 3열 격자가 깔끔하게 닫히도록 빈 칸 채우기
  for (let k = 0; k < (3 - (habits.length % 3)) % 3; k++) grid.append(el('div', 'card blank'));

  const { done, total } = progressOn(selected);
  document.getElementById('counter').textContent = `${done} / ${total}`;
}

function renderHome() { renderWeek(); renderGrid(); }

function toggle(id) {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  if (selected > todayStr()) { toast('아직 오지 않은 날이에요'); return; }
  const i = h.checks.indexOf(selected);
  if (i >= 0) h.checks.splice(i, 1); else h.checks.push(selected);
  save();
  const { done, total } = progressOn(selected);
  renderHome();
  if (i < 0 && total && done === total) toast('🎉 루틴을 모두 완료했어요!');
}

// ---- 루틴 관리 ----
function makePicker(current, onPick) {
  const wrap = el('div', 'picker');
  for (const ic of PICKER) {
    const b = el('button', 'pick' + (ic === current ? ' on' : ''), ic);
    b.type = 'button';
    b.onclick = () => onPick(ic);
    wrap.append(b);
  }
  return wrap;
}

function renderManage() {
  const list = document.getElementById('manage-list');
  list.textContent = '';
  document.getElementById('manage-empty').hidden = habits.length > 0;

  habits.forEach((h, i) => {
    const li = el('li', 'mrow');
    const main = el('div', 'mrow-main');

    const ib = el('button', 'icon-btn', h.icon || pickIcon(h.name));
    ib.type = 'button';
    ib.setAttribute('aria-label', '아이콘 바꾸기');
    ib.onclick = () => { openPicker = openPicker === h.id ? null : h.id; renderManage(); };

    const input = el('input', 'mname');
    input.value = h.name;
    input.maxLength = 24;
    input.setAttribute('aria-label', '루틴 이름');
    const commit = () => {
      const v = input.value.trim();
      if (!v) { input.value = h.name; return; }
      if (v !== h.name) { h.name = v; save(); toast('이름을 바꿨어요'); }
    };
    input.onblur = commit;
    input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };

    const up = el('button', 'sm', '▲'); up.type = 'button'; up.disabled = i === 0;
    up.setAttribute('aria-label', '위로');
    up.onclick = () => move(i, -1);
    const down = el('button', 'sm', '▼'); down.type = 'button'; down.disabled = i === habits.length - 1;
    down.setAttribute('aria-label', '아래로');
    down.onclick = () => move(i, 1);
    const del = el('button', 'sm danger', '삭제'); del.type = 'button';
    del.onclick = () => {
      if (confirm(`"${h.name}" 루틴을 삭제할까요? 지금까지의 기록도 함께 사라져요.`)) {
        habits = habits.filter(x => x.id !== h.id); save(); renderManage();
      }
    };

    main.append(ib, input, up, down, del);
    li.append(main);
    if (openPicker === h.id) {
      li.append(makePicker(h.icon || pickIcon(h.name), ic => {
        h.icon = ic; openPicker = null; save(); renderManage();
      }));
    }
    list.append(li);
  });
}

function move(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= habits.length) return;
  [habits[i], habits[j]] = [habits[j], habits[i]];
  save(); renderManage();
}

// 새 루틴 아이콘 선택창
function renderNewPicker() {
  const box = document.getElementById('new-picker');
  box.textContent = '';
  const p = makePicker(newIcon, ic => {
    newIcon = ic;
    document.getElementById('new-icon').textContent = ic;
    box.hidden = true;
  });
  box.append(...p.children);
}
document.getElementById('new-icon').onclick = () => {
  const box = document.getElementById('new-picker');
  if (box.hidden) renderNewPicker();
  box.hidden = !box.hidden;
};
// 이름을 쓰면 아이콘을 자동 추천 (직접 고르기 전까지)
document.getElementById('habit-name').addEventListener('input', e => {
  if (!newIcon) document.getElementById('new-icon').textContent = e.target.value.trim() ? pickIcon(e.target.value.trim()) : '✨';
});

document.getElementById('add-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.getElementById('habit-name');
  const name = input.value.trim();
  if (!name) return;
  habits.push({ id: Date.now().toString(36), name, icon: newIcon || pickIcon(name), checks: [] });
  input.value = '';
  newIcon = null;
  document.getElementById('new-icon').textContent = '✨';
  document.getElementById('new-picker').hidden = true;
  save(); renderManage();
  toast('루틴을 추가했어요. 홈에 매일 나타나요 ✓');
  input.focus();
});

// ---- 화면 전환 ----
function show(view) {
  const home = view !== 'manage';
  document.getElementById('view-home').hidden = !home;
  document.getElementById('view-manage').hidden = home;
  document.getElementById('tab-home').classList.toggle('on', home);
  document.getElementById('tab-manage').classList.toggle('on', !home);
  if (home) renderHome(); else renderManage();
  window.scrollTo(0, 0);
}
const route = () => show(location.hash === '#manage' ? 'manage' : 'home');
window.addEventListener('hashchange', route);
document.getElementById('tab-home').onclick = () => { location.hash = ''; history.replaceState(null, '', location.pathname); route(); };
document.getElementById('tab-manage').onclick = () => { location.hash = 'manage'; };
document.getElementById('go-manage').onclick = () => { location.hash = 'manage'; };

document.getElementById('prev').onclick = () => { weekStart = addDays(weekStart, -7); selected = fmt(weekStart); renderHome(); };
document.getElementById('next').onclick = () => { weekStart = addDays(weekStart, 7); selected = fmt(weekStart); renderHome(); };
document.getElementById('help').onclick = () =>
  toast('루틴을 누르면 완료돼요. 완료할수록 위 달력 원에 물이 차올라요 💧');

route();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
