// 뚝딱 재봉틀: 초크선을 따라 바늘을 움직여 박음질하는 게임
import * as backend from '../../js/backend.js';

const GAME_ID = 'sewing';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const N = 360;                      // 경로를 나눈 점의 수
const END = N - 8;                  // 이 지점까지 박으면 완성 (끝점 근처면 충분)
let W = 0, H = 0, DPR = 1;
let state = 'intro';                // intro | play | clear
let level = 1, runScore = 0;
let t = 0, levelTime = 0;
let path = [];                      // [{x,y,nx,ny}] 초크선 위의 점들 (nx,ny는 진행 방향)
let pathLen = 0, tol = 22;
let prog = 0;                       // 지금까지 박은 위치(점 인덱스)
let stitches = [];
let lastStitch = null;
let devSum = 0, devCount = 0;       // 정확도 계산용
let chunkDev = 0, chunkCnt = 0, nextMilestone = 0.125;
let ptr = { x: -999, y: -999, known: false, down: false, touch: false };
let sewingUntil = 0, offTrack = false;
const pops = [];                    // 떠오르는 글자와 실밥 조각
const THREAD = ['#e8506a', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6'];

// ---------- 화면 ----------
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  if (path.length) buildPath(true);
}
window.addEventListener('resize', resize);

// ---------- 초크선 만들기 ----------
function catmull(p0, p1, p2, p3, k) {
  const k2 = k * k, k3 = k2 * k;
  return 0.5 * ((2 * p1) + (-p0 + p2) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k2 + (-p0 + 3 * p1 - 3 * p2 + p3) * k3);
}
let shape = null;                   // 레벨마다 한 번 정한 곡선 모양 (정규화 좌표)
function newShape() {
  const bends = Math.min(2 + level, 7);
  const amp = Math.min(0.14 + level * 0.03, 0.34);
  const pts = [];
  let sign = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i <= bends; i++) {
    const u = i / bends;
    const v = 0.5 + sign * amp * (0.6 + Math.random() * 0.4);
    pts.push({ u, v });
    sign = -sign;
  }
  pts.unshift({ u: -0.1, v: pts[0].v }); pts.push({ u: 1.1, v: pts[pts.length - 1].v });
  shape = pts;
}
function buildPath(keepProgress) {
  const vertical = H >= W;           // 세로 화면이면 위에서 아래로, 가로면 왼쪽에서 오른쪽으로
  const area = vertical
    ? { x: W * 0.14, y: H * 0.2, w: W * 0.72, h: H * 0.62 }
    : { x: W * 0.12, y: H * 0.24, w: W * 0.76, h: H * 0.6 };
  const raw = [];
  const segs = shape.length - 3;
  for (let i = 0; i < N; i++) {
    const f = (i / (N - 1)) * segs;
    const s = Math.min(segs - 1, Math.floor(f)), k = f - s;
    const a = shape[s], b = shape[s + 1], c = shape[s + 2], d = shape[s + 3];
    const u = catmull(a.u, b.u, c.u, d.u, k), v = catmull(a.v, b.v, c.v, d.v, k);
    raw.push(vertical
      ? { x: area.x + v * area.w, y: area.y + Math.max(0, Math.min(1, u)) * area.h }
      : { x: area.x + Math.max(0, Math.min(1, u)) * area.w, y: area.y + v * area.h });
  }
  path = raw.map((p, i) => {
    const q = raw[Math.min(N - 1, i + 2)], o = raw[Math.max(0, i - 2)];
    const dx = q.x - o.x, dy = q.y - o.y, l = Math.hypot(dx, dy) || 1;
    return { x: p.x, y: p.y, nx: dx / l, ny: dy / l };
  });
  pathLen = 0;
  for (let i = 1; i < N; i++) pathLen += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  tol = Math.max(13, (24 - level * 1.2)) * Math.min(1.25, Math.max(0.8, Math.min(W, H) / 400));
  if (!keepProgress) { prog = 0; stitches = []; lastStitch = null; }
}

// ---------- 흐름 ----------
function startLevel() {
  state = 'play';
  levelTime = 0; prog = 0; stitches = []; lastStitch = null;
  devSum = devCount = chunkDev = chunkCnt = 0; nextMilestone = 0.125;
  pops.length = 0; offTrack = false;
  newShape(); buildPath(false);
  $('intro').hidden = true; $('clear').hidden = true;
}

