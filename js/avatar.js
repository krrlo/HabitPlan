// 도트 캐릭터(우주 젤리) 그리기와 상점 아이템 목록
// 캐릭터는 24x24 칸에 그린다. 몸통은 아래쪽, 모자는 위쪽 칸을 쓴다.
const K = '#07061a';

export const COLORS = {
  pink:     { name: '딸기 젤리', price: 0,   b: '#ffb3d1', s: '#e07aa8' },
  mint:     { name: '민트 젤리', price: 0,   b: '#9ff0d0', s: '#4fbf9a' },
  lavender: { name: '라벤더',   price: 60,  b: '#c7b3ff', s: '#8a6fe0' },
  lemon:    { name: '레몬',     price: 60,  b: '#fff08a', s: '#d9bf3a' },
  sky:      { name: '하늘',     price: 80,  b: '#9fd8ff', s: '#5a9fe0' },
  peach:    { name: '복숭아',   price: 80,  b: '#ffc4a3', s: '#e08a62' },
  galaxy:   { name: '은하수',   price: 600, b: '#3a2d85', s: '#1d1648', galaxy: true },
  gold:     { name: '황금',     price: 900, b: '#ffd84d', s: '#c99a1a' },
};

// 아이템: [x, y, 그림] (y는 맨 윗줄 위치). 그림의 글자 = 색
const PAL = { k: K, w: '#ffffff', y: '#ffe14d', o: '#ff9f3a', r: '#ff4f6a', p: '#ff8fc8', c: '#5ef2ff', m: '#ff4fd8', g: '#9a93c9', v: '#2a7fb8', l: '#7dff8a', n: '#7a4a2a', u: '#5b3bb8' };
export const ITEMS = {
  hat: {
    cap:     { name: '우주 캡모자', price: 80,  art: [5, 7, ['..vvvvvvvvvv..', '.vvvvvvvvvvvv.', 'vvvvvvvvvvvvvvccc']] },
    antenna: { name: '안테나',     price: 60,  art: [11, 3, ['mm', 'mm', '.g', '.g', '.g', '.g', '.g']] },
    flower:  { name: '꽃 핀',      price: 70,  art: [14, 7, ['.p.', 'pyp', '.p.']] },
    bunny:   { name: '토끼 귀',    price: 180, art: [6, 1, ['.ww......ww.', 'wppw....wppw', 'wppw....wppw', 'wppw....wppw', 'wppw....wppw', '.ww......ww.', '.ww......ww.', '..w......w..', '..w......w..']] },
    crown:   { name: '왕관',       price: 350, art: [7, 4, ['y...yy...y', 'yy.yyyy.yy', 'yyyyyyyyyy', 'ymyyyyyymy', 'yyyyyyyyyy']] },
    halo:    { name: '천사 링',    price: 450, art: [7, 2, ['..yyyyyy..', '.y......y.', '..yyyyyy..']] },
    helmet:  { name: '우주 헬멧',  price: 700, art: [1, 6, ['.....cccccccccccc.....', '...cc............cc...', '..c................c..', '.c..................c.', '.c..................c.', 'c....................c']] },
  },
  face: {
    blush:      { name: '볼터치',     price: 40,  art: [5, 16, ['pp........pp']] },
    glasses:    { name: '동그란 안경', price: 90,  art: [5, 13, ['.kkkk..kkkk.', 'k....kk....k', '.kkkk..kkkk.']] },
    sunglasses: { name: '선글라스',   price: 150, art: [5, 13, ['kkkkkkkkkkkk', '.kkwk..kkwk.', '..kk....kk..']] },
    eyepatch:   { name: '해적 안대',  price: 160, art: [4, 12, ['kkkkkkkkkkkkkkkk', '..........kkkk..', '..........kkkk..', '...........kk...']] },
    mustache:   { name: '콧수염',     price: 120, art: [8, 16, ['.kkk..kkk.', 'kk.kkkk.kk']] },
  },
  body: {
    bowtie:   { name: '나비넥타이', price: 80,  art: [9, 18, ['rr..rr', 'rrkkrr', 'rr..rr']] },
    scarf:    { name: '목도리',    price: 110, art: [4, 18, ['cccccccccccccccc', 'cmcmcmcmcmcmcmcm', '..cc............', '..cm............']] },
    necklace: { name: '별 목걸이', price: 220, art: [7, 18, ['y........y', '.y......y.', '..yyycyyy.', '.....y....']] },
    cape:     { name: '망토',      price: 300, back: true, art: [2, 11, ['..m................m..', '.mm................mm.', '.mm................mm.', 'mmm................mmm', 'mmm................mmm', 'mmm................mmm', 'mmm................mmm', 'mmmm..............mmmm', 'mmmm..............mmmm', '.mmmm............mmmm.', '..mmm............mmm..']] },
  },
};
export const SLOTS = { color: '몸 색', hat: '머리', face: '얼굴', body: '몸' };

