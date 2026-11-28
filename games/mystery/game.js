// 오늘의 미스터리: 매시 정각(한국 시간) 새 사건. 시간이 지날수록 단서가 하나씩 공개되고, 범인을 한 번만 지목할 수 있다.
// 사건은 "날짜+시간"을 씨앗으로 만들어서 모두에게 똑같은 사건이 보인다. (서버 필요 없음)
import * as backend from '../../js/backend.js';
import * as profile from '../../js/profile.js';
import { avatarURL } from '../../js/avatar.js';
import { drawSpace, drawOrbiters, drawFlyers, emojiSprite, C } from '../../js/space.js';

const $ = id => document.getElementById(id);
const CLUE_EVERY = 12;           // 단서 공개 간격(분)
const UNLOCK_COST = 30;          // 단서 미리 보기 코인

// ---------- 시간 / 씨앗 ----------
function kst(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600e3);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
}
const caseId = ms => { const k = kst(ms); return `${k.y}${String(k.mo).padStart(2, '0')}${String(k.d).padStart(2, '0')}${String(k.h).padStart(2, '0')}`; };
function rng(str) {
  let h = 1779033703;
  for (const ch of str) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const pick = (r, a) => a[(r() * a.length) | 0];
function shuffle(r, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- 사건 재료 ----------
const PLACES = [['우주정거장 식당', '🍩'], ['달 기지 온실', '🌱'], ['화성 놀이공원', '🎡'], ['토성 고리 호텔', '🏨'], ['은하 도서관', '📚'], ['혜성 수영장', '🏊'], ['블랙홀 노래방', '🎤'], ['목성 빵집', '🥐']];
const LOOT = ['황금 우주 도넛', '외계 고양이의 방울', '선장의 별자리 지도', '반짝이는 운석 반지', '비밀 레시피 USB', '무지개 젤리 한 통', '로봇 강아지의 배터리', '전설의 우주 라면', '달토끼의 떡메', '은하 최강 리모컨'];
const NAMES = ['꼬마 외계인 뿌뿌', '로봇 삐빅', '달토끼 토토', '문어 박사', '냥냥 선장', '배달부 쓩', '별똥 요정 반짝', '우주 해적 꽁치', '젤리 경비원 말랑', '천문학자 별이'];
const ROOMS = ['식당', '엔진실', '관제탑', '온실', '창고'];
const COL = { pink: '분홍', mint: '민트', lavender: '보라', lemon: '노랑', sky: '하늘', peach: '주황' };
const HAT = { cap: '캡모자', crown: '왕관', antenna: '안테나', bunny: '토끼 귀', halo: '천사 링', flower: '꽃 핀' };
const FACE = { sunglasses: '선글라스', glasses: '동그란 안경', eyepatch: '해적 안대', mustache: '콧수염', blush: '볼터치' };
const SRC = ['🔎 목격자 증언', '📹 CCTV 기록', '🧪 현장 감식', '🐾 발자국 분석', '🎙️ 녹음 파일', '🤖 보안 로봇 보고'];
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? w + a : w + b; };

function makeCase(id) {
  const r = rng('mystery-' + id);
  const [place, emoji] = pick(r, PLACES);
  const loot = pick(r, LOOT);
  const colors = shuffle(r, Object.keys(COL)).slice(0, 4);
  const names = shuffle(r, NAMES).slice(0, 4);
  const sus = names.map((name, i) => ({
    name,
    look: { color: colors[i], hat: r() < 0.7 ? pick(r, Object.keys(HAT)) : null, face: r() < 0.65 ? pick(r, Object.keys(FACE)) : null, body: null },
    room: pick(r, ROOMS),
  }));
  const culprit = (r() * 4) | 0;
  const c = sus[culprit];
  // 범인에게 참인 단서 후보들 (각각 누구를 탈락시키는지)
  const pool = [];
  const add = (text, keep) => pool.push({ text, keep });
  for (const s of sus) if (s.look.color !== c.look.color) add(`범인의 몸은 ${COL[s.look.color]}색이 아니었다.`, x => x.look.color !== s.look.color);
  add(c.look.hat ? '범인은 머리에 뭔가를 쓰고 있었다.' : '범인의 머리 위에는 아무것도 없었다.', x => !!x.look.hat === !!c.look.hat);
  for (const h of new Set(sus.map(s => s.look.hat).filter(Boolean))) if (h !== c.look.hat) add(`범인은 ${josa(HAT[h], '을', '를')} 쓰고 있지 않았다.`, x => x.look.hat !== h);
  add(c.look.face ? '범인의 얼굴에는 무언가가 있었다.' : '범인의 얼굴은 아무것도 없이 깨끗했다.', x => !!x.look.face === !!c.look.face);
  for (const f of new Set(sus.map(s => s.look.face).filter(Boolean))) if (f !== c.look.face) add(`범인은 ${josa(FACE[f], '을', '를')} 하고 있지 않았다.`, x => x.look.face !== f);
  for (const room of new Set(sus.map(s => s.room))) if (room !== c.room) add(`사건 당시 ${room}에는 범인이 없었다.`, x => x.room !== room);
  add(`범인은 사건 당시 ${c.room}에 있었다.`, x => x.room === c.room);
  // 가장 조금씩 좁혀가는 단서부터 골라서 3~5개로 범인을 한 명으로 만든다
  let left = sus.filter((_, i) => i !== culprit);
  const clues = [];
  const cand = shuffle(r, pool);
  while (left.length) {
    const scored = cand.filter(q => !clues.includes(q)).map(q => ({ q, k: left.filter(x => !q.keep(x)).length })).filter(o => o.k > 0);
    if (!scored.length) break;
    const min = Math.min(...scored.map(o => o.k));
    const choice = pick(r, scored.filter(o => o.k === min)).q;
    clues.push(choice);
    left = left.filter(x => choice.keep(x));
  }
  while (clues.length < 3) { const extra = cand.find(q => !clues.includes(q)); if (!extra) break; clues.splice((r() * clues.length) | 0, 0, extra); }
  const k = kst();
  return {
    id, place, emoji, loot, sus, culprit,
    clues: clues.map((q, i) => ({ text: q.text, src: pick(r, SRC), at: i * CLUE_EVERY })),
    hourLabel: `${Number(id.slice(8, 10))}시`,
  };
}

// ---------- 화면 ----------
const id = caseId();
const CASE = makeCase(id);
let chosen = null;
const myRec = () => profile.load().mystery.cases[id] || null;

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}

