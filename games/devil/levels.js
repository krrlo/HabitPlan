// 킹받쥬 점프 스테이지. 지도는 10줄, 글자 하나가 한 칸.
//   #  땅      ^  가시(바닥)     f  가짜 땅(밟으면 빠짐)
//   P  시작    D  문(출구)       .  빈칸
// 함정(traps)의 when: 'first' = 이 스테이지에서 아직 한 번도 안 죽었을 때만,
//                     'retry' = 한 번이라도 죽은 뒤부터만, 생략 = 항상.
// 같은 스테이지라도 죽고 나면 함정이 바뀐다 → 외워도 또 당한다.
const sky = w => '.'.repeat(w);
const floor = w => '#'.repeat(w);
const cols = (a, b, rows = [8, 9]) => { const out = []; for (let x = a; x <= b; x++) for (const y of rows) out.push([x, y]); return out; };

export const LEVELS = [
  {
    name: '그냥 걸어가면 돼요',
    map: [sky(30), sky(30), sky(30), sky(30), sky(30), sky(30), sky(30),
      '.P........................D...',
      floor(30), floor(30)],
    traps: [
      { t: 'drop', when: 'first', at: 16, cells: cols(17, 19), msg: '바닥이 없쥬?' },
      { t: 'door', when: 'retry', near: 2.4, moves: [[5, 7]], msg: '문이 도망갔쥬~' },
    ],
  },
  {
    name: '점프는 기본이쥬',
    map: [sky(32), sky(32), sky(32), sky(32), sky(32), sky(32), sky(32),
      '.P............^..............D..',
      '########..########...###########',
      '########..########...###########'],
    traps: [
      { t: 'spike', when: 'first', at: 8.2, cells: [[10, 7], [11, 7]], msg: '착지 지점 확인했쥬?' },
      { t: 'crush', when: 'retry', x: 24, w: 2, range: [21.5, 26], msg: '위를 봤어야쥬' },
    ],
  },
  {
    name: '머리 조심',
    map: [sky(30), sky(30), sky(30), sky(30), sky(30), sky(30), sky(30),
      '.P.........................D..',
      '#########...##################',
      '#########^^^##################'],
    traps: [
      { t: 'appear', when: 'first', jump: true, range: [5.5, 9.2], cells: [[9, 5], [10, 5]], msg: '쿵! 머리 아프쥬?' },
      { t: 'arrow', when: 'retry', at: 15, y: 7.4, speed: 10, msg: '옆에서 왔쥬~' },
    ],
  },
  {
    name: '문이 도망가요',
    map: [sky(30), sky(30), sky(30),
      sky(30),
      '....................#####.....',
      sky(30),
      '.................##...........',
      '.P..........D.................',
      floor(30), floor(30)],
    traps: [
      { t: 'door', near: 2.2, moves: [[27, 7], [22, 3]], msg: '안 잡히쥬?' },
      { t: 'drop', when: 'first', at: 24.5, cells: cols(25, 28), msg: '문만 보고 달렸쥬?' },
    ],
  },
  {
    name: '거꾸로 나라',
    map: [sky(34), sky(34), sky(34), sky(34), sky(34), sky(34), sky(34),
      '.P...........^....^..^.........D..',
      floor(34), floor(34)],
    traps: [
      { t: 'reverse', from: 9, to: 24 },
      { t: 'spike', when: 'first', at: 25.5, cells: [[28, 7]], msg: '끝난 줄 알았쥬?' },
    ],
  },
  {
    name: '날아오는 가시',
    map: [sky(32), sky(32), sky(32), sky(32), sky(32), sky(32), sky(32),
      '.P....^......................D..',
      floor(32), floor(32)],
    traps: [
      { t: 'arrow', at: 9, y: 7.4, speed: 9, msg: '점프했어야쥬' },
      { t: 'arrow', at: 15, y: 6.25, speed: 9, msg: '이번엔 점프하면 안 됐쥬~' },
      { t: 'arrow', when: 'retry', at: 21, y: 7.4, speed: 13, msg: '하나 더 있었쥬' },
      { t: 'fake', when: 'first', pos: [24, 7], msg: '가짜 문이었쥬~' },
    ],
  },
  {
    name: '도망쳐!',
    map: [sky(42), sky(42), sky(42), sky(42), sky(42), sky(42), sky(42),
      '.P..........^.......^.............^....D..',
      '##########################..##############',
      '##########################..##############'],
    traps: [
      { t: 'chase', at: 3, speed: 4.6, msg: '뒤를 봤쥬?' },
      { t: 'appear', when: 'first', jump: true, range: [24, 26.2], cells: [[27, 5]], msg: '여기서도 쿵!' },
    ],
  },
  {
    name: '천장이 내려와',
    map: [sky(34), sky(34), sky(34), sky(34), sky(34), sky(34), sky(34),
      '.P..............................D.',
      floor(34), floor(34)],
    traps: [
      { t: 'crush', x: 7, w: 2, range: [5, 9] },
      { t: 'crush', x: 13, w: 2, range: [11, 15] },
      { t: 'crush', x: 19, w: 3, range: [16.5, 22] },
      { t: 'crush', when: 'first', x: 27, w: 2, range: [23, 29], delay: 0.05, msg: '네 번째가 있었쥬~' },
    ],
  },
  {
    name: '믿을 수 없는 바닥',
    map: [sky(34), sky(34), sky(34), sky(34), sky(34), sky(34), sky(34),
      '.P..............^...............D.',
      '##########fff#########ff##########',
      '##########fff#########ff##########'],
    traps: [
      { t: 'arrow', when: 'retry', at: 14, y: 7.4, speed: 11, msg: '바닥만 보고 있었쥬?' },
      { t: 'drop', when: 'first', at: 26.5, cells: cols(27, 30), msg: '문을 쫓아가면 안 됐쥬' },
    ],
  },
  {
    name: '마지막 시련',
    map: [sky(46), sky(46), sky(46),
      sky(46),
      '................#####.........................',
      sky(46),
      '.............##...............................',
      '.P...................^.....................D..',
      '####################################ff########',
      '####################################ff########'],
    traps: [
      { t: 'reverse', from: 4, to: 11 },
      { t: 'door', near: 2.2, moves: [[18, 3], [43, 7]], msg: '아직이쥬~' },
      { t: 'crush', x: 25, w: 2, range: [23, 27] },
      { t: 'arrow', at: 29, y: 7.4, speed: 11 },
      { t: 'arrow', when: 'first', at: 39, y: 6.25, speed: 10, msg: '마지막까지 킹받쥬?' },
    ],
  },
];
