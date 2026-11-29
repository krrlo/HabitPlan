// 모든 게임이 같이 쓰는 "픽셀 우주" 그리기 도구: 색, 별 배경, 픽셀 행성, 픽셀 상자, 상단 HUD
// 화면 확대 막기: iOS 사파리는 user-scalable=no를 무시해서 두 번 탭·핀치로 확대된다
if (typeof document !== 'undefined' && !window.__noZoom) {
  window.__noZoom = true;
  const stop = e => e.preventDefault();
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, stop, { passive: false });
  document.addEventListener('dblclick', e => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // 두 번 탭 확대는 retro.css의 touch-action:manipulation 이 막는다 (탭이 씹히지 않는 방법)
}
export const C = {
  void: '#07061a', deep: '#140f3a', panel: 'rgba(23,18,74,.92)',
  cyan: '#5ef2ff', mag: '#ff4fd8', yel: '#ffe14d', lime: '#7dff8a', ink: '#eae6ff', dim: '#9a93c9', red: '#ff5c7a',
};
export const PX = '"Press Start 2P",monospace';
export const KR = 'DotGothic16,system-ui,sans-serif';

// ---------- 별 ----------
let stars = [];
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
function makeStars() {
  const r = rng(7);
  stars = [];
  for (let i = 0; i < 170; i++) {
    const k = r();
    stars.push({ x: r(), y: r(), s: k < 0.75 ? 1 : k < 0.95 ? 2 : 3, ph: r() * 6.28, sp: 1 + r() * 2.5,
      c: k > 0.97 ? C.mag : k > 0.9 ? C.cyan : '#ffffff' });
  }
}
makeStars();

