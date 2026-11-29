import { GAMES } from './js/games.js';
import * as backend from './js/backend.js';
import { GOOGLE_CLIENT_ID } from './js/config.js';
import * as profile from './js/profile.js';
import { COLORS, ITEMS, drawAvatar, avatarURL } from './js/avatar.js';
import { drawSpace, drawOrbiters, drawFlyers, emojiSprite, C } from './js/space.js';
import * as sound from './js/sound.js';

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
    const me = el('button', 'chip who', u.nickname);
    me.type = 'button';
    me.title = '내 정보';
    me.onclick = openMe;
    const out = el('button', 'chip out', '로그아웃');
    out.type = 'button';
    out.onclick = () => { backend.signOut(); toast('로그아웃했어요'); };
    box.append(me, out);
  } else {
    const b = el('button', 'chip dark', '로그인');
    b.type = 'button';
    b.onclick = () => openAuth('in');
    box.append(b);
  }
}

// ---------- 게임 목록 ----------
const bestEls = {};
// 카드에 붙는 짧은 특징 표시
const TAGS = {
  pig: ['액션', '🎲 매 판 변수', '업그레이드'], sewing: ['손맛', '🎲 매 판 변수', '콤보'], carpet: ['액션', '🎲 매 판 변수', '보물'],
  escape: ['추리', '📅 매일 새 방'], bungeo: ['장사', '🎲 매 판 변수', 'VIP 손님'], symmetry: ['퍼즐', '🎲 매 판 변수'],
  devil: ['플랫폼', '킹받음 주의'], twist: ['발상 전환', '31문제', '📅 데일리'],
  stop10: ['타이밍', '0.01초', '방해꾼 12종'], order: ['반응속도', '🎲 매 판 변수', '낚시 주의'],
  tower: ['균형', '무한 쌓기', '🎲 매 판 변수'], runaway: ['킹받음 주의', '신청서 8장', '🎲 매 판 변수'],
  ports: ['공부', '간격 반복', '⚡ 타임어택'],
  pottery: ['손맛', '물레', '🎲 매 판 변수'],
  office: ['청소', '도구 3종', '🎲 매 판 변수'],
};
const localBest = id => { try { return (JSON.parse(localStorage.getItem('gp-best-v1') || '{}') || {})[id]; } catch { return undefined; } };
// ---------- 즐겨찾기: 별 누른 게임이 목록 맨 위로 (이 기기에 저장) ----------
const FAV = 'gp-fav-v1';
const favs = () => { try { const a = JSON.parse(localStorage.getItem(FAV) || '[]'); return Array.isArray(a) ? a.filter(id => GAMES.some(g => g.id === id)) : []; } catch { return []; } };
const setFavs = a => { try { localStorage.setItem(FAV, JSON.stringify(a)); } catch {} };
function toggleFav(g) {
  const a = favs(), i = a.indexOf(g.id);
  if (i >= 0) { a.splice(i, 1); toast(`${g.name} 즐겨찾기를 뺐어요`); }
  else { a.push(g.id); toast(`⭐ 즐겨찾기 완료! ${g.name} 맨 위로`); }
  setFavs(a);
  renderList();
  // 방금 누른 카드가 화면에서 사라지지 않게 따라가 보여주기
  requestAnimationFrame(() => document.querySelector(`.game[data-id="${g.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
}
function renderList() {
  const list = $('list');
  list.textContent = '';
  const fav = favs();
  const ordered = [...fav.map(id => GAMES.find(g => g.id === id)), ...GAMES.filter(g => !fav.includes(g.id))];
  if (fav.length) list.append(el('div', 'fav-h', `⭐ 즐겨찾기 ${fav.length}개`));
  ordered.forEach((g, n) => {
    if (fav.length && n === fav.length) list.append(el('div', 'fav-h rest', '전체 게임'));
    const isFav = fav.includes(g.id);
    const card = el('article', 'game' + (isFav ? ' fav' : ''));
    card.dataset.id = g.id;
    const star = el('button', 'favbtn' + (isFav ? ' on' : ''), isFav ? '★' : '☆');
    star.type = 'button';
    star.setAttribute('aria-pressed', String(isFav));
    star.setAttribute('aria-label', `${g.name} 즐겨찾기 ${isFav ? '빼기' : '하기'}`);
    star.title = isFav ? '즐겨찾기 빼기' : '즐겨찾기 (맨 위로)';
    star.onclick = () => toggleFav(g);
    card.append(star);
    const thumb = el('div', 'thumb');
    const pic = document.createElement('img');
    pic.alt = g.emoji; pic.className = 'pix';
    try { pic.src = emojiSprite(g.emoji, 16).toDataURL(); } catch { thumb.textContent = g.emoji; }
    thumb.append(pic);
    thumb.style.background = g.color;
    const info = el('div', 'info');
    info.append(el('h3', '', g.name), el('p', '', g.desc));
    const tags = el('div', 'gtags');
    for (const tg of TAGS[g.id] || []) tags.append(el('span', 'gtag', tg));
    if (tags.childNodes.length) info.append(tags);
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
  });
  refreshBest();
}
async function refreshBest() {
  for (const g of GAMES) {
    const b = bestEls[g.id];
    if (!b) continue;
    const lb = localBest(g.id);
    b.textContent = lb ? `이 기기 최고 ${lb.toLocaleString()}점` : '';
    if (!backend.configured || !backend.user()) continue;
    try {
      const s = await backend.myBest(g.id);
      if (s != null) b.textContent = `내 최고 기록 ${Math.max(s, lb || 0).toLocaleString()}점`;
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
// ---------- 구글 로그인 (구글 공식 버튼: 로그인 창에 Supabase 주소 대신 이 사이트가 보인다) ----------
const safeNext = () => {
  const n = new URLSearchParams(location.search).get('next');
  return n && /^games\/[\w\-./]*$/.test(n) && !n.includes('..') ? n : null;
};
async function setupGoogle() {
  if (!GOOGLE_CLIENT_ID || !backend.configured) return;
  const raw = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(hashBuf), b => b.toString(16).padStart(2, '0')).join('');
  await new Promise((ok, bad) => {
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = ok; sc.onerror = bad;
    document.head.append(sc);
  });
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID, nonce: hashed, use_fedcm_for_button: true,
    callback: async res => {
      try {
        await backend.signInWithIdToken('google', res.credential, raw);
        $('auth').hidden = true; toast('로그인했어요');
        const n = safeNext(); if (n) location.href = n;
      } catch (err) { $('auth-msg').textContent = err.message; }
    },
  });
  const box = $('gsi');
  google.accounts.id.renderButton(box, { theme: 'filled_black', size: 'large', shape: 'rectangular', text: 'continue_with', locale: 'ko', width: Math.min(360, box.parentElement.clientWidth || 320) });
  box.hidden = false;
  document.querySelector('.sbtn.google').hidden = true;
}
setupGoogle().catch(() => {});   // 실패하면 기존 방식(리다이렉트) 버튼이 그대로 남는다

// ---------- 내 정보 (닉네임 변경 / 로그아웃 / 회원탈퇴) ----------
function openMe() {
  const u = backend.user();
  if (!u) return;
  renderAnalysis($('me-ana'));
  $('me-nick').value = u.nickname;
  $('me-msg').textContent = ''; $('me-msg').className = 'msg';
  $('me-del-box').hidden = true; $('me-del').hidden = false;
  $('me').hidden = false;
  renderMyFriends();
}
$('me-form').onsubmit = async e => {
  e.preventDefault();
  const msg = $('me-msg'), btn = $('me-save');
  msg.className = 'msg'; msg.textContent = '';
  btn.disabled = true;
  try {
    const { nick, synced } = await backend.updateNickname($('me-nick').value);
    $('me-nick').value = nick;
    msg.className = synced ? 'msg ok' : 'msg';
    msg.textContent = synced ? '닉네임을 바꿨어요! 랭킹 이름도 같이 바뀌었어요.' : '닉네임은 바꿨지만 랭킹 이름은 아직 그대로예요. (Supabase에 docs/supabase-nickname.sql 실행이 필요해요)';
    renderAccount(); refreshBest(); profile.save(profile.load());   // 공개 프로필 닉네임도 같이
  } catch (err) { msg.textContent = err.message; }
  btn.disabled = false;
};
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
let rankGame = null, rankTab = 'all';
async function openRank(game) {
  rankGame = game; rankTab = 'all';
  $('rank-title').textContent = `${game.emoji} ${game.name} 랭킹`;
  $('rank-tabs').hidden = !backend.user();
  $('rank').hidden = false;
  renderRank();
}
for (const b of $('rank-tabs').children) b.onclick = () => { rankTab = b.dataset.tab; renderRank(); };
async function renderRank() {
  const game = rankGame, ol = $('rank-list'), msg = $('rank-msg');
  for (const b of $('rank-tabs').children) b.classList.toggle('on', b.dataset.tab === rankTab);
  ol.textContent = ''; msg.className = 'msg'; msg.style.color = ''; msg.textContent = '불러오는 중…';
  try {
    const me = backend.user();
    let rows;
    if (rankTab === 'friends') {
      const fs = await backend.friendState();
      rows = await backend.leaderboardFor(game.id, [...fs.mine, me.id]);
      if (!fs.mine.size) { msg.style.color = '#8a7a70'; msg.textContent = '아직 친구가 없어요. 전체 랭킹에서 이름을 눌러 친구를 추가해보세요!'; }
      else msg.textContent = '';
    } else {
      rows = await backend.leaderboard(game.id, 20);
      msg.textContent = '';
    }
    if (game !== rankGame) return;
    if (!rows.length) { if (!msg.textContent) { msg.style.color = '#8a7a70'; msg.textContent = '아직 기록이 없어요. 첫 번째 주인공이 되어보세요!'; } return; }
    const medals = ['🥇', '🥈', '🥉'];
    rows.forEach((r, i) => {
      const li = el('li', 'click' + (me && r.user_id === me.id ? ' me' : ''));
      li.append(el('span', 'pos', medals[i] || String(i + 1)), el('span', 'nm', r.nickname), el('span', 'sc', `${r.score.toLocaleString()}점`));
      li.tabIndex = 0; li.setAttribute('role', 'button');
      li.onclick = () => openUser(r.user_id, r.nickname);
      li.onkeydown = e => { if (e.key === 'Enter') li.onclick(); };
      ol.append(li);
    });
  } catch (err) {
    msg.style.color = ''; msg.textContent = err.message;
  }
}

// ---------- 다른 사용자 프로필 + 친구 추가 ----------
const GAME_BY_ID = Object.fromEntries(GAMES.map(g => [g.id, g]));
let userOpen = null, userLook = null;
async function openUser(uid, nickname) {
  userOpen = uid;
  const me = backend.user(), isMe = me && me.id === uid;
  $('user-name').textContent = nickname || '플레이어';
  $('user-tag').textContent = isMe ? '나' : '';
  $('user-type').textContent = ''; $('user-stats').textContent = '';
  $('user-av').src = avatarURL({ color: 'pink' }, 5);
  $('user-bests').textContent = ''; $('user-msg').textContent = '';
  $('user-friend').hidden = true; $('user-chat').hidden = true; userLook = null;
  $('user').hidden = false;
  const [prof, bests] = await Promise.all([backend.getProfile(uid), backend.userBests(uid).catch(() => [])]);
  if (userOpen !== uid) return;
  if (prof) {
    $('user-name').textContent = prof.nickname || nickname;
    if (prof.look && Object.keys(prof.look).length) { $('user-av').src = avatarURL(prof.look, 5); userLook = prof.look; }
    const s = prof.summary || {};
    if (s.title) $('user-type').textContent = s.title;
    if (s.why) $('user-type').title = s.why;
    if (s.plays) $('user-stats').textContent = `총 ${s.plays}판 · 클리어 ${s.clears || 0}번 · 최고 Lv.${s.best || 0}${s.fav ? ` · 최애 게임: ${s.fav}` : ''}`;
  }
  const ol = $('user-bests');
  if (!bests.length) ol.append(el('li', '', '아직 기록이 없어요'));
  for (const b of bests.sort((a, c) => c.score - a.score)) {
    const g = GAME_BY_ID[b.game];
    const li = el('li');
    li.append(el('span', 'pos', g ? g.emoji : '🎮'), el('span', 'nm', g ? g.name : b.game), el('span', 'sc', `${b.score.toLocaleString()}점`));
    ol.append(li);
  }
  if (!me || isMe) { if (!me) { $('user-msg').className = 'msg'; $('user-msg').style.color = '#8a7a70'; $('user-msg').textContent = '로그인하면 친구로 추가할 수 있어요'; } return; }
  try { renderFriendBtn(uid, await backend.friendState()); }
  catch (err) { $('user-msg').className = 'msg'; $('user-msg').style.color = ''; $('user-msg').textContent = err.message; }
}
function renderFriendBtn(uid, fs) {
  const btn = $('user-friend'), mine = fs.mine.has(uid), fan = fs.fans.has(uid);
  $('user-tag').textContent = mine && fan ? '💞 서로 친구' : mine ? '👥 내 친구' : fan ? '나를 친구로 추가했어요' : '';
  btn.hidden = false; btn.disabled = false;
  btn.className = mine ? 'plain' : 'primary';
  btn.textContent = mine ? '친구 끊기' : fan ? '👥 나도 친구 추가' : '👥 친구 추가';
  const chat = $('user-chat');
  chat.hidden = !(mine && fan);
  chat.onclick = () => { $('user').hidden = true; openChat(uid, { user_id: uid, nickname: $('user-name').textContent, look: userLook }); };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      if (mine) { await backend.removeFriend(uid); fs.mine.delete(uid); toast('친구를 끊었어요'); }
      else { await backend.addFriend(uid); fs.mine.add(uid); toast(fs.fans.has(uid) ? '이제 서로 친구예요! 💞' : '친구로 추가했어요!'); }
      renderFriendBtn(uid, fs);
      if (!$('rank').hidden && rankTab === 'friends') renderRank();
      if (!$('me').hidden) renderMyFriends();
      if (!$('friends').hidden) renderFriendList();
    } catch (err) { $('user-msg').className = 'msg'; $('user-msg').style.color = ''; $('user-msg').textContent = err.message; btn.disabled = false; }
  };
}
async function renderMyFriends() {
  const ol = $('me-friends'), msg = $('me-friends-msg');
  ol.textContent = '';
  try {
    const fs = await backend.friendState();
    if (!fs.mine.size) { msg.textContent = '랭킹에서 이름을 누르면 친구로 추가할 수 있어요'; return; }
    msg.textContent = '';
    const profs = await Promise.all([...fs.mine].map(id => backend.getProfile(id).then(p => p || { user_id: id, nickname: '플레이어' })));
    for (const p of profs) {
      const li = el('li', 'click');
      const img = document.createElement('img'); img.className = 'mini-av'; img.alt = '';
      img.src = avatarURL(p.look && Object.keys(p.look).length ? p.look : { color: 'pink' }, 2);
      li.append(img, el('span', 'nm', p.nickname), el('span', 'sc', fs.fans.has(p.user_id) ? '💞' : ''));
      li.onclick = () => openUser(p.user_id, p.nickname);
      ol.append(li);
    }
  } catch (err) { msg.textContent = err.message; }
}


// ---------- 친구 목록 · 쪽지함 · 대화 ----------
const avOf = p => avatarURL(p && p.look && Object.keys(p.look).length ? p.look : { color: 'pink' }, 2);
const ago = iso => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return '방금'; if (s < 3600) return `${Math.floor(s / 60)}분 전`; if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`;
};
let frTab = 'list', frState = null, chatWith = null, chatTimer = 0;
let lastUnread = -1;
function setUnread(n) {
  n = Math.max(0, n | 0);
  for (const id of ['unread', 'unread2']) { const b = $(id); if (!b) continue; b.hidden = !n; b.textContent = n > 9 ? '9+' : n; }
  // 쪽지함 버튼이 반짝이고 'NEW 쪽지 N개' 글자가 붙는다
  const btn = $('open-friends');
  if (btn) {
    btn.classList.toggle('has-new', n > 0);
    btn.setAttribute('aria-label', n ? `친구 · 쪽지함, 안 읽은 쪽지 ${n}개` : '친구 · 쪽지함');
  }
  // 홈 화면에 설치한 앱이면 아이콘에도 숫자
  try { if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch {}
  // 새로 늘었을 때만 알림 (처음 열었을 때도 안 읽은 게 있으면 한 번)
  if (n > 0 && n > lastUnread && !(chatWith && !$('chat')?.hidden)) {
    toast(lastUnread < 0 ? `💌 안 읽은 쪽지가 ${n}개 있어요!` : '💌 새 쪽지가 왔어요!');
    try { sound.play('star'); } catch {}
  }
  lastUnread = n;
}
async function refreshUnread() {
  if (!backend.configured || !backend.user()) { lastUnread = -1; setUnread(0); return; }
  try { setUnread(await backend.unreadCount()); } catch {}
}
function openFriends(tab = 'list') {
  if (!backend.configured) { toast('서버 설정 전이라 친구 기능이 꺼져 있어요'); return; }
  if (!backend.user()) { toast('로그인하면 친구와 쪽지를 쓸 수 있어요'); openAuth('in'); return; }
  $('friends').hidden = false;
  showFrTab(tab);
}
function showFrTab(tab) {
  frTab = tab;
  for (const b of document.querySelectorAll('#fr-tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
  $('fr-list-pane').hidden = tab !== 'list'; $('fr-inbox-pane').hidden = tab !== 'inbox';
  if (tab === 'list') renderFriendList(); else renderInbox();
}
for (const b of document.querySelectorAll('#fr-tabs button')) b.onclick = () => showFrTab(b.dataset.tab);

function friendRow(p, fs, { found = false } = {}) {
  const id = p.user_id, mine = fs.mine.has(id), fan = fs.fans.has(id), mutual = mine && fan;
  const li = el('li', 'fr-row');
  const img = document.createElement('img'); img.className = 'mini-av'; img.alt = ''; img.src = avOf(p);
  const who = el('button', 'fr-who'); who.type = 'button';
  who.append(el('span', 'nm', p.nickname || '플레이어'), el('small', 'fr-tag', mutual ? '💞 서로 친구' : mine ? '내가 추가함 · 상대가 추가하면 쪽지 가능' : fan ? '나를 친구로 추가했어요' : ''));
  who.onclick = () => openUser(id, p.nickname);
  li.append(img, who);
  const me = backend.user();
  if (me && id === me.id) { li.append(el('small', 'fr-tag', '나')); return li; }
  if (mutual) {
    const c = el('button', 'fr-act', '💌'); c.type = 'button'; c.title = '쪽지 보내기'; c.setAttribute('aria-label', `${p.nickname}에게 쪽지`);
    c.onclick = () => openChat(id, p);
    li.append(c);
  } else if (!mine) {
    const a = el('button', 'fr-act add', fan ? '나도 추가' : '추가'); a.type = 'button';
    a.onclick = async () => {
      a.disabled = true;
      try { await backend.addFriend(id); fs.mine.add(id); toast(fs.fans.has(id) ? '이제 서로 친구예요! 💞 쪽지를 보낼 수 있어요' : '친구로 추가했어요! 상대도 추가하면 쪽지를 주고받을 수 있어요'); renderFriendList(); }
      catch (err) { toast(err.message); a.disabled = false; }
    };
    li.append(a);
  }
  return li;
}
async function renderFriendList() {
  const ol = $('fr-list'), msg = $('fr-msg');
  ol.textContent = ''; msg.textContent = '불러오는 중…';
  try {
    const fs = frState = await backend.friendState();
    const ids = [...new Set([...fs.mine, ...fs.fans])];
    if (!ids.length) { msg.textContent = '아직 친구가 없어요. 위에서 닉네임으로 찾거나, 랭킹에서 이름을 눌러 추가해 보세요.'; return; }
    const profs = await backend.profilesOf(ids), byId = Object.fromEntries(profs.map(p => [p.user_id, p]));
    const rank = id => (fs.mine.has(id) && fs.fans.has(id) ? 0 : fs.fans.has(id) ? 1 : 2);
    ids.sort((a, b) => rank(a) - rank(b) || (byId[a]?.nickname || '').localeCompare(byId[b]?.nickname || ''));
    for (const id of ids) ol.append(friendRow(byId[id] || { user_id: id, nickname: '플레이어' }, fs));
    const mutualN = ids.filter(id => rank(id) === 0).length;
    msg.textContent = `친구 ${ids.length}명 · 서로 친구 ${mutualN}명 (💌 서로 친구에게만 쪽지를 보낼 수 있어요)`;
  } catch (err) { msg.textContent = err.message; }
}
$('fr-search').onsubmit = async e => {
  e.preventDefault();
  const ol = $('fr-found'), q = $('fr-q').value.trim();
  ol.textContent = ''; ol.hidden = !q;
  if (!q) return;
  ol.append(el('li', 'hint', '찾는 중…'));
  try {
    const [rows, fs] = await Promise.all([backend.searchProfiles(q), frState ? Promise.resolve(frState) : backend.friendState()]);
    frState = fs; ol.textContent = '';
    if (!rows.length) { ol.append(el('li', 'hint', `"${q}" 닉네임을 찾지 못했어요`)); return; }
    for (const p of rows) ol.append(friendRow(p, fs, { found: true }));
  } catch (err) { ol.textContent = ''; ol.append(el('li', 'hint', err.message)); }
};

async function renderInbox() {
  const ol = $('fr-inbox'), msg = $('fr-inbox-msg'), me = backend.user();
  ol.textContent = ''; msg.textContent = '불러오는 중…';
  try {
    const all = await backend.myMessages();
    const conv = new Map();                     // 친구별 가장 최근 쪽지 + 안 읽은 수
    for (const m of all) {
      const other = m.sender_id === me.id ? m.receiver_id : m.sender_id;
      if (!conv.has(other)) conv.set(other, { last: m, unread: 0 });
      if (m.receiver_id === me.id && !m.read_at) conv.get(other).unread++;
    }
    if (!conv.size) { msg.textContent = '아직 쪽지가 없어요. 친구 목록에서 💌를 눌러 먼저 보내 보세요!'; setUnread(0); return; }
    msg.textContent = '';
    const profs = await backend.profilesOf([...conv.keys()]), byId = Object.fromEntries(profs.map(p => [p.user_id, p]));
    let total = 0;
    for (const [id, c] of conv) {
      const p = byId[id] || { user_id: id, nickname: '플레이어' };
      total += c.unread;
      const li = el('li', 'fr-row click' + (c.unread ? ' unread' : ''));
      const img = document.createElement('img'); img.className = 'mini-av'; img.alt = ''; img.src = avOf(p);
      const mid = el('div', 'fr-who');
      mid.append(el('span', 'nm', p.nickname), el('small', 'fr-prev', (c.last.sender_id === me.id ? '나: ' : '') + c.last.body));
      const right = el('div', 'fr-meta');
      right.append(el('small', '', ago(c.last.created_at)));
      if (c.unread) right.append(el('b', 'badge', c.unread > 9 ? '9+' : String(c.unread)));
      li.append(img, mid, right);
      li.onclick = () => openChat(id, p);
      ol.append(li);
    }
    setUnread(total);
  } catch (err) { msg.textContent = err.message; }
}

async function openChat(fid, p) {
  chatWith = fid;
  $('chat-name').textContent = p?.nickname || '친구';
  $('chat-av').src = avOf(p);
  $('chat-msg').textContent = ''; $('chat-text').value = '';
  $('chat-log').textContent = '';
  $('chat').hidden = false;
  await loadChat(true);
  clearInterval(chatTimer);
  chatTimer = setInterval(() => { if ($('chat').hidden) { clearInterval(chatTimer); return; } if (!document.hidden) loadChat(false); }, 8000);
  setTimeout(() => $('chat-text').focus({ preventScroll: true }), 50);
}
let chatLastId = 0;
async function loadChat(first) {
  const fid = chatWith, log = $('chat-log'), me = backend.user();
  try {
    const rows = await backend.conversation(fid);
    if (chatWith !== fid) return;
    const lastId = rows.length ? rows[rows.length - 1].id : 0;
    if (!first && lastId === chatLastId) return;
    chatLastId = lastId;
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    log.textContent = '';
    if (!rows.length) log.append(el('p', 'chat-empty', '첫 쪽지를 보내 보세요 👋'));
    let day = '';
    for (const m of rows) {
      const d = new Date(m.created_at), dd = `${d.getMonth() + 1}월 ${d.getDate()}일`;
      if (dd !== day) { day = dd; log.append(el('div', 'chat-day', dd)); }
      const mine = m.sender_id === me.id;
      const b = el('div', 'bubble' + (mine ? ' mine' : ''));
      b.append(el('span', 'txt', m.body), el('small', '', `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${mine && m.read_at ? ' · 읽음' : ''}`));
      log.append(b);
    }
    if (first || nearBottom) log.scrollTop = log.scrollHeight;
    if (rows.some(m => m.receiver_id === me.id && !m.read_at)) { await backend.markRead(fid); refreshUnread(); }
  } catch (err) { $('chat-msg').textContent = err.message; }
}
$('chat-form').onsubmit = async e => {
  e.preventDefault();
  const t = $('chat-text'), btn = $('chat-send'), msg = $('chat-msg');
  const text = t.value.trim();
  if (!text) return;
  btn.disabled = true; msg.textContent = '';
  try { await backend.sendMessage(chatWith, text); t.value = ''; await loadChat(true); }
  catch (err) { msg.textContent = err.message; }
  finally { btn.disabled = false; t.focus({ preventScroll: true }); }
};
$('chat-text').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('chat-form').requestSubmit(); } });
$('open-friends').onclick = () => openFriends($('unread').hidden ? 'list' : 'inbox');
refreshUnread();
setInterval(() => { if (!document.hidden) refreshUnread(); }, 20000);   // 20초마다 새 쪽지 확인
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshUnread(); });
addEventListener('focus', () => refreshUnread());
backend.onAuthChange(() => refreshUnread());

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
backend.onAuthChange(() => { renderAccount(); refreshBest(); healRankName(); });
// 예전에 닉네임을 바꿨는데 랭킹에 옛 이름이 남은 경우를 위해, 접속할 때 한 번 조용히 맞춰준다
function healRankName() {
  const u = backend.configured && backend.user();
  if (!u) return;
  const key = 'gp-rankname:' + u.id;
  try { if (sessionStorage.getItem(key) === u.nickname) return; } catch {}
  backend.syncRankName(u.nickname).then(ok => { if (ok) { try { sessionStorage.setItem(key, u.nickname); } catch {} refreshBest(); } }).catch(() => {});
}
healRankName();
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

