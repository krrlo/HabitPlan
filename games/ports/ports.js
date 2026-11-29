// 알려진 포트(0~1023) 중 시험·실무에 자주 나오는 것들 + 외우는 꿀팁 (직접 지은 말장난)
// proto: 주로 쓰는 전송 계층. 'TCP/UDP'는 둘 다 쓰는 것.
export const PORTS = [
  { port: 20, name: 'FTP 데이터', full: 'File Transfer Protocol (Data)', proto: 'TCP', what: '파일을 실제로 주고받는 통로', tip: 'FTP는 형제 포트! 명령은 형 21, 데이터는 동생 20 (형이 시키면 동생이 나른다)', group: 'file' },
  { port: 21, name: 'FTP 제어', full: 'File Transfer Protocol (Control)', proto: 'TCP', what: 'FTP 로그인과 명령을 보내는 통로', tip: '스물한 살 형이 명령(제어) 담당, 짐(데이터)은 스무 살 동생 20번', group: 'file' },
  { port: 22, name: 'SSH', full: 'Secure Shell', proto: 'TCP', what: '암호화된 원격 접속 (SFTP·SCP도 22번)', tip: '"쉿(SSH)! 둘이서(22) 비밀 얘기" → 암호화 원격 접속', group: 'remote' },
  { port: 23, name: 'Telnet', full: 'Telnet', proto: 'TCP', what: '암호화 없는 옛날 원격 접속', tip: 'SSH(22) 바로 옆집 23번, 근데 문을 안 잠그고 다님(평문)', group: 'remote' },
  { port: 25, name: 'SMTP', full: 'Simple Mail Transfer Protocol', proto: 'TCP', what: '메일 보내기 (서버끼리 전달)', tip: '25일은 월급날 → 돈 보내듯 메일을 Send! (Send Mail To People)', group: 'mail' },
  { port: 53, name: 'DNS', full: 'Domain Name System', proto: 'TCP/UDP', what: '도메인 이름 → IP 주소 찾기 (질의는 주로 UDP)', tip: '오삼(53)불고기 가게 주소를 찾아 주는 전화번호부', group: 'core' },
  { port: 67, name: 'DHCP 서버', full: 'Dynamic Host Configuration Protocol (Server)', proto: 'UDP', what: 'IP 주소를 나눠 주는 쪽', tip: 'IP 나눠 주는 형이 67, 받는 동생이 68 (형이 먼저!)', group: 'dhcp' },
  { port: 68, name: 'DHCP 클라이언트', full: 'Dynamic Host Configuration Protocol (Client)', proto: 'UDP', what: 'IP 주소를 받는 쪽', tip: '동생은 형보다 하나 많다? 받는 쪽(클라이언트)이 68', group: 'dhcp' },
  { port: 69, name: 'TFTP', full: 'Trivial File Transfer Protocol', proto: 'UDP', what: '로그인 없는 아주 간단한 파일 전송', tip: 'DHCP 형제(67·68) 다음 69 → 장비 부팅 파일을 TFTP로 받아요. 꼬마(Tiny) FTP는 UDP', group: 'dhcp' },
  { port: 80, name: 'HTTP', full: 'HyperText Transfer Protocol', proto: 'TCP', what: '웹 페이지 (암호화 없음)', tip: '인터넷의 팔(80)할은 웹! 웹 = 80', group: 'web' },
  { port: 110, name: 'POP3', full: 'Post Office Protocol v3', proto: 'TCP', what: '메일 받아서 내 컴퓨터로 가져오기', tip: '우편함(Post Office) 110호에서 편지를 쏙 꺼내(POP) 가져와요', group: 'mail' },
  { port: 123, name: 'NTP', full: 'Network Time Protocol', proto: 'UDP', what: '컴퓨터 시계 맞추기', tip: '시간은 1, 2, 3 순서대로 흐른다 → 시간 맞추기 123', group: 'core' },
  { port: 139, name: 'NetBIOS 세션', full: 'NetBIOS Session Service', proto: 'TCP', what: '옛날 윈도 파일·프린터 공유 (137~139 묶음)', tip: '137·138·139 삼형제의 막내 139가 세션 담당. 새 방식은 445', group: 'win' },
  { port: 143, name: 'IMAP', full: 'Internet Message Access Protocol', proto: 'TCP', what: '메일을 서버에 둔 채로 여러 기기에서 보기', tip: 'POP(110)보다 33 많은 143 → 기능도 더 많아서 폰·PC 동기화', group: 'mail' },
  { port: 161, name: 'SNMP', full: 'Simple Network Management Protocol', proto: 'UDP', what: '네트워크 장비 상태를 물어보고 관리', tip: '관리자가 장비에게 "괜찮니?" 물어보는 161, 장비가 먼저 외치는 알림은 162', group: 'mgmt' },
  { port: 162, name: 'SNMP Trap', full: 'SNMP Trap', proto: 'UDP', what: '장비가 관리자에게 보내는 경고 알림', tip: '161 바로 다음 162 = 덫(Trap)에 걸렸다고 장비가 먼저 소리쳐요', group: 'mgmt' },
  { port: 179, name: 'BGP', full: 'Border Gateway Protocol', proto: 'TCP', what: '인터넷 회사(AS)끼리 길 정보 교환', tip: '인터넷의 큰길(Border) 179 → "일찍(17) 구(9)해야 길이 안 막힌다"', group: 'route' },
  { port: 389, name: 'LDAP', full: 'Lightweight Directory Access Protocol', proto: 'TCP', what: '사용자·조직 정보 디렉터리 조회', tip: '사람 찾기 LDAP은 삼팔구(389) → "사(3)람 빨(8)리 구(9)해요"', group: 'dir' },
  { port: 443, name: 'HTTPS', full: 'HTTP over TLS', proto: 'TCP', what: '암호화된 웹 (자물쇠 🔒)', tip: '사(4)사(4)삼(3)… 자물쇠 잠그는 소리 "철컥철컥 착" = HTTPS', group: 'web' },
  { port: 445, name: 'SMB', full: 'Server Message Block', proto: 'TCP', what: '윈도 파일·프린터 공유 (요즘 방식)', tip: 'HTTPS 443 옆집 445 → 윈도 공유 폴더. NetBIOS(139)의 새 버전', group: 'win' },
  { port: 514, name: 'Syslog', full: 'System Logging', proto: 'UDP', what: '장비 로그를 모아서 기록', tip: '오(5)늘 일(1)어난 사(4)건을 기록 → 로그 514', group: 'mgmt' },
  { port: 520, name: 'RIP', full: 'Routing Information Protocol', proto: 'UDP', what: '라우터끼리 경로 정보 교환 (작은 망)', tip: 'Syslog 514 조금 위 520 → "RIP 오이공(520)" 라우터들의 수다', group: 'route' },
  { port: 587, name: 'SMTP 제출', full: 'SMTP Submission', proto: 'TCP', what: '메일 프로그램이 서버에 메일을 맡기는 곳 (인증)', tip: '25는 서버끼리, 587은 내가 서버에 "오(5)! 팔(8)칠(7)게요" 하고 맡기는 곳', group: 'mail' },
  { port: 636, name: 'LDAPS', full: 'LDAP over TLS', proto: 'TCP', what: '암호화된 LDAP', tip: 'LDAP 389 + 자물쇠 → 636. "육삼육"은 앞뒤가 같은 대칭 자물쇠', group: 'dir' },
  { port: 993, name: 'IMAPS', full: 'IMAP over TLS', proto: 'TCP', what: '암호화된 IMAP', tip: '보안 메일 받기는 99로 시작! IMAP(143)의 "3"을 따서 993', group: 'mail' },
  { port: 995, name: 'POP3S', full: 'POP3 over TLS', proto: 'TCP', what: '암호화된 POP3', tip: '보안 메일 99 시리즈, POP3는 하나 더 가서 995 (IMAPS 993 → POP3S 995)', group: 'mail' },
];
// 헷갈리기 쉬운 짝꿍들 (오답 보기로 우선 사용)
export const CONFUSE = [
  [20, 21, 22, 23], [25, 110, 143, 587, 993, 995], [67, 68, 69, 53, 123], [80, 443, 445, 8080], [161, 162, 514, 520],
  [389, 636, 443], [139, 445, 137], [22, 23, 25, 21], [993, 995, 443, 636], [110, 143, 993, 995], [53, 123, 161, 69],
];
export const byPort = Object.fromEntries(PORTS.map(p => [p.port, p]));