function finishLevel() {
  state = 'clear';
  const acc = devCount ? devSum / devCount : 0;
  const stars = acc >= 0.8 ? 3 : acc >= 0.6 ? 2 : 1;
  const par = pathLen / 140 + 6;
  const gain = Math.round(acc * 800) + stars * 300 + level * 200 + Math.max(0, Math.round((par - levelTime) * 10));
  runScore += gain;
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `정확도 ${Math.round(acc * 100)}% · ${levelTime.toFixed(1)}초`;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  for (let i = 0; i < 20; i++) {
    pops.push({ kind: 'bit', x: W / 2, y: H / 2, vx: (Math.random() - .5) * 400, vy: -150 - Math.random() * 300, life: 1.2, c: THREAD[i % 5] });
  }
  recordScore();
  setTimeout(() => { if (state === 'clear') $('clear').hidden = false; }, 700);
}

async function recordScore() {
  const rec = $('rec');
  rec.className = 'rec';
  if (!backend.configured) { rec.textContent = ''; return; }
  if (!backend.user()) {
    rec.innerHTML = '로그인하면 랭킹에 기록돼요 → <a href="../../index.html?login=1&next=games/sewing/index.html">로그인하기</a>';
    return;
  }
  rec.textContent = '랭킹에 기록하는 중…';
  try {
    await backend.submitScore(GAME_ID, runScore);
    rec.className = 'rec ok';
    rec.textContent = '🏆 랭킹에 기록했어요!';
  } catch (err) {
    rec.className = 'rec bad';
    rec.textContent = `기록하지 못했어요 (${err.message})`;
  }
}

function showWho() {
  const w = $('who');
  const u = backend.configured ? backend.user() : null;
  if (!backend.configured) w.textContent = '';
  else w.innerHTML = u ? '👤 <b></b>님으로 플레이 중 · 랭킹에 기록돼요' : '로그인하지 않았어요 · <a href="../../index.html?login=1&next=games/sewing/index.html">로그인하면 랭킹에 기록돼요</a>';
  if (u) w.querySelector('b').textContent = u.nickname;
}
showWho();

$('start').onclick = () => { level = 1; runScore = 0; startLevel(); };
$('next').onclick = () => { level++; startLevel(); };
$('retry').onclick = () => { startLevel(); };

// ---------- 입력 ----------
// 마우스: 누르지 않아도 움직이면 바늘이 따라온다. 터치: 손가락으로 드래그.
function setPtr(e) {
  const r = canvas.getBoundingClientRect();
  ptr.touch = e.pointerType === 'touch' || e.pointerType === 'pen';
  ptr.x = e.clientX - r.left;
  ptr.y = e.clientY - r.top - (ptr.touch ? 44 : 0);   // 손가락에 가리지 않게 살짝 위
  ptr.known = true;
}
canvas.addEventListener('pointerdown', e => { ptr.down = true; setPtr(e); canvas.setPointerCapture(e.pointerId); sew(); });
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' || ptr.down) { setPtr(e); sew(); }
});
const release = e => { ptr.down = false; if (e.pointerType !== 'mouse') ptr.known = false; };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ptr.known = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// 바늘이 움직일 때마다: 선에서 얼마나 떨어졌는지 보고 앞으로 박는다
function sew() {
  if (state !== 'play' || !ptr.known) return;
  const lo = Math.max(0, prog - 3), hi = Math.min(N - 1, prog + 70);
  let best = -1, bd = Infinity;
  for (let i = lo; i <= hi; i++) {
    const d = Math.hypot(ptr.x - path[i].x, ptr.y - path[i].y);
    if (d < bd) { bd = d; best = i; }
  }
  offTrack = bd > tol * 2;
  if (offTrack || best <= prog) return;
  const target = Math.min(best, prog + 28);
  const ratio = bd / tol;
  const q = Math.max(0, 1 - ratio / 2);               // 가운데 1, 가장자리 0
  const steps = target - prog;
  devSum += q * steps; devCount += steps; chunkDev += q * steps; chunkCnt += steps;
  prog = target;
  sewingUntil = t + 0.12;
  // 실제 바늘 위치에 땀을 찍는다 (선에서 벗어나 있으면 삐뚤빼뚤하게 보임)
  if (!lastStitch || Math.hypot(ptr.x - lastStitch.x, ptr.y - lastStitch.y) >= 9) {
    stitches.push({ x: ptr.x, y: ptr.y, a: Math.atan2(path[prog].ny, path[prog].nx) });
    lastStitch = { x: ptr.x, y: ptr.y };
  }
  if (prog / END >= nextMilestone) {
    const avg = chunkCnt ? chunkDev / chunkCnt : 0;
    const [txt, col] = avg > 0.82 ? ['Excellent!!', '#1d4ed8'] : avg > 0.62 ? ['Great!', '#059669'] : avg > 0.4 ? ['Good', '#d97706'] : ['Oops…', '#dc2626'];
    pops.push({ kind: 'text', x: ptr.x, y: ptr.y - 40, vx: 0, vy: -40, life: 1.1, txt, c: col });
    chunkDev = chunkCnt = 0; nextMilestone += 0.125;
  }
  if (prog >= END) finishLevel();
}

