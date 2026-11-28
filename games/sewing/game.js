// 뚝딱 재봉틀: 바늘은 고정, 천을 끌어서 초크선을 따라 박음질하는 게임
import * as backend from '../../js/backend.js';

const GAME_ID = 'sewing';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const N = 360;                      // 초크선을 나눈 점의 수
const END = N - 8;                  // 이 지점까지 박으면 완성 (끝점 근처면 충분)
let W = 0, H = 0, DPR = 1;
let state = 'intro';                // intro | play | clear
let level = 1, runScore = 0;
let t = 0, levelTime = 0;
let path = [];                      // 천 좌표계의 초크선 점들 [{x,y,nx,ny}]
let fab = { w: 0, h: 0 };           // 천 크기 (화면보다 크다)
let off = { x: 0, y: 0 };           // 천의 위치 (화면 좌표). 천을 끌면 이 값이 바뀐다.
let pathLen = 0, tol = 22;
let prog = 0;                       // 지금까지 박은 위치(점 인덱스)
let stitches = [];                  // 천 좌표계의 땀들
let lastStitch = null;
let devSum = 0, devCount = 0;       // 정확도 계산용
let chunkDev = 0, chunkCnt = 0, nextMilestone = 0.125;
let drag = null;                    // 천을 끄는 중이면 {x,y}
let sewingUntil = 0, offTrack = false;
const READY = 1.6;                 // 시작 후 천이 움직이기 전까지 준비 시간(초)
const STROKES_PER_SEC = 7;         // 바늘이 1초에 오르내리는 횟수
let strokeCount = 0, movedSinceStroke = false;
const pops = [];                    // 떠오르는 글자와 실밥 조각
const THREAD = ['#e8506a', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6'];

const vertical = () => H >= W;
// 바늘은 항상 같은 자리에 있다
const needle = () => (vertical() ? { x: W / 2, y: H * 0.42 } : { x: W * 0.3, y: H * 0.52 });
// 바늘 끝이 가리키는 천 위의 점
const tip = () => { const n = needle(); return { x: n.x - off.x, y: n.y - off.y }; };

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
  const bends = Math.min(3 + level * 2, 14);
  const amp = Math.min(0.16 + level * 0.03, 0.34);
  const pts = [];
  let sign = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i <= bends; i++) {
    pts.push({ u: i / bends, v: 0.5 + sign * amp * (0.6 + Math.random() * 0.4) });
    sign = -sign;
  }
  pts.unshift({ u: -0.1, v: pts[0].v }); pts.push({ u: 1.1, v: pts[pts.length - 1].v });
  shape = pts;
}
function buildPath(keepProgress) {
  const grow = Math.min(1.5 + 0.12 * level, 2.6);          // 레벨이 오를수록 천이 길어진다
  const v = vertical();
  fab = v ? { w: W * 0.94, h: H * grow } : { w: W * grow, h: H * 0.8 };
  const area = v
    ? { x: fab.w * 0.14, y: fab.h * 0.1, w: fab.w * 0.72, h: fab.h * 0.8 }
    : { x: fab.w * 0.1, y: fab.h * 0.15, w: fab.w * 0.8, h: fab.h * 0.7 };
  const raw = [];
  const segs = shape.length - 3;
  for (let i = 0; i < N; i++) {
    const f = (i / (N - 1)) * segs;
    const s = Math.min(segs - 1, Math.floor(f)), k = f - s;
    const a = shape[s], b = shape[s + 1], c = shape[s + 2], d = shape[s + 3];
    const u = Math.max(0, Math.min(1, catmull(a.u, b.u, c.u, d.u, k)));
    const w = catmull(a.v, b.v, c.v, d.v, k);
    raw.push(v ? { x: area.x + w * area.w, y: area.y + u * area.h } : { x: area.x + u * area.w, y: area.y + w * area.h });
  }
  path = raw.map((p, i) => {
    const q = raw[Math.min(N - 1, i + 2)], o = raw[Math.max(0, i - 2)];
    const dx = q.x - o.x, dy = q.y - o.y, l = Math.hypot(dx, dy) || 1;
    return { x: p.x, y: p.y, nx: dx / l, ny: dy / l };
  });
  pathLen = 0;
  for (let i = 1; i < N; i++) pathLen += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  tol = Math.max(13, 24 - level * 1.2) * Math.min(1.25, Math.max(0.8, Math.min(W, H) / 400));
  if (!keepProgress) { prog = 0; stitches = []; lastStitch = null; }
  const n = needle(), p = path[keepProgress ? prog : 0];
  off = { x: n.x - p.x, y: n.y - p.y };                     // 바늘 밑에 시작점(또는 현재 위치)이 오도록
}

