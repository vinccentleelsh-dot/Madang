# 마당 (Madang)

단독주택에 사는 사람을 위한 집 관리 웹서비스. 모바일 우선.

- **구매 제품·자재 기록**: 쇼핑 링크 붙여넣기(자동 채움) · 바코드 · 빠른 입력 · 엑셀 표로 한꺼번에 등록(양식 `public/product-import-template.xlsx`은 브라우저에서 바로 읽고, 모양이 다른 표는 AI가 읽음), 위치·이름 검색, 같은 제품 다시 사기, 이웃 제품 '내 집에 담기'
- **집 관리**: 주소와 집 형태로 만드는 월별 계절 할 일, 계절 점검표, 직접 할 일. 정원 식물의 가지치기·방제·비료 시기도 여기에 나옴
- **우리 집 정원**(`/my/garden`): 해마다 같은 자리에서 찍는 정원 사진과 연도 비교, 식물마다 기록장(심은 때, 물주기·가지치기·비료·방제, 사진과 메모). 관리에서 마친 정원 할 일은 기록장에도 남음
- **날씨**: 기상청 단기예보(키가 있을 때) 또는 Open-Meteo로 한파·폭우·강풍 할 일 알림
- **휴대폰·PC 알림(웹 푸시)**: 기기마다 켜고 끔(`/notifications/settings`). 전날 저녁 한파·폭우·강풍, 아침 할 일(Vercel Cron, `src/lib/dailyPush.ts`), 단지·이웃 소식은 생기는 즉시(`src/lib/notify.ts`). 아이폰은 홈 화면에 추가한 마당에서만 됨. 서명 열쇠는 서버가 처음 쓸 때 만들어 DB(`server_keys`)에 두며, 지우면 켜 둔 기기가 모두 끊김
- **이웃**: 동네 글(2km 또는 같은 시·군·구), 질문, 우리 집 자랑, 댓글·도움돼요, 내 제품 기록 붙이기
- **공구 나눔**: 사진 1장 등록 또는 제품 기록에서 '빌려줄 수 있음' 켜기 → 날짜 요청 → 수락 → 채팅 → 건네받기 사진 → 반납 사진 → 확인 → 후기. 동네/단지 모드
- **단지**: 운영진 승인형 가입·역할, 주소로 배치도 초안 만들기(연속지적도의 땅 모양과 건축물대장의 집 유무·도로명, `src/lib/parcels.ts`), 세대 배치(번지·지번·도로명·별명 주소 찾기), 단지 3D 모형(배치도 위에 집을 세워 보기, 운영진이 위성사진에 맞춰 집 모양 고치기, 모형 파일 올리기. `src/lib/complexModel.ts`), 공지(읽음 확인, 새로 온 세대용 고정, 로그인 없는 단톡방 공유 링크), 안건(세대당·필지당 돈 계산 → 견적 비교 → 세대당 한 표 투표 → 결정 기록장 → 완료 시 장부·업체 수첩 자동 기록), 관리비 장부(입주민/조합 통장 구분, 영수증, 세대별 납부 체크. 앱은 돈을 보내거나 보관하지 않음), 단지 백과·업체 수첩·공용 장비·자료 행방·할 일, 카톡 대화 가져오기(대화는 브라우저에서만 읽고 비밀번호·계좌·전화·이름을 가린 후보만 저장)
- **내 집**: 집 프로필, 도면 보관함(PDF·사진·DWG·DXF, 브라우저에서 암호로 잠가 저장), 건축물대장을 집 주소로 불러오거나(공공데이터포털 표제부·층별개요·지역지구·오수정화시설, `src/lib/buildingRegister.ts`) 사진·PDF를 올리면 AI가 읽어 채우기(확인 후 저장, 파일과 소유자 정보는 저장하지 않음. `src/lib/register.ts`), 설비·마감재, 집 기록 타임라인, 수리 기사님용 집 정보 카드(로그인 없이 7일 링크)
- **우리 집 그림**(`/my/plan`): 방을 네모로 끌어 놓으면 벽이 저절로 생기는 평면 그리기, 가진 도면(사진·PDF·DWG)을 밑에 깔고 따라 그리기, 방을 누르면 그 방의 제품, 층별·전체 입체 보기(three.js). 식물 기록장의 나무와 꽃은 위치(앞마당, 도로변, 옥상…)마다 자리를 잡아 저절로 세우고 끌어서 맞춤(`src/lib/gardenPlan.ts`, 옮긴 자리는 그림과 함께 잠가서 보관). 내 집 화면 맨 위에도 입체로 보이고, '이 기기에서는 암호 없이 보기'를 켠 기기는 다 푼 모형을 그 브라우저의 IndexedDB에만 남김(`src/lib/houseCopy.ts`, 로그아웃하면 지움. 도면 열쇠는 남기지 않음). 도면을 AI로 읽는 기능은 없음
- **내 AI 연결**: Claude 같은 개인 AI가 내 제품·할 일·집 기록·단지 공지를 찾고 새 기록을 남기는 MCP 서버(`/mcp`, 도구는 `src/lib/aiTools.ts`). 허락 화면에서 보여 줄 것을 고르고(`/oauth/authorize`), 언제든 끊음. OAuth 2.1 + PKCE, 출입증은 해시로만 저장(`src/lib/aiConnect.ts`), 받아 주는 AI 앱은 `src/lib/aiOauth.ts`의 `KNOWN_CLIENTS`. 도면·주소·이메일·세대 명단·장부·이웃 글은 볼 수 없고, 지우기와 고치기 도구는 없음

