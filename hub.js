import { GAMES } from './js/games.js';
import * as backend from './js/backend.js';

const $ = id => document.getElementById(id);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- 계정 영역 ----------
function renderAccount() {
  const box = $('account');
  box.textContent = '';
  if (!backend.configured) return;
  const u = backend.user();
  if (u) {
    const me = el('button', 'chip who', `👤 ${u.nickname}`);
    me.type = 'button';
    me.title = '내 정보';
    me.onclick = openMe;
    box.append(me);
  } else {
    const b = el('button', 'chip dark', '로그인');
    b.type = 'button';
    b.onclick = () => openAuth('in');
    box.append(b);
  }
}

// ---------- 게임 목록 ----------
const bestEls = {};
function renderList() {
  const list = $('list');
  list.textContent = '';
  for (const g of GAMES) {
    const card = el('article', 'game');
    const thumb = el('div', 'thumb', g.emoji);
    thumb.style.background = g.color;
    const info = el('div', 'info');
    info.append(el('h3', '', g.name), el('p', '', g.desc));
    const best = el('div', 'best');
    bestEls[g.id] = best;
    info.append(best);
    const btns = el('div', 'btns');
    const play = el('a', 'play', '플레이');
    play.href = g.path;
    btns.append(play);
    if (backend.configured) {
      const r = el('button', 'rankbtn', '🏆 랭킹');
      r.type = 'button';
      r.onclick = () => openRank(g);
      btns.append(r);
    }
    info.append(btns);
    card.append(thumb, info);
    list.append(card);
  }
  refreshBest();
}
async function refreshBest() {
  for (const g of GAMES) {
    const b = bestEls[g.id];
    if (!b) continue;
    b.textContent = '';
    if (!backend.configured || !backend.user()) continue;
    try {
      const s = await backend.myBest(g.id);
      if (s != null) b.textContent = `내 최고 기록 ${s.toLocaleString()}점`;
    } catch {}
  }
}

// ---------- 로그인 / 회원가입 ----------
let mode = 'in';
function setMode(m) {
  mode = m;
  $('tab-in').classList.toggle('on', m === 'in');
  $('tab-up').classList.toggle('on', m === 'up');
  $('auth-title').textContent = m === 'in' ? '로그인' : '회원가입';
  $('auth-submit').textContent = m === 'in' ? '로그인' : '가입하기';
  $('nick-row').hidden = m === 'in';
  $('nick').required = m === 'up';
  $('pw').autocomplete = m === 'in' ? 'current-password' : 'new-password';
  $('auth-msg').textContent = '';
  $('auth-msg').className = 'msg';
}
function openAuth(m) {
  setMode(m);
  $('auth').hidden = false;
  setTimeout(() => (m === 'up' ? $('nick') : $('email')).focus(), 50);
}
for (const b of document.querySelectorAll('.sbtn')) {
  b.onclick = () => {
    const next = new URLSearchParams(location.search).get('next');
    backend.signInWithProvider(b.dataset.provider, next && /^games\/[\w\-./]*$/.test(next) && !next.includes('..') ? next : null);
  };
}
// ---------- 내 정보 (닉네임 변경 / 로그아웃 / 회원탈퇴) ----------
function openMe() {
  const u = backend.user();
  if (!u) return;
  $('me-nick').value = u.nickname;
  $('me-msg').textContent = ''; $('me-msg').className = 'msg';
  $('me-del-box').hidden = true; $('me-del').hidden = false;
  $('me').hidden = false;
}
$('me-form').onsubmit = async e => {
  e.preventDefault();
  const msg = $('me-msg'), btn = $('me-save');
  msg.className = 'msg'; msg.textContent = '';
  btn.disabled = true;
  try {
    const nick = await backend.updateNickname($('me-nick').value);
    $('me-nick').value = nick;
    msg.className = 'msg ok'; msg.textContent = '닉네임을 바꿨어요!';
    renderAccount(); refreshBest();
  } catch (err) { msg.textContent = err.message; }
  btn.disabled = false;
};
$('me-out').onclick = () => { backend.signOut(); $('me').hidden = true; toast('로그아웃했어요'); };
$('me-del').onclick = () => { $('me-del').hidden = true; $('me-del-box').hidden = false; };
$('me-del-no').onclick = () => { $('me-del-box').hidden = true; $('me-del').hidden = false; };
$('me-del-yes').onclick = async () => {
  const msg = $('me-msg'), btn = $('me-del-yes');
  btn.disabled = true; msg.className = 'msg'; msg.textContent = '';
  try {
    await backend.deleteAccount();
    $('me').hidden = true; toast('탈퇴했어요. 그동안 고마웠어요!');
  } catch (err) { msg.textContent = err.message; }
  btn.disabled = false;
};
$('tab-in').onclick = () => setMode('in');
$('tab-up').onclick = () => setMode('up');

