// 삐딱하게 생각하쥬: 문제 모음.
// 각 문제 = { id, icon, par(기준 초), q(질문, [글자:id]는 만질 수 있는 조각), hint, answer, why(풀고 나서 보여줄 한 줄), setup(api) }
// api 사용법은 game.js의 makeApi()를 보세요. 좌표 x,y는 놀이판 기준 %, s는 화면 짧은 변의 %.
const pick = (a, r) => a[(r() * a.length) | 0];

export const PUZZLES = [
  // 1 ------------------------------------------------------------
  {
    id: 'bigplanet', icon: '🪐', par: 12,
    q: '가장 큰 행성을 눌러줘',
    hint: '보이는 행성 몇 개가 전부일까요? 화면을 넓게 봐요.',
    answer: '뒤에 크게 깔린 배경 행성을 눌러요.',
    why: '배경도 행성이쥬! 화면 전체를 보는 눈, 이제 생겼어요.',
    setup(a) {
      const big = a.add({ html: '<div class="bigp"></div>', x: 84, y: 96, s: 120, cls: 'bgplanet', z: 0 });
      a.tap(big, ({ x, y }) => {
        const c = a.center(big), r = big.getBoundingClientRect().width * 0.4;
        if (Math.hypot(x - c.x, y - c.y) < r) a.win();
      });
      const wrong = { '🪐': '더 큰 게 있쥬~', '🌍': '지구보다 큰 게 있쥬~', '🌕': '달은 행성이 아니고 위성이쥬!', '☀️': '태양은 행성이 아니고 별이쥬 ㅋㅋ' };
      for (const [e, x, y, s] of [['🪐', 20, 28, 18], ['🌍', 52, 32, 22], ['🌕', 22, 70, 12], ['☀️', 84, 16, 14]]) {
        const n = a.add({ e, x, y, s, z: 2, cls: 'float' });
        a.tap(n, () => a.wrong(wrong[e]));
      }
    },
  },
  // 2 ------------------------------------------------------------
  {
    id: 'moonword', icon: '🌕', par: 14,
    q: '지구 옆에 [달:moon]을 놓아줘',
    hint: '화면 위에서 달을 찾을 수 없다면… 글자는요?',
    answer: '질문에 있는 "달" 글자를 지구 옆으로 끌어다 놓아요.',
    why: '질문 글자도 만질 수 있쥬. 이 게임의 첫 번째 비밀이에요!',
    setup(a) {
      const earth = a.add({ e: '🌍', x: 62, y: 52, s: 28, cls: 'float' });
      a.tap(earth, () => a.say('달이 어디 있을까쥬~?'));
      const star = a.add({ e: '⭐', x: 18, y: 22, s: 10, cls: 'twinkle' });
      a.tap(star, () => a.wrong('그건 별이쥬~'));
      const ufo = a.add({ e: '🛸', x: 22, y: 78, s: 14, cls: 'float' });
      a.tap(ufo, () => a.wrong('그건 UFO쥬 ㅋㅋ'));
      const tok = a.tok('moon');
      a.drag(tok, { mode: 'ghost', drop: ({ x, y }) => {
        if (!a.hit(earth, x, y, a.unit() * 22)) return false;
        tok.classList.add('gone');
        const p = a.toPct(x, y);
        a.add({ e: '🌕', x: p.x, y: p.y, s: 11, cls: 'pop' });
        a.win(); return true;
      } });
    },
  },
  // 3 ------------------------------------------------------------
  {
    id: 'answerword', icon: '✅', par: 12,
    q: '다음 중 [정답:ans]을 골라줘',
    hint: '보기 중에는 정답이 없어요. 그럼 "정답"은 어디에 쓰여 있죠?',
    answer: '질문 속 "정답" 글자를 눌러요.',
    why: '보기 밖에 정답이 있었쥬. 함정은 늘 고정관념이에요.',
    setup(a) {
      const lines = ['그건 오답이쥬', '오답이라고 써 있쥬~', '글자를 읽어보쥬 ㅋㅋ', '그것도 오답이쥬!'];
      [[30, 36], [70, 36], [30, 68], [70, 68]].forEach(([x, y], i) => {
        const n = a.add({ text: i === 2 ? '오답?' : '오답', x, y, s: 16, cls: 'opt' });
        a.tap(n, () => a.wrong(lines[i]));
      });
      a.tap(a.tok('ans'), () => a.win());
    },
  },
  // 4 ------------------------------------------------------------
  {
    id: 'dontpress', icon: '🔴', par: 12,
    q: '빨간 버튼을 절대 누르지 마',
    hint: '하지 말라는 걸 안 하는 것도 행동이에요.',
    answer: '아무것도 누르지 말고 6초만 기다려요.',
    why: '가만히 있는 것도 정답! 참는 자가 이기쥬.',
    intro: '…눌러봐쥬. 아무 일도 안 일어나쥬~',
    setup(a) {
      const btn = a.add({ html: '<div class="redbtn"><i></i></div>', x: 50, y: 54, s: 44 });
      let stops = [];
      const arm = () => {
        stops.forEach(f => f());
        stops = [
          a.after(2000, () => a.say('진짜 한 번만 눌러보쥬?')),
          a.after(4000, () => a.say('…안 누를 거쥬? 진짜쥬?')),
          a.after(6000, () => a.win()),
        ];
      };
      a.tap(btn, () => { btn.classList.remove('press'); void btn.offsetWidth; btn.classList.add('press'); a.wrong('눌렀쥬? ㅋㅋㅋ 처음부터!'); arm(); });
      arm();
    },
  },
  // 5 ------------------------------------------------------------
  {
    id: 'rocket', icon: '🚀', par: 14,
    q: '로켓을 발사해줘',
    hint: '버튼이 없어도 로켓은 움직일 수 있어요.',
    answer: '로켓을 손가락으로 화면 위쪽 끝까지 밀어 올려요.',
    why: '버튼이 고장 나면 손으로 쏘면 되쥬!',
    setup(a) {
      a.add({ html: '<div class="launchpad"></div>', x: 50, y: 80, s: 34, z: 1 });
      const rocket = a.add({ e: '🚀', x: 50, y: 64, s: 26, rot: -45, z: 2, cls: 'idle' });
      const btn = a.add({ text: '발사!', x: 50, y: 92, s: 13, cls: 'uibtn' });
      let fell = false;
      a.tap(btn, () => {
        if (fell) return;
        fell = true; btn.classList.add('fall'); a.sfx('crack');
        a.say('어? 버튼이 떨어졌쥬 ㅋㅋㅋ');
      });
      a.drag(rocket, { mode: 'move', bound: false,
        move: () => rocket.classList.toggle('thrust', rocket._y < 55),
        drop: () => {
          if (rocket._y > 24) { rocket.classList.remove('thrust'); return false; }
          rocket.classList.add('launch'); a.sfx('whoosh'); a.after(450, () => a.win()); return true;
        } });
    },
  },
  // 6 ------------------------------------------------------------
  {
    id: 'egg', icon: '🐣', par: 15,
    q: '알을 부화시켜줘',
    hint: '알은 두드린다고 깨어나지 않아요. 엄마 새는 어떻게 하죠?',
    answer: '알을 꾹 누르고 기다려서 따뜻하게 품어줘요.',
    why: '따뜻하게 꾹~ 품으면 깨어나쥬. 기다림의 미학!',
    setup(a) {
      const egg = a.add({ e: '🥚', x: 50, y: 52, s: 36, cls: 'egg' });
      a.add({ html: '<div class="nest"></div>', x: 50, y: 66, s: 46, z: 0 });
      const lines = ['톡톡? 그걸론 안 되쥬~', '두드리면 깨지쥬!', '알이 아프쥬 ㅋㅋ', '좀 더 다정하게쥬…'];
      let taps = 0;
      a.hold(egg, 2500, () => { a.emoji(egg, '🐣'); egg.classList.add('hatch'); a.sfx('pop'); a.win(); }, {
        progress: k => { egg.style.setProperty('--warm', k.toFixed(2)); egg.classList.toggle('wobble', k > 0.35); },
        cancel: () => { egg.style.setProperty('--warm', 0); egg.classList.remove('wobble'); },
        tap: () => { a.sfx('crack'); egg.classList.remove('tapped'); void egg.offsetWidth; egg.classList.add('tapped'); a.say(lines[taps++ % lines.length]); },
      });
    },
  },
  // 7 ------------------------------------------------------------
  {
    id: 'hidecat', icon: '🐱', par: 18,
    q: '고양이가 숨었어! 찾아줘',
    hint: '놀이판 밖도 숨을 곳이에요. 질문 카드 뒤는요?',
    answer: '질문 카드를 끌어서 치우면 뒤에 고양이가 있어요.',
    why: '질문 카드 뒤에 숨어 있었쥬. 카드도 움직이는 물건이에요!',
    setup(a) {
      for (const [x, y] of [[24, 38], [70, 30], [48, 74]]) {
        const box = a.add({ e: '📦', x, y, s: 18 });
        a.tap(box, () => { box.classList.remove('peek'); void box.offsetWidth; box.classList.add('peek'); a.wrong('비었쥬~ ㅋㅋ'); });
      }
      const plant = a.add({ e: '🪴', x: 84, y: 74, s: 16 });
      a.tap(plant, () => a.wrong('화분이쥬. 고양이 아니쥬~'));
      const card = a.hud.card;
      const cat = document.createElement('div'); cat.className = 'obj hidden-cat'; cat.dataset.id = 'cat';
      const pos = () => { const r = card.getBoundingClientRect(); cat.style.left = (r.right - 30) + 'px'; cat.style.top = (r.top + r.height / 2) + 'px'; };
      a.extra(cat); a.emoji(cat, '🐱'); pos();
      a.on(window, 'resize', pos);
      a.tap(cat, () => { cat.classList.add('found'); a.win(); });
      a.dragCard();
    },
  },
  // 8 ------------------------------------------------------------
  {
    id: 'count', icon: '👽', par: 25,
    q: '외계인은 모두 몇 명일까?',
    hint: '숨을 수 있는 곳이 두 군데 있어요. 바위 밑, 그리고 우주선 안!',
    answer: '보이는 외계인 + 바위 밑 1명 + UFO 안 1명을 더해요.',
    why: '숨은 외계인까지 찾아냈쥬. 눈썰미 합격!',
    setup(a) {
      const n = 2 + ((a.rand() * 3) | 0);
      const spots = [[18, 22], [44, 18], [30, 46], [58, 44], [84, 52]].sort(() => a.rand() - 0.5);
      for (let i = 0; i < n; i++) a.add({ e: '👽', x: spots[i][0], y: spots[i][1], s: 13, cls: 'float' });
      a.add({ e: '👽', x: 24, y: 80, s: 12, z: 1 });
      const rock = a.add({ e: '🪨', x: 24, y: 80, s: 24, z: 3 });
      a.drag(rock, { mode: 'move', tap: () => a.say('묵직한 바위쥬…') });
      const ufo = a.add({ e: '🛸', x: 74, y: 20, s: 20, cls: 'float' });
      let open = false;
      a.tap(ufo, () => {
        if (open) return; open = true; a.sfx('pop');
        const al = a.add({ e: '👽', x: 74, y: 20, s: 12, z: 1, cls: 'popout' });
        a.after(30, () => a.place(al, 78, 34));
        a.say('앗, 들켰쥬?');
      });
      a.keypad(n + 2, { wrong: v => +v === n ? '눈에 보이는 게 다가 아니쥬~' : +v === n + 1 ? '거의 다 왔쥬! 한 명 더~' : null });
    },
  },
  // 9 ------------------------------------------------------------
  {
    id: 'hundred', icon: '👆', par: 25,
    q: '버튼을 [1:d1][0:z1][0:z2]번 눌러줘',
    hint: '100번은 너무 많아요. 숫자를 줄일 방법은 없을까요?',
    answer: '질문의 "100"에서 0 하나를 끌어서 빼면 10번만 누르면 돼요.',
    why: '0을 빼면 10번! 숫자도 만질 수 있는 물건이쥬.',
    setup(a) {
      let target = 100, count = 0;
      const btn = a.add({ text: 'PUSH', x: 50, y: 50, s: 30, cls: 'pushbtn' });
      const ctr = a.add({ text: '0 / 100', x: 50, y: 82, s: 11, cls: 'counter' });
      const upd = () => { ctr.textContent = `${count} / ${target}`; };
      const lines = { 10: '팔 아프쥬? ㅋㅋ', 30: '아직 70번 남았쥬~', 60: '…진짜 다 누를 거쥬?', 90: '헉, 거의 다 했쥬?!' };
      a.tap(btn, () => {
        count++; a.sfx('tap'); upd();
        btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit');
        if (lines[count] && target === 100) a.say(lines[count]);
        if (count >= target) { if (target === 100) a.achieve('tapper'); a.win(); }
      });
      for (const id of ['z1', 'z2']) {
        const t = a.tok(id);
        a.drag(t, { mode: 'ghost', drop: ({ x, y }) => {
          if (a.hit(a.hud.card, x, y)) return false;
          t.classList.add('gone'); target = target / 10; upd(); a.sfx('pop');
          a.say(target === 10 ? '어…? 10번이 됐쥬?!' : '1번?! 그건 반칙이쥬!!');
          if (count >= target) a.win();
          return true;
        } });
      }
    },
  },
  // 10 -----------------------------------------------------------
  {
    id: 'sundown', icon: '🌙', par: 16, areaClass: 'sky',
    q: '밤이 되게 해줘',
    hint: '밤은 해가 지면 오죠.',
    answer: '해를 끌어서 땅 아래로 내려요.',
    why: '해를 지게 하면 밤이쥬. 오늘의 천문학 끝!',
    setup(a) {
      const ground = a.add({ html: '<div class="ground"></div>', x: 50, y: 92, s: 100, z: 4, cls: 'wide', h: 16 });
      void ground;
      a.add({ e: '🏠', x: 22, y: 76, s: 18, z: 5 });
      a.add({ e: '🌳', x: 80, y: 74, s: 20, z: 5 });
      const lamp = a.add({ e: '💡', x: 38, y: 30, s: 10 });
      a.tap(lamp, () => a.say('전구를 끈다고 밤이 오진 않쥬~'));
      const sun = a.add({ e: '☀️', x: 72, y: 22, s: 22, z: 3, cls: 'spin' });
      a.drag(sun, { mode: 'move', bound: false,
        move: () => a.area.style.setProperty('--dusk', Math.max(0, Math.min(1, (sun._y - 25) / 55)).toFixed(2)),
        drop: () => {
          if (sun._y < 80) return true;
          a.area.classList.add('night'); a.area.style.setProperty('--dusk', 1);
          a.add({ e: '🌙', x: 24, y: 18, s: 14, cls: 'pop' });
          a.after(500, () => a.win()); return true;
        } });
    },
  },
  // 11 -----------------------------------------------------------
  {
    id: 'clock', icon: '⏰', par: 18,
    q: '지금은 밤 10시. 킹받쥬는 5시간 뒤에 일어나. 몇 시에 일어날까?',
    hint: '시계 바늘은 12를 넘으면 다시 1부터 돌아요.',
    answer: '10 + 5 = 15… 시계로는 3시예요.',
    why: '15시가 아니라 새벽 3시! 시계는 빙글빙글 돌쥬.',
    setup(a) {
      a.add({ e: '⏰', x: 50, y: 46, s: 40, cls: 'wiggle' });
      a.add({ e: '😴', x: 82, y: 22, s: 12, cls: 'float' });
      a.keypad(3, { wrong: v => v === '15' ? '15시? 이 시계엔 12까지밖에 없쥬 ㅋㅋ' : +v > 12 ? '시계엔 그런 숫자 없쥬~' : null });
    },
  },
  // 12 -----------------------------------------------------------
  {
    id: 'scale', icon: '⚖️', par: 22,
    q: '저울을 수평으로 맞춰줘',
    hint: '무언가를 더하는 것만 방법은 아니에요.',
    answer: '왼쪽 접시의 바위를 저울 밖으로 내려놓아요.',
    why: '빼는 것도 맞추는 방법이쥬. 비워야 평평해져요!',
    setup(a) {
      a.add({ html: '<div class="scale-post"></div>', x: 50, y: 62, s: 40, z: 1 });
      const beam = a.add({ html: '<div class="beam"></div>', x: 50, y: 40, s: 70, z: 2 });
      const panL = a.add({ html: '<div class="pan"></div>', x: 22, y: 50, s: 26, z: 2 });
      const panR = a.add({ html: '<div class="pan"></div>', x: 78, y: 50, s: 26, z: 2 });
      const items = [];
      const mk = (e, w, x, y, side, s) => { const n = a.add({ e, x, y, s, z: 5 }); n.w = w; n.side = side; items.push(n); return n; };
      const rock = mk('🪨', 5, 22, 44, 'L', 18);
      mk('🍃', 0.2, 30, 88, null, 9); mk('🍃', 0.2, 46, 90, null, 9); mk('🍃', 0.2, 62, 88, null, 9);
      let ang = 0, done = false;
      const layout = () => {
        const L = items.filter(i => i.side === 'L').reduce((s, i) => s + i.w, 0), R = items.filter(i => i.side === 'R').reduce((s, i) => s + i.w, 0);
        ang = Math.max(-16, Math.min(16, (R - L) * 4));
        beam.style.setProperty('--rot', ang + 'deg');
        const r = a.area.getBoundingClientRect(), u = a.unit(), half = 30 * u;
        const cx = r.width * 0.5, cy = r.height * 0.40, rad = ang * Math.PI / 180;
        const end = s => ({ x: (cx + s * half * Math.cos(rad)) / r.width * 100, y: (cy + s * half * Math.sin(rad)) / r.height * 100 + 10 });
        const pl = end(-1), pr = end(1);
        a.place(panL, pl.x, pl.y); a.place(panR, pr.x, pr.y);
        for (const side of ['L', 'R']) {
          const p = side === 'L' ? pl : pr;
          items.filter(i => i.side === side).forEach((i, k) => a.place(i, p.x + (k % 3 - 1) * 5, p.y - 6 - Math.floor(k / 3) * 4));
        }
        return Math.abs(L - R) < 0.01;
      };
      for (const it of items) {
        a.drag(it, { mode: 'move', drop: ({ x, y }) => {
          if (done) return true;
          const was = it.side;
          it.side = a.hit(panL, x, y, a.unit() * 6) ? 'L' : a.hit(panR, x, y, a.unit() * 6) ? 'R' : null;
          const level = layout();
          if (it === rock && it.side === 'R') a.wrong('반대로 기울었쥬~ ㅋㅋ');
          else if (it !== rock && it.side === 'R' && was !== 'R') a.say('나뭇잎으로는 어림도 없쥬~');
          if (level) { done = true; a.after(450, () => a.win()); }
          return true;
        } });
      }
      layout();
      a.on(window, 'resize', layout);
    },
  },
  // 13 -----------------------------------------------------------
  {
    id: 'mute', icon: '😴', par: 18, noDaily: true,
    q: '아기 외계인을 재워줘',
    hint: '라디오가 시끄러워요. 라디오 말고, 이 화면의 소리를 끌 방법은?',
    answer: '위쪽의 🔊 버튼을 눌러 소리를 꺼요.',
    why: '소리를 끄면 꿀잠이쥬. 스피커 버튼도 퍼즐의 일부!',
    setup(a) {
      const baby = a.add({ e: '👶', x: 32, y: 60, s: 26, cls: 'cry' });
      const radio = a.add({ e: '📻', x: 72, y: 56, s: 24, cls: 'loud' });
      const cry = a.add({ text: '응애!', x: 32, y: 36, s: 9, cls: 'shout' });
      a.tap(baby, () => a.wrong('건드리니까 더 깼쥬!'));
      a.tap(radio, () => a.say('라디오 끄는 버튼이 고장 났쥬~ ㅋㅋ'));
      const notes = [262, 330, 392, 523];
      let k = 0, done = false;
      a.every(700, () => { if (!done) a.sound.tone(notes[k++ % 4] * 2, 0.15, { vol: 0.6 }); });
      if (a.sound.settings().muted) a.say('소리를 꺼놨쥬? 켜서 들어보면 시끄럽쥬~', 4000);
      a.cleanup(a.sound.onChange((cfg, prev) => {
        if (done || !(cfg.muted && !prev.muted)) return;
        done = true; a.emoji(baby, '😴'); baby.classList.remove('cry'); radio.classList.remove('loud'); cry.textContent = 'Zzz…';
        a.win();
      }));
    },
  },
  // 14 -----------------------------------------------------------
  {
    id: 'ant', icon: '🐜', par: 22,
    q: '개미를 찾아줘[.:dot]',
    hint: '아주 작은 개미예요. 질문을 끝까지, 아주 자세히 봐요.',
    answer: '질문 끝의 마침표(.)가 개미예요. 눌러요!',
    why: '마침표인 척하던 개미였쥬! 작은 것까지 보는 눈 👀',
    setup(a) {
      const dot = a.tok('dot'); dot.classList.add('hitpad');
      const deco = [['🍪', 22, 30, 14, '과자 부스러기쥬~'], ['🍎', 72, 24, 14, '사과쥬 ㅋㅋ'], ['🐞', 80, 70, 10, '무당벌레쥬! 개미 아니쥬'], ['🍃', 36, 62, 10, '나뭇잎이쥬'], ['🍃', 60, 82, 9, '또 나뭇잎이쥬'], ['🧺', 50, 46, 20, '바구니는 텅 비었쥬']];
      for (const [e, x, y, s, m] of deco) { const n = a.add({ e, x, y, s }); a.tap(n, () => a.wrong(m)); }
      a.tap(dot, () => { dot.classList.add('ant'); a.win(); });
    },
  },
  // 15 -----------------------------------------------------------
  {
    id: 'charger', icon: '🔋', par: 22,
    q: '로봇을 충전해줘',
    hint: '선이 짧다면, 반대쪽을 가까이 가져오면 되죠.',
    answer: '벽 콘센트를 끌어서 플러그 옆으로 가져와요.',
    why: '콘센트도 움직이쥬! 고정된 건 없어요.',
    setup(a) {
      const wire = a.add({ html: '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="20" y1="62" x2="40" y2="62"/></svg>', x: 50, y: 50, s: 100, cls: 'wire full', z: 1 });
      const line = wire.querySelector('line');
      const robot = a.add({ e: '🤖', x: 20, y: 62, s: 22, z: 3 });
      const bat = a.add({ text: '🔋 1%', x: 20, y: 40, s: 7, cls: 'label low' });
      const plug = a.add({ e: '🔌', x: 40, y: 62, s: 12, z: 4 });
      const socket = a.add({ html: '<div class="socket"><i></i><i></i></div>', x: 84, y: 30, s: 14, z: 2 });
      let warned = -9, done = false;
      const sync = () => { line.setAttribute('x2', plug._x); line.setAttribute('y2', plug._y); };
      const check = () => {
        if (done || a.dist(plug, socket) > a.unit() * 10) return false;
        done = true; a.place(plug, socket._x - 5, socket._y); sync();
        bat.textContent = '🔋 100%'; bat.classList.remove('low'); robot.classList.add('happy'); a.sfx('ok');
        a.after(500, () => a.win()); return true;
      };
      a.drag(plug, { mode: 'move', move: () => {
        const r = a.area.getBoundingClientRect(), max = a.unit() * 30;
        const dx = (plug._x - robot._x) / 100 * r.width, dy = (plug._y - robot._y) / 100 * r.height, d = Math.hypot(dx, dy);
        if (d > max) {
          a.place(plug, robot._x + dx / d * max / r.width * 100, robot._y + dy / d * max / r.height * 100);
          if (a.now() - warned > 3) { warned = a.now(); a.say('선이 짧쥬~ ㅋㅋ'); }
        }
        sync();
      }, drop: () => { check(); return true; } });
      a.drag(socket, { mode: 'move', drop: () => { check(); return true; }, tap: () => a.say('콘센트는 저기 멀리 있쥬~') });
    },
  },
  // 16 -----------------------------------------------------------
  {
    id: 'pearboat', icon: '⛵', par: 22, areaClass: 'riverbg',
    q: '강을 건너야 해. [배:boat]를 띄워줘',
    hint: '"배"라는 말에는 뜻이 여러 개 있어요. 먹는 배도 배죠.',
    answer: '과일 배(🍐)를 강에 띄워요.',
    why: '먹는 배도 배쥬! 말장난이 곧 정답이에요 ㅋㅋ',
    setup(a) {
      a.add({ html: '<div class="river"></div>', x: 50, y: 50, s: 100, cls: 'wide', z: 0, h: 28 });
      a.add({ e: '👽', x: 14, y: 80, s: 14, z: 2 });
      a.add({ e: '🚩', x: 84, y: 16, s: 12, z: 2 });
      const inRiver = n => n._y > 36 && n._y < 64;
      const done = (x, y) => { a.add({ e: '⛵', x, y, s: 18, cls: 'pop bob', z: 3 }); a.sfx('splash'); a.after(500, () => a.win()); };
      for (const [e, x] of [['🍎', 36], ['🍐', 58], ['🍉', 80]]) {
        const n = a.add({ e, x, y: 84, s: 13, z: 4 });
        a.drag(n, { mode: 'move', drop: () => {
          if (!inRiver(n)) return true;
          if (e === '🍐') { n.remove(); done(n._x, n._y); return true; }
          a.sfx('splash');
          a.wrong(e === '🍎' ? '사과는 퐁당 가라앉았쥬~' : '수박은 둥둥… 근데 배가 아니쥬 ㅋㅋ');
          return false;
        } });
      }
      const tok = a.tok('boat');
      a.drag(tok, { mode: 'ghost', drop: ({ x, y }) => {
        const p = a.toPct(x, y);
        if (p.y < 36 || p.y > 64 || p.x < 0 || p.x > 100) return false;
        tok.classList.add('gone'); done(p.x, p.y); return true;
      } });
    },
  },
  // 17 -----------------------------------------------------------
  {
    id: 'dark', icon: '⭐', par: 22, areaClass: 'room',
    q: '별 3개를 찾아줘',
    hint: '별은 밝을 때 안 보여요. 불을 끌 방법은? 이 화면에 전구가 또 있죠?',
    answer: '위쪽의 💡 버튼을 누르면 불이 꺼지고 별이 보여요. 별 3개를 눌러요.',
    why: '불을 꺼야 별이 보이쥬. 힌트 전구는 진짜 전구였어요!',
    setup(a) {
      let dark = false, found = 0;
      a.add({ e: '🛋️', x: 30, y: 78, s: 24 });
      a.add({ e: '🪴', x: 84, y: 74, s: 16 });
      const pic = a.add({ e: '🖼️', x: 70, y: 28, s: 18 });
      a.tap(pic, () => a.say('별 그림은 아니쥬~'));
      const lamp = a.add({ e: '💡', x: 30, y: 16, s: 12, cls: 'swing' });
      a.tap(lamp, () => a.say('이 전구는 장식이쥬 ㅋㅋ 진짜 전구는 딴 데 있쥬~'));
      a.interceptHud('bulb', () => {
        if (dark) return false;
        dark = true; document.body.classList.add('dark'); a.sfx('click');
        a.say('불을 끄니까…?');
        const spots = [[18, 40], [52, 18], [86, 46], [46, 58], [64, 86], [14, 88]].sort(() => a.rand() - 0.5).slice(0, 3);
        for (const [x, y] of spots) {
          const st = a.add({ e: '⭐', x, y, s: 9, cls: 'glow twinkle', z: 10 });
          a.tap(st, () => { if (st.classList.contains('got')) return; st.classList.add('got'); a.sfx('star'); found++; if (found >= 3) a.win(); else a.say(`${found}개! 더 있쥬`); });
        }
        return true;
      });
    },
  },
  // 18 -----------------------------------------------------------
  {
    id: 'ice', icon: '🧊', par: 22,
    q: '얼음 속 친구를 꺼내줘',
    hint: '두드려서는 안 깨져요. 손을 비비면 어떻게 되죠?',
    answer: '얼음 위를 손가락으로 계속 문질러서 녹여요.',
    why: '비비면 따뜻해지쥬! 마찰열로 구출 성공.',
    setup(a) {
      a.add({ e: '👽', x: 50, y: 52, s: 22, z: 1 });
      const ice = a.add({ html: '<div class="iceblock"></div>', x: 50, y: 52, s: 44, z: 2 });
      const lines = ['단단하쥬~', '망치도 없쥬 ㅋㅋ', '손 시리쥬?', '그렇게 두드려선 평생 걸리쥬'];
      let taps = 0, drip = 0;
      a.rub(ice, a.unit() * 480, () => { ice.classList.add('melted'); a.sfx('splash'); a.after(400, () => a.win()); }, {
        progress: k => {
          ice.style.setProperty('--melt', k.toFixed(2));
          if (k - drip > 0.12) { drip = k; a.sfx('tick'); a.add({ e: '💧', x: 40 + a.rand() * 20, y: 74, s: 6, cls: 'drip' }); }
        },
        tap: () => { a.sfx('crack'); a.say(lines[taps++ % lines.length]); },
      });
    },
  },
  // 19 -----------------------------------------------------------
  {
    id: 'starjar', icon: '🏺', par: 25,
    q: '병에 별 5개를 모아줘',
    hint: '놀이판에는 별이 4개뿐이에요. 화면 다른 곳에도 별이 있지 않나요?',
    answer: '위쪽의 ★ 별 개수판을 병으로 끌어다 넣어요.',
    why: '내가 모은 별도 별이쥬! 화면 위쪽도 놀이판이에요.',
    setup(a) {
      const jar = a.add({ e: '🏺', x: 74, y: 60, s: 28 });
      const ctr = a.add({ text: '0 / 5', x: 74, y: 88, s: 9, cls: 'counter' });
      let n = 0, hudUsed = false;
      const add = () => { n++; ctr.textContent = `${n} / 5`; a.sfx('star'); jar.classList.remove('gulp'); void jar.offsetWidth; jar.classList.add('gulp');
        if (n >= 5) a.win(); else if (n === 4) a.say('하나가 모자라쥬? ㅋㅋㅋ'); };
      const spots = [[18, 20], [40, 34], [20, 58], [44, 76], [30, 88], [52, 16]].sort(() => a.rand() - 0.5).slice(0, 4);
      for (const [x, y] of spots) {
        const s = a.add({ e: '⭐', x, y, s: 11, cls: 'twinkle' });
        a.drag(s, { mode: 'move', drop: ({ x, y }) => { if (a.hit(jar, x, y, a.unit() * 6)) { s.remove(); add(); } return true; } });
      }
      a.dragHud('star', ({ x, y }) => {
        if (hudUsed || !a.hit(jar, x, y, a.unit() * 8)) return false;
        hudUsed = true; add(); return true;
      });
    },
  },
  // 20 -----------------------------------------------------------
  {
    id: 'order', icon: '🔢', par: 22,
    q: '1부터 5까지 순서대로 눌러줘',
    hint: '3이 안 보이죠? 다른 숫자 밑에 깔려 있을지도.',
    answer: '2를 끌어서 옮기면 밑에 3이 있어요. 1→2→3→4→5 순서로 눌러요.',
    why: '숫자 밑에 숫자! 겹쳐진 것도 들춰봐야 하쥬.',
    setup(a) {
      const spots = [[22, 26], [72, 22], [48, 52], [20, 78], [78, 74]].sort(() => a.rand() - 0.5);
      const pos = { 1: spots[0], 2: spots[1], 3: spots[1], 4: spots[2], 5: spots[3] };
      let next = 1;
      const tiles = [];
      for (const k of [3, 1, 2, 4, 5]) {
        const t = a.add({ text: String(k), x: pos[k][0], y: pos[k][1], s: 18, cls: 'numtile', z: k === 3 ? 1 : 3 });
        t.k = k; tiles.push(t);
        a.drag(t, { mode: 'move', drop: () => true, tap: () => {
          if (t.k === next) { t.classList.add('done'); a.sfx('tap'); next++; if (next > 5) a.win(); return; }
          if (t.classList.contains('done')) return;
          a.wrong(next === 3 ? '3은 어디 갔쥬? ㅋㅋ' : '순서가 틀렸쥬~ 처음부터!');
          next = 1; tiles.forEach(x => x.classList.remove('done'));
        } });
      }
    },
  },
  // 21 -----------------------------------------------------------
  {
    id: 'shake', icon: '🍎', par: 20,
    q: '나무에서 사과를 떨어뜨려줘',
    hint: '손이 안 닿으면 나무를 흔들어요.',
    answer: '나무를 잡고 좌우로 여러 번 세게 흔들어요. 폰을 흔들어도 돼요.',
    why: '흔들어야 떨어지쥬! 가끔은 세게 나가야 해요.',
    setup(a) {
      const tree = a.add({ e: '🌳', x: 50, y: 46, s: 60, z: 1 });
      const apples = [[38, 30], [60, 26], [52, 42]].map(([x, y]) => a.add({ e: '🍎', x, y, s: 9, z: 2, cls: 'nopoint' }));
      a.add({ e: '🧺', x: 50, y: 90, s: 18, z: 3 });
      let flips = 0, lastSide = 0, done = false, shakes = 0;
      const drop = () => {
        if (done) return; done = true; a.sfx('whoosh');
        apples.forEach((ap, i) => { ap.classList.add('falling'); a.after(80 * i, () => a.place(ap, 44 + i * 6, 86)); });
        a.after(700, () => a.win());
      };
      let taps = 0;
      a.gesture(tree, { tap: () => a.say(taps++ % 2 ? '톡 건드려서는 안 떨어지쥬~' : '사과가 너무 높아서 손이 안 닿쥬~'), drag: { mode: 'custom',
        move: ({ dx }) => {
          const d = Math.max(-40, Math.min(40, dx));
          tree.style.setProperty('--shx', d + 'px'); tree.style.setProperty('--rot', (d / 4) + 'deg');
          apples.forEach(ap => ap.style.setProperty('--shx', d + 'px'));
          const side = d > 14 ? 1 : d < -14 ? -1 : 0;
          if (side && side !== lastSide) { if (lastSide) { flips++; a.sfx('tick'); } lastSide = side; if (flips >= 4) drop(); }
        },
        drop: () => { tree.style.setProperty('--shx', '0px'); tree.style.setProperty('--rot', '0deg'); apples.forEach(ap => ap.style.setProperty('--shx', '0px')); return true; } } });
      a.on(window, 'devicemotion', e => {
        const g = e.accelerationIncludingGravity || e.acceleration; if (!g) return;
        if (Math.hypot(g.x || 0, g.y || 0, g.z || 0) > 22) { shakes++; tree.classList.remove('jolt'); void tree.offsetWidth; tree.classList.add('jolt'); if (shakes >= 3) drop(); }
      });
    },
  },
  // 22 -----------------------------------------------------------
  {
    id: 'dodge', icon: '😈', par: 25,
    q: '[킹받쥬:boss]를 잡아줘',
    hint: '쫓을수록 도망가요. 쫓지 않으면… 지치지 않을까요?',
    answer: '아무것도 안 하고 몇 초 기다리면 킹받쥬가 잠들어요. 그때 눌러요.',
    why: '쫓지 않으니 지쳐서 잠들었쥬… 이번 판은 내가 졌쥬.',
    setup(a) {
      const boss = a.add({ e: '😈', x: 50, y: 50, s: 22, cls: 'runner', z: 3 });
      let asleep = false, lastChase = a.now();
      const lines = ['못 잡쥬~', 'ㅋㅋㅋ 느리쥬?', '여기쥬~', '어림없쥬!', '메롱쥬'];
      const flee = (px, py) => {
        lastChase = a.now();
        let best = null;
        for (let i = 0; i < 12; i++) {
          const x = 12 + a.rand() * 76, y = 14 + a.rand() * 72, d = Math.hypot(x - px, y - py);
          if (!best || d > best.d) best = { x, y, d };
        }
        a.place(boss, best.x, best.y); a.sfx('taunt');
        if (a.rand() < 0.4) a.say(pick(lines, a.rand));
      };
      const near = (e, r) => { const p = a.toPct(e.clientX, e.clientY); const c = a.toPct(a.center(boss).x, a.center(boss).y); return { p, hit: Math.hypot(p.x - c.x, p.y - c.y) < r }; };
      a.on(a.area, 'pointerdown', e => {
        if (!a.alive()) return;
        const { p, hit } = near(e, asleep ? 14 : 24);
        if (asleep && hit) { e.stopPropagation(); boss.classList.add('caught'); a.win(); return; }
        if (!asleep && hit) { e.stopPropagation(); flee(p.x, p.y); }
      }, true);
      a.on(a.area, 'pointermove', e => {
        if (!a.alive() || asleep || e.pointerType !== 'mouse') return;
        const { p, hit } = near(e, 16); if (hit) flee(p.x, p.y);
      });
      a.every(250, () => {
        if (asleep || a.now() - lastChase < 3.5) return;
        asleep = true; a.emoji(boss, '😴'); boss.classList.add('sleep'); a.say('하암… 지쳤쥬… zzz');
      });
    },
  },
  // 23 -----------------------------------------------------------
  {
    id: 'fishmeat', icon: '🍖', par: 28,
    q: '[고기:meat]를 구워줘',
    hint: '"물고기"에서 무언가를 빼면 뭐가 남죠?',
    answer: '"물고기" 글자에서 "물"을 끌어서 빼면 고기가 돼요. 그 고기를 프라이팬에 올려요.',
    why: '물고기 - 물 = 고기! 글자 빼기도 요리예요 ㅋㅋ',
    setup(a) {
      const pan = a.add({ e: '🍳', x: 76, y: 66, s: 28 });
      a.add({ html: '<div class="bowl"></div>', x: 30, y: 46, s: 36, z: 1 });
      const fish = a.add({ e: '🐟', x: 30, y: 46, s: 15, z: 3, cls: 'swim' });
      const label = a.add({ html: '<span class="lbl"><b class="w">물</b>고기</span>', x: 30, y: 74, s: 11, cls: 'txt', z: 4 });
      const w = label.querySelector('.w');
      let meat = false;
      a.tap(a.tok('meat'), () => a.say('고기가 어디 있쥬~?'));
      a.drag(fish, { mode: 'move', drop: ({ x, y }) => {
        if (meat) { if (a.hit(pan, x, y, a.unit() * 6)) { a.sfx('splash'); fish.classList.add('sizzle'); a.place(fish, pan._x, pan._y - 4); a.after(500, () => a.win()); return true; } return true; }
        if (a.hit(pan, x, y, a.unit() * 6)) { a.wrong('물고기는 친구쥬! 고기가 아니쥬~'); return false; }
        return false;
      } });
      a.drag(w, { mode: 'ghost', drop: ({ x, y }) => {
        if (a.hit(label, x, y)) return false;
        w.classList.add('gone'); meat = true;
        a.area.querySelector('.bowl').classList.add('drained');
        a.emoji(fish, '🍖'); fish.classList.remove('swim'); a.sfx('pop');
        a.say('어…? 고기가 됐쥬?!'); return true;
      } });
    },
  },
  // 24 -----------------------------------------------------------
  {
    id: 'password', icon: '🔐', par: 25, noDaily: true,
    q: '금고 비밀번호를 맞혀줘. 힌트: 위를 봐',
    hint: '진짜로, 화면 맨 위를 봐요.',
    answer: '맨 위에 적힌 스테이지 번호가 비밀번호예요.',
    why: '스테이지 번호가 곧 비밀번호! 힌트는 늘 정직했쥬.',
    setup(a) {
      const code = String(parseInt(a.hud.stage.textContent.replace(/\D/g, ''), 10) || 24);
      a.add({ e: '🔐', x: 50, y: 42, s: 34 });
      const note = a.add({ text: '1234', x: 80, y: 18, s: 8, cls: 'note', rot: 8 });
      a.tap(note, () => a.say('포스트잇이쥬. 믿을 거쥬? ㅋㅋ'));
      a.add({ e: '☁️', x: 18, y: 16, s: 14, cls: 'float' });
      a.keypad(code, { wrong: v => v === '1234' ? '그렇게 쉬울 리가 없쥬 ㅋㅋ' : null });
    },
  },
  // 25 -----------------------------------------------------------
  {
    id: 'gravity', icon: '🌍', par: 25,
    q: '사과를 바구니에 넣어줘',
    hint: '여기는 무중력이에요. 중력은 어디서 올까요?',
    answer: '구석의 작은 지구를 사과 아래로 끌어다 놓으면 중력이 생겨요.',
    why: '지구를 가져오니 사과가 뚝! 뉴턴도 놀랐쥬.',
    setup(a) {
      a.add({ text: '무중력 구역', x: 22, y: 8, s: 6, cls: 'sign' });
      const apple = a.add({ e: '🍎', x: 50, y: 20, s: 14, z: 3, cls: 'float' });
      const basket = a.add({ e: '🧺', x: 50, y: 86, s: 22, z: 2 });
      const earth = a.add({ e: '🌍', x: 86, y: 78, s: 11, z: 4, cls: 'spin' });
      let done = false;
      a.drag(apple, { mode: 'move', drop: () => {
        if (!done) { a.say('무중력이라 둥둥 떠오르쥬~'); a.after(200, () => { apple.classList.add('snap'); a.place(apple, 50, 20); }); }
        return true;
      } });
      a.drag(earth, { mode: 'move', drop: () => {
        if (done) return true;
        if (earth._y > apple._y + 10) {
          done = true; apple.classList.remove('float'); apple.classList.add('falling'); a.sfx('whoosh');
          a.place(apple, basket._x, basket._y - 4); a.after(650, () => a.win());
        } else if (earth._y < apple._y - 5) { a.wrong('사과가 위로 날아갔쥬! 중력 방향 반대쥬 ㅋㅋ'); return false; }
        return true;
      } });
    },
  },
  // 26 -----------------------------------------------------------
  {
    id: 'frame', icon: '🖼️', par: 28,
    q: '삐뚤어진 액자를 똑바로 걸어줘',
    hint: '액자만 문제일까요? 액자를 거는 못을 봐요.',
    answer: '헐거운 못을 망치로 박거나 세 번 두드린 다음, 액자를 똑바로 돌려요.',
    why: '원인은 액자가 아니라 못이었쥬. 뿌리부터 고쳐야 하쥬!',
    setup(a) {
      const nail = a.add({ html: '<div class="nail"></div>', x: 50, y: 20, s: 5, cls: 'loose', z: 3 });
      const frame = a.add({ e: '🖼️', x: 50, y: 46, s: 36, rot: 18, cls: 'hang', z: 2 });
      const hammer = a.add({ e: '🔨', x: 82, y: 82, s: 16, z: 4 });
      let fixed = false, rot = 18, base = 18, hits = 0;
      const fix = () => { if (fixed) return; fixed = true; nail.classList.remove('loose'); a.sfx('crack'); a.say('꽝! 이제 못이 단단하쥬'); };
      a.tap(nail, () => { a.sfx('crack'); nail.classList.remove('bonk'); void nail.offsetWidth; nail.classList.add('bonk'); if (++hits >= 3) fix(); });
      a.drag(hammer, { mode: 'move', drop: ({ x, y }) => { if (a.hit(nail, x, y, a.unit() * 8)) { fix(); a.place(hammer, 82, 82); } return true; } });
      a.gesture(frame, { drag: { mode: 'custom',
        start: () => { base = rot; frame.classList.remove('swing'); },
        move: ({ dx }) => { rot = Math.max(-40, Math.min(40, base + dx * 0.3)); frame.style.setProperty('--rot', rot + 'deg'); },
        drop: () => {
          if (fixed && Math.abs(rot) < 5) { rot = 0; frame.style.setProperty('--rot', '0deg'); a.sfx('ok'); a.after(400, () => a.win()); return true; }
          if (!fixed) { rot = 18; frame.classList.add('swing'); frame.style.setProperty('--rot', '18deg'); a.say('못이 헐거워서 다시 삐뚤어지쥬~ ㅋㅋ'); }
          return true;
        } }, tap: () => a.say('손으로 돌려볼 수 있쥬~') });
    },
  },
  // 27 -----------------------------------------------------------
  {
    id: 'tea', icon: '🍵', par: 25,
    q: '킹받쥬가 [차:tea] 한 잔 마시고 싶대',
    hint: '"차"에도 뜻이 여러 개 있어요. 마시는 차, 그리고… 타는 차!',
    answer: '도로 위를 달리는 차(🚗)를 컵에 넣어요.',
    why: '차(🚗)를 넣었더니 차(🍵)! 말장난 2탄이쥬 ㅋㅋ',
    setup(a) {
      a.add({ html: '<div class="road"></div>', x: 50, y: 22, s: 100, cls: 'wide', z: 0, h: 14 });
      const car = a.add({ e: '🚗', x: 20, y: 22, s: 14, z: 3 });
      const cup = a.add({ html: '<div class="cup"></div>', x: 40, y: 70, s: 24, z: 2 });
      const leaf = a.add({ e: '🍃', x: 78, y: 78, s: 11, z: 3 });
      a.add({ e: '😈', x: 80, y: 52, s: 14, cls: 'float' });
      a.tap(a.tok('tea'), () => a.say('차? 무슨 차쥬~?'));
      let dir = 1, held = false, done = false;
      a.every(50, () => {
        if (held || done) return;
        let x = car._x + dir * 0.7; if (x > 88 || x < 12) { dir *= -1; car.classList.toggle('flip', dir < 0); }
        a.place(car, Math.max(12, Math.min(88, x)), 22);
      });
      a.drag(leaf, { mode: 'move', drop: () => { if (a.overlap(leaf, cup) > 0.3) { a.wrong('물도 없는데 잎만 넣었쥬? ㅋㅋ'); return false; } return true; } });
      a.drag(car, { mode: 'move', start: () => { held = true; },
        drop: () => {
          held = false;
          if (a.overlap(car, cup) < 0.25) { a.place(car, car._x, 22); return true; }
          done = true; car.remove(); cup.classList.add('full'); a.sfx('splash');
          a.after(500, () => a.win()); return true;
        } });
    },
  },
  // 28 -----------------------------------------------------------
  {
    id: 'cookie', icon: '🍪', par: 30,
    q: '[킹받쥬:boss] 몰래 쿠키를 먹어줘',
    hint: '킹받쥬가 안 볼 때를 노려요. 눈을 가리거나, 한눈팔 때를 기다리거나, 아예 화면을 떠나 있거나!',
    answer: '질문 카드로 킹받쥬 얼굴을 가린 다음 쿠키를 눌러요. (킹받쥬가 재채기할 때 눌러도 되고, 앱을 잠깐 나갔다 와도 돼요)',
    why: '안 볼 때 먹으면 들키지 않쥬. 냠냠, 완전 범죄!',
    setup(a) {
      const boss = a.add({ e: '😈', x: 72, y: 30, s: 26, z: 3, cls: 'watch' });
      const eyes = a.add({ e: '👀', x: 72, y: 12, s: 10, z: 4, cls: 'eyes' });
      const cookie = a.add({ e: '🍪', x: 28, y: 70, s: 22, z: 2 });
      let sneeze = false, hiddenAt = 0, done = false;
      const eat = msg => { if (done) return; done = true; a.emoji(cookie, '😋'); a.sfx('pop'); a.say(msg); a.after(500, () => a.win()); };
      const covered = () => a.overlap(a.hud.card, boss) > 0.35;
      a.tap(cookie, () => { if (sneeze || covered()) eat(sneeze ? '에취! …어? 쿠키 어디 갔쥬?!' : '…왜 갑자기 깜깜하쥬?'); else { eyes.classList.add('stare'); a.wrong('딱 걸렸쥬! 👀'); } });
      const plan = () => a.after(6000 + a.rand() * 3000, () => {
        sneeze = true; a.emoji(boss, '🤧'); eyes.style.opacity = 0; a.say('에… 에… 에취!!', 1200);
        a.after(1100, () => { sneeze = false; a.emoji(boss, '😈'); eyes.style.opacity = 1; plan(); });
      });
      plan();
      a.on(document, 'visibilitychange', () => {
        if (document.hidden) hiddenAt = performance.now();
        else if (hiddenAt && performance.now() - hiddenAt > 400) eat('어…? 잠깐 사이에 쿠키가 사라졌쥬?!');
      });
      a.dragCard();
    },
  },
  // 29 -----------------------------------------------------------
  {
    id: 'volume', icon: '📻', par: 30, noDaily: true,
    q: '킹받쥬에게 노래를 들려줘',
    hint: '라디오 볼륨은 이미 최대예요. 게임 자체의 소리 설정은요?',
    answer: '⏸ 일시정지를 눌러 배경음악 음량을 끝까지 올려요. (이미 최대라면 한 번 내렸다 올려요)',
    why: '게임 설정도 퍼즐이었쥬! 노래 좋쥬~ 🎵',
    setup(a) {
      const radio = a.add({ e: '📻', x: 40, y: 54, s: 30 });
      a.add({ e: '😈', x: 78, y: 40, s: 18, cls: 'float' });
      const vol = a.add({ text: 'VOL ▮▮▮▯▯', x: 40, y: 82, s: 8, cls: 'label' });
      let lv = 3, done = false;
      a.tap(radio, () => a.say(lv < 5 ? '볼륨 다이얼은 아래쥬~' : '라디오는 이미 최대쥬. 더 크게 못 하쥬?'));
      a.tap(vol, () => { lv = Math.min(5, lv + 1); vol.textContent = 'VOL ' + '▮'.repeat(lv) + '▯'.repeat(5 - lv); a.sfx('tick'); a.say(lv < 5 ? '조금 더~' : '최대인데… 안 들리쥬~ 더 크게!!'); });
      a.cleanup(a.sound.onChange((cfg, prev) => {
        if (done) return;
        if (cfg.muted) { a.say('소리를 끄면 어떡하쥬 ㅋㅋ'); return; }
        if (cfg.bgm >= 0.99 && prev.bgm < 0.99) { done = true; a.win(); }
      }));
      if (a.sound.settings().bgm >= 0.99) a.after(3000, () => a.say('이미 최대라고쥬? 그럼 한 번 내렸다 올려보쥬~'));
    },
  },
  // 30 -----------------------------------------------------------
  {
    id: 'rps', icon: '✌️', par: 35,
    q: '가위바위보로 [킹받쥬:boss]를 이겨줘',
    hint: '킹받쥬는 내 손을 보고 내요. 절대 못 이겨요. …내가 킹받쥬 자리에 있다면?',
    answer: '"나" 이름표를 킹받쥬 쪽으로 끌어서 자리를 바꾼 다음 아무거나 내요.',
    why: '자리를 바꾸니 이겼쥬… 이건 반칙이쥬!!! 30문제 완주 🎉',
    taunt: '이건 반칙이쥬!!! 😭',
    setup(a) {
      const me = a.add({ text: '나', x: 25, y: 14, s: 10, cls: 'nametag me', z: 5 });
      const boss = a.add({ text: '킹받쥬', x: 75, y: 14, s: 10, cls: 'nametag boss', z: 5 });
      const L = a.add({ e: '✊', x: 25, y: 42, s: 24, cls: 'hand left' });
      const R = a.add({ e: '✊', x: 75, y: 42, s: 24, cls: 'hand right' });
      a.add({ text: 'VS', x: 50, y: 42, s: 10, cls: 'vs' });
      const H = ['✊', '✌️', '✋'], beats = { '✊': '✋', '✌️': '✊', '✋': '✌️' };
      let swapped = false, busy = false, losses = 0;
      const swap = () => { if (swapped) return; swapped = true; a.place(me, 75, 14); a.place(boss, 25, 14); a.sfx('pop'); a.say('어…? 자리를 바꿨쥬?! 잠깐…'); };
      a.drag(me, { mode: 'move', drop: () => { if (me._x > 55) swap(); else a.place(me, 25, 14); return true; } });
      a.drag(boss, { mode: 'move', drop: () => { if (boss._x < 45) swap(); else a.place(boss, 75, 14); return true; } });
      H.forEach((h, i) => {
        const b = a.add({ e: h, x: 25 + i * 25, y: 82, s: 15, cls: 'choice' });
        a.tap(b, () => {
          if (busy) return; busy = true;
          a.emoji(L, h); a.emoji(R, '❔'); a.sfx('tap');
          a.after(350, () => {
            a.emoji(R, beats[h]); busy = false;
            if (swapped) { R.classList.add('winner'); a.win(); return; }
            L.classList.remove('lose'); void L.offsetWidth; L.classList.add('lose');
            losses++; a.wrong(losses >= 3 ? `${losses}연패쥬~ 영원히 못 이기쥬 ㅋㅋㅋ` : '또 졌쥬? ㅋㅋㅋ');
          });
        });
      });
    },
  },
];

// 비밀 스테이지: 시작 화면의 킹받쥬를 10번 찌르면 열린다
export const SECRET = {
  id: 'secret', icon: '🗝', par: 30,
  q: '이 게임에서 탈출해줘',
  hint: '문은 잠겨 있어요. 열쇠는… 화면 맨 위 어딘가에 있죠?',
  answer: '맨 위의 "🗝 SECRET" 글자를 문으로 끌어다 놓아요.',
  why: '열쇠는 처음부터 위에 있었쥬… 진짜 탈출 성공! 🗝',
  setup(a) {
    const door = a.add({ e: '🚪', x: 58, y: 52, s: 40 });
    a.add({ e: '😈', x: 20, y: 70, s: 16, cls: 'float' });
    a.tap(door, () => { a.sfx('crack'); a.say('잠겼쥬. 열쇠는 없쥬 ㅋㅋ'); });
    a.dragHud('stage', ({ x, y }) => { if (!a.hit(door, x, y, a.unit() * 6)) return false; a.emoji(door, '✨'); a.win(); return true; });
  },
};