## 기술 스택

- Next.js 16 (App Router, Server Actions) + TypeScript + Tailwind CSS 4
- Drizzle ORM + PostgreSQL. `DATABASE_URL`이 없으면 내장 PGlite(`./data/pglite`)로 바로 동작
- 이메일·비밀번호 로그인 (세션 쿠키, bcrypt, 여러 번 틀리면 잠시 막음 `src/lib/rateLimit.ts`) + 구글·카카오 로그인 (OAuth 인가 코드, 라이브러리 없이 `src/lib/oauth.ts`)
- 사진은 브라우저에서 줄여 DB(bytea)에 저장 (MVP. 이후 오브젝트 스토리지로 이전)
- 도면은 브라우저에서 AES-256-GCM으로 잠근 뒤 3MB씩 나눠 DB에 저장(`src/lib/drawingCrypto.ts`). 열쇠는 도면 암호와 복구 코드로 각각 감싸 두고, 암호·코드는 서버로 보내지 않아 둘 다 잃으면 아무도 못 엶. PDF는 pdf.js로 화면에서 그림(`scripts/copy-pdfjs.mjs`가 실행 파일을 복사). 파일 30MB, 집마다 100MB, 서비스 전체 300MB까지
- 집 그림도 도면과 같은 암호로 브라우저에서 잠가 `house_plan_parts`에 저장. 그림(`plan`)은 고칠 때마다 번호(`rev`)를 견줘 다른 기기의 것을 덮어쓰지 않고, 밑에 깐 도면은 층마다 `trace-<층>`. 모양과 셈은 `src/lib/housePlan.ts`, 고치는 일은 `src/lib/housePlanEdit.ts`

## 실행

```bash
npm install
npm run dev        # http://localhost:3000
```

처음 DB에 접속할 때 `drizzle/` 마이그레이션이 자동 적용됩니다.

스키마를 바꾼 뒤에는 `npx drizzle-kit generate`로 마이그레이션을 만듭니다.

## 환경 변수 (`.env.example`)

