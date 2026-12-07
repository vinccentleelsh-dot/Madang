# 마당집사 (Madang)

단독주택에 사는 사람을 위한 집 관리 웹서비스. 모바일 우선.

- **구매 제품·자재 기록**: 쇼핑 링크 붙여넣기(자동 채움) · 바코드 · 빠른 입력, 위치·이름 검색, 같은 제품 다시 사기, 이웃 제품 '내 집에 담기'
- **집 관리**: 주소와 집 형태로 만드는 월별 계절 할 일, 계절 점검표, 정원 식물별 가지치기·방제·비료 일정, 직접 할 일
- **날씨**: 기상청 단기예보(키가 있을 때) 또는 Open-Meteo로 한파·폭우·강풍 할 일 알림
- **이웃**: 동네 글(2km 또는 같은 시·군·구), 질문, 우리 집 자랑, 댓글·도움돼요, 내 제품 기록 붙이기
- **공구 나눔**: 사진 1장 등록 또는 제품 기록에서 '빌려줄 수 있음' 켜기 → 날짜 요청 → 수락 → 채팅 → 건네받기 사진 → 반납 사진 → 확인 → 후기. 동네/단지 모드
- **내 집**: 집 프로필, 설비·마감재, 집 기록 타임라인, 수리 기사님용 집 정보 카드(로그인 없이 7일 링크)

## 기술 스택

- Next.js 16 (App Router, Server Actions) + TypeScript + Tailwind CSS 4
- Drizzle ORM + PostgreSQL. `DATABASE_URL`이 없으면 내장 PGlite(`./data/pglite`)로 바로 동작
- 이메일·비밀번호 로그인 (세션 쿠키, bcrypt)
- 사진은 브라우저에서 줄여 DB(bytea)에 저장 (MVP. 이후 오브젝트 스토리지로 이전)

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
| `DATABASE_URL` | 배포 시 | PostgreSQL 연결 문자열 (Supabase, Neon 등) |
| `KMA_SERVICE_KEY` | 선택 | 공공데이터포털 기상청 단기예보 서비스 키. 없으면 Open-Meteo 사용 |
| `KAKAO_REST_KEY` | 선택 | 카카오 로컬 API. 주소 → 정확한 좌표(이웃 거리 계산). 없으면 지명 검색 대략값 |
| `APP_URL` | 배포 시 | 기사님 카드 공유 링크에 쓰는 서비스 주소 |

## 구조

```
src/app/(auth)      로그인·가입
src/app/onboarding  1분 집 등록 (다음 우편번호 서비스)
src/app/(app)       하단 탭 화면: home, products, care, neighbors, my
src/app/card        기사님용 공개 카드
src/app/api/images  사진 업로드·조회
src/content         계절 할 일·점검표·식물 일정 콘텐츠
src/db              스키마와 DB 연결
src/lib             인증, 날씨, 이웃 범위, 링크 읽기 등
```