// ---------- 흐름 ----------
function startLevel() {
  state = 'play';
  levelTime = 0; prog = 0; stitches = []; lastStitch = null;
  devSum = devCount = chunkDev = chunkCnt = 0; nextMilestone = 0.125;
  pops.length = 0; offTrack = false; drag = null; movedSinceStroke = false; strokeCount = Math.floor(t * STROKES_PER_SEC + 0.5);
  newShape(); buildPath(false);
  $('intro').hidden = true; $('clear').hidden = true;
}

function finishLevel() {
  state = 'clear'; drag = null;
  const acc = devCount ? devSum / devCount : 0;
  const stars = acc >= 0.8 ? 3 : acc >= 0.6 ? 2 : 1;
  const par = pathLen / 140 + 6;
  const gain = Math.round(acc * 800) + stars * 300 + level * 200 + Math.max(0, Math.round((par - levelTime) * 10));
  runScore += gain;
  $('stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('clear-msg').textContent = `정확도 ${Math.round(acc * 100)}% · ${levelTime.toFixed(1)}초`;
  $('score-box').innerHTML = `+${gain.toLocaleString()}점 <small>이번 판 총 ${runScore.toLocaleString()}점</small>`;
  const n = needle();
  for (let i = 0; i < 20; i++) {
    pops.push({ kind: 'bit', x: n.x, y: n.y, vx: (Math.random() - .5) * 400, vy: -150 - Math.random() * 300, life: 1.2, c: THREAD[i % 5] });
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

// ---------- 입력: 누른 채 끌면 천이 따라 움직인다 (마우스, 터치 공통) ----------
function moveFabric(dx, dy) {
  const n = needle();
  off.x = Math.min(n.x, Math.max(n.x - fab.w, off.x + dx));    // 바늘이 천 밖으로 나가지 않게
  off.y = Math.min(n.y, Math.max(n.y - fab.h, off.y + dy));
  sew();
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  drag = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('grabbing');
});
canvas.addEventListener('pointermove', e => {
  if (!drag || state !== 'play') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag = { x: e.clientX, y: e.clientY };
  moveFabric(dx, dy);
});
const release = () => { drag = null; canvas.classList.remove('grabbing'); };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// 천이 움직일 때마다: 바늘 끝이 초크선에서 얼마나 떨어졌는지 보고 앞으로 박는다
function nearest() {
  const q = tip();
  const lo = Math.max(0, prog - 3), hi = Math.min(N - 1, prog + 70);
  let best = -1, bd = Infinity;
  for (let i = lo; i <= hi; i++) {
    const d = Math.hypot(q.x - path[i].x, q.y - path[i].y);
    if (d < bd) { bd = d; best = i; }
  }
  return { best, bd, q };
}

function sew() {
  if (state !== 'play') return;
  const { best, bd, q } = nearest();
  offTrack = bd > tol * 2;
  if (offTrack || best <= prog) return;
  const target = Math.min(best, prog + 28);
  const q2 = Math.max(0, 1 - bd / tol / 2);            // 가운데 1, 가장자리 0
  const steps = target - prog;
  devSum += q2 * steps; devCount += steps; chunkDev += q2 * steps; chunkCnt += steps;
  prog = target;
  sewingUntil = t + 0.12;
  movedSinceStroke = true;
  if (prog / END >= nextMilestone) {
    const avg = chunkCnt ? chunkDev / chunkCnt : 0;
    const [txt, col] = avg > 0.82 ? ['Excellent!!', '#1d4ed8'] : avg > 0.62 ? ['Great!', '#059669'] : avg > 0.4 ? ['Good', '#d97706'] : ['Oops…', '#dc2626'];
    const n = needle();
    pops.push({ kind: 'text', x: n.x, y: n.y - 120, vx: 0, vy: -40, life: 1.1, txt, c: col });
    chunkDev = chunkCnt = 0; nextMilestone += 0.125;
  }
  if (prog >= END) finishLevel();
}

// ---------- 갱신 ----------
function update(dt) {
  t += dt;
  if (state === 'play') {
    levelTime += dt;
    if (levelTime > READY) {
      const { bd } = nearest();
      if (bd <= tol * 2) {
        // 천은 곡선을 알아서 따라가지 않고, 곧게(세로 화면은 위로, 가로 화면은 왼쪽으로) 밀려간다.
        // 곡선 구간에서는 사용자가 천을 옆으로 끌어서 선을 맞춰야 한다.
        const spd = Math.min(60 + level * 10, 150) * Math.min(1.3, Math.max(0.8, Math.min(W, H) / 400));
        const n = needle();
        if (vertical()) off.y = Math.min(n.y, Math.max(n.y - fab.h, off.y - spd * dt));
        else off.x = Math.min(n.x, Math.max(n.x - fab.w, off.x - spd * dt));
      }
      sew();
    }
    const strokes = Math.floor(t * STROKES_PER_SEC + 0.5);   // 위상 0.5 = 바늘이 가장 아래
    if (strokes !== strokeCount) {
      strokeCount = strokes;
      if (movedSinceStroke && !offTrack) {                    // 천이 움직인 만큼, 선 위에서만 박힌다
        const q = tip();
        stitches.push({ x: q.x, y: q.y, a: Math.atan2(path[Math.min(prog, N - 1)].ny, path[Math.min(prog, N - 1)].nx) });
      }
      movedSinceStroke = false;
    }
  }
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
}

// 천 (끌면 움직인다) — 안에 초크선, 땀이 같이 그려진다
function drawFabric() {
  ctx.save();
  ctx.translate(off.x, off.y);
  ctx.save();
  ctx.shadowColor = 'rgba(60,30,10,.4)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#fff6df'; roundRect(0, 0, fab.w, fab.h, 16); ctx.fill();
  ctx.restore();
  roundRect(0, 0, fab.w, fab.h, 16); ctx.clip();
  // 올 무늬 (화면에 보이는 부분만)
  ctx.strokeStyle = 'rgba(200,170,120,.22)'; ctx.lineWidth = 1;
  const x0 = Math.max(0, Math.floor(-off.x / 9) * 9), x1 = Math.min(fab.w, -off.x + W);
  const y0 = Math.max(0, Math.floor(-off.y / 9) * 9), y1 = Math.min(fab.h, -off.y + H);
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 9) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
  for (let y = y0; y <= y1; y += 9) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(214,160,110,.7)'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2;   // 가장자리 박음선
  roundRect(10, 10, fab.w - 20, fab.h - 20, 10); ctx.stroke(); ctx.setLineDash([]);
  drawGuide();
  drawStitches();
  ctx.restore();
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
  ctx.fillStyle = '#3b82f6';                                        // 시작점
  ctx.beginPath(); ctx.arc(path[0].x, path[0].y, 8, 0, Math.PI * 2); ctx.fill();
  const e = path[N - 1];                                            // 끝 깃발
  ctx.fillStyle = '#ef4444';
  ctx.beginPath(); ctx.arc(e.x, e.y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '11px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('끝', e.x, e.y + 1);
}

function drawStitches() {
  const col = THREAD[(level - 1) % THREAD.length];
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (const s of stitches) {
    const c = Math.cos(s.a) * 5, d = Math.sin(s.a) * 5;
    ctx.moveTo(s.x - c, s.y - d + 1.5); ctx.lineTo(s.x + c, s.y + d + 1.5);
  }
  ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  ctx.beginPath();
  for (const s of stitches) {
    const c = Math.cos(s.a) * 5, d = Math.sin(s.a) * 5;
    ctx.moveTo(s.x - c, s.y - d); ctx.lineTo(s.x + c, s.y + d);
  }
  ctx.stroke();
}

// 고정된 재봉틀 바늘
function drawMachine() {
  const n = needle();
  const phase = (t * STROKES_PER_SEC) % 1;
  const d = state === 'intro' ? 0 : (1 - Math.cos(phase * Math.PI * 2)) / 2;   // 0 = 위, 1 = 천을 찌른 순간
  const tipY = n.y - 24 + d * 26;                                              // 바늘 끝 높이
  const x = n.x, y = n.y;
  // 재봉틀 머리와 바늘대
  const g = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
  g.addColorStop(0, '#9aa3ad'); g.addColorStop(.5, '#f1f4f7'); g.addColorStop(1, '#8c959f');
  ctx.fillStyle = '#5eb5a6'; roundRect(x - 34, y - 150, 68, 64, 14); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; roundRect(x - 26, y - 144, 20, 12, 6); ctx.fill();
  ctx.fillStyle = '#3f8f82'; ctx.beginPath(); ctx.arc(x + 18, y - 118, 10, 0, Math.PI * 2); ctx.fill();   // 손잡이 바퀴
  ctx.fillStyle = g; ctx.fillRect(x - 5, y - 88, 10, tipY - 34 - (y - 88));
  // 누름발
  ctx.fillStyle = '#6b7280'; roundRect(x - 16, y - 16, 32, 8, 3); ctx.fill();
  ctx.fillStyle = '#4b5563'; ctx.fillRect(x - 14, y - 9, 28, 4);
  // 바늘
  ctx.strokeStyle = offTrack ? '#ef4444' : '#e5e7eb'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, tipY - 34); ctx.lineTo(x, tipY + 2); ctx.stroke();
  // 바늘 끝 표시 (지금 박히는 자리)
  ctx.strokeStyle = offTrack ? 'rgba(239,68,68,.9)' : 'rgba(59,130,246,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y + 4, 9 + d * 2, 0, Math.PI * 2); ctx.stroke();
  if (offTrack && state === 'play') {
    ctx.fillStyle = 'rgba(239,68,68,.95)'; ctx.font = '14px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('선으로 돌아와요!', x, y + 34);
  }
}

// 천을 끌어야 할 방향을 알려주는 화살표 (초반 레벨) 와 시작 카운트다운
function drawHint() {
  if (state !== 'play') return;
  const n = needle();
  if (levelTime < READY) {
    ctx.fillStyle = 'rgba(30,58,95,.9)'; ctx.font = '20px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`준비… ${Math.ceil(READY - levelTime)}`, n.x, n.y + 74);
    return;
  }
  if (level > 3) return;
  const { best, bd, q } = nearest();
  if (bd < tol * 0.8) return;
  const P = path[best];
  const dx = q.x - P.x, dy = q.y - P.y, l = Math.hypot(dx, dy) || 1;   // 천을 이 방향으로 끌면 선이 바늘 밑으로 온다
  const ux = dx / l, uy = dy / l, k = (Math.sin(t * 8) + 1) / 2;
  const cx = n.x + ux * (46 + k * 10), cy = n.y + uy * (46 + k * 10) + 6;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(uy, ux));
  ctx.fillStyle = offTrack ? 'rgba(239,68,68,.95)' : 'rgba(59,130,246,.9)';
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -12); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPops() {
  for (const p of pops) {
    if (p.kind === 'text') {
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.font = '22px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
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
  roundRect(12, 12, W - 24, 56, 0); ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.stroke();
  const acc = devCount ? devSum / devCount : 1;
  ctx.fillStyle = '#4a3a30'; ctx.font = '17px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`Lv.${level}`, 28, 32);
  ctx.font = '13px DotGothic16,system-ui,sans-serif'; ctx.fillStyle = '#8a7a70';
  ctx.fillText(`${levelTime.toFixed(0)}초 · ${runScore.toLocaleString()}점`, 28, 52);
  const bx = 150, bw = W - 150 - 28, by = 30, bh = 18, pct = state === 'clear' ? 1 : Math.min(1, prog / END);
  ctx.fillStyle = '#eee3d8'; roundRect(bx, by, bw, bh, 9); ctx.fill();
  if (pct > 0.01) { ctx.fillStyle = '#60a5fa'; roundRect(bx, by, Math.max(18, bw * pct), bh, 9); ctx.fill(); }
  ctx.fillStyle = '#1e3a5f'; ctx.font = '12px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`박음질 ${Math.round(pct * 100)}% · 정확도 ${Math.round(acc * 100)}%`, bx + bw / 2, by + bh / 2 + 1);
  if (state === 'play' && levelTime < 8 && prog < 40) {
    ctx.fillStyle = 'rgba(255,255,255,.92)'; roundRect(W / 2 - 150, H - 74, 300, 40, 20); ctx.fill();
    ctx.fillStyle = '#4a3a30'; ctx.font = '14px DotGothic16,system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('천이 저절로 밀려가요! 끌어서 선을 바늘 밑에 맞추세요', W / 2, H - 54);
  }
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawTable();
  drawFabric();
  drawHint();
  drawMachine();
  drawPops();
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
newShape(); buildPath(false);        // 시작 화면 뒤에도 천이 보이도록
requestAnimationFrame(loop);

// 개발/테스트용 훅
window.__game = {
  get state() { return state; }, get level() { return level; }, get runScore() { return runScore; },
  get path() { return path; }, get prog() { return prog; }, get tol() { return tol; },
  get off() { return { x: off.x, y: off.y }; }, get stitchCount() { return stitches.length; }, get offTrack() { return offTrack; },
  get steer() { const { best, q } = nearest(); return { dx: q.x - path[best].x, dy: q.y - path[best].y }; }, get needle() { return needle(); },
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('../../sw.js').catch(() => {});
}
