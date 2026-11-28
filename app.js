'use strict';
const KEY = 'habit-garden-v1';

// 체크 횟수 -> 식물 단계
const STAGES = [
  { min: 0, icon: '🌰' },
  { min: 1, icon: '🌱' },
  { min: 4, icon: '🌿' },
  { min: 8, icon: '🪴' },
  { min: 15, icon: '🌷' },
  { min: 25, icon: '🌳' },
];
const stageFor = n => [...STAGES].reverse().find(s => n >= s.min);

const todayStr = () => {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; }
  catch { return []; }
}
function save(habits) {
  try { localStorage.setItem(KEY, JSON.stringify(habits)); } catch {}
}

let habits = load();

function toggle(id) {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  const t = todayStr();
  const i = h.checks.indexOf(t);
  if (i >= 0) h.checks.splice(i, 1); else h.checks.push(t);
  save(habits); render();
}

function remove(id) {
  habits = habits.filter(x => x.id !== id);
  save(habits); render();
}

function render() {
  const garden = document.getElementById('garden');
  garden.textContent = '';
  document.getElementById('empty').hidden = habits.length > 0;
  const t = todayStr();
  for (const h of habits) {
    const done = h.checks.includes(t);
    const plot = document.createElement('div');
    plot.className = 'plot' + (done ? ' done' : '');

    const plant = document.createElement('div');
    plant.className = 'plant';
    plant.textContent = stageFor(h.checks.length).icon;

    const soil = document.createElement('div');
    soil.className = 'soil';

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = h.name;

    const count = document.createElement('div');
    count.className = 'count';
    count.textContent = `총 ${h.checks.length}일 실천`;

    const btn = document.createElement('button');
    btn.textContent = done ? '오늘 완료 ✓' : '물 주기 💧';
    btn.onclick = () => toggle(h.id);

    const del = document.createElement('button');
    del.className = 'del';
    del.textContent = '삭제';
    del.onclick = () => { if (confirm(`"${h.name}" 습관을 삭제할까요?`)) remove(h.id); };

    plot.append(plant, soil, name, count, btn, del);
    garden.append(plot);
  }
}

document.getElementById('add-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.getElementById('habit-name');
  const name = input.value.trim();
  if (!name) return;
  habits.push({ id: Date.now().toString(36), name, checks: [] });
  input.value = '';
  save(habits); render();
});

const days = ['일', '월', '화', '수', '목', '금', '토'];
const d = new Date();
document.getElementById('today').textContent =
  `${d.getMonth() + 1}월 ${d.getDate()}일 ${days[d.getDay()]}요일`;
render();
