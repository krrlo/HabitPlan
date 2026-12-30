'use strict';
const app = document.getElementById('app');
const WK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const cache = {};
// 하루 한 번 바뀌는 파일이라 매번 새 버전이 있는지 확인한다
const get = p => cache[p] ||= fetch('data/' + p, { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw Error(p + ' ' + r.status); return r.json(); })
  .catch(e => { delete cache[p]; throw e; });
const parts = d => d.split('-').map(Number);
const weekday = d => new Date(d + 'T00:00:00Z').getUTCDay();
const md = d => { const [, m, n] = parts(d); return `${m}월 ${n}일`; };
const ink = d => ({ 0: 'sun', 6: 'sat' })[weekday(d)] || '';

// 글은 전부 텍스트로만 넣는다 (데이터에 태그가 섞여도 실행되지 않게)
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(k => k != null));
  return el;
}

// 본문에서 용어가 처음 나온 자리에 밑줄을 긋고, 누르면 바로 아래에 뜻을 펼친다
function paragraph(text, terms, used) {
  const p = h('p');
  let rest = text;
  while (rest) {
    let hit = null;
    for (const t of terms) {
      const i = used.has(t.name) ? -1 : rest.indexOf(t.name);
      if (i >= 0 && (!hit || i < hit.i || (i === hit.i && t.name.length > hit.t.name.length))) hit = { i, t };
    }
    if (!hit) { p.append(rest); break; }
    const { i, t } = hit;
    used.add(t.name);
    const def = h('span', { class: 'def', role: 'note', hidden: true }, t.desc);
    def.style.display = 'none';
    const btn = h('button', { class: 'term', type: 'button', 'aria-expanded': 'false', onclick() {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open);
      def.hidden = !open; def.style.display = open ? '' : 'none';
    } }, t.name);
    p.append(rest.slice(0, i), btn);
    (p.defs ||= []).push(def);
    rest = rest.slice(i + t.name.length);
  }
  return [p, ...(p.defs || [])];
}

function issueView(it, open) {
  const used = new Set();
  const sec = (title, list) => [h('h3', {}, title), ...list.flatMap(x => paragraph(x, it.terms, used))];
  return h('details', { class: 'issue', id: it.id, 'data-cat': it.category, open },
    h('summary', {}, h('h2', {}, it.title), h('p', { class: 'sum' }, h('b', {}, it.category), it.summary)),
    h('div', { class: 'body' },
      sec('무슨 일이에요?', it.what), sec('왜 중요해요?', it.why), it.watch ? sec('다음에 볼 것', [it.watch]) : null,
      h('div', { class: 'src' }, '출처', h('ul', {}, it.sources.map(s =>
        h('li', {}, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, `${s.name}: ${s.title}`), ` (${md(s.date)})`))))));
}

function monthView(date, days) {
  const [y, m] = parts(date), have = new Set(days), pre = date.slice(0, 8);
  const cells = ['일', '월', '화', '수', '목', '금', '토'].map(x => h('span', {}, x));
  for (let i = weekday(pre + '01'); i--;) cells.push(h('span'));
  for (let n = 1, last = new Date(Date.UTC(y, m, 0)).getUTCDate(); n <= last; n++) {
    const d = pre + String(n).padStart(2, '0');
    cells.push(have.has(d) ? h('a', { href: '#/' + d, class: ink(d), 'aria-label': md(d), 'aria-current': d === date && 'date' }, String(n)) : h('span', {}, String(n)));
  }
  return h('details', { class: 'month', open: matchMedia('(min-width:56rem)').matches }, h('summary', {}, `${m}월 달력에서 고르기`), h('div', { class: 'grid' }, cells));
}

async function dayView(date, issueId) {
  const days = (await get('index.json')).days;            // 최신 날짜가 앞
  date ||= days[0];
  const at = days.indexOf(date);
  if (at < 0) return h('p', { class: 'note' }, '이 날짜에는 발행된 이슈가 없어요. ', h('a', { href: '#/' }, '최신 이슈 보기'));
  const data = await get(date + '.json');
  const [y, m, n] = parts(date), prev = days[at + 1], next = days[at - 1];
  const list = h('div', {}, data.issues.map((it, i) => issueView(it, issueId ? it.id === issueId : i === 0)));
  const buttons = ['전체', 'IT', '경제'].map(c => h('button', { type: 'button', 'aria-pressed': String(c === '전체'), onclick(e) {
    buttons.forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget));
    list.querySelectorAll('.issue').forEach(x => { x.hidden = c !== '전체' && x.dataset.cat !== c; });
  } }, c));
  const move = f => ({ '▲': 'up', '▼': 'down' })[f.change[0]];
  document.title = `${md(date)} IT·경제 이슈 · 하루 한 장`;
  return h('div', { class: 'day ' + ink(date) },
    h('section', { class: 'leaf', 'aria-label': '날짜' },
      h('h1', {}, h("span", {}, `${y}년`, h("br"), `${m}월`), h('span', { class: 'num' }, String(n)), h('span', { class: 'wk' }, WK[weekday(date)])),
      data.figures?.length ? h('ul', { class: 'figs' }, data.figures.map(f => h('li', {}, h('span', {}, f.name), h('b', {}, f.value), h('i', { class: move(f) }, f.change)))) : null,
      h('div', { class: 'turn' },
        prev ? h('a', { href: '#/' + prev }, `← ${md(prev)}`) : h('span', {}, '여기가 첫 장이에요'),
        next ? h('a', { href: '#/' + next }, `${md(next)} →`) : null),
      monthView(date, days)),
    h('section', { 'aria-label': '이슈' }, h('div', { class: 'filter', role: 'group', 'aria-label': '분야' }, buttons), list));
}

async function termsView() {
  const all = await get('terms.json');
  const dl = h('dl'), none = h('p', { class: 'note' }, '찾는 용어가 아직 없어요.');
  const draw = q => {
    const hit = all.filter(t => (t.name + t.desc).toLowerCase().includes(q));
    dl.replaceChildren(...hit.map(t => h('div', {}, h('dt', {}, t.name), h('dd', {}, t.desc), h('dd', {}, h('a', { href: `#/${t.date}/${t.issue}` }, `${md(t.date)} 이슈에서 보기`)))));
    dl.hidden = !hit.length; none.hidden = !!hit.length;
  };
  draw('');
  document.title = '용어장 · 하루 한 장';
  return h('section', { class: 'terms' }, h('h1', {}, `지금까지 나온 용어 ${all.length}개`),
    h('input', { type: 'search', placeholder: '용어 찾기', 'aria-label': '용어 찾기', oninput: e => draw(e.target.value.trim().toLowerCase()) }), dl, none);
}

let turn = 0;
async function route() {
  const me = ++turn;
  const [a, b] = location.hash.replace(/^#\/?/, '').split('/');
  document.querySelectorAll('[data-nav]').forEach(x => x.dataset.nav === (a === 'terms' ? 'terms' : 'day') ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  let view;
  try { view = a === 'terms' ? await termsView() : await dayView(a, b); }
  catch (e) { console.error(e); view = h('p', { class: 'note' }, '이슈를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'); }
  if (me !== turn) return;                                // 그사이 다른 화면으로 넘어갔으면 버린다
  app.replaceChildren(view);
  const target = b && document.getElementById(b);
  target ? target.scrollIntoView() : scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
