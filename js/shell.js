// 모든 게임이 같이 쓰는 "게임 틀"
//  - 왼쪽 위 메뉴 버튼: 플레이 중엔 ⏸ 일시정지, 그 밖엔 ☰ 메뉴 (계속하기 · 다시 하기 · 소리 · 게임 목록)
//  - 탭을 떠나면 자동 일시정지, Esc / P 키로 멈추기
//  - 배경음악 + 효과음 음량 (sound.js 설정을 모든 게임이 공유)
//  - 레벨 시작 배너(이번 판 변수 안내), 결과 화면의 최고 기록 비교
// 게임 쪽에서는 init()을 한 번 부르고, 갱신 루프에서 paused()면 멈추기만 하면 된다.
import * as sound from './sound.js';
import { setPixelEmoji } from './space.js';
import * as buddy from './buddy.js';

const BEST = 'gp-best-v1';
let o = null, isPaused = false, menu, btn, countdownEl, resumeTimer = 0, wasPlaying = false;
const listeners = new Set();

export const paused = () => isPaused;
export const onPause = fn => { listeners.add(fn); return () => listeners.delete(fn); };

const ICON = {
  pause: '<svg viewBox="0 0 8 8" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="1" width="2" height="6" fill="currentColor"/><rect x="5" y="1" width="2" height="6" fill="currentColor"/></svg>',
  menu: '<svg viewBox="0 0 8 8" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="1" width="8" height="1.5" fill="currentColor"/><rect x="0" y="3.25" width="8" height="1.5" fill="currentColor"/><rect x="0" y="5.5" width="8" height="1.5" fill="currentColor"/></svg>',
};

export function init(opts) {
  o = { game: '', track: 'space', countdown: false, listUrl: '../../index.html', isPlaying: () => false, onRestart: null, restartLabel: '다시 하기', ...opts };
  // 예전 ← 버튼과 🔊 버튼은 메뉴 하나로 합친다
  const old = document.getElementById('back');
  btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'gp-menu'; btn.className = 'back gp-menu';
  btn.setAttribute('aria-label', '메뉴'); btn.innerHTML = ICON.menu;
  if (old) { old.hidden = true; old.after(btn); } else document.body.append(btn);
  if (o.inline) { btn.classList.add('inline'); o.inline.prepend(btn); }
  for (const m of document.querySelectorAll('.mute:not(.tool)')) m.hidden = true;

  menu = document.createElement('section');
  menu.id = 'gp-pause'; menu.className = 'overlay gp-pause'; menu.hidden = true;
  menu.innerHTML = `<div class="card gp-card" role="dialog" aria-modal="true" aria-labelledby="gp-title">
    <p class="gp-kicker">PAUSE</p>
    <h2 id="gp-title">잠깐 쉬는 중</h2>
    <p class="gp-info"></p>
    <button type="button" class="btn" data-a="resume">▶ 계속하기</button>
    <button type="button" class="btn ghost" data-a="restart">↺ ${o.restartLabel}</button>
    <div class="gp-sound">
      <label class="gp-row"><span>🎵 배경음악</span><input type="range" min="0" max="100" step="5" data-k="bgm" aria-label="배경음악 크기"><em></em></label>
      <label class="gp-row"><span>🔔 효과음</span><input type="range" min="0" max="100" step="5" data-k="sfx" aria-label="효과음 크기"><em></em></label>
      <button type="button" class="gp-mute" data-a="mute"></button>
      <button type="button" class="gp-mute gp-bud" data-a="buddy"></button>
    </div>
    <a class="btn ghost link" href="${o.listUrl}">게임 목록으로</a>
    <p class="gp-keys">⌨ Esc · P 키로도 멈추고 다시 할 수 있어요</p>
  </div>`;
  document.body.append(menu);
  countdownEl = document.createElement('div');
  countdownEl.className = 'gp-count'; countdownEl.hidden = true;
  document.body.append(countdownEl);

  for (const r of menu.querySelectorAll('input[type=range]')) {
    r.oninput = () => { sound.unlock(); sound.set({ [r.dataset.k]: r.value / 100, muted: false }); if (r.dataset.k === 'sfx') sound.play('tick'); };
  }
  menu.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'resume') resume();
    else if (a === 'restart') { closeMenu(); sound.play('click'); o.onRestart?.(); }
    else if (a === 'mute') { sound.unlock(); sound.toggleMute(); }
    else if (a === 'buddy') { buddy.setEnabled(!buddy.enabled()); sync(); sound.play('click'); }
    if (e.target === menu) resume();
  });
  sound.onChange(sync); sync();
  // 시작 카드에서도 소리를 바로 조절할 수 있게
  for (const card of document.querySelectorAll(o.soundIn || '#intro .card')) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'gp-snd'; b.textContent = '🔊 소리 설정';
    b.onclick = () => { sound.unlock(); open(); };
    card.append(b);
  }

  btn.onclick = () => { sound.unlock(); if (!menu.hidden) resume(); else open(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && o.isPlaying() && !isPaused) pause(); });
  window.addEventListener('keydown', e => {
    const k = e.key;
    if ((k === 'Escape' || k === 'p' || k === 'P' || k === 'ㅔ') && !e.repeat) {
      if (!menu.hidden) { e.preventDefault(); e.stopImmediatePropagation(); resume(); return; }
      if (o.isPlaying()) { e.preventDefault(); e.stopImmediatePropagation(); pause(); return; }
    }
    if (isPaused) e.stopImmediatePropagation();   // 멈춘 동안 게임은 키를 못 받는다
  }, true);
  // 첫 터치에 소리 장치를 깨우고 배경음악 시작
  const wake = () => { sound.unlock(); if (o.track) sound.music(true, o.track); };
  document.addEventListener('pointerdown', wake, { once: true, capture: true });
  document.addEventListener('keydown', wake, { once: true, capture: true });
  setInterval(refreshIcon, 250); refreshIcon();
  // 옷장에서 꾸민 내 캐릭터가 구석에서 같이 논다 (게임이 buddy:false 면 안 나옴)
  if (o.buddy !== false) buddy.mount({ corner: o.buddy || 'bl' });
  // 시작 카드의 '이렇게 해요' 그림을 도트로
  for (const el of document.querySelectorAll('.howto i')) setPixelEmoji(el, el.textContent.trim(), 34);
}

