const KEY = 'habit-garden-v1';

// ---- 날짜 유틸 (로컬 시간, 주는 월요일 시작) ----
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));
const DOW = ['월', '화', '수', '목', '금', '토', '일'];
const todayStr = () => fmt(new Date());

// ---- 아이콘: 이름의 키워드로 자동 고르기 ----
const ICONS = [
  [/산책|걷기|걸어|공원/, '🌲'], [/책|독서|읽/, '📚'],
  [/물|water|수분/i, '💧'], [/운동|헬스|러닝|달리기|조깅|workout/i, '🏃'], [/스트레칭|요가|명상/, '🧘'],
  [/영양제|약|비타민/, '💊'], [/일어|기상|알람|아침/, '⏰'],
  [/침대|이불|잠|수면|자기/, '🛏️'], [/커피|카페|차 /, '☕'],
  [/공부|코딩|강의|스터디|과제/, '💻'], [/게임/, '🎮'], [/밥|점심|저녁|식사|샐러드|요리/, '🥗'],
  [/청소|정리|빨래|설거지/, '🧹'], [/일기|기록|쓰기|글/, '✏️'], [/영어|단어|외국어/, '🔤'],
  [/샤워|세수|양치|씻/, '🪥'], [/돈|저축|가계|지출/, '💰'], [/음악|노래|악기|피아노|기타/, '🎵'],
];
const FALLBACK = ['✨', '🌟', '🍀', '🎯', '🌈', '🍓'];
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
let selected = todayStr();        // 선택한 날짜
let weekStart = mondayOf(new Date());
let editing = false;

// 그날 존재하던 습관 (만든 날 이전은 제외, 그날 체크가 있으면 포함)
function habitsOn(ds) {
  return habits.filter(h => !h.created || h.created <= ds || h.checks.includes(ds));
}
function progressOn(ds) {
  const list = habitsOn(ds);
  const done = list.filter(h => h.checks.includes(ds)).length;
  return { done, total: list.length };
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

// ---- 렌더 ----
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
    const water = el('div', 'water');
    water.style.height = pct + '%';
    if (!pct) water.classList.add('empty');
    c.append(water, el('span', '', String(d.getDate())));
    if (pct === 100) c.style.color = '#fff';
    btn.append(c);
    btn.onclick = () => { selected = ds; render(); };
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
  grid.classList.toggle('editing', editing);
  const list = habitsOn(selected);

  list.forEach((h, i) => {
    const done = h.checks.includes(selected);
    const card = el('div', 'card' + (done ? ' done' : ''));
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.style.setProperty('--tint', TINTS[i % TINTS.length]);
    card.append(el('div', 'name', h.name), el('div', 'icon', h.icon || pickIcon(h.name)), el('div', 'badge', '✓'));
    const act = () => { if (!editing) toggle(h.id); };
    card.onclick = act;
    card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } };

    const del = el('button', 'del', '−');
    del.type = 'button';
    del.setAttribute('aria-label', `${h.name} 삭제`);
    del.onclick = e => {
      e.stopPropagation();
      if (confirm(`"${h.name}" 루틴을 삭제할까요? 기록도 함께 사라져요.`)) {
        habits = habits.filter(x => x.id !== h.id); save(); render();
      }
    };
    card.append(del);
    grid.append(card);
  });

  const add = el('button', 'card add');
  add.type = 'button';
  add.append(el('div', 'plus', '＋'));
  add.onclick = openForm;
  grid.append(add);

  // 빈 칸 채우기 (3열 격자가 깔끔하게 닫히도록)
  const cells = list.length + 1;
  for (let k = 0; k < (3 - (cells % 3)) % 3; k++) grid.append(el('div', 'card'));

  const { done, total } = progressOn(selected);
  document.getElementById('counter').textContent = `${done} / ${total}`;
}

function render() { renderWeek(); renderGrid(); }

// ---- 동작 ----
function toggle(id) {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  if (selected > todayStr()) { toast('아직 오지 않은 날이에요'); return; }
  const i = h.checks.indexOf(selected);
  if (i >= 0) h.checks.splice(i, 1); else h.checks.push(selected);
  save();
  const { done, total } = progressOn(selected);
  render();
  if (i < 0 && total && done === total) toast('🎉 오늘 루틴을 모두 완료했어요!');
}

function openForm() {
  const f = document.getElementById('add-form');
  f.hidden = false;
  document.getElementById('habit-name').focus();
}
function closeForm() {
  const f = document.getElementById('add-form');
  f.hidden = true;
  f.reset();
}

document.getElementById('add-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('habit-name').value.trim();
  if (!name) return;
  habits.push({ id: Date.now().toString(36), name, icon: pickIcon(name), checks: [], created: todayStr() });
  closeForm(); save(); render();
});
document.getElementById('cancel').onclick = closeForm;
document.getElementById('prev').onclick = () => { weekStart = addDays(weekStart, -7); selected = fmt(weekStart); render(); };
document.getElementById('next').onclick = () => { weekStart = addDays(weekStart, 7); selected = fmt(weekStart); render(); };
document.getElementById('edit').onclick = e => {
  editing = !editing;
  e.currentTarget.classList.toggle('on', editing);
  renderGrid();
};
document.getElementById('help').onclick = () =>
  toast('루틴을 누르면 완료돼요. 완료할수록 위 달력 원에 물이 차올라요 💧');

render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
