// 모든 게임이 같이 쓰는 "픽셀 우주" 그리기 도구: 색, 별 배경, 픽셀 행성, 픽셀 상자, 상단 HUD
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

let shoot = null, nextShoot = 3;
export function drawSpace(ctx, W, H, t, dt = 0.016) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.void); g.addColorStop(1, C.deep);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // 은하수 빛(아주 은은하게)
  for (const [x, y, r, c] of [[0.15, 0.3, 0.5, 'rgba(255,79,216,.10)'], [0.85, 0.65, 0.55, 'rgba(94,242,255,.08)']]) {
    const rg = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, Math.max(W, H) * r);
    rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  }
  const u = 2;   // 픽셀 한 칸
  for (const s of stars) {
    const a = s.s === 1 ? 0.35 + 0.35 * Math.sin(t * s.sp + s.ph) : 0.7 + 0.3 * Math.sin(t * s.sp + s.ph);
    ctx.globalAlpha = Math.max(0.1, a);
    ctx.fillStyle = s.c;
    const x = Math.round(s.x * W / u) * u, y = Math.round(s.y * H / u) * u, z = s.s * u;
    if (s.s === 3) {   // 큰 별은 십자 모양
      ctx.fillRect(x - u, y, u * 3, u); ctx.fillRect(x, y - u, u, u * 3);
    } else ctx.fillRect(x, y, z, z);
  }
  ctx.globalAlpha = 1;
  // 별똥별
  nextShoot -= dt;
  if (!shoot && nextShoot <= 0) { shoot = { x: Math.random() * W * 0.7, y: Math.random() * H * 0.3, life: 0.8 }; nextShoot = 4 + Math.random() * 5; }
  if (shoot) {
    shoot.life -= dt; shoot.x += 520 * dt; shoot.y += 260 * dt;
    if (shoot.life <= 0) shoot = null;
    else for (let i = 0; i < 10; i++) {
      ctx.globalAlpha = (1 - i / 10) * Math.min(1, shoot.life * 2);
      ctx.fillStyle = i < 2 ? '#fff' : C.cyan;
      ctx.fillRect(Math.round(shoot.x - i * 8), Math.round(shoot.y - i * 4), 4, 4);
    }
    ctx.globalAlpha = 1;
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
  pxBox(ctx, 12, 12, W - 24, 58, C.panel, C.cyan, 3);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = C.yel; ctx.font = `12px ${PX}`;
  ctx.fillText(`LV.${String(level).padStart(2, '0')}`, 26, 32);
  ctx.fillStyle = C.dim; ctx.font = `12px ${KR}`;
  ctx.fillText(sub, 26, 54);
  const bx = 120, bw = W - bx - 26;
  ctx.fillStyle = C.ink; ctx.font = `12px ${KR}`; ctx.textAlign = 'right';
  ctx.fillText(label, bx + bw, 27);
  pxBar(ctx, bx, 38, bw, 20, pct, color);
}

// 화면 아래쪽 안내 말풍선
export function drawTip(ctx, W, y, text) {
  ctx.font = `14px ${KR}`;
  const w = Math.min(W - 24, ctx.measureText(text).width + 36);
  pxBox(ctx, W / 2 - w / 2, y - 20, w, 40, C.panel, C.mag, 3);
  ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, y + 1);
}
