// 친구 도전장: 서버 없이 링크에 내 점수를 담아 보낸다.
// 친구가 링크로 게임을 열면 목표 점수가 보이고, 끝나면 둘의 점수를 비교한다.
const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));

export function incoming(game) {
  try {
    const v = new URLSearchParams(location.search).get('vs');
    if (!v) return null;
    const o = dec(v);
    if (o.g !== game || typeof o.s !== 'number' || !o.n) return null;
    return { name: String(o.n).slice(0, 12), score: Math.max(0, Math.round(o.s)), level: o.l || 1 };
  } catch { return null; }
}

// 시작 화면에 도전장 배너
export function showBanner(card, vs) {
  if (!vs || !card) return;
  const b = document.createElement('div');
  b.className = 'vs-banner';
  b.innerHTML = '<small>⚔️ 도전장이 도착했어요!</small><div><b></b>님의 기록 <strong></strong>점</div><small>이 점수를 넘으면 승리!</small>';
  b.querySelector('b').textContent = vs.name;
  b.querySelector('strong').textContent = vs.score.toLocaleString();
  card.insertBefore(b, card.querySelector('ul') || card.firstChild);
}

// 결과 화면: 비교 + 도전장 보내기 버튼
export function resultBox(el, game, title, vs, myScore, myLevel, myName) {
  if (!el) return;
  el.textContent = '';
  if (vs) {
    const win = myScore > vs.score, tie = myScore === vs.score;
    const box = document.createElement('div');
    box.className = 'vs-result ' + (win ? 'win' : tie ? 'tie' : 'lose');
    box.innerHTML = `<div class="vs-row"><span>나</span><b>${myScore.toLocaleString()}</b></div><div class="vs-row"><span class="nm"></span><b>${vs.score.toLocaleString()}</b></div><div class="vs-verdict">${win ? '🏆 승리! 도전 성공' : tie ? '🤝 무승부' : `😤 ${(vs.score - myScore).toLocaleString()}점 차이로 지는 중`}</div>`;
    box.querySelector('.nm').textContent = vs.name;
    el.append(box);
  }
  if (myScore > 0) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn ghost share';
    btn.textContent = vs ? '⚔️ 결과로 다시 도전장 보내기' : '⚔️ 친구에게 도전장 보내기';
    const msg = document.createElement('p'); msg.className = 'share-msg';
    btn.onclick = () => share(game, title, myScore, myLevel, myName, msg);
    el.append(btn, msg);
  }
}

export async function share(game, title, score, level, name, msgEl) {
  const base = location.href.split('?')[0].split('#')[0];
  const url = `${base}?vs=${enc({ g: game, s: score, l: level, n: name || '익명' })}`;
  const text = `[킹받쥬못하쥬안되쥬] ${title}에서 ${score.toLocaleString()}점! 이거 넘을 수 있어? 😏`;
  try {
    if (navigator.share) { await navigator.share({ title: '도전장 ⚔️', text, url }); if (msgEl) msgEl.textContent = '도전장을 보냈어요!'; return url; }
  } catch (e) { if (e && e.name === 'AbortError') return url; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); if (msgEl) msgEl.textContent = '링크를 복사했어요! 카톡이나 SNS에 붙여넣어 보내세요.'; }
  catch { if (msgEl) { msgEl.textContent = '아래 링크를 복사해서 보내세요: '; const a = document.createElement('input'); a.value = url; a.readOnly = true; a.onclick = () => a.select(); msgEl.append(a); } }
  return url;
}