function refreshIcon() {
  const play = o.isPlaying() || isPaused;
  const now = o.isPlaying();
  if (now && !wasPlaying && !isPaused) buddy.cheer('start');
  wasPlaying = now;
  const want = play ? 'pause' : 'menu';
  if (btn.dataset.icon !== want) { btn.dataset.icon = want; btn.innerHTML = ICON[want]; btn.setAttribute('aria-label', play ? '일시정지' : '메뉴'); btn.title = play ? '일시정지 (Esc)' : '메뉴'; }
}

function sync() {
  if (!menu) return;
  const s = sound.settings();
  for (const r of menu.querySelectorAll('input[type=range]')) {
    const v = Math.round(s[r.dataset.k] * 100);
    r.value = v; r.style.setProperty('--v', v + '%'); r.nextElementSibling.textContent = s.muted ? 'OFF' : v;
  }
  const m = menu.querySelector('.gp-mute');
  m.textContent = s.muted ? '🔇 소리 꺼짐 · 눌러서 켜기' : '🔊 소리 켜짐 · 눌러서 끄기';
  m.classList.toggle('off', s.muted);
  const bd = menu.querySelector('.gp-bud');
  if (bd) { const on = buddy.enabled(); bd.textContent = on ? '🐾 내 캐릭터 보임 · 눌러서 숨기기' : '🐾 내 캐릭터 숨김 · 눌러서 보이기'; bd.classList.toggle('off', !on); }
}

function open() {
  if (o.isPlaying()) return pause();
  // 플레이 중이 아닐 때: 소리 설정과 목록 이동만
  menu.querySelector('.gp-kicker').textContent = 'MENU';
  menu.querySelector('#gp-title').textContent = '설정';
  menu.querySelector('.gp-info').textContent = '';
  menu.querySelector('[data-a=resume]').textContent = '✕ 닫기';
  menu.querySelector('[data-a=restart]').hidden = true;
  show();
}

function show() {
  sync(); menu.hidden = false; sound.play('click');
  menu.querySelector('[data-a=resume]').focus({ preventScroll: true });
}
function closeMenu() {
  menu.hidden = true; clearTimeout(resumeTimer); countdownEl.hidden = true;
  if (isPaused) { isPaused = false; sound.hold(false); for (const fn of listeners) fn(false); }
}

export function pause(info) {
  if (!o) return;
  if (isPaused) { if (menu.hidden) { clearTimeout(resumeTimer); countdownEl.hidden = true; show(); } return; }
  isPaused = true; sound.hold(true);
  for (const fn of listeners) fn(true);
  menu.querySelector('.gp-kicker').textContent = 'PAUSE';
  menu.querySelector('#gp-title').textContent = '잠깐 쉬는 중';
  menu.querySelector('.gp-info').textContent = info || (o.info ? o.info() : '');
  menu.querySelector('[data-a=resume]').textContent = '▶ 계속하기';
  menu.querySelector('[data-a=restart]').hidden = !o.onRestart;
  refreshIcon(); show();
}

