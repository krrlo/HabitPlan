// 내 프로필: 코인, 산 아이템, 캐릭터 꾸미기, 게임 기록(능력 분석용)
// 로그인하면 계정(user_metadata.gp)에 저장해서 다른 기기에서도 이어진다. 로그인 안 하면 이 기기에만 저장.
import * as backend from './backend.js';
import { COLORS, ITEMS } from './avatar.js';

const LKEY = 'gp-profile-v1';
const fresh = () => ({ v: 1, coins: 0, owned: ['color:pink', 'color:mint'], look: { color: 'pink', hat: null, face: null, body: null }, stats: {}, mystery: { total: 0, cases: {} } });
const keyFor = () => { const u = backend.configured && backend.user(); return u ? `${LKEY}:${u.id}` : `${LKEY}:guest`; };

function readLocal(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function normalize(p) {
  const f = fresh();
  if (!p || typeof p !== 'object') return f;
  return { ...f, ...p, look: { ...f.look, ...(p.look || {}) }, stats: p.stats || {}, mystery: { ...f.mystery, ...(p.mystery || {}) }, owned: Array.isArray(p.owned) ? p.owned : f.owned };
}

// 이 기기 데이터와 계정 데이터 합치기: 최근에 저장된 쪽을 쓰되, 산 물건은 어느 쪽에 있든 잃지 않는다
function merge(local, remote) {
  if (!remote) return local;
  if (!local) return remote;
  const [newer, older] = (remote.t || 0) >= (local.t || 0) ? [remote, local] : [local, remote];
  return { ...newer, owned: [...new Set([...(newer.owned || []), ...(older.owned || [])])] };
}

// 불러오기: 로그인 상태면 이 기기 데이터 + 계정 데이터를 합친다 (처음이면 게스트 데이터를 넘겨받기)
export function load() {
  const u = backend.configured && backend.user();
  let p = readLocal(keyFor());
  if (u) {
    if (!p) {
      const guest = readLocal(`${LKEY}:guest`);
      if (guest && (guest.coins || guest.owned?.length > 2 || Object.keys(guest.stats || {}).length)) { p = guest; try { localStorage.removeItem(`${LKEY}:guest`); } catch {} }
    }
    p = merge(p, backend.meta().gp);
  }
  return normalize(p);
}

// 계정 저장: 잠깐 모았다가 보내고, 페이지를 떠날 때는 바로 보낸다. 실패하면 다음에 다시 보낸다.
let syncTimer = null, pending = null;
function flush(keepalive = false) {
  clearTimeout(syncTimer);
  if (!pending || !(backend.configured && backend.user())) return;
  const p = pending; pending = null;
  backend.saveMeta({ gp: p }, { keepalive }).catch(() => { if (!pending) pending = p; });
  publish(p);
}
// 랭킹에서 다른 사람이 볼 수 있는 공개 프로필 (캐릭터 모습 + 능력 요약)
function publish(p) {
  const a = analyze(p);
  backend.publishProfile(p.look, { type: a.type, title: a.title, plays: a.plays, clears: a.clears, best: a.best, fav: a.fav }).catch(() => {});
}
export function save(p) {
  p.t = Date.now();
  try { localStorage.setItem(keyFor(), JSON.stringify(p)); } catch {}
  if (backend.configured && backend.user()) {
    pending = p;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(flush, 400);
  }
}
addEventListener('pagehide', () => flush(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });

// 서버의 최신 계정 데이터를 받아와 합치고, 이 기기에만 있던 내용은 계정에 올린다
export async function syncFromServer() {
  if (!(backend.configured && backend.user())) return false;
  try { await backend.refreshUser(); } catch { return false; }
  const p = load(), r = backend.meta().gp;
  try { localStorage.setItem(keyFor(), JSON.stringify(p)); } catch {}
  if (!r || (p.t || 0) > (r.t || 0) || p.owned.length !== (r.owned || []).length) save(p);
  else publish(p);
  return true;
}

// ---------- 상점 ----------
export const itemInfo = (slot, id) => slot === 'color' ? COLORS[id] : ITEMS[slot] && ITEMS[slot][id];
export function buy(slot, id) {
  const p = load(), info = itemInfo(slot, id), key = `${slot}:${id}`;
  if (!info) throw new Error('없는 아이템이에요.');
  if (p.owned.includes(key)) return p;
  if (p.coins < info.price) throw new Error(`코인이 ${info.price - p.coins}개 모자라요.`);
  p.coins -= info.price; p.owned.push(key);          // 산 물건은 옷장으로 (바로 입히지 않음)
  save(p); return p;
}
export function wear(slot, id) {
  const p = load();
  if (id && !p.owned.includes(`${slot}:${id}`) && itemInfo(slot, id).price > 0) throw new Error('먼저 사야 해요.');
  p.look[slot] = id;
  if (slot === 'color' && !id) p.look.color = 'pink';
  save(p); return p;
}

// ---------- 게임 결과 기록 + 코인 지급 ----------
// r = { cleared, level, time, par, timeLeft, acc, gain }
export function record(game, r) {
  const p = load();
  const s = p.stats[game] || (p.stats[game] = { plays: 0, clears: 0, fails: 0, bestLevel: 0, spd: 0, spdN: 0, acc: 0, accN: 0, clutch: 0 });
  s.plays++;
  let coins = 0;
  if (r.cleared) {
    s.clears++;
    s.bestLevel = Math.max(s.bestLevel, r.level || 1);
    if (r.par && r.time) { s.spd += Math.min(1.6, r.par / Math.max(1, r.time)); s.spdN++; }
    if (typeof r.acc === 'number') { s.acc += r.acc; s.accN++; }
    if (typeof r.timeLeft === 'number' && r.timeLeft <= 8) s.clutch++;
    coins = Math.max(10, Math.round((r.gain || 0) / 50));
  } else s.fails++;
  p.coins += coins;
  save(p);
  return coins;
}
export function addCoins(n) { const p = load(); p.coins += n; save(p); return p; }

// ---------- 능력 분석 ----------
const TYPES = {
  speed:   { title: '⚡ 번개 같은 반응속도형', desc: '남들이 상황을 파악할 때 이미 끝내 놓는 타입. 제한 시간이 오히려 심심해요.' },
  acc:     { title: '🎯 한 땀 한 땀 장인형', desc: '빠른 것보다 정확한 게 멋있다고 믿는 타입. 선 밖으로 나가면 잠이 안 와요.' },
  grit:    { title: '🔥 포기를 모르는 오뚝이형', desc: '지면 바로 다시 하기를 누르는 타입. 결국 이길 때까지 하니까 사실상 무패예요.' },
  explore: { title: '🚀 끝을 보는 탐험가형', desc: '다음 레벨에 뭐가 있는지 꼭 봐야 하는 타입. 최고 레벨 기록이 훈장이에요.' },
  clutch:  { title: '💥 막판 뒤집기 승부사형', desc: '시간이 몇 초 안 남았을 때 가장 강해지는 타입. 심장이 강철이에요.' },
  ace:     { title: '👑 만능 우주 에이스형', desc: '빠르고, 정확하고, 끈질기기까지. 이 놀이터의 보스예요.' },
  rookie:  { title: '🌱 아직 탐색 중인 신인형', desc: '게임을 3판 이상 해보면 나만의 유형이 나와요!' },
};
export const AXES = [['speed', '반응속도'], ['acc', '정확도'], ['grit', '끈기'], ['explore', '도전정신'], ['clutch', '강심장']];
const GAME_NAMES = { pig: '꿀꿀 목욕탕', sewing: '뚝딱 재봉틀', carpet: '우주 카페트 대청소', mystery: '오늘의 미스터리', escape: '오늘의 방탈출', bungeo: '우주 붕어빵 포차' };

export function analyze(p = load()) {
  const all = Object.entries(p.stats);
  let plays = 0, clears = 0, spd = 0, spdN = 0, acc = 0, accN = 0, clutch = 0, best = 0, fav = null, favN = 0;
  for (const [g, s] of all) {
    plays += s.plays; clears += s.clears; spd += s.spd; spdN += s.spdN; acc += s.acc; accN += s.accN; clutch += s.clutch;
    best = Math.max(best, s.bestLevel);
    if (s.plays > favN) { favN = s.plays; fav = g; }
  }
  const m = p.mystery || {};
  const score = {
    speed: spdN ? Math.min(1, (spd / spdN) / 1.4) : 0,
    acc: accN ? Math.min(1, acc / accN) : (m.solved ? Math.min(1, m.solved / Math.max(1, m.tried)) * 0.9 : 0.25),
    grit: Math.min(1, plays / 25),
    explore: Math.min(1, best / 8),
    clutch: clears ? Math.min(1, clutch / clears * 2.5) : 0,
  };
  let type = 'rookie';
  if (plays >= 3) {
    const vals = Object.values(score);
    if (vals.every(v => v >= 0.7)) type = 'ace';
    else type = Object.entries(score).sort((a, b) => b[1] - a[1])[0][0];
  }
  return { score, type, ...TYPES[type], plays, clears, best, fav: fav ? GAME_NAMES[fav] || fav : null };
}
