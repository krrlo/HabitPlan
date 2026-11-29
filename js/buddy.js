// 게임 화면 구석에 나오는 "내 캐릭터"
//  - 옷장에서 입힌 그대로 나온다 (머리·얼굴·몸·단짝까지)
//  - 효과음을 듣고 반응한다: 맞히면 폴짝, 틀리면 부들부들, 약 올리면 깜짝
//  - 한 판이 끝나면(profile.record) 결과에 맞춰 한마디
// 누르기는 전부 통과시키니(pointer-events:none) 게임 조작을 막지 않는다.
import { drawAvatar } from './avatar.js';
import * as profile from './profile.js';
import * as sound from './sound.js';

const KEY = 'gp-buddy-v1';
const W = 64, H = 72, SCALE = 2;
let root = null, cv, cx, bubble, look = {};
let mood = 'idle', moodAt = 0, moodLen = 0, t = 0, last = 0, sayAt = -99, bubbleTimer = 0, streak = 0, miss = 0;

const LINES = {
  start: ['같이 하쥬!', '가보자고!', '응원할게요!', '오늘은 깬다!', '집중! 집중!'],
  happy: ['나이스!', '좋아쥬!', '오오 잘한다!', '그거쥬!', '천재?', '역시!'],
  combo: ['콤보 미쳤쥬!', '멈추지 마!', '불타오른다!!', '손이 안 보여요!'],
  sad: ['으앗!', '괜찮아, 다시!', '아깝쥬…', '앗 따거', '힝…'],
  cheer: ['천천히 해도 돼요', '심호흡 한 번!', '할 수 있쥬!', '다음 건 맞혀요!'],
  taunt: ['킹받쥬?', '참아요…', '흥!', '저거 수상해요'],
  clear: ['해냈다!!', '최고쥬!', '역시 내 주인!'],
  fail: ['다음엔 꼭 깨쥬!', '한 판 더 하쥬?', '아까웠다…', '연습하면 돼요!'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];

export const enabled = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export function setEnabled(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
  if (root) root.hidden = !on;
}

const refreshLook = () => { try { look = profile.load().look || {}; } catch { look = {}; } };

// corner: 'bl'(왼쪽 아래, 기본) · 'br'(오른쪽 아래) · 'tr'(오른쪽 위)
export function mount({ corner = 'bl' } = {}) {
  if (root || typeof document === 'undefined') return;
  refreshLook();
  root = document.createElement('div');
  root.className = `gp-buddy ${corner}`;
  root.setAttribute('aria-hidden', 'true');
  root.hidden = !enabled();
  cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  cx = cv.getContext('2d');
  bubble = document.createElement('div'); bubble.className = 'gp-buddy-say';
  root.append(cv, bubble);
  document.body.append(root);

  sound.onPlay(onSound);
  addEventListener('gp:record', e => {
    const d = e.detail || {};
    if (d.cleared) { react('happy', 2.6); say(`${pick(LINES.clear)}${d.coins ? ` 🪙+${d.coins}` : ''}`, { force: true, ms: 2800 }); }
    else { react('sad', 1.6); say(pick(LINES.fail), { force: true, ms: 2600 }); }
    streak = 0; miss = 0;
  });
  addEventListener('storage', e => { if (!e.key || e.key.startsWith('gp-profile')) refreshLook(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshLook(); });
  last = performance.now();
  requestAnimationFrame(frame);
}

function onSound(name) {
  if (!root || root.hidden) return;
  if (name === 'ok' || name === 'star') {
    react('happy', 0.9); streak++; miss = 0;
    if (streak >= 5 && streak % 5 === 0) say(pick(LINES.combo), { force: true });
    else if (Math.random() < 0.3) say(pick(LINES.happy));
  } else if (name === 'win' || name === 'achieve') {
    react('happy', 1.6); streak++; miss = 0;
    say(pick(LINES.happy));
  } else if (name === 'pop') {
    react('hop', 0.45);
  } else if (name === 'wrong' || name === 'crack' || name === 'splash') {
    react('sad', 1); streak = 0; miss++;
    if (miss >= 3 && miss % 3 === 0) say(pick(LINES.cheer), { force: true });
    else if (Math.random() < 0.35) say(pick(LINES.sad));
  } else if (name === 'taunt') {
    react('wow', 0.8);
    if (Math.random() < 0.45) say(pick(LINES.taunt));
  }
}

// 바깥(게임 틀)에서 부르는 반응: 'start' 등
export function cheer(kind = 'start') {
  if (!root || root.hidden) return;
  if (kind === 'start') { streak = 0; miss = 0; react('hop', 0.6); if (Math.random() < 0.6) say(pick(LINES.start)); }
}

function react(m, len) {
  // 기쁨이 슬픔을 덮어쓰진 않게: 진행 중인 큰 반응은 짧은 깡충으로 끊지 않는다
  if (m === 'hop' && mood !== 'idle' && t - moodAt < moodLen) return;
  mood = m; moodAt = t; moodLen = len;
}

export function say(text, { force = false, ms = 1700 } = {}) {
  if (!root || root.hidden) return;
  if (!force && t - sayAt < 2.2) return;
  sayAt = t;
  bubble.textContent = text;
  bubble.classList.remove('show'); void bubble.offsetWidth; bubble.classList.add('show');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove('show'), ms);
}

function px(x, y, w, h, c) { cx.fillStyle = c; cx.fillRect(x, y, w, h); }

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  if (root && !root.hidden && !document.hidden) {
    cx.clearRect(0, 0, W, H);
    const k = t - moodAt, live = k < moodLen ? mood : 'idle', fade = live === 'idle' ? 0 : 1 - k / moodLen;
    let dx = 0, dy = 0;
    if (live === 'happy') dy = -Math.abs(Math.sin(k * 9)) * 9 * fade;
    else if (live === 'hop') dy = -Math.abs(Math.sin(k * 7)) * 5;
    else if (live === 'sad') { dx = Math.round(Math.sin(k * 45) * 2 * fade); dy = 2; }
    else if (live === 'wow') dy = k < 0.15 ? -6 * (k / 0.15) : -6 * fade;
    // 그림자
    const sw = 30 + dy * 1.2;
    cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(Math.round(32 - sw / 2), 67, Math.round(sw), 3);
    drawAvatar(cx, look, 32 + dx, 44 + Math.round(dy), SCALE, t);
    // 반응 효과 (도트)
    if (live === 'happy') {
      const s = Math.floor(t * 8) % 2;
      for (const [x, y] of [[6, 20], [56, 14], [52, 40]]) {
        px(x, y - 2 - s, 1, 5 + s * 2, '#ffe14d'); px(x - 2 - s, y, 5 + s * 2, 1, '#ffe14d');
      }
    } else if (live === 'sad') {
      const yy = 22 + Math.min(10, k * 14);
      px(50, yy, 3, 4, '#5ef2ff'); px(51, yy - 2, 1, 2, '#5ef2ff'); px(50, yy, 1, 1, '#ffffff');
    } else if (live === 'wow') {
      px(53, 6, 3, 9, '#ff4f6a'); px(53, 17, 3, 3, '#ff4f6a');
    }
  }
  requestAnimationFrame(frame);
}