// ---------- 내 캐릭터 / 상점 / 능력 분석 ----------
let me = profile.load();
function renderPanel() {
  me = profile.load();
  const u = backend.configured && backend.user();
  $('mp-name').textContent = u ? u.nickname : '게스트';
  $('mp-coins').textContent = me.coins.toLocaleString();
  const a = profile.analyze(me);
  $('mp-type').textContent = a.title;
  $('mp-plays').textContent = a.plays; $('mp-clears').textContent = a.clears; $('mp-best').textContent = a.best || 0;
}
function radarSVG(score) {
  const N = profile.AXES.length, R = 70, cx = 110, cy = 92;
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const ring = k => profile.AXES.map((_, i) => pt(i, R * k).map(v => v.toFixed(1)).join(',')).join(' ');
  const val = profile.AXES.map(([key], i) => pt(i, R * Math.max(0.06, score[key])).map(v => v.toFixed(1)).join(',')).join(' ');
  const labels = profile.AXES.map(([key, name], i) => { const [x, y] = pt(i, R + 16); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${name} ${Math.round(score[key] * 100)}</text>`; }).join('');
  return `<svg viewBox="0 0 220 190" class="radar" shape-rendering="crispEdges">${[1, .66, .33].map(k => `<polygon points="${ring(k)}" class="rg"/>`).join('')}<polygon points="${val}" class="rv"/>${labels}</svg>`;
}
function renderAnalysis(el) {
  const a = profile.analyze();
  el.innerHTML = `<div class="ana-type"></div><p class="ana-desc"></p>${radarSVG(a.score)}<p class="ana-stats"></p>`;
  el.querySelector('.ana-type').textContent = a.title;
  el.querySelector('.ana-desc').textContent = a.desc;
  el.querySelector('.ana-stats').textContent = `총 ${a.plays}판 · 클리어 ${a.clears}번 · 최고 Lv.${a.best || 0}${a.fav ? ` · 최애 게임: ${a.fav}` : ''}`;
}
let shopSlot = 'color', closetSlot = 'color', pendingBuy = null;
const ownedItem = (slot, id, info) => !id || info.price === 0 || me.owned.includes(`${slot}:${id}`);
const slotList = slot => slot === 'color' ? Object.entries(COLORS) : [[null, { name: '안 쓰기', price: 0 }], ...Object.entries(ITEMS[slot])];
// 상점: 사기만 한다. 산 물건은 옷장으로.
function renderShop() {
  me = profile.load();
  $('shop-coins').textContent = me.coins.toLocaleString();
  $('shop-preview').src = avatarURL(me.look, 5);
  for (const b of $('shop-tabs').children) b.classList.toggle('on', b.dataset.slot === shopSlot);
  const grid = $('shop-grid'); grid.textContent = '';
  for (const [id, info] of slotList(shopSlot)) {
    if (!id || info.price === 0) continue;
    const owned = ownedItem(shopSlot, id, info);
    const b = el('button', 'shop-item' + (owned ? ' own' : ''));
    b.type = 'button';
    const img = document.createElement('img'); img.alt = info.name;
    img.src = avatarURL({ ...me.look, [shopSlot]: id }, 3);
    b.append(img, el('span', 'si-name', info.name), el('span', 'si-price', owned ? '✔ 옷장에 있음' : `🪙 ${info.price}`));
    b.onclick = () => {
      const msg = $('shop-msg'); msg.className = 'msg'; msg.textContent = '';
      if (owned) { msg.className = 'msg ok'; msg.textContent = '이미 옷장에 있어요. 옷장에서 입어보세요!'; return; }
      if (me.coins < info.price) { msg.textContent = `코인이 ${info.price - me.coins}개 모자라요.`; return; }
      askBuy(shopSlot, id, info);
    };
    grid.append(b);
  }
}
function askBuy(slot, id, info) {
  pendingBuy = { slot, id, info };
  $('buy-img').src = avatarURL({ ...me.look, [slot]: id }, 4);
  $('buy-name').textContent = info.name;
  $('buy-price').textContent = `🪙 ${info.price} 코인`;
  $('buy-left').textContent = `사고 나면 ${(me.coins - info.price).toLocaleString()} 코인 남아요`;
  $('buy-ask').hidden = false;
}
$('buy-no').onclick = () => { pendingBuy = null; $('buy-ask').hidden = true; };
$('buy-yes').onclick = () => {
  if (!pendingBuy) return;
  const { slot, id, info } = pendingBuy; pendingBuy = null;
  $('buy-ask').hidden = true;
  const msg = $('shop-msg');
  try {
    profile.buy(slot, id);
    msg.className = 'msg ok'; msg.textContent = '';
    msg.append(`${info.name}을(를) 옷장에 넣었어요! `);
    const go = el('button', 'linkbtn', '옷장 열기 →'); go.type = 'button'; go.onclick = () => openCloset(slot); msg.append(go);
  } catch (err) { msg.className = 'msg'; msg.textContent = err.message; }
  renderShop(); renderPanel();
};
// 옷장: 갖고 있는 것만 보여주고 골라 입는다
function renderCloset() {
  me = profile.load();
  $('closet-preview').src = avatarURL(me.look, 5);
  for (const b of $('closet-tabs').children) b.classList.toggle('on', b.dataset.slot === closetSlot);
  const grid = $('closet-grid'); grid.textContent = '';
  let n = 0;
  for (const [id, info] of slotList(closetSlot)) {
    if (!id || !ownedItem(closetSlot, id, info)) continue;
    const on = (me.look[closetSlot] || null) === id;
    const isColor = closetSlot === 'color';
    const b = el('button', 'shop-item own' + (on ? ' on' : ''));
    b.type = 'button';
    const img = document.createElement('img'); img.alt = info.name;
    img.src = avatarURL({ ...me.look, [closetSlot]: id }, 3);
    b.append(img, el('span', 'si-name', info.name), el('span', 'si-price', on ? (isColor ? '입는 중' : '입는 중 · 벗기') : '입기'));
    // 한 번 누르면 입고, 입은 걸 다시 누르면 벗는다 (몸 색은 벗을 수 없음)
    b.onclick = () => {
      if (on && isColor) return;
      profile.wear(closetSlot, on ? null : id); renderCloset(); renderPanel();
    };
    grid.append(b); n++;
  }
  if (!n && closetSlot !== 'color') grid.append(el('p', 'hint empty', '아직 이 칸에 산 물건이 없어요. 상점에서 골라보세요!'));
}
function openCloset(slot) { if (slot) closetSlot = slot; renderCloset(); $('shop').hidden = true; $('closet').hidden = false; }
$('open-shop').onclick = () => { $('shop-msg').textContent = ''; renderShop(); $('closet').hidden = true; $('shop').hidden = false; };
$('open-closet').onclick = () => openCloset();
$('closet-to-shop').onclick = () => $('open-shop').onclick();
for (const b of $('closet-tabs').children) b.onclick = () => { closetSlot = b.dataset.slot; renderCloset(); };
$('open-ana').onclick = () => { renderAnalysis($('ana-body')); $('ana').hidden = false; };
for (const b of $('shop-tabs').children) b.onclick = () => { shopSlot = b.dataset.slot; renderShop(); };
renderPanel();
// 로그인 상태면 서버의 최신 옷장/코인을 받아와서 다시 그린다 (재배포·새 기기·저장소 초기화 후에도 유지)
const resync = () => profile.syncFromServer().then(ok => { if (!ok) return; renderPanel(); if (!$('closet').hidden) renderCloset(); if (!$('shop').hidden) renderShop(); });
resync();
backend.onAuthChange(u => { renderPanel(); if (u) resync(); });

// ---------- 움직이는 우주 배경 ----------
{
  const cv = $('bg'), bx = cv.getContext('2d');
  const av = $('avatar').getContext('2d');
  let BW = 0, BH = 0, last = performance.now(), tt = 0;
  const fit = () => {
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    BW = innerWidth; BH = innerHeight;
    cv.width = Math.round(BW * d); cv.height = Math.round(BH * d);
    bx.setTransform(d, 0, 0, d, 0, 0);
  };
  addEventListener('resize', fit); fit();
  const planets = [
    { x: 0.86, y: 0.17, r: 48, ax: 10, ay: 14, sp: 0.35, ph: 0, body: '#ff8a5c', shade: '#b8406a', ring: C.cyan },
    { x: 0.1, y: 0.55, r: 18, ax: 18, ay: 10, sp: 0.5, ph: 1, body: '#5ef2ff', shade: '#2a7fb8', ring: null },
    { x: 0.78, y: 0.62, r: 26, ax: 14, ay: 18, sp: 0.28, ph: 2, body: '#7dff8a', shade: '#2f9e6a', ring: C.mag },
    { x: 0.35, y: 0.9, r: 34, ax: 22, ay: 8, sp: 0.22, ph: 3, body: '#b18cff', shade: '#5b3bb8', ring: C.yel },
    { x: 0.55, y: 0.36, r: 10, ax: 30, ay: 12, sp: 0.6, ph: 4, body: '#ffe14d', shade: '#c08a1a', ring: null },
  ];
  const frame = now => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now; tt += dt;
    if (!document.hidden) {
      drawSpace(bx, BW, BH, tt, dt, { shootEvery: 1.4 });
      drawOrbiters(bx, BW, BH, tt, planets);
      drawFlyers(bx, BW, BH, tt, dt, 7);
      av.clearRect(0, 0, 192, 192);
      av.fillStyle = 'rgba(0,0,0,.35)'; av.fillRect(56, 168, 80, 8);
      drawAvatar(av, me.look, 96, 92, 7, tt);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------- 창이 열리면 뒤 화면 스크롤 잠그기 ----------
// iOS 사파리는 overflow:hidden만으로는 뒤가 움직여서, body를 그 자리에 고정했다가 닫을 때 원래 위치로 돌려놓는다.
{
  let lockedY = null;
  const sync = () => {
    const open = [...document.querySelectorAll('.modal')].some(m => !m.hidden);
    if (open && lockedY === null) {
      lockedY = window.scrollY;
      document.documentElement.classList.add('scroll-lock');
      Object.assign(document.body.style, { position: 'fixed', top: `-${lockedY}px`, left: '0', right: '0', width: '100%' });
    } else if (!open && lockedY !== null) {
      const y = lockedY; lockedY = null;
      document.documentElement.classList.remove('scroll-lock');
      Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
      window.scrollTo(0, y);
    }
  };
  const mo = new MutationObserver(sync);
  for (const m of document.querySelectorAll('.modal')) mo.observe(m, { attributes: true, attributeFilter: ['hidden'] });
  sync();
  // 창 바깥(어두운 배경)을 끌어도 뒤 화면이 따라오지 않게
  document.addEventListener('touchmove', e => {
    if (lockedY === null) return;
    if (!e.target.closest('.sheet')) e.preventDefault();
  }, { passive: false });
}
