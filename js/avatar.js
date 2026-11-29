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
  cloud:    { name: '구름 솜사탕', price: 90,  b: '#f2f0ff', s: '#b4acdf' },
  lime:     { name: '라임 소다', price: 90,  b: '#d2ff6e', s: '#8fc22e' },
  coral:    { name: '산호',     price: 100, b: '#ff9a8f', s: '#d9574f' },
  choco:    { name: '초코 푸딩', price: 120, b: '#b07a55', s: '#6f4630' },
  ice:      { name: '얼음 사탕', price: 150, b: '#d6fbff', s: '#6fc2dc' },
  night:    { name: '한밤중',   price: 250, b: '#4a4f9a', s: '#272a5e' },
  rainbow:  { name: '무지개',   price: 1200, b: '#ff6b6b', s: '#8a6fe0', rainbow: true },
};
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffe14d', '#8dff8a', '#5ef2ff', '#7d8cff', '#c77dff'];

// 아이템: [x, y, 그림] (y는 맨 윗줄 위치). 그림의 글자 = 색
const PAL = { k: K, w: '#ffffff', y: '#ffe14d', o: '#ff9f3a', r: '#ff4f6a', p: '#ff8fc8', c: '#5ef2ff', m: '#ff4fd8', g: '#9a93c9', v: '#2a7fb8', l: '#7dff8a', n: '#7a4a2a', u: '#5b3bb8', d: '#4a4470', t: '#c9f4ff', f: '#2fae5a', s: '#c4c4dc', i: '#ff5a2b', h: '#ffd6ea' };
export const ITEMS = {
  hat: {
    cap:     { name: '우주 캡모자', price: 80,  art: [5, 7, ['..vvvvvvvvvv..', '.vvvvvvvvvvvv.', 'vvvvvvvvvvvvvvccc']] },
    antenna: { name: '안테나',     price: 60,  art: [11, 3, ['mm', 'mm', '.g', '.g', '.g', '.g', '.g']] },
    flower:  { name: '꽃 핀',      price: 70,  art: [14, 7, ['.p.', 'pyp', '.p.']] },
    bunny:   { name: '토끼 귀',    price: 180, art: [6, 1, ['.ww......ww.', 'wppw....wppw', 'wppw....wppw', 'wppw....wppw', 'wppw....wppw', '.ww......ww.', '.ww......ww.', '..w......w..', '..w......w..']] },
    crown:   { name: '왕관',       price: 350, art: [7, 4, ['y...yy...y', 'yy.yyyy.yy', 'yyyyyyyyyy', 'ymyyyyyymy', 'yyyyyyyyyy']] },
    halo:    { name: '천사 링',    price: 450, art: [7, 2, ['..yyyyyy..', '.y......y.', '..yyyyyy..']] },
    beanie:  { name: '털모자',      price: 90,  art: [6, 4, ['.....ww.....', '....rrrr....', '..rrrrrrrr..', '.rrwrrrrwrr.', 'rrrrrrrrrrrr', 'wwwwwwwwwwww', 'wwwwwwwwwwww']] },
    sprout:  { name: '새싹',        price: 50,  art: [9, 4, ['ll...ll', 'lll.lll', '.lllll.', '...f...', '...f...']] },
    party:   { name: '고깔모자',    price: 100, art: [9, 1, ['...y...', '...m...', '..mcm..', '..mmm..', '.mcmmm.', '.mmmcm.', 'mcmmmmm', 'mmmmcmm', 'yyyyyyy']] },
    horns:   { name: '꼬마 악마 뿔', price: 130, art: [6, 5, ['r..........r', 'rr........rr', '.rr......rr.', '.rrr....rrr.', '..rr....rr..']] },
    frog:    { name: '개구리 모자', price: 160, art: [6, 5, ['.lll....lll.', 'lwwkl..lkwwl', 'lwwkl..lkwwl', 'llllllllllll', 'ffffffffffff']] },
    chef:    { name: '요리사 모자', price: 170, art: [7, 1, ['.ww.ww.ww.', 'wwwwwwwwww', 'wwwwwwwwww', 'wwwwwwwwww', '.wwwwwwww.', '.wwwwwwww.', '.tttttttt.', '.wwwwwwww.']] },
    headset: { name: '헤드폰',      price: 200, art: [2, 7, ['......dddddddd......', '....dd........dd....', '...d............d...', '..d..............d..', '.d................d.', 'mmm..............mmm', 'mmm..............mmm', 'mmm..............mmm', '.m................m.']] },
    tophat:  { name: '신사 모자',   price: 260, art: [7, 1, ['..dddddd..', '..dsdddd..', '..dsdddd..', '..dddddd..', '..rrrrrr..', '..dddddd..', 'dddddddddd', '.dddddddd.']] },
    witch:   { name: '마법사 모자', price: 320, art: [5, 0, ['........uu....', '.......uuu....', '.......uuu....', '......uuuu....', '.....uuuuu....', '.....uuuuuu...', '....yyyyyyyy..', '....uuuuuuuu..', 'uuuuuuuuuuuuuu']] },
    ufo:     { name: 'UFO 모자',    price: 550, art: [7, 2, ['...cccc...', '..cwcccc..', '..cccccc..', 'ssssssssss', '.yssyssys.', '..ssssss..']] },
    helmet:  { name: '우주 헬멧',  price: 700, art: [1, 6, ['.....cccccccccccc.....', '...cc............cc...', '..c................c..', '.c..................c.', '.c..................c.', 'c....................c']] },
  },
  face: {
    blush:      { name: '볼터치',     price: 40,  art: [5, 16, ['pp........pp']] },
    glasses:    { name: '동그란 안경', price: 90,  art: [5, 13, ['.kkkk..kkkk.', 'k....kk....k', '.kkkk..kkkk.']] },
    sunglasses: { name: '선글라스',   price: 150, art: [5, 13, ['kkkkkkkkkkkk', '.kkwk..kkwk.', '..kk....kk..']] },
    eyepatch:   { name: '해적 안대',  price: 160, art: [4, 12, ['kkkkkkkkkkkkkkkk', '..........kkkk..', '..........kkkk..', '...........kk...']] },
    freckles:   { name: '주근깨',     price: 40,  art: [5, 16, ['n.n......n.n', '.n........n.']] },
    tongue:     { name: '메롱',       price: 50,  art: [11, 17, ['pp', 'pp']] },
    whisker:    { name: '고양이 수염', price: 110, art: [2, 15, ['ddd..............ddd', '...dd....pp....dd...', 'ddd..............ddd']] },
    mask:       { name: '마스크',     price: 100, art: [5, 16, ['.wwwwwwwwwwww.', 'gwwwwwwwwwwwwg', '.wwwwwwwwwwww.', '..wwwwwwwwww..']] },
    hearteyes:  { name: '하트 눈',    price: 180, art: [6, 13, ['rr.rr...rr.rr', 'rrrrr...rrrrr', '.rrr.....rrr.', '..r.......r..']] },
    stareyes:   { name: '반짝 별눈',  price: 200, art: [5, 13, ['..y.......y..', 'yyyyy...yyyyy', '.yyy.....yyy.', '.y.y.....y.y.']] },
    monocle:    { name: '외알 안경',  price: 240, art: [13, 12, ['.yyyy.', 'y....y', 'y....y', 'y....y', '.yyyy.', '....y.', '.....y']] },
    vr:         { name: 'VR 고글',    price: 380, art: [4, 12, ['dddddddddddddddd', 'dcwcccccccwccccd', 'dccccccccccccccd', '.dddddddddddddd.']] },
    mustache:   { name: '콧수염',     price: 120, art: [8, 16, ['.kkk..kkk.', 'kk.kkkk.kk']] },
  },
  body: {
    bowtie:   { name: '나비넥타이', price: 80,  art: [9, 18, ['rr..rr', 'rrkkrr', 'rr..rr']] },
    scarf:    { name: '목도리',    price: 110, art: [4, 18, ['cccccccccccccccc', 'cmcmcmcmcmcmcmcm', '..cc............', '..cm............']] },
    necklace: { name: '별 목걸이', price: 220, art: [7, 18, ['y........y', '.y......y.', '..yyycyyy.', '.....y....']] },
    cape:     { name: '망토',      price: 300, back: true, art: [2, 11, ['..m................m..', '.mm................mm.', '.mm................mm.', 'mmm................mmm', 'mmm................mmm', 'mmm................mmm', 'mmm................mmm', 'mmmm..............mmmm', 'mmmm..............mmmm', '.mmmm............mmmm.', '..mmm............mmm..']] },
    heart:    { name: '하트 배지',  price: 60,  art: [14, 18, ['r.r', 'rrr', '.r.']] },
    tie:      { name: '넥타이',    price: 90,  art: [10, 18, ['vvvv', '.vv.', 'vvvv', '.vv.']] },
    lei:      { name: '꽃 목걸이', price: 150, art: [5, 18, ['pp..........pp', '.yp........py.', '..rpyprpyprp..']] },
    medal:    { name: '금메달',    price: 260, art: [9, 17, ['r....r', '.r..r.', '.yyyy.', '.yoyy.', '..yy..']] },
    belt:     { name: '챔피언 벨트', price: 400, art: [4, 18, ['......yyyy......', 'ooooyyyrryyyoooo', '.oooyyyyyyyyooo.', '......yyyy......']] },
    batwing:  { name: '박쥐 날개', price: 420, back: true, art: [0, 9, ['u......................u', 'uu....................uu', 'uuu..................uuu', 'uuuu................uuuu', 'uuuu................uuuu', 'u.uu................uu.u', '..uu................uu..', '...u................u...']] },
    wings:    { name: '천사 날개', price: 650, back: true, art: [0, 10, ['.ww..................ww.', 'www..................www', 'wwww................wwww', 'wwtw................wtww', '.wtw................wtw.', '.www................www.', '..ww................ww..', '...w................w...']] },
    jetpack:  { name: '로켓 배낭', price: 800, back: true, art: [0, 12, ['.sss................sss.', '.srs................srs.', '.sss................sss.', '.sss................sss.', '.sss................sss.', '.sss................sss.', '..d..................d..', '.oyo................oyo.', '..o..................o..', '..i..................i..']] },
  },
  pet: {
    heart:  { name: '둥둥 하트',  price: 150, art: [18, 1, ['rr.rr', 'rrrrr', 'rwrrr', '.rrr.', '..r..']] },
    star:   { name: '꼬마 별',    price: 180, art: [18, 0, ['..y..', '.yyy.', 'ykyky', '.yyy.', 'y...y']] },
    moon:   { name: '초승달',     price: 200, art: [19, 0, ['.yyy', 'yy..', 'y...', 'y...', 'yy..', '.yyy']] },
    chick:  { name: '병아리',     price: 260, art: [18, 1, ['.yy..', 'ykyy.', 'yyyyo', 'yyyy.', '.oo..']] },
    jelly:  { name: '미니 젤리',  price: 300, art: [18, 1, ['.pppp.', 'pppppp', 'pkppkp', 'pppppp', 'p.pp.p']] },
    ghost:  { name: '꼬마 유령',  price: 350, art: [18, 0, ['.www.', 'wwwww', 'wkwkw', 'wwwww', 'wwwww', 'w.w.w']] },
    robot:  { name: '꼬마 로봇',  price: 450, art: [18, 0, ['..m..', '..s..', 'sssss', 'scscs', 'sssss', '.s.s.']] },
    planet: { name: '고리 행성',  price: 700, art: [17, 0, ['..ooo..', '.ooooo.', 'ccccccc', '.ooooo.', '..ooo..']] },
  },
};
export const SLOTS = { color: '몸 색', hat: '머리', face: '얼굴', body: '몸', pet: '단짝' };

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