function renderStory() {
  const el = $('story');
  el.innerHTML = '<img class="scene" alt=""><h2></h2><p></p>';
  try { el.querySelector('img').src = emojiSprite(CASE.emoji, 16).toDataURL(); } catch {}
  el.querySelector('h2').textContent = `${CASE.hourLabel}의 사건 · ${CASE.place}`;
  el.querySelector('p').textContent = `${CASE.place}에서 ${josa(CASE.loot, '이', '가')} 감쪽같이 사라졌다! 현장에 있던 용의자는 넷. 시간이 지날수록 단서가 하나씩 도착한다. 범인을 찾아라!`;
  $('case-no').textContent = '#' + id;
}

function renderSuspects() {
  const rec = myRec(), box = $('suspects');
  box.textContent = '';
  CASE.sus.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sus' + (chosen === i ? ' on' : '') + (rec && i === CASE.culprit ? ' culprit' : '');
    b.disabled = !!rec;
    const img = document.createElement('img'); img.src = avatarURL(s.look, 4); img.alt = s.name;
    const nm = document.createElement('span'); nm.textContent = s.name;
    const al = document.createElement('small'); al.textContent = `"나는 그때 ${s.room}에 있었어!"`;
    b.append(img, nm, al);
    b.onclick = () => { chosen = i; renderSuspects(); $('accuse').disabled = false; $('pick-msg').textContent = `${s.name}을(를) 범인으로 지목할까요?`; };
    box.append(b);
  });
}

function openedSet() {
  const k = kst(), rec = myRec() || {};
  const paid = (profile.load().mystery.open || {})[id] || [];
  return CASE.clues.map((c, i) => k.mi >= c.at || paid.includes(i) || !!rec.pick || rec.pick === 0);
}

function renderClues() {
  const ol = $('clues'), open = openedSet(), k = kst();
  ol.textContent = '';
  CASE.clues.forEach((c, i) => {
    const li = document.createElement('li');
    if (open[i]) {
      li.className = 'open';
      li.innerHTML = '<span class="src"></span><span class="tx"></span>';
      li.querySelector('.src').textContent = `단서 ${i + 1} · ${c.src}`;
      li.querySelector('.tx').textContent = c.text;
    } else {
      li.className = 'lock';
      const mins = c.at - k.mi;
      li.innerHTML = `<span>🔒 단서 ${i + 1} · ${mins}분 뒤 공개</span>`;
      const b = document.createElement('button'); b.type = 'button'; b.textContent = `🪙${UNLOCK_COST} 지금 보기`;
      b.onclick = () => {
        const p = profile.load();
        if (p.coins < UNLOCK_COST) { toast(`코인이 ${UNLOCK_COST - p.coins}개 모자라요`); return; }
        p.coins -= UNLOCK_COST;
        p.mystery.open = p.mystery.open || {};
        p.mystery.open = { [id]: [...(p.mystery.open[id] || []), i] };   // 지난 사건 기록은 정리
        profile.save(p); renderAll();
      };
      li.append(b);
    }
    ol.append(li);
  });
}

