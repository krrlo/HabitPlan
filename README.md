# 킹받쥬못하쥬안되쥬

여러 미니게임을 목록에서 골라 하고, 로그인하면 랭킹에 점수가 기록되는 모바일 웹(PWA)입니다.

## 게임
| 게임 | 설명 |
|---|---|
| 🐷 꿀꿀 목욕탕 | 진흙 묻은 돼지를 물총으로 씻겨주는 게임 (`games/pig/`) |
| 🧵 뚝딱 재봉틀 | 초크선을 따라 바늘을 움직여 박음질하는 게임. 마우스/터치 (`games/sewing/`) |

새 게임 추가: `games/<id>/` 폴더에 게임을 만들고 `js/games.js`에 한 줄을 추가하면 목록에 나타납니다.

## 구성
- `index.html`, `hub.js`, `hub.css`: 게임 목록, 로그인/회원가입, 랭킹 화면
- `js/backend.js`: Supabase 연결(로그인, 점수 저장, 랭킹 조회). 외부 라이브러리 없이 REST로 직접 호출
- `js/config.js`: Supabase 프로젝트 URL과 anon 키를 넣는 곳
- `docs/supabase.sql`: Supabase에서 한 번 실행하는 DB 설정(테이블, 보안 규칙, 랭킹 뷰)
- `docs/supabase-social.sql`: 랭킹에서 프로필 보기 + 친구 추가 기능 (한 번 실행)
- `docs/supabase-messages.sql`: 서로 친구끼리 쪽지 주고받기 (supabase-social.sql 다음에 한 번 실행)
- `games/symmetry/`: 우주 대칭 퍼즐 (데블스 플랜 대칭 퍼즐에서 아이디어)
- `games/devil/`: 킹받쥬 점프 (레벨 데블 스타일 트롤 점프, 스테이지는 `levels.js`)
- `games/stop10/`: 딱 10초 멈추쥬 (방해꾼이 나오는 10초 맞히기, 점수는 입력 시각 차이로만 계산)
- `games/order/`: 시키는 대로 하쥬 (명령 반응 게임, 가짜 명령·글자-색 엇갈림)
- `games/tower/`: 흔들흔들 우주 탑쌓기 (무게중심 판정으로 무너지는 탑쌓기)
- `games/runaway/`: 도망가는 확인 버튼 (장난꾸러기 신청서 8장, DOM 게임)
- `games/ports/`: 포트 외우쥬 (알려진 포트 암기: 꿀팁 카드, 간격 반복 복습, 타임어택. 포트 목록은 `ports.js`)
- `games/pottery/`: 우주 도자기 공방 (사람 손으로 물레 위 점토 빚기. 부피를 지키는 점토 모델, 가마·유약 연출)
- `games/office/`: 사장실 청소하쥬 (사장님 도착 전에 손·걸레·분무기로 사장실 정리. 방 5종, 분리수거, 콤보, 사장님 지시, 시말서 3장)
- `games/pig/`, `games/sewing/`: 각 게임 (캔버스, 외부 라이브러리 없음)
- `manifest.webmanifest`, `sw.js`: 홈 화면 설치와 오프라인 지원

## Supabase 설정 (로그인과 랭킹을 켜려면)
1. https://supabase.com 에서 무료 가입 후 New project 생성
2. SQL Editor에 `docs/supabase.sql` 전체를 붙여넣고 Run
3. Authentication > Providers > Email 에서 **Confirm email**을 끄면 가입 즉시 로그인됩니다. (켜두면 확인 메일을 눌러야 로그인돼요)
4. Project Settings > API 에서 Project URL과 `anon public` 키를 복사해 `js/config.js`에 넣고 커밋
   - `service_role` 키는 절대 코드에 넣지 마세요.

설정 전에는 로그인/랭킹 버튼이 숨겨지고 게임만 동작합니다.

## 참고
- 점수는 브라우저에서 계산해 서버에 저장하므로, 마음먹고 조작하는 것까지는 막지 못합니다. 친구들끼리 즐기는 용도로 충분하고, 더 엄격히 하려면 서버에서 점수를 검증해야 합니다.
- 로컬 실행: `python3 -m http.server` 후 http://localhost:8000 (파일을 직접 열면 동작하지 않아요)
- 이전 습관 앱 버전은 git 기록에 남아 있습니다.