export function resume() {
  if (!isPaused) { menu.hidden = true; sound.play('click'); return; }
  menu.hidden = true; sound.play('click');
  if (!o.countdown) return closeMenu();
  // 손을 다시 올릴 시간: 3 · 2 · 1
  let n = 3;
  const tick = () => {
    if (n === 0) { closeMenu(); return; }
    countdownEl.hidden = false; countdownEl.textContent = n;
    countdownEl.classList.remove('go'); void countdownEl.offsetWidth; countdownEl.classList.add('go');
    sound.play('tick'); n--; resumeTimer = setTimeout(tick, 420);
  };
  tick();
}

// 화면 가운데에 잠깐 떴다 사라지는 안내 (레벨 시작, 이번 판 변수, 피버 등). 눌러도 게임을 막지 않는다.
let bannerEl = null, bannerT = 0;
export function banner(title, sub = '', { kicker = '', color = '', ms = 2200 } = {}) {
  if (!bannerEl) { bannerEl = document.createElement('div'); bannerEl.className = 'gp-banner'; bannerEl.setAttribute('role', 'status'); document.body.append(bannerEl); }
  bannerEl.innerHTML = `${kicker ? `<small></small>` : ''}<strong></strong>${sub ? '<span></span>' : ''}`;
  if (kicker) bannerEl.querySelector('small').textContent = kicker;
  bannerEl.querySelector('strong').textContent = title;
  if (sub) bannerEl.querySelector('span').textContent = sub;
  bannerEl.style.setProperty('--bc', color || 'var(--yel)');
  bannerEl.classList.remove('show'); void bannerEl.offsetWidth; bannerEl.classList.add('show');
  clearTimeout(bannerT); bannerT = setTimeout(() => bannerEl.classList.remove('show'), ms);
}

// 결과 화면: 이 기기에서의 최고 기록과 비교해 보여준다. el 안에 한 줄을 붙인다.
export function best(score, el, { unit = '점', lowerIsBetter = false } = {}) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(BEST) || '{}') || {}; } catch {}
  const prev = all[o.game];
  const isNew = score > 0 && (prev == null || (lowerIsBetter ? score < prev : score > prev));
  if (isNew) { all[o.game] = score; try { localStorage.setItem(BEST, JSON.stringify(all)); } catch {} }
  if (el) {
    el.querySelector('.gp-best')?.remove();
    const d = document.createElement('div');
    d.className = 'gp-best' + (isNew ? ' new' : '');
    const fmt = v => Number(v).toLocaleString() + unit;
    if (isNew && prev != null) d.innerHTML = `<b>🏆 NEW RECORD!</b> <span>이전 최고 ${fmt(prev)}</span>`;
    else if (isNew) d.innerHTML = `<b>🏆 첫 기록!</b> <span>${fmt(score)}</span>`;
    else d.innerHTML = `<span>내 최고 기록 ${fmt(prev)}</span> <span class="gap">${lowerIsBetter ? '' : `· ${fmt(prev - score)} 모자라요`}</span>`;
    el.append(d);
    if (isNew) setTimeout(() => sound.play('achieve'), 500);
  }
  return { prev, isNew };
}
export function bestOf(game) { try { return (JSON.parse(localStorage.getItem(BEST) || '{}') || {})[game ?? o?.game]; } catch { return undefined; } }

// 레벨마다 하나씩 뽑는 "이번 판 변수": 처음 몇 판은 쉬운 것만, 같은 게 연달아 나오지 않게
let lastMod = '';
export function pickMod(list, level, { from = 2 } = {}) {
  if (level < from) return null;
  const pool = list.filter(m => (m.min ?? 0) <= level && m.id !== lastMod);
  if (!pool.length) return null;
  const tot = pool.reduce((s, m) => s + (m.w ?? 1), 0);
  let r = Math.random() * tot, pick = pool[0];
  for (const m of pool) { r -= m.w ?? 1; if (r <= 0) { pick = m; break; } }
  lastMod = pick.id;
  return pick;
}
export function showMod(mod, level) {
  if (!mod) return;
  banner(`${mod.icon} ${mod.name}`, mod.desc, { kicker: `LV.${String(level).padStart(2, '0')} · 이번 판 변수`, color: mod.color, ms: 2600 });
}
