// 모든 게임이 같이 쓸 수 있는 소리 모듈: 효과음 + 칩튠 배경음악 + 음량 설정 (외부 파일 없이 WebAudio로 합성)
// 설정은 기기에 저장되고 게임끼리 공유된다: { bgm: 0~1, sfx: 0~1, muted }
const KEY = 'gp-sound-v1';
let cfg = { bgm: 0.5, sfx: 0.8, muted: false };
try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const listeners = new Set();
let ac = null, master = null, sfxBus = null, bgmBus = null;

const clamp01 = v => Math.max(0, Math.min(1, Number(v) || 0));
export const settings = () => ({ ...cfg });
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function set(patch) {
  const prev = cfg;
  cfg = { ...cfg, ...patch, bgm: clamp01(patch.bgm ?? cfg.bgm), sfx: clamp01(patch.sfx ?? cfg.sfx) };
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {}
  apply();
  for (const fn of listeners) { try { fn(cfg, prev); } catch {} }
}
export const toggleMute = () => set({ muted: !cfg.muted });

function apply() {
  if (!ac) return;
  const now = ac.currentTime;
  master.gain.setTargetAtTime(cfg.muted ? 0 : 1, now, 0.02);
  sfxBus.gain.setTargetAtTime(held ? 0 : cfg.sfx * 0.9, now, 0.02);
  bgmBus.gain.setTargetAtTime(cfg.bgm * 0.32 * (held ? 0.4 : 1), now, 0.05);
}

// 첫 터치/클릭 때 불러야 소리가 난다 (브라우저 자동재생 정책)
export function unlock() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); sfxBus = ac.createGain(); bgmBus = ac.createGain();
      sfxBus.connect(master); bgmBus.connect(master); master.connect(ac.destination);
      apply();
    } catch { ac = null; return; }
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
// 탭을 떠나면 소리를 멈추고 돌아오면 다시
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {});
});

export function tone(freq, dur = 0.1, { type = 'square', vol = 0.5, slide = 0, delay = 0, bus } = {}) {
  if (!ac || cfg.muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.25, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus || sfxBus); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur = 0.15, vol = 0.4, delay = 0, hp = 800) {
  if (!ac || cfg.muted) return;
  const t = ac.currentTime + delay, n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol * 0.25;
  s.connect(f).connect(g).connect(sfxBus); s.start(t);
}

// 이름으로 부르는 효과음
const SFX = {
  tap: () => tone(660, 0.05, { vol: 0.35 }),
  pick: () => tone(520, 0.07, { vol: 0.4, slide: 260 }),
  drop: () => tone(420, 0.08, { vol: 0.4, slide: -180 }),
  pop: () => { tone(880, 0.06, { vol: 0.4 }); tone(1320, 0.08, { vol: 0.3, delay: 0.05 }); },
  wrong: () => { tone(196, 0.16, { type: 'sawtooth', vol: 0.45 }); tone(147, 0.24, { type: 'sawtooth', vol: 0.45, delay: 0.12 }); },
  ok: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, { vol: 0.45, delay: i * 0.07 })),
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.14, { vol: 0.45, delay: i * 0.08 })); tone(1568, 0.4, { type: 'triangle', vol: 0.4, delay: 0.42 }); },
  star: () => { tone(1175, 0.08, { vol: 0.4 }); tone(1760, 0.18, { type: 'triangle', vol: 0.35, delay: 0.06 }); },
  hint: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.1, { type: 'triangle', vol: 0.4, delay: i * 0.06 })),
  taunt: () => { tone(330, 0.07, { vol: 0.3, slide: 120 }); tone(440, 0.07, { vol: 0.3, slide: -140, delay: 0.09 }); tone(330, 0.09, { vol: 0.3, slide: 160, delay: 0.18 }); },
  crack: () => noise(0.09, 0.6, 0, 1400),
  whoosh: () => { noise(0.35, 0.35, 0, 500); tone(220, 0.35, { type: 'triangle', vol: 0.3, slide: 600 }); },
  splash: () => { noise(0.3, 0.5, 0, 300); tone(300, 0.2, { type: 'sine', vol: 0.4, slide: -150 }); },
  click: () => tone(1200, 0.025, { vol: 0.25 }),
  tick: () => tone(1500, 0.02, { type: 'triangle', vol: 0.25 }),
  achieve: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.45, delay: i * 0.09 })),
};
const playListeners = new Set();
export function onPlay(fn) { playListeners.add(fn); return () => playListeners.delete(fn); }   // 내 캐릭터가 반응하려고 듣는다
export function play(name) { const f = SFX[name]; if (f) { unlock(); f(); } for (const fn of playListeners) { try { fn(name); } catch {} } }


