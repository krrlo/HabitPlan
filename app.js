const KEY = 'habit-garden-v1';
const HOUSE_EVERY = 5; // 습관을 총 N번 성공할 때마다 집 스티커 한 장
const HOUSE_MAX_SHOWN = 30;

// 체크 횟수 -> 식물 스티커
const STAGES = [
  { min: 0, icon: '🌰' },
  { min: 1, icon: '🌱' },
  { min: 4, icon: '🌿' },
  { min: 8, icon: '🪴' },
  { min: 15, icon: '🌷' },
  { min: 25, icon: '🌳' },
];
const stageIcon = n => STAGES.reduce((acc, s) => (n >= s.min ? s.icon : acc), STAGES[0].icon);
const HOUSES = ['🏠', '🏡', '⛺', '🛖', '🏘️', '🏰', '🕌', '🏯'];

// offset일 전 날짜 문자열 (로컬 시간 기준)
const dateStr = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const todayStr = () => dateStr(0);

// 연속 달성일: 오늘 했으면 오늘부터, 아직이면 어제부터 거꾸로 센다
function streakOf(h) {
  let i = h.checks.includes(dateStr(0)) ? 0 : 1;
  let n = 0;
  while (h.checks.includes(dateStr(i))) { n++; i++; }
  return n;
}

// 시들기(규칙 A): 어제 빼먹었고 오늘도 아직 안 했으면 시든다. 오늘 체크하면 회복.
function isWilted(h) {
  const created = h.created || h.checks.slice().sort()[0] || todayStr();
  return created <= dateStr(1) &&
    !h.checks.includes(dateStr(0)) && !h.checks.includes(dateStr(1));
}

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; }
  catch { return []; }
}
function save(habits) {
  try { localStorage.setItem(KEY, JSON.stringify(habits)); } catch {}
}

let habits = load();
let shownHouses = -1; // 처음 그릴 땐 애니메이션 없이

const totalChecks = () => habits.reduce((n, h) => n + h.checks.length, 0);
const houseCount = () => Math.floor(totalChecks() / HOUSE_EVERY);

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2200);
}

// 마스코트 반응
function hop() {
  const m = document.getElementById('mascot');
  m.classList.remove('hop');
  void m.offsetWidth;
  m.classList.add('hop');
}

// 버튼 위치에서 반짝이 튀기기
function sparkle(x, y) {
  const icons = ['✨', '💖', '⭐', '🌸'];
  for (let i = 0; i < 8; i++) {
    const s = document.createElement('span');
    s.className = 'spark';
    s.textContent = icons[i % icons.length];
    const a = (i / 8) * Math.PI * 2;
    s.style.left = x + 'px';
    s.style.top = y + 'px';
    s.style.setProperty('--dx', Math.cos(a) * 60 + 'px');
    s.style.setProperty('--dy', Math.sin(a) * 60 - 20 + 'px');
    document.body.append(s);
    setTimeout(() => s.remove(), 1000);
  }
}

function toggle(id, ev) {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  const before = houseCount();
  const t = todayStr();
  const i = h.checks.indexOf(t);
  if (i >= 0) {
    h.checks.splice(i, 1);
  } else {
    h.checks.push(t);
    hop();
    if (ev) sparkle(ev.clientX, ev.clientY);
    if (houseCount() > before) toast('🏠 마을에 새 집이 생겼어요!');
    else toast(`💖 ${h.name} 완료! ${streakOf(h)}일 연속`);
  }
  save(habits); render();
}

function remove(id) {
  habits = habits.filter(x => x.id !== id);
  save(habits); render();
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function render() {
  const list = document.getElementById('habits');
  list.textContent = '';
  document.getElementById('empty').hidden = habits.length > 0;
  const t = todayStr();
  let anyWilted = false;

  for (const h of habits) {
    const done = h.checks.includes(t);
    const wilted = isWilted(h);
    anyWilted = anyWilted || wilted;

    const card = el('div', 'habit' + (done ? ' done' : '') + (wilted ? ' wilted' : ''));
    card.append(el('div', 'sticker', wilted ? '🥀' : stageIcon(h.checks.length)));
    card.append(el('div', 'name', h.name));
    card.append(el('div', 'sub', wilted
      ? '시들었어요 · 오늘 도장을 찍으면 살아나요'
      : `🔥 ${streakOf(h)}일 연속 · 총 ${h.checks.length}일`));

    const week = el('div', 'week');
    for (let k = 6; k >= 0; k--) {
      const on = h.checks.includes(dateStr(k));
      week.append(el('span', 'dot' + (on ? ' on' : '') + (k === 0 ? ' today' : ''), on ? '✓' : ''));
    }
    card.append(week);

    const actions = el('div', 'actions');
    const btn = el('button', 'stamp', done ? '완료 ✓' : '도장 쾅!');
    btn.type = 'button';
    btn.onclick = ev => toggle(h.id, ev);
    const del = el('button', 'del', '삭제');
    del.type = 'button';
    del.setAttribute('aria-label', `${h.name} 삭제`);
    del.onclick = () => { if (confirm(`"${h.name}" 습관을 삭제할까요?`)) remove(h.id); };
    actions.append(btn, del);
    card.append(actions);
    list.append(card);
  }

  document.getElementById('mascot').classList.toggle('sad', anyWilted);

  // 마을 페이지
  const houses = houseCount();
  const left = HOUSE_EVERY - (totalChecks() % HOUSE_EVERY);
  document.getElementById('stats').textContent = `집 ${houses}채 · 다음 집까지 ${left}번`;
  const town = document.getElementById('town');
  town.textContent = '';
  const shown = Math.min(houses, HOUSE_MAX_SHOWN);
  if (houses === 0) town.append(el('div', 'town-empty', '아직 빈 땅이에요. 습관을 5번 성공하면 첫 집이 생겨요 🌱'));
  for (let i = 0; i < shown; i++) {
    const h = el('div', 'house', HOUSES[i % HOUSES.length]);
    const rot = ((i * 37) % 17) - 8; // 스티커를 비뚤게 붙인 느낌
    h.style.transform = `rotate(${rot}deg)`;
    if (shownHouses >= 0 && i >= shownHouses) h.classList.add('new');
    town.append(h);
  }
  if (houses > shown) town.append(el('div', 'town-empty', `+ ${houses - shown}채 더`));
  shownHouses = shown;
}

document.getElementById('add-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.getElementById('habit-name');
  const name = input.value.trim();
  if (!name) return;
  habits.push({ id: Date.now().toString(36), name, checks: [], created: todayStr() });
  input.value = '';
  save(habits); render();
});

const d = new Date();
const days = ['일', '월', '화', '수', '목', '금', '토'];
document.getElementById('month').textContent = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')} ${days[d.getDay()]}요일`;
document.getElementById('day').textContent = d.getDate();
render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