// ---------- 갱신 ----------
function update(dt) {
  t += dt;
  if (state === 'play') levelTime += dt;
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.life -= dt;
    if (p.life <= 0) { pops.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'bit') p.vy += 700 * dt;
  }
}

// ---------- 그리기 ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawTable() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#d9a56b'); g.addColorStop(1, '#b67c47');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(90,50,20,.12)'; ctx.lineWidth = 2;        // 나뭇결
  for (let y = 20; y < H; y += 38) { ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(W * .3, y + 8, W * .6, y - 8, W, y + 4); ctx.stroke(); }
  // 천
  const m = Math.min(W, H) * 0.045;
  const fx = m, fy = H * 0.13, fw = W - m * 2, fh = H * 0.82 - m;
  ctx.save();
  ctx.shadowColor = 'rgba(60,30,10,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#fff6df'; roundRect(fx, fy, fw, fh, 14); ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(fx, fy, fw, fh, 14); ctx.clip();
  ctx.strokeStyle = 'rgba(200,170,120,.22)'; ctx.lineWidth = 1;     // 올 무늬
  for (let x = fx; x < fx + fw; x += 9) { ctx.beginPath(); ctx.moveTo(x, fy); ctx.lineTo(x, fy + fh); ctx.stroke(); }
  for (let y = fy; y < fy + fh; y += 9) { ctx.beginPath(); ctx.moveTo(fx, y); ctx.lineTo(fx + fw, y); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(214,160,110,.7)'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2;  // 가장자리 박음선
  roundRect(fx + 8, fy + 8, fw - 16, fh - 16, 10); ctx.stroke(); ctx.setLineDash([]);
}

function tracePath(from, to) {
  ctx.beginPath();
  ctx.moveTo(path[from].x, path[from].y);
  for (let i = from + 1; i <= to; i++) ctx.lineTo(path[i].x, path[i].y);
}