// ---------- 다른 게임 코드가 같은 소리 장치를 쓰도록 ----------
// 게임이 직접 만든 소리도 이 출구(효과음 버스)로 보내면 음량·음소거·일시정지가 한 번에 적용된다
export function context() { unlock(); return ac; }
export function out() { unlock(); return sfxBus || (ac && ac.destination); }
// 일시정지 메뉴가 열리면 효과음(청소기·물총처럼 계속 나는 소리 포함)은 끄고 배경음악은 작게
let held = false;
export function hold(on) {
  held = !!on;
  if (!ac) return;
  const now = ac.currentTime;
  sfxBus.gain.setTargetAtTime(held ? 0 : cfg.sfx * 0.9, now, 0.03);
  bgmBus.gain.setTargetAtTime(cfg.bgm * 0.32 * (held ? 0.4 : 1), now, 0.08);
}

// ---------- 배경음악: 게임마다 분위기가 다른 짧은 칩튠 루프 ----------
const N = s => s === '.' ? 0 : 440 * Math.pow(2, (s - 69) / 12);
const _ = '.';
// lead: 16칸 x 4마디 (숫자는 MIDI 음높이), bass: 마디마다 뿌리음
const TRACKS = {
  // 허브·발상 퍼즐: 둥실둥실 우주 산책
  space: { bpm: 104, wave: 'square', lv: 0.22, bassMode: 'walk', hat: 8,
    lead: [[76, _, 79, _, 81, _, 79, 76, _, 74, _, 76, _, _, _, _], [72, _, 74, _, 76, _, 74, 72, _, 71, _, 69, _, _, _, _],
      [76, _, 79, _, 81, _, 83, 84, _, 83, _, 81, _, 79, _, _], [77, _, 76, _, 74, _, 72, 71, _, 72, _, 74, _, _, _, _]],
    bass: [45, 45, 41, 43] },
  // 붕어빵·재봉틀: 느긋하고 포근한 장사/수공예
  cozy: { bpm: 92, wave: 'triangle', lv: 0.34, bassMode: 'walk', hat: 0,
    lead: [[72, _, 76, _, 79, _, 76, _, 81, _, 79, _, 76, _, _, _], [74, _, 77, _, 81, _, 77, _, 79, _, _, _, 74, _, _, _],
      [76, _, 79, _, 84, _, 83, _, 81, _, 79, _, 76, _, _, _], [74, _, 76, _, 72, _, _, _, 67, _, 71, _, 72, _, _, _]],
    bass: [48, 53, 45, 43] },
  // 돼지 목욕·카페트 청소: 통통 튀는 빠른 액션
  drive: { bpm: 132, wave: 'square', lv: 0.2, bassMode: 'eighth', hat: 4,
    lead: [[69, _, 72, 69, 76, _, 74, 72, _, 69, _, 72, 74, _, 76, _], [77, _, 76, 74, 72, _, 74, _, 76, _, 72, _, 69, _, _, _],
      [69, _, 72, 69, 76, _, 79, _, 81, _, 79, 76, 74, _, 72, _], [71, _, 72, 74, 76, _, 74, _, 71, _, 67, _, 69, _, _, _]],
    bass: [45, 41, 48, 43] },
  // 방탈출·대칭 퍼즐: 조용히 생각하게 만드는 단조
  mystery: { bpm: 84, wave: 'triangle', lv: 0.3, bassMode: 'long', hat: 0,
    lead: [[74, _, _, 77, _, _, 81, _, 79, _, 77, _, 76, _, _, _], [74, _, _, 77, _, _, 82, _, 81, _, _, _, 77, _, _, _],
      [72, _, _, 76, _, _, 79, _, 77, _, 76, _, 72, _, _, _], [73, _, _, 76, _, _, 81, _, 79, _, 76, _, 73, _, _, _]],
    bass: [50, 46, 48, 45] },
  // 킹받쥬 점프: 약 올리는 반음 행진
  troll: { bpm: 120, wave: 'square', lv: 0.2, bassMode: 'eighth', hat: 4,
    lead: [[72, _, 72, 73, 74, _, _, 72, _, 79, _, 78, 77, _, _, _], [72, _, 72, 73, 74, _, _, 72, _, 67, _, 68, 69, _, _, _],
      [76, _, 75, _, 74, _, 73, _, 72, _, 71, _, 72, _, 79, _], [77, 76, 75, 74, 73, _, 72, _, 67, _, _, _, 60, _, _, _]],
    bass: [48, 48, 41, 43] },
  // 도자기 공방: 물레 돌아가는 느긋한 오음계
  clay: { bpm: 80, wave: 'triangle', lv: 0.3, bassMode: 'long', hat: 0,
    lead: [[72, _, _, 74, 76, _, 79, _, 76, _, 74, _, 72, _, _, _], [69, _, _, 72, 74, _, 76, _, 74, _, 72, _, 69, _, _, _],
      [72, _, _, 74, 76, _, 79, _, 81, _, 79, _, 76, _, 74, _], [74, _, _, 72, 69, _, 67, _, 69, _, _, _, 72, _, _, _]],
    bass: [48, 45, 41, 43] },
  // 사장실 청소: 엘리베이터 음악 같은 살랑살랑 스윙 (사장님 오기 전에 바쁘게)
  office: { bpm: 126, wave: 'square', lv: 0.18, bassMode: 'walk', hat: 4,
    lead: [[77, _, 81, _, 84, _, 81, 79, _, 77, _, 76, 77, _, _, _], [74, _, 77, _, 81, _, 79, _, 77, _, 74, _, 72, _, _, _],
      [77, _, 81, _, 84, _, 86, _, 84, 82, _, 81, 79, _, 77, _], [76, _, 79, _, 77, _, 74, _, 72, _, 76, _, 77, _, _, _]],
    bass: [41, 38, 46, 48] },
};
export const tracks = Object.keys(TRACKS);
let musicOn = false, timer = null, nextT = 0, step = 0, cur = TRACKS.space, curName = 'space';
function schedule() {
  if (!ac) return;
  const STEP = 60 / cur.bpm / 4;
  while (nextT < ac.currentTime + 0.25) {
    const bar = Math.floor(step / 16) % 4, s = step % 16, t = nextT - ac.currentTime;
    const n = cur.lead[bar][s], root = cur.bass[bar];
    if (n !== _) tone(N(n), STEP * 1.8, { type: cur.wave, vol: cur.lv, delay: t, bus: bgmBus });
    if (cur.bassMode === 'eighth') { if (s % 2 === 0) tone(N(root + (s % 4 === 2 ? 12 : 0)), STEP * 1.6, { type: 'triangle', vol: 0.5, delay: t, bus: bgmBus }); }
    else if (cur.bassMode === 'long') { if (s % 8 === 0) tone(N(root), STEP * 7, { type: 'triangle', vol: 0.5, delay: t, bus: bgmBus }); if (s % 8 === 4) tone(N(root + 7), STEP * 3, { type: 'sine', vol: 0.25, delay: t, bus: bgmBus }); }
    else { if (s % 4 === 0) tone(N(root), STEP * 3.2, { type: 'triangle', vol: 0.55, delay: t, bus: bgmBus }); if (s % 4 === 2) tone(N(root + 12), STEP * 1.2, { type: 'triangle', vol: 0.3, delay: t, bus: bgmBus }); }
    if (cur.hat && s % cur.hat === cur.hat / 2) noiseHat(t);
    nextT += STEP; step++;
  }
}
function noiseHat(delay) {
  if (!ac || cfg.muted) return;
  const t = ac.currentTime + delay, n = Math.floor(ac.sampleRate * 0.04), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = 0.05;
  s.connect(f).connect(g).connect(bgmBus); s.start(t);
}
// music(true, '곡 이름')으로 켜고, music(false)로 끈다. 다른 곡 이름을 주면 바로 바꿔 튼다.
export function music(on, name) {
  const want = name && TRACKS[name] ? name : curName;
  if (on === musicOn && (!on || want === curName)) return;
  musicOn = on; cur = TRACKS[want]; curName = want; step = 0;
  clearInterval(timer); timer = null;
  if (on) { unlock(); if (!ac) return; nextT = ac.currentTime + 0.05; timer = setInterval(schedule, 90); schedule(); }
}
export const playing = () => musicOn ? curName : null;
