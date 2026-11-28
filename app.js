import { createScene } from './scene.js?v=3';

const KEY = 'habit-garden-v1';
const HOUSE_EVERY = 5; // 습관을 총 N번 성공할 때마다 집 한 채

// 체크 횟수 -> 식물 단계 (0~5)
const STAGES = [
  { min: 0, icon: '🌰' },
  { min: 1, icon: '🌱' },
  { min: 4, icon: '🌿' },
  { min: 8, icon: '🪴' },
  { min: 15, icon: '🌷' },
  { min: 25, icon: '🌳' },
];
const stageIndex = n => STAGES.reduce((acc, s, i) => (n >= s.min ? i : acc), 0);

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

// 3D 장면 (WebGL을 못 쓰는 환경이면 목록만 동작)
let world = null;
try {
  world = createScene(document.getElementById('world'));
} catch (e) {
  document.getElementById('world').hidden = true;
  console.warn('3D 장면을 만들 수 없어요:', e);
}

const totalChecks = () => habits.reduce((n, h) => n + h.checks.length, 0);
const houseCount = () => Math.floor(totalChecks() / HOUSE_EVERY);

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2200);
}

function toggle(id) {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  const before = houseCount();
  const t = todayStr();
  const i = h.checks.indexOf(t);
  if (i >= 0) {
    h.checks.splice(i, 1);
  } else {
    h.checks.push(t);
    world?.celebrate();
    if (houseCount() > before) toast('🏠 새 집이 생겼어요!');
    else toast(`💧 ${h.name} 완료! ${streakOf(h)}일 연속`);
  }
  save(habits); render();
}

function remove(id) {
  habits = habits.filter(x => x.id !== id);
  save(habits); render();
}

function render() {
  const list = document.getElementById('habits');
  list.textContent = '';
  document.getElementById('empty').hidden = habits.length > 0;
  const t = todayStr();
  let anyWilted = false;
  const view = [];

  for (const h of habits) {
    const done = h.checks.includes(t);
    const wilted = isWilted(h);
    anyWilted = anyWilted || wilted;
    const stage = stageIndex(h.checks.length);
    view.push({ stage, wilted });

    const row = document.createElement('div');
    row.className = 'habit' + (done ? ' done' : '') + (wilted ? ' wilted' : '');

    const icon = document.createElement('div');
    icon.className = 'icon';
    icon.textContent = wilted ? '🥀' : STAGES[stage].icon;

    const info = document.createElement('div');
    info.className = 'info';
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = h.name;
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = wilted
      ? '시들었어요 · 오늘 물을 주면 살아나요'
      : `🔥 ${streakOf(h)}일 연속 · 총 ${h.checks.length}일`;
    info.append(name, sub);

    const btn = document.createElement('button');
    btn.textContent = done ? '완료 ✓' : '물 주기 💧';
    btn.onclick = () => toggle(h.id);

    const del = document.createElement('button');
    del.className = 'del';
    del.textContent = '✕';
    del.setAttribute('aria-label', `${h.name} 삭제`);
    del.onclick = () => { if (confirm(`"${h.name}" 습관을 삭제할까요?`)) remove(h.id); };

    row.append(icon, info, btn, del);
    list.append(row);
  }

  const houses = houseCount();
  const left = HOUSE_EVERY - (totalChecks() % HOUSE_EVERY);
  document.getElementById('stats').textContent =
    `🏠 집 ${houses}채 · 다음 집까지 ${left}번`;
  world?.update({ habits: view, houses, anyWilted });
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

const days = ['일', '월', '화', '수', '목', '금', '토'];
const d = new Date();
document.getElementById('today').textContent =
  `${d.getMonth() + 1}월 ${d.getDate()}일 ${days[d.getDay()]}요일`;
render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
