// Supabase를 라이브러리 없이 REST로 직접 호출하는 작은 클라이언트.
// 로그인(이메일+비밀번호), 점수 저장, 랭킹 조회를 담당한다.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const URL_BASE = (SUPABASE_URL || '').replace(/\/+$/, '');
export const configured = Boolean(URL_BASE && SUPABASE_ANON_KEY);

const KEY = 'gp-session-v1';
const listeners = new Set();

function readSession() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
function writeSession(s) {
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {}
  listeners.forEach(fn => { try { fn(user()); } catch {} });
}
export const onAuthChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };

const MESSAGES = [
  [/invalid login credentials/i, '이메일 또는 비밀번호가 맞지 않아요.'],
  [/already registered|already been registered/i, '이미 가입된 이메일이에요. 로그인해주세요.'],
  [/at least 6 characters|password should be/i, '비밀번호는 6자 이상이어야 해요.'],
  [/email not confirmed/i, '메일 인증이 아직 안 됐어요. 받은 편지함의 확인 메일을 눌러주세요.'],
  [/valid email|invalid format|email address .* is invalid/i, '이메일 형식을 확인해주세요.'],
  [/rate limit|too many/i, '요청이 너무 많아요. 잠시 후 다시 시도해주세요.'],
];
function friendly(err) {
  const raw = (err && (err.error_description || err.msg || err.message || err.error)) || '';
  for (const [re, ko] of MESSAGES) if (re.test(raw)) return ko;
  return raw ? `오류: ${raw}` : '알 수 없는 오류가 났어요.';
}