$('auth-form').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('auth-msg'), btn = $('auth-submit');
  const email = $('email').value.trim(), pw = $('pw').value, nick = $('nick').value.trim();
  msg.className = 'msg'; msg.textContent = '';
  if (mode === 'up' && !nick) { msg.textContent = '닉네임을 입력해주세요.'; return; }
  btn.disabled = true;
  try {
    if (mode === 'up') {
      const r = await backend.signUp(email, pw, nick);
      if (r.needsConfirm) {
        msg.className = 'msg ok';
        msg.textContent = '확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해주세요.';
        setMode('in');
        msg.className = 'msg ok';
        msg.textContent = '확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해주세요.';
        return;
      }
      toast(`${nick}님, 가입을 환영해요! 🎉`);
    } else {
      await backend.signIn(email, pw);
      toast('로그인했어요');
    }
    $('auth').hidden = true;
    $('pw').value = '';
    const next = new URLSearchParams(location.search).get('next');
    if (next && /^games\/[\w\-./]*$/.test(next) && !next.includes('..')) location.href = next;  // 우리 게임 주소로만 이동
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// ---------- 랭킹 ----------
async function openRank(game) {
  $('rank-title').textContent = `${game.emoji} ${game.name} 랭킹`;
  const ol = $('rank-list'), msg = $('rank-msg');
  ol.textContent = ''; msg.className = 'msg'; msg.textContent = '불러오는 중…';
  $('rank').hidden = false;
  try {
    const rows = await backend.leaderboard(game.id, 20);
    msg.textContent = '';
    if (!rows.length) { msg.className = 'msg'; msg.style.color = '#8a7a70'; msg.textContent = '아직 기록이 없어요. 첫 번째 주인공이 되어보세요!'; return; }
    const me = backend.user();
    const medals = ['🥇', '🥈', '🥉'];
    rows.forEach((r, i) => {
      const li = el('li', me && r.user_id === me.id ? 'me' : '');
      li.append(el('span', 'pos', medals[i] || String(i + 1)), el('span', 'nm', r.nickname), el('span', 'sc', `${r.score.toLocaleString()}점`));
      ol.append(li);
    });
  } catch (err) {
    msg.textContent = err.message;
  }
}

// 닫기 (X 버튼, 바깥 클릭, ESC)
for (const m of document.querySelectorAll('.modal')) {
  m.addEventListener('click', e => { if (e.target === m || e.target.hasAttribute('data-close')) m.hidden = true; });
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('.modal').forEach(m => (m.hidden = true));
});

// ---------- 시작 ----------
// 카카오/구글 로그인에서 돌아온 경우 먼저 로그인 상태로 만든다
const oauth = backend.configured ? await backend.consumeOAuthRedirect() : null;
$('notice').hidden = backend.configured;
backend.onAuthChange(() => { renderAccount(); refreshBest(); });
renderAccount();
renderList();
if (oauth && oauth.ok) {
  toast('로그인했어요');
  let next = null;
  try { next = sessionStorage.getItem('gp-next'); sessionStorage.removeItem('gp-next'); } catch {}
  if (next && /^games\/[\w\-./]*$/.test(next) && !next.includes('..')) location.href = next;
} else if (oauth && oauth.error) {
  openAuth('in');
  $('auth-msg').textContent = oauth.error;
} else if (new URLSearchParams(location.search).get('login') && backend.configured && !backend.user()) {
  openAuth('in');
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