| 이름 | 필요 | 설명 |
| --- | --- | --- |
| `DATA_KEY` | 배포 시 | 주소·가격·메모·이메일·사진 등을 잠그는 열쇠. `/key`에서 만듦. 잃으면 되살릴 수 없음 (`src/lib/seal.ts`) |
| `DATA_KEY_SAVED` | 선택 | `yes`면 `POST /api/lock-existing`으로 예전 평문 기록을 잠글 수 있음 |
| `DATABASE_URL` | 배포 시 | PostgreSQL 연결 문자열 (Supabase, Neon 등) |
| `KMA_SERVICE_KEY` | 선택 | 공공데이터포털 기상청 단기예보 서비스 키. 없으면 Open-Meteo 사용 |
| `VWORLD_KEY` | 선택 | 브이월드 인증키(서비스 URL 등록). 있으면 '주소로 배치도 만들기'가 켜짐. 활용 API는 2D데이터와 WMTS/TMS. 브라우저에서 쓰는 키라 단지 회원 화면에 드러남 (`src/lib/vworld.ts`) |
| `BUILDING_SERVICE_KEY` | 선택 | 공공데이터포털 건축물대장 키. 없으면 `KMA_SERVICE_KEY`를 씀. 같은 계정에서 활용신청 필요. 연결 확인은 `/api/health?draft` |
| `KAKAO_REST_KEY` | 선택 | 카카오 로컬 API. 주소 → 정확한 좌표(이웃 거리 계산). 없으면 지명 검색 대략값 |
| `APP_URL` | 배포 시 | 기사님 카드 공유 링크에 쓰는 서비스 주소 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | 선택 | 구글 로그인. 리디렉션 URI `https://<주소>/auth/google/callback`. 둘 다 있으면 버튼이 보임 |
| `CONTACT_EMAIL` | 선택 | 개인정보처리방침(`/privacy`)·이용약관(`/terms`)에 보일 문의 이메일 |
| `COMPLEX_APPROVAL` | 선택 | `on`이면 새 단지를 마당 운영자가 승인해야 열림. 비우면 등록하는 대로 바로 열림 |
| `OPERATOR_IDS` | 승인제를 켤 때 | 새 단지 신청을 확인할 마당 운영자 번호(`/operator`에서 확인). 승인제를 켜고 비우면 새 단지를 열 사람이 없음 |
| `KAKAO_CLIENT_SECRET` | 선택 | 카카오 로그인. `KAKAO_REST_KEY`의 클라이언트 시크릿. 리다이렉트 URI `https://<주소>/auth/kakao/callback`. 시크릿을 끈 앱이면 대신 `KAKAO_LOGIN=on` |
| `KAKAO_JS_KEY` | 선택 | 카카오 JavaScript 키. 집 정보 '대화방 골라 보내기'. JavaScript SDK 도메인과 제품 링크 관리 웹 도메인에 서비스 주소 등록 필요 |
| `ANTHROPIC_API_KEY` | 선택 | Claude API 키. 있으면 AI 읽기가 켜짐 (`src/lib/ai.ts`) |
| `AI_DAILY_CAP` | 선택 | 서비스 전체 하루 AI 호출 최대 횟수. 기본 500 |
| `DRAWINGS_TOTAL_MB` | 선택 | 서비스 전체 도면 용량 상한(MB). 기본 300. DB 요금제를 올리면 함께 늘림 |
| `AI_CONNECT` | 선택 | 개인 AI 연결(`/my/ai`, 연결 주소 `/mcp`)을 쓸 회원 번호. 여러 명이면 쉼표로 나누고, `all`이면 모두. 비우면 꺼짐. 번호는 `/my/ai`에 나옴 |
| `CRON_SECRET` | 선택 | 있으면 `/api/cron/*`을 이 값을 보낸 Vercel Cron만 부를 수 있음. 없어도 정해진 시각에 하루 한 번만 보냄 |
| `KAKAO_ADMIN_KEY` | 선택 | 카카오 어드민 키. 있으면 회원 탈퇴 때 카카오 연결 끊기를 서버에서 호출. 없으면 건너뜀 |

## 구조

```
src/app/(auth)      로그인·가입
src/app/auth        구글·카카오 로그인 시작·돌아오기 (/auth/google, /auth/kakao)
src/app/mcp         개인 AI가 부르는 MCP 서버
src/app/oauth       개인 AI 연결의 허락 화면과 출입증
src/app/onboarding  1분 집 등록 (다음 우편번호 서비스)
src/app/(app)       하단 탭 화면: home, products, care, neighbors, my
src/app/card        기사님용 공개 카드
src/app/api/images  사진 업로드·조회
src/content         계절 할 일·점검표·식물 일정 콘텐츠
src/db              스키마와 DB 연결
src/lib             인증, 날씨, 이웃 범위, 링크 읽기 등
```
