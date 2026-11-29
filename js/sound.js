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
  sfxBus.gain.setTargetAtTime(cfg.sfx * 0.9, now, 0.02);
  bgmBus.gain.setTargetAtTime(cfg.bgm * 0.32, now, 0.05);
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
  if (document.hidden) ac.suspend().catch(() => {}); else if (musicOn) ac.resume().catch(() => {});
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
export function play(name) { const f = SFX[name]; if (f) { unlock(); f(); } }

// ---------- 배경음악: 짧은 칩튠 루프를 미리 예약해 가며 재생 ----------
const BPM = 104, STEP = 60 / BPM / 4;
const N = s => s === '.' ? 0 : 440 * Math.pow(2, (s - 69) / 12);
// 16칸 x 4마디, 숫자는 MIDI 음높이
const LEAD = [[76, '.', 79, '.', 81, '.', 79, 76, '.', 74, '.', 76, '.', '.', '.', '.'], [72, '.', 74, '.', 76, '.', 74, 72, '.', 71, '.', 69, '.', '.', '.', '.'],
  [76, '.', 79, '.', 81, '.', 83, 84, '.', 83, '.', 81, '.', 79, '.', '.'], [77, '.', 76, '.', 74, '.', 72, 71, '.', 72, '.', 74, '.', '.', '.', '.']];
const BASS = [45, 45, 41, 43];
let musicOn = false, timer = null, nextT = 0, step = 0;
function schedule() {
  if (!ac) return;
  while (nextT < ac.currentTime + 0.25) {
    const bar = Math.floor(step / 16) % 4, s = step % 16, t = nextT - ac.currentTime;
    const n = LEAD[bar][s];
    if (n !== '.') tone(N(n), STEP * 1.8, { type: 'square', vol: 0.22, delay: t, bus: bgmBus });
    if (s % 4 === 0) tone(N(BASS[bar]), STEP * 3.2, { type: 'triangle', vol: 0.55, delay: t, bus: bgmBus });
    if (s % 4 === 2) tone(N(BASS[bar] + 12), STEP * 1.2, { type: 'triangle', vol: 0.3, delay: t, bus: bgmBus });
    if (s % 8 === 4) noiseHat(t);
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
export function music(on) {
  if (on === musicOn) return;
  musicOn = on;
  clearInterval(timer); timer = null;
  if (on) { unlock(); if (!ac) return; nextT = ac.currentTime + 0.05; timer = setInterval(schedule, 90); schedule(); }
}