const BODY = [
  '....bbbbbbbb....',
  '..bbbbbbbbbbbb..',
  '.bbbbbbbbbbbbbb.',
  'bbbbbbbbbbbbbbbb',
  'bbbeebbbbbbeebbb',
  'bbbeebbbbbbeebbb',
  'bbbbbbbmmbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'sbbbbbbbbbbbbbbs',
  '.sbbbbbbbbbbbbs.',
  '..ssbbbbbbbbss..',
  '...ss..ss..ss...',
];

function art(c, item) {
  if (!item) return;
  const [ox, oy, rows] = item.art;
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch !== '.' && PAL[ch]) { c.fillStyle = PAL[ch]; c.fillRect(ox + i, oy + j, 1, 1); }
  }));
}

// 24x24 작은 캔버스에 캐릭터 한 장을 그린다
export function paintAvatar(c, look = {}, { blink = false } = {}) {
  c.clearRect(0, 0, 24, 24);
  const col = COLORS[look.color] || COLORS.pink;
  const hat = look.hat && ITEMS.hat[look.hat], face = look.face && ITEMS.face[look.face], body = look.body && ITEMS.body[look.body];
  if (body && body.back) art(c, body);
  // 외곽선
  c.fillStyle = K;
  BODY.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.fillRect(4 + i + dx, 10 + j + dy, 1, 1);
  }));
  BODY.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    let f = ch === 's' ? col.s : col.b;
    if (ch === 'b' && col.galaxy) f = (i * 7 + j * 3) % 11 === 0 ? '#ffffff' : (i + j) % 5 === 0 ? '#ff4fd8' : (i * j) % 4 === 1 ? '#5b3bb8' : col.b;
    if (ch === 'e') f = blink && j === 4 ? col.b : K;
    if (ch === 'm') f = '#c2185b';
    c.fillStyle = f; c.fillRect(4 + i, 10 + j, 1, 1);
  }));
  if (!blink) { c.fillStyle = '#fff'; c.fillRect(7, 14, 1, 1); c.fillRect(15, 14, 1, 1); }   // 눈 반짝
  c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(7, 11, 3, 1); c.fillRect(6, 12, 1, 1);  // 하이라이트
  if (body && !body.back) art(c, body);
  art(c, face);
  art(c, hat);
}

const tmp = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (tmp) tmp.width = tmp.height = 24;

// 큰 캔버스에 확대해서 그리기 (cx, cy = 가운데)
export function drawAvatar(ctx, look, cx, cy, scale, t = 0) {
  const blink = (t % 3.2) > 3.05;
  paintAvatar(tmp.getContext('2d'), look, { blink });
  const bob = Math.round(Math.sin(t * 3) * 0.6) * scale;
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, Math.round(cx - 12 * scale), Math.round(cy - 12 * scale + bob), 24 * scale, 24 * scale);
  ctx.imageSmoothingEnabled = prev;
}

// 정지 그림 (상점 미리보기 등): data URL
export function avatarURL(look, scale = 4) {
  const c = document.createElement('canvas'); c.width = c.height = 24;
  paintAvatar(c.getContext('2d'), look);
  const big = document.createElement('canvas'); big.width = big.height = 24 * scale;
  const b = big.getContext('2d'); b.imageSmoothingEnabled = false;
  b.drawImage(c, 0, 0, 24 * scale, 24 * scale);
  return big.toDataURL();
}