const shoots = [];
let shootClock = 1.5;
export function drawSpace(ctx, W, H, t, dt = 0.016, { shootEvery = 2.2 } = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.void); g.addColorStop(1, C.deep);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // 은하수 빛(천천히 일렁임)
  for (const [x, y, r, c, ph] of [[0.15, 0.3, 0.5, 'rgba(255,79,216,.11)', 0], [0.85, 0.65, 0.55, 'rgba(94,242,255,.09)', 2], [0.5, 0.95, 0.45, 'rgba(125,255,138,.05)', 4]]) {
    const cx = W * (x + Math.sin(t * 0.07 + ph) * 0.05), cy = H * (y + Math.cos(t * 0.05 + ph) * 0.04);
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * r);
    rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  }
  const u = 2;   // 픽셀 한 칸
  for (const s of stars) {
    const a = s.s === 1 ? 0.35 + 0.35 * Math.sin(t * s.sp + s.ph) : 0.7 + 0.3 * Math.sin(t * s.sp + s.ph);
    ctx.globalAlpha = Math.max(0.1, a);
    ctx.fillStyle = s.c;
    // 별이 아주 천천히 흘러간다 (가까운 별일수록 빠르게)
    const yy = ((s.y + t * 0.004 * s.s) % 1 + 1) % 1;
    const x = Math.round(s.x * W / u) * u, y = Math.round(yy * H / u) * u, z = s.s * u;
    if (s.s === 3) { ctx.fillRect(x - u, y, u * 3, u); ctx.fillRect(x, y - u, u, u * 3); }
    else ctx.fillRect(x, y, z, z);
  }
  ctx.globalAlpha = 1;
  // 별똥별 (여러 개가 쏟아진다)
  shootClock -= dt;
  if (shootClock <= 0) {
    const big = Math.random() < 0.3;
    shoots.push({ x: Math.random() * W * 1.1 - W * 0.2, y: Math.random() * H * 0.45 - 20, vx: 380 + Math.random() * 320, vy: 180 + Math.random() * 160,
      life: 0.9 + Math.random() * 0.6, max: 1.5, sz: big ? 6 : 4, c: [C.cyan, C.mag, C.yel, '#fff'][(Math.random() * 4) | 0] });
    shootClock = shootEvery * (0.4 + Math.random() * 1.2);
  }
  for (let i = shoots.length - 1; i >= 0; i--) {
    const s = shoots[i];
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.life <= 0) { shoots.splice(i, 1); continue; }
    const k = Math.atan2(s.vy, s.vx), dx = Math.cos(k) * s.sz * 2, dy = Math.sin(k) * s.sz * 2;
    for (let j = 0; j < 12; j++) {
      ctx.globalAlpha = (1 - j / 12) * Math.min(1, s.life * 2);
      ctx.fillStyle = j < 2 ? '#fff' : s.c;
      const q = j < 3 ? s.sz : Math.max(2, s.sz - 2);
      ctx.fillRect(Math.round(s.x - j * dx), Math.round(s.y - j * dy), q, q);
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- 도트 스프라이트: 작은 칸에 그린 뒤 확대 ----------
export function sprite(map, pal) {
  const h = map.length, w = map[0].length;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const ch = map[j][i];
    if (ch !== '.' && pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, j, 1, 1); }
  }
  return c;
}
export function blit(ctx, img, x, y, scale) {
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, Math.round(x - img.width * scale / 2), Math.round(y - img.height * scale / 2), img.width * scale, img.height * scale);
  ctx.imageSmoothingEnabled = prev;
}
// 이모지를 작게 그려서 도트처럼 확대
const emojiCache = new Map();
export function emojiSprite(e, px = 16) {
  const key = e + px;
  if (emojiCache.has(key)) return emojiCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = px + 2;
  const x = c.getContext('2d');
  x.font = `${px}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(e, (px + 2) / 2, (px + 2) / 2 + 1);
  // 반투명 가장자리를 없애서 또렷한 도트로
  const d = x.getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0;
  x.putImageData(d, 0, 0);
  emojiCache.set(key, c);
  return c;
}
export function drawEmoji(ctx, e, x, y, size, px = 16) {
  const sp = emojiSprite(e, px);
  blit(ctx, sp, x, y, size / sp.width);
}

// ---------- UFO / 로켓이 가끔 지나간다 ----------
const UFO = sprite([
  '.....cccc.....',
  '....cwwwwc....',
  '...cwwwwwwc...',
  '.mmmmmmmmmmmm.',
  'mmymmymmymmymm',
  '.mmmmmmmmmmmm.',
  '...cc....cc...',
], { c: C.cyan, w: '#d8fbff', m: C.mag, y: C.yel });
const ROCKET = sprite([
  '...w...',
  '..www..',
  '..wcw..',
  '.wwwww.',
  '.wwwww.',
  'mwwwwwm',
  'm.r.r.m',
  '..ror..',
  '...o...',
], { w: '#eae6ff', c: C.cyan, m: C.mag, r: '#ff5c7a', o: C.yel });
const flyers = [];
let flyClock = 3;
export function drawFlyers(ctx, W, H, t, dt = 0.016, every = 9) {
  flyClock -= dt;
  if (flyClock <= 0) {
    const rocket = Math.random() < 0.45, dir = Math.random() < 0.5 ? 1 : -1;
    flyers.push(rocket
      ? { k: 'r', x: W * (0.1 + Math.random() * 0.8), y: H + 40, vx: (Math.random() - .5) * 40, vy: -120 - Math.random() * 60 }
      : { k: 'u', x: dir > 0 ? -60 : W + 60, y: H * (0.1 + Math.random() * 0.35), vx: dir * (70 + Math.random() * 50), vy: 0, ph: Math.random() * 6 });
    flyClock = every * (0.6 + Math.random() * 0.8);
  }
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.x < -100 || f.x > W + 100 || f.y < -100) { flyers.splice(i, 1); continue; }
    if (f.k === 'u') {
      const y = f.y + Math.sin(t * 3 + f.ph) * 10;
      blit(ctx, UFO, f.x, y, 4);
      if (Math.sin(t * 2 + f.ph) > 0.6) {          // 빔
        ctx.fillStyle = 'rgba(94,242,255,.18)';
        ctx.beginPath(); ctx.moveTo(f.x - 10, y + 14); ctx.lineTo(f.x + 10, y + 14); ctx.lineTo(f.x + 34, y + 110); ctx.lineTo(f.x - 34, y + 110); ctx.fill();
      }
    } else {
      blit(ctx, ROCKET, f.x, f.y, 4);
      ctx.fillStyle = Math.random() < 0.5 ? C.yel : '#ff8a5c';
      ctx.fillRect(Math.round(f.x - 4 + (Math.random() - .5) * 6), Math.round(f.y + 22 + Math.random() * 10), 8, 8);
    }
  }
}

// 궤도를 도는 행성들 (배경용)
export function drawOrbiters(ctx, W, H, t, list) {
  for (const p of list) {
    const x = W * p.x + Math.cos(t * p.sp + p.ph) * p.ax;
    const y = H * p.y + Math.sin(t * p.sp + p.ph) * p.ay;
    drawPlanet(ctx, x, y, p.r, p);
  }
}

// ---------- 픽셀 행성 (작게 그린 뒤 확대해서 진짜 도트처럼) ----------
const planetCache = new Map();
function planetSprite(r, body, shade, ring) {
  const key = r + body + shade + ring;
  if (planetCache.has(key)) return planetCache.get(key);
  const R = Math.max(6, Math.round(r / 4));      // 4배 확대할 작은 그림
  const S = R * 4 + 4;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const cx = S / 2, cy = S / 2;
  const back = (front) => {                      // 고리 (뒤쪽 / 앞쪽)
    if (!ring) return;
    x.fillStyle = ring;
    for (let a = 0; a < Math.PI * 2; a += 0.02) {
      const px = Math.round(cx + Math.cos(a) * R * 1.9), py = Math.round(cy + Math.sin(a) * R * 0.5);
      if ((Math.sin(a) > 0) === front) x.fillRect(px, py, 1, 1);
    }
  };
  back(false);
  for (let yy = -R; yy <= R; yy++) for (let xx = -R; xx <= R; xx++) {
    const d = Math.hypot(xx, yy);
    if (d > R) continue;
    const light = (xx + yy) / (R * 2);             // 왼쪽 위가 밝다
    const band = Math.sin(yy * 0.9) > 0.6;
    let col = body;
    if (light > 0.2 || (light > 0.05 && ((xx + yy) & 1))) col = shade;   // 디더링 그림자
    if (band && light <= 0.2) col = shade;
    if (d > R - 1 && light < -0.2) col = '#ffffff';
    x.fillStyle = col; x.fillRect(Math.round(cx + xx), Math.round(cy + yy), 1, 1);
  }
  back(true);
  planetCache.set(key, c);
  return c;
}
export function drawPlanet(ctx, x, y, r, { body = '#8b5cf6', shade = '#4c2a9e', ring = C.cyan } = {}) {
  const sp = planetSprite(r, body, shade, ring);
  const k = 4;
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sp, Math.round(x - sp.width * k / 2), Math.round(y - sp.height * k / 2), sp.width * k, sp.height * k);
  ctx.imageSmoothingEnabled = prev;
}

// ---------- 픽셀 상자 (모서리가 계단처럼 깎인 테두리) ----------
export function pxBox(ctx, x, y, w, h, fill, border, b = 3) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(x + b, y + b, w - b * 2, h - b * 2); }
  if (border) {
    ctx.fillStyle = border;
    ctx.fillRect(x + b, y, w - b * 2, b); ctx.fillRect(x + b, y + h - b, w - b * 2, b);
    ctx.fillRect(x, y + b, b, h - b * 2); ctx.fillRect(x + w - b, y + b, b, h - b * 2);
  }
}

// 칸칸이 나뉜 게이지
export function pxBar(ctx, x, y, w, h, pct, color, vertical = false) {
  pxBox(ctx, x, y, w, h, 'rgba(0,0,0,.55)', C.dim, 2);
  const n = vertical ? Math.max(4, Math.floor((h - 8) / 8)) : Math.max(6, Math.floor((w - 8) / 9));
  const on = Math.round(n * Math.max(0, Math.min(1, pct)));
  ctx.fillStyle = color;
  for (let i = 0; i < on; i++) {
    if (vertical) { const ch = (h - 8) / n; ctx.fillRect(x + 4, Math.round(y + h - 4 - (i + 1) * ch + 1), w - 8, Math.max(2, Math.round(ch - 2))); }
    else { const cw = (w - 8) / n; ctx.fillRect(Math.round(x + 4 + i * cw), y + 4, Math.max(2, Math.round(cw - 2)), h - 8); }
  }
}

// ---------- 상단 HUD (두 게임 공통) ----------
export function drawTopHUD(ctx, W, { level, sub, pct, label, color = C.cyan }) {
  const x0 = 60;                                    // 왼쪽 60px은 목록(←) 버튼 자리
  pxBox(ctx, x0, 12, W - x0 - 12, 58, C.panel, C.cyan, 3);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = C.yel; ctx.font = `12px ${PX}`;
  ctx.fillText(`LV.${String(level).padStart(2, '0')}`, x0 + 13, 32);
  ctx.fillStyle = C.dim; ctx.font = `11px ${KR}`;
  ctx.fillText(sub, x0 + 13, 54);
  const bx = Math.min(x0 + 13 + Math.max(84, ctx.measureText(sub).width + 10), W * 0.55), bw = W - bx - 26;
  ctx.fillStyle = C.ink; ctx.font = `12px ${KR}`; ctx.textAlign = 'right';
  ctx.fillText(label, bx + bw, 27);
  pxBar(ctx, bx, 38, bw, 20, pct, color);
}

// 화면 아래쪽 안내 말풍선
export function drawTip(ctx, W, y, text) {
  // 화면이 좁으면 글자를 여러 줄로 나눠 말풍선 밖으로 넘치지 않게
  ctx.font = `14px ${KR}`;
  const maxW = Math.min(W - 24, 460) - 32, lines = [];
  let line = '';
  for (const word of String(text).split(' ')) {
    const tryL = line ? line + ' ' + word : word;
    if (line && ctx.measureText(tryL).width > maxW) { lines.push(line); line = word; } else line = tryL;
  }
  if (line) lines.push(line);
  const w = Math.min(W - 24, Math.max(...lines.map(l => ctx.measureText(l).width)) + 36), lh = 19, h = 22 + lines.length * lh;
  const top = Math.min(y - 20, y + 20 - h);
  pxBox(ctx, W / 2 - w / 2, top, w, h, C.panel, C.mag, 3);
  ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + 11 + lh / 2 + i * lh + 1));
}

// 글자 이모지를 도트 이미지로 바꿔 넣기 (시작/결과 카드의 큰 그림)
export function setPixelEmoji(el, e, size = 72) {
  if (!el) return;
  try {
    const img = document.createElement('img');
    img.src = emojiSprite(e, 16).toDataURL(); img.alt = e;
    img.style.cssText = `width:${size}px;height:${size}px;image-rendering:pixelated`;
    el.textContent = ''; el.append(img);
  } catch { el.textContent = e; }
}
export function pixelizeBigs() {
  for (const el of document.querySelectorAll('.big')) setPixelEmoji(el, el.textContent.trim());
}
