// 플랫폼 공통 "한 판" 기록 도구.
// 게임은 start()로 시작을 알리고, end()로 결과를 넘기면
//  - 코인/능력 통계(profile.record), 기기 안 최근 기록(gp-history-v1), 로그인 시 랭킹 저장을 한 번에 처리하고
//  - window에 'gp:game-end' 이벤트를 쏴서 나중에 업적·미션·통계가 같은 결과를 받아 쓸 수 있게 한다.
import * as backend from './backend.js';
import * as profile from './profile.js';

const HISTORY = 'gp-history-v1';
const readHistory = () => { try { const h = JSON.parse(localStorage.getItem(HISTORY) || '[]'); return Array.isArray(h) ? h : []; } catch { return []; } };

export function history(game) { return readHistory().filter(r => !game || r.game === game); }

export function start(game, { mode = 'normal', level = 1 } = {}) {
  const t0 = performance.now();
  let paused = 0, pauseAt = 0, done = false;
  window.dispatchEvent(new CustomEvent('gp:game-start', { detail: { game, mode, level } }));
  return {
    pause() { if (!pauseAt) pauseAt = performance.now(); },
    resume() { if (pauseAt) { paused += performance.now() - pauseAt; pauseAt = 0; } },
    elapsed() { return ((pauseAt || performance.now()) - t0 - paused) / 1000; },
    // r = { score, cleared, level, par, acc, coins:false(코인 안 줌), submit:false(랭킹 저장 안 함), extra }
    async end(r) {
      if (done) return { coins: 0, saved: false };
      done = true;
      const time = Math.round(this.elapsed() * 10) / 10;
      const score = Math.max(0, Math.round(r.score || 0));
      const entry = { game, mode, level: r.level ?? level, score, cleared: !!r.cleared, time, at: Date.now(), ...(r.extra ? { extra: r.extra } : {}) };
      const h = readHistory(); h.push(entry);
      try { localStorage.setItem(HISTORY, JSON.stringify(h.slice(-60))); } catch {}
      let coins = 0;
      if (r.coins !== false) coins = profile.record(game, { cleared: entry.cleared, level: entry.level, time, par: r.par, acc: r.acc, gain: r.gain ?? score });
      window.dispatchEvent(new CustomEvent('gp:game-end', { detail: { ...entry, coins } }));
      let saved = false, error = null;
      if (r.submit !== false && score > 0 && backend.user()) {
        try { await backend.submitScore(game, r.submitScore ?? score); saved = true; } catch (e) { error = e.message; }
      }
      return { coins, saved, error, entry };
    },
  };
}