async function call(path, { method = 'GET', body, token, headers = {}, keepalive = false } = {}) {
  if (!configured) throw new Error('서버 설정이 아직 안 됐어요.');
  let res;
  try {
    res = await fetch(URL_BASE + path, {
      method,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        // 옛 방식 anon 키(JWT, eyJ로 시작)는 Bearer로도 보내고, 새 publishable 키(sb_publishable_...)는 apikey 헤더로만 보낸다
        ...((token || SUPABASE_ANON_KEY.startsWith('eyJ')) ? { Authorization: `Bearer ${token || SUPABASE_ANON_KEY}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      keepalive,
    });
  } catch {
    throw new Error('인터넷 연결을 확인해주세요.');
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!res.ok) throw new Error(friendly(data));
  return data;
}

function toSession(d) {
  const expiresAt = d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600);
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: expiresAt, user: d.user };
}

export function user() {
  const s = readSession();
  if (!s || !s.user) return null;
  const meta = s.user.user_metadata || {};
  const name = meta.nickname || meta.name || meta.full_name || meta.preferred_username || (s.user.email || '').split('@')[0] || '플레이어';
  return { id: s.user.id, email: s.user.email, nickname: String(name).slice(0, 12) };
}

async function freshToken() {
  const s = readSession();
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  try {
    const d = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } });
    const ns = toSession(d);
    writeSession(ns);
    return ns.access_token;
  } catch {
    writeSession(null);
    return null;
  }
}

export async function signUp(email, password, nickname) {
  const d = await call('/auth/v1/signup', { method: 'POST', body: { email, password, data: { nickname } } });
  if (d && d.access_token) { writeSession(toSession(d)); return { needsConfirm: false }; }
  return { needsConfirm: true };   // 메일 인증이 켜져 있으면 세션 없이 사용자만 돌아온다
}

export async function signIn(email, password) {
  const d = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  writeSession(toSession(d));
}

// 카카오/구글 등 소셜 로그인: 공급자 화면으로 이동했다가 이 페이지로 돌아온다.
export function signInWithProvider(provider, next) {
  if (!configured) throw new Error('서버 설정이 아직 안 됐어요.');
  try { next ? sessionStorage.setItem('gp-next', next) : sessionStorage.removeItem('gp-next'); } catch {}
  const back = location.origin + location.pathname;      // 돌아올 주소 (게임 목록 화면)
  location.href = `${URL_BASE}/auth/v1/authorize?provider=${encodeURIComponent(provider)}&redirect_to=${encodeURIComponent(back)}`;
}

// 소셜 로그인에서 돌아왔을 때 주소의 #access_token=... 을 읽어 로그인 상태로 만든다.
export async function consumeOAuthRedirect() {
  const h = location.hash.startsWith('#') ? location.hash.slice(1) : '';
  if (!h || !/(access_token|error)=/.test(h)) return null;
  const q = new URLSearchParams(h);
  history.replaceState(null, '', location.pathname + location.search);   // 주소창에서 토큰 지우기
  if (q.get('error')) return { error: friendly({ error_description: q.get('error_description') || q.get('error') }) };
  const at = q.get('access_token');
  if (!at) return null;
  try {
    const u = await call('/auth/v1/user', { token: at });
    const expiresAt = Number(q.get('expires_at')) || Math.floor(Date.now() / 1000) + (Number(q.get('expires_in')) || 3600);
    writeSession({ access_token: at, refresh_token: q.get('refresh_token'), expires_at: expiresAt, user: u });
    return { ok: true };
  } catch (err) {
    return { error: err.message };
  }
}

// 닉네임 바꾸기: 계정 정보를 고치고, 예전 점수 기록의 이름도 같이 바꾼다 (docs/supabase-account.sql 을 실행했을 때)
export async function updateNickname(nickname) {
  const nick = String(nickname || '').trim().slice(0, 12);
  if (!nick) throw new Error('닉네임을 입력해주세요.');
  const s = readSession();
  const token = await freshToken();
  if (!s || !token) throw new Error('로그인이 만료됐어요. 다시 로그인해주세요.');
  const d = await call('/auth/v1/user', { method: 'PUT', token, body: { data: { nickname: nick } } });
  writeSession({ ...readSession(), user: d });
  // 공개 프로필 이름도 같이 (docs/supabase-social.sql)
  call(`/rest/v1/profiles?user_id=eq.${encodeURIComponent(d.id)}`, { method: 'PATCH', token, headers: { Prefer: 'return=minimal' }, body: { nickname: nick } }).catch(() => {});
  const synced = await syncRankName(nick, token);
  return { nick, synced };
}

// 랭킹(점수 기록)에 남아 있는 내 닉네임을 지금 닉네임으로 맞춘다.
// 서버 함수 set_my_nickname (docs/supabase-nickname.sql)이 내 점수 기록 전체를 한 번에 바꾼다.
// 반환: true = 맞춤, false = 서버 설정이 안 돼서 못 맞춤
export async function syncRankName(nick, token) {
  nick = nick || (user() && user().nickname);
  token = token || await freshToken();
  if (!nick || !token) return false;
  try {
    await call('/rest/v1/rpc/set_my_nickname', { method: 'POST', token, body: { new_nick: nick } });
    return true;
  } catch (err) {
    if (!/set_my_nickname|schema cache|function/i.test(err.message)) throw err;
  }
  // 서버 함수가 없으면 예전 방식으로 시도 (update 권한이 있어야 실제로 바뀐다)
  try {
    const s = readSession();
    const rows = await call(`/rest/v1/scores?user_id=eq.${encodeURIComponent(s.user.id)}`, { method: 'PATCH', token, headers: { Prefer: 'return=representation' }, body: { nickname: nick } });
    if (Array.isArray(rows) && rows.length) return true;
    const mine = await call(`/rest/v1/scores?select=id&user_id=eq.${encodeURIComponent(s.user.id)}&limit=1`, { token });
    return !(Array.isArray(mine) && mine.length);     // 기록이 하나도 없으면 맞출 것도 없음
  } catch { return false; }
}

// 회원탈퇴: 서버 함수가 계정과 점수를 지운다 (docs/supabase-account.sql)
export async function deleteAccount() {
  const token = await freshToken();
  if (!token) throw new Error('로그인이 만료됐어요. 다시 로그인해주세요.');
  try {
    await call('/rest/v1/rpc/delete_my_account', { method: 'POST', token, body: {} });
  } catch (err) {
    if (/delete_my_account|schema cache/i.test(err.message)) throw new Error('탈퇴 기능이 아직 켜지지 않았어요. (Supabase에 docs/supabase-account.sql 실행이 필요해요)');
    throw err;
  }
  writeSession(null);
}

// 구글 로그인 버튼(Google Identity Services)에서 받은 토큰으로 로그인. 구글 창에 우리 사이트 주소가 보인다.
export async function signInWithIdToken(provider, idToken, nonce) {
  const d = await call('/auth/v1/token?grant_type=id_token', { method: 'POST', body: { provider, id_token: idToken, nonce } });
  writeSession(toSession(d));
}

// 계정에 붙은 자유 데이터 (캐릭터, 코인, 기록 등)
export function meta() {
  const s = readSession();
  return (s && s.user && s.user.user_metadata) || {};
}
function keepUser(d) {
  const cur = readSession();
  if (cur && d && d.id) { try { localStorage.setItem(KEY, JSON.stringify({ ...cur, user: d })); } catch {} }   // 화면 갱신 알림 없이 조용히 저장
}
export async function saveMeta(data, { keepalive = false } = {}) {
  const token = await freshToken();
  if (!token) throw new Error('로그인이 만료됐어요.');
  const d = await call('/auth/v1/user', { method: 'PUT', token, body: { data }, keepalive });
  keepUser(d);
  return d;
}
// 서버에 있는 최신 계정 데이터를 다시 받아온다 (다른 기기에서 바꾼 것, 이 기기 저장소가 비었을 때 복구용)
export async function refreshUser() {
  const token = await freshToken();
  if (!token) return null;
  const d = await call('/auth/v1/user', { token });
  keepUser(d);
  return d;
}

export function signOut() {
  const s = readSession();
  writeSession(null);
  if (s && configured) {   // 서버 쪽 세션도 정리 (실패해도 상관없음)
    call('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(() => {});
  }
}

// 점수 저장 (로그인 필요). 같은 사용자의 최고점만 랭킹에 보인다.
export async function submitScore(game, score) {
  const u = user();
  if (!u) throw new Error('로그인이 필요해요.');
  const token = await freshToken();
  if (!token) throw new Error('로그인이 만료됐어요. 다시 로그인해주세요.');
  await call('/rest/v1/scores', {
    method: 'POST', token,
    headers: { Prefer: 'return=minimal' },
    body: { game, score: Math.max(0, Math.round(score)), nickname: u.nickname.slice(0, 20) },
  });
}

export async function leaderboard(game, limit = 20) {
  const q = `/rest/v1/leaderboard?game=eq.${encodeURIComponent(game)}&select=user_id,nickname,score&order=score.desc&limit=${limit}`;
  return withNames((await call(q)) || []);
}
// 랭킹 이름은 점수를 올릴 때의 닉네임이 남아 있으므로, 지금 닉네임(공개 프로필, 내 계정)으로 바꿔서 보여준다
async function withNames(rows) {
  const ids = [...new Set(rows.map(r => r.user_id))];
  const names = {};
  if (ids.length) {
    try {
      const ps = await call(`/rest/v1/profiles?user_id=in.(${ids.map(encodeURIComponent).join(',')})&select=user_id,nickname`);
      for (const p of ps || []) names[p.user_id] = p.nickname;
    } catch {}   // 프로필 기능이 꺼져 있으면 원래 이름 그대로
  }
  const me = user();
  if (me) names[me.id] = me.nickname;
  return rows.map(r => names[r.user_id] ? { ...r, nickname: names[r.user_id] } : r);
}

export async function myBest(game) {
  const u = user();
  if (!u) return null;
  const rows = await call(`/rest/v1/leaderboard?game=eq.${encodeURIComponent(game)}&user_id=eq.${u.id}&select=score&limit=1`);
  return rows && rows[0] ? rows[0].score : null;
}

// ---------- 공개 프로필 / 친구 (docs/supabase-social.sql) ----------
const SOCIAL_MISSING = /profiles|friends|schema cache|does not exist/i;
const socialErr = err => SOCIAL_MISSING.test(err.message) ? new Error('친구 기능이 아직 켜지지 않았어요. (Supabase에 docs/supabase-social.sql 실행이 필요해요)') : err;

// 내 캐릭터 모습과 능력 요약을 다른 사람이 볼 수 있게 올린다
export async function publishProfile(look, summary) {
  const u = user();
  if (!u) return;
  const token = await freshToken();
  if (!token) return;
  await call('/rest/v1/profiles?on_conflict=user_id', {
    method: 'POST', token, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: { user_id: u.id, nickname: u.nickname.slice(0, 20), look, summary, updated_at: new Date().toISOString() },
  });
}
export async function getProfile(uid) {
  try {
    const rows = await call(`/rest/v1/profiles?user_id=eq.${encodeURIComponent(uid)}&select=user_id,nickname,look,summary&limit=1`);
    return rows && rows[0] || null;
  } catch { return null; }   // 아직 프로필을 안 올린 사람이거나 기능이 꺼져 있으면 없음
}
export async function userBests(uid) {
  return (await call(`/rest/v1/leaderboard?user_id=eq.${encodeURIComponent(uid)}&select=game,score,nickname`)) || [];
}
export async function leaderboardFor(game, ids) {
  if (!ids.length) return [];
  const q = `/rest/v1/leaderboard?game=eq.${encodeURIComponent(game)}&user_id=in.(${ids.map(encodeURIComponent).join(',')})&select=user_id,nickname,score&order=score.desc`;
  return withNames((await call(q)) || []);
}
// 친구 관계: { mine: 내가 추가한 id들, fans: 나를 추가한 id들 }
export async function friendState() {
  const u = user();
  if (!u) return { mine: new Set(), fans: new Set() };
  const token = await freshToken();
  if (!token) throw new Error('로그인이 만료됐어요. 다시 로그인해주세요.');
  try {
    const rows = (await call('/rest/v1/friends?select=user_id,friend_id', { token })) || [];
    return { mine: new Set(rows.filter(r => r.user_id === u.id).map(r => r.friend_id)), fans: new Set(rows.filter(r => r.friend_id === u.id).map(r => r.user_id)) };
  } catch (err) { throw socialErr(err); }
}
export async function addFriend(fid) {
  const token = await freshToken();
  if (!token) throw new Error('로그인이 필요해요.');
  try {
    await call('/rest/v1/friends', { method: 'POST', token, headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: { friend_id: fid } });
  } catch (err) { throw socialErr(err); }
}
export async function removeFriend(fid) {
  const u = user(), token = await freshToken();
  if (!u || !token) throw new Error('로그인이 필요해요.');
  try {
    await call(`/rest/v1/friends?user_id=eq.${u.id}&friend_id=eq.${encodeURIComponent(fid)}`, { method: 'DELETE', token, headers: { Prefer: 'return=minimal' } });
  } catch (err) { throw socialErr(err); }
}

// ---------- 친구 찾기 / 쪽지 (docs/supabase-messages.sql) ----------
const MSG_MISSING = /messages|schema cache|does not exist/i;
const msgErr = err => /row-level security|violates/i.test(err.message) ? new Error('서로 친구인 사람에게만 쪽지를 보낼 수 있어요.')
  : MSG_MISSING.test(err.message) ? new Error('쪽지 기능이 아직 켜지지 않았어요. (Supabase에 docs/supabase-messages.sql 실행이 필요해요)') : err;
async function authed() {
  const u = user(), token = await freshToken();
  if (!u || !token) throw new Error('로그인이 필요해요.');
  return { u, token };
}
// 닉네임 일부로 사람 찾기 (공개 프로필에서)
export async function searchProfiles(q) {
  const s = String(q || '').trim().replace(/[*,()%\\]/g, '').slice(0, 20);
  if (!s) return [];
  try {
    return (await call(`/rest/v1/profiles?nickname=ilike.*${encodeURIComponent(s)}*&select=user_id,nickname,look,summary&limit=12`)) || [];
  } catch (err) { throw socialErr(err); }
}
export async function profilesOf(ids) {
  if (!ids.length) return [];
  try { return (await call(`/rest/v1/profiles?user_id=in.(${ids.map(encodeURIComponent).join(',')})&select=user_id,nickname,look,summary`)) || []; }
  catch { return []; }
}
// 내가 보냈거나 받은 최근 쪽지 (최신순)
export async function myMessages(limit = 300) {
  const { token } = await authed();
  try { return (await call(`/rest/v1/messages?select=id,sender_id,receiver_id,body,created_at,read_at&order=created_at.desc&limit=${limit}`, { token })) || []; }
  catch (err) { throw msgErr(err); }
}
export async function conversation(fid, limit = 100) {
  const { u, token } = await authed();
  const f = encodeURIComponent(fid);
  const q = `/rest/v1/messages?or=(and(sender_id.eq.${u.id},receiver_id.eq.${f}),and(sender_id.eq.${f},receiver_id.eq.${u.id}))&select=id,sender_id,receiver_id,body,created_at,read_at&order=created_at.desc&limit=${limit}`;
  try { return ((await call(q, { token })) || []).reverse(); }
  catch (err) { throw msgErr(err); }
}
export async function sendMessage(fid, body) {
  const { token } = await authed();
  const text = String(body || '').trim().slice(0, 200);
  if (!text) throw new Error('내용을 적어주세요.');
  try {
    const rows = await call('/rest/v1/messages', { method: 'POST', token, headers: { Prefer: 'return=representation' }, body: { receiver_id: fid, body: text } });
    return rows && rows[0];
  } catch (err) { throw msgErr(err); }
}
export async function markRead(fid) {
  const { u, token } = await authed();
  try {
    await call(`/rest/v1/messages?sender_id=eq.${encodeURIComponent(fid)}&receiver_id=eq.${u.id}&read_at=is.null`, { method: 'PATCH', token, headers: { Prefer: 'return=minimal' }, body: { read_at: new Date().toISOString() } });
  } catch {}
}
export async function deleteMessage(id) {
  const { token } = await authed();
  try { await call(`/rest/v1/messages?id=eq.${Number(id)}`, { method: 'DELETE', token, headers: { Prefer: 'return=minimal' } }); }
  catch (err) { throw msgErr(err); }
}
export async function unreadCount() {
  const u = user();
  if (!u) return 0;
  const token = await freshToken();
  if (!token) return 0;
  try { return ((await call(`/rest/v1/messages?receiver_id=eq.${u.id}&read_at=is.null&select=id&limit=99`, { token })) || []).length; }
  catch { return 0; }
}