function art(c, item, dy = 0) {
  if (!item) return;
  const [ox, oy, rows] = item.art;
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch !== '.' && PAL[ch]) { c.fillStyle = PAL[ch]; c.fillRect(ox + i, oy + j + dy, 1, 1); }
  }));
}

// 24x24 작은 캔버스에 캐릭터 한 장을 그린다
export function paintAvatar(c, look = {}, { blink = false, petDy = 0 } = {}) {
  c.clearRect(0, 0, 24, 24);
  const col = COLORS[look.color] || COLORS.pink;
  const hat = look.hat && ITEMS.hat[look.hat], face = look.face && ITEMS.face[look.face], body = look.body && ITEMS.body[look.body], pet = look.pet && ITEMS.pet[look.pet];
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
    if (ch === 'b' && col.rainbow) f = RAINBOW[j % 7];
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
  art(c, pet, petDy);
}

const tmp = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (tmp) tmp.width = tmp.height = 24;

// 큰 캔버스에 확대해서 그리기 (cx, cy = 가운데)
export function drawAvatar(ctx, look, cx, cy, scale, t = 0) {
  const blink = (t % 3.2) > 3.05;
  paintAvatar(tmp.getContext('2d'), look, { blink, petDy: Math.round(Math.sin(t * 4.2)) });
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