function renderVerdict() {
  const rec = myRec(), res = $('result');
  if (!rec) { res.hidden = true; $('accuse').hidden = false; return; }
  $('accuse').hidden = true;
  $('pick-msg').textContent = '이번 사건은 이미 지목했어요. 다음 사건을 기다려주세요!';
  res.hidden = false;
  res.className = 'result' + (rec.correct ? '' : ' bad');
  const c = CASE.sus[CASE.culprit];
  res.innerHTML = rec.correct
    ? `<div class="big-r">🎉 정답! 명탐정 등극</div><div>범인은 <b></b>였어요. 단서 ${rec.used}개로 해결 · +${rec.coins} 코인</div>`
    : `<div class="big-r">💀 틀렸어요…</div><div>진짜 범인은 <b></b>였어요. 다음 사건에서 설욕해요!</div>`;
  res.querySelector('b').textContent = c.name;
}

function renderPrev() {
  const pid = caseId(Date.now() - 3600e3), pc = makeCase(pid);
  const pr = profile.load().mystery.cases[pid];
  $('prev').innerHTML = `지난 사건 (${pc.hourLabel}, ${pc.place}) 정답: <b></b>${pr ? (pr.correct ? ' · 나는 맞혔어요 ✅' : ' · 나는 틀렸어요 ❌') : ''}`;
  $('prev').querySelector('b').textContent = pc.sus[pc.culprit].name;
}

function renderAll() {
  $('coins').textContent = profile.load().coins.toLocaleString();
  renderStory(); renderSuspects(); renderClues(); renderVerdict(); renderPrev();
}

$('accuse').onclick = async () => {
  if (chosen === null || myRec()) return;
  const used = openedSet().filter(Boolean).length;
  const correct = chosen === CASE.culprit;
  const coins = correct ? Math.max(60, 260 - (used - 1) * 50) : 0;
  const p = profile.load();
  p.coins += coins;
  p.mystery.tried = (p.mystery.tried || 0) + 1;
  if (correct) { p.mystery.solved = (p.mystery.solved || 0) + 1; p.mystery.total = (p.mystery.total || 0) + coins; }
  const keep = {}; for (const [k, v] of Object.entries(p.mystery.cases || {})) if (k >= caseId(Date.now() - 48 * 3600e3)) keep[k] = v;   // 최근 이틀만 보관
  p.mystery.cases = { ...keep, [id]: { pick: chosen, correct, used, coins } };
  profile.save(p);
  renderAll();
  toast(correct ? `정답! +${coins} 코인` : '아쉽게도 틀렸어요');
  const rec = $('rec');
  if (correct && backend.configured && backend.user()) {
    try { await backend.submitScore('mystery', p.mystery.total); rec.className = 'rec ok'; rec.textContent = `🏆 추리 점수 ${p.mystery.total.toLocaleString()}점 랭킹에 기록!`; }
    catch (err) { rec.className = 'rec bad'; rec.textContent = `기록하지 못했어요 (${err.message})`; }
  } else if (correct && backend.configured) rec.innerHTML = '로그인하면 추리 점수가 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/mystery/index.html">로그인하기</a>';
};

// 남은 시간 / 단서 자동 공개
let lastMin = kst().mi;
setInterval(() => {
  const k = kst();
  const left = 3600 - (k.mi * 60 + k.s);
  $('next-in').textContent = `${String((left / 60) | 0).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  if (caseId() !== id) location.reload();
  if (k.mi !== lastMin) { lastMin = k.mi; renderClues(); }
}, 1000);
renderAll();

// 움직이는 우주 배경
{
  const cv = $('bg'), g = cv.getContext('2d');
  let W = 0, H = 0, last = performance.now(), t = 0;
  const fit = () => { const d = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener('resize', fit); fit();
  const P = [{ x: 0.9, y: 0.12, r: 30, ax: 10, ay: 8, sp: 0.3, ph: 0, body: '#b18cff', shade: '#5b3bb8', ring: C.yel }, { x: 0.1, y: 0.7, r: 18, ax: 14, ay: 10, sp: 0.5, ph: 2, body: '#5ef2ff', shade: '#2a7fb8', ring: null }];
  const f = now => { const dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt; if (!document.hidden) { drawSpace(g, W, H, t, dt, { shootEvery: 2 }); drawOrbiters(g, W, H, t, P); drawFlyers(g, W, H, t, dt, 10); } requestAnimationFrame(f); };
  requestAnimationFrame(f);
}

window.__mystery = { CASE, makeCase, caseId };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