function drawGuide() {
  if (!path.length) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  tracePath(0, N - 1);                                              // 넓은 허용 범위
  ctx.strokeStyle = 'rgba(120,190,255,.28)'; ctx.lineWidth = tol * 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(120,190,255,.45)'; ctx.lineWidth = tol * 2.2; ctx.stroke();
  tracePath(0, N - 1);                                              // 초크 가운데 선
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
  // 시작점과 끝점
  if (state === 'play' && prog < 3) {
    const pulse = 1 + Math.sin(t * 6) * 0.18;
    ctx.fillStyle = 'rgba(59,130,246,.85)';
    ctx.beginPath(); ctx.arc(path[0].x, path[0].y, 11 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e3a8a'; ctx.font = '700 13px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('여기서 시작!', path[0].x, path[0].y - 20);
  }
  ctx.fillStyle = '#ef4444';
  ctx.beginPath(); ctx.arc(path[N - 1].x, path[N - 1].y, 7, 0, Math.PI * 2); ctx.fill();
}

function drawStitches() {
  const col = THREAD[(level - 1) % THREAD.length];
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 4;
  for (const s of stitches) {
    ctx.beginPath(); ctx.moveTo(s.x - Math.cos(s.a) * 5, s.y - Math.sin(s.a) * 5 + 1.5);
    ctx.lineTo(s.x + Math.cos(s.a) * 5, s.y + Math.sin(s.a) * 5 + 1.5); ctx.stroke();
  }
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  for (const s of stitches) {
    ctx.beginPath(); ctx.moveTo(s.x - Math.cos(s.a) * 5, s.y - Math.sin(s.a) * 5);
    ctx.lineTo(s.x + Math.cos(s.a) * 5, s.y + Math.sin(s.a) * 5); ctx.stroke();
  }
}

function drawMachine() {
  if (state !== 'play' || !ptr.known) return;
  const sewing = t < sewingUntil;
  const bob = sewing ? Math.sin(t * 60) * 9 : 0;
  const x = ptr.x, y = ptr.y;
  // 바늘대 (위에서 내려오는 금속 막대)
  const g = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
  g.addColorStop(0, '#9aa3ad'); g.addColorStop(.5, '#f1f4f7'); g.addColorStop(1, '#8c959f');
  ctx.fillStyle = g;
  ctx.globalAlpha = 0.92;
  ctx.fillRect(x - 5, y - 96, 10, 96 - 34 + bob);
  ctx.globalAlpha = 1;
  // 누름발
  ctx.fillStyle = '#6b7280';
  roundRect(x - 16, y - 16, 32, 8, 3); ctx.fill();
  ctx.fillStyle = '#4b5563'; ctx.fillRect(x - 14, y - 9, 28, 4);
  // 바늘
  ctx.strokeStyle = offTrack ? '#ef4444' : '#e5e7eb'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - 28 + bob); ctx.lineTo(x, y + 2 + bob * 0.4); ctx.stroke();
  if (offTrack) {
    ctx.fillStyle = 'rgba(239,68,68,.95)'; ctx.font = '700 14px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('선으로 돌아와요!', x, y + 28);
  }
}

function drawPops() {
  for (const p of pops) {
    if (p.kind === 'text') {
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.font = '900 22px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = '#fffbe8'; ctx.strokeText(p.txt, p.x, p.y);
      ctx.fillStyle = p.c; ctx.fillText(p.txt, p.x, p.y);
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 10, 3);
      ctx.globalAlpha = 1;
    }
  }
}

function drawHUD() {
  if (state === 'intro') return;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  roundRect(12, 12, W - 24, 56, 16); ctx.fill();
  const acc = devCount ? devSum / devCount : 1;
  ctx.fillStyle = '#4a3a30'; ctx.font = '700 17px system-ui,sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`Lv.${level}`, 28, 32);
  ctx.font = '600 13px system-ui,sans-serif'; ctx.fillStyle = '#8a7a70';
  ctx.fillText(`${levelTime.toFixed(0)}초 · ${runScore.toLocaleString()}점`, 28, 52);
  const bx = 150, bw = W - 150 - 28, by = 30, bh = 18, pct = state === 'clear' ? 1 : Math.min(1, prog / END);
  ctx.fillStyle = '#eee3d8'; roundRect(bx, by, bw, bh, 9); ctx.fill();
  if (pct > 0.01) { ctx.fillStyle = '#60a5fa'; roundRect(bx, by, Math.max(18, bw * pct), bh, 9); ctx.fill(); }
  ctx.fillStyle = '#1e3a5f'; ctx.font = '700 12px system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`박음질 ${Math.round(pct * 100)}% · 정확도 ${Math.round(acc * 100)}%`, bx + bw / 2, by + bh / 2 + 1);
  if (state === 'play' && levelTime < 6 && prog < 3) {
    ctx.fillStyle = 'rgba(255,255,255,.92)'; roundRect(W / 2 - 150, H - 74, 300, 40, 20); ctx.fill();
    ctx.fillStyle = '#4a3a30'; ctx.font = '700 14px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ptr.touch || !('onmousemove' in window) ? '파란 점에서 시작해 선을 따라 드래그하세요' : '파란 점으로 마우스를 옮기고 선을 따라가세요', W / 2, H - 54);
  }
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawTable();
  drawGuide();
  drawStitches();
  drawPops();
  drawMachine();
  drawHUD();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!document.hidden) { update(dt); render(); }
  requestAnimationFrame(loop);
}
resize();
newShape(); buildPath(false);        // 시작 화면 뒤에도 곡선이 보이도록
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = {
  get state() { return state; }, get level() { return level; }, get runScore() { return runScore; },
  get path() { return path; }, get prog() { return prog; }, get tol() { return tol; },
  movePointer(x, y) { ptr.x = x; ptr.y = y; ptr.known = true; sew(); },
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('../../sw.js').catch(() => {});
}
