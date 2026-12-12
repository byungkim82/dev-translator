# T20 · Next.js → Vite + Cloudflare Worker 교체 계획

> **상태:** 계획 작성 완료 · PR 1 배포 완료 · PR 2 구현 완료, 배포 대기
> **작성:** 2026-12-11
> **진행 규칙:** 기능 변경 없이 실행 기반만 바꾼다. 모든 변경은 테스트를 동반한다.

## 1. 목표와 범위

**왜:** 4개 페이지가 모두 클라이언트에서 데이터를 불러오고, API는 표준 `Request`/`Response`로 충분하다. Next.js와 OpenNext는 쓰는 기능에 비해 의존성, 보안 패치, 빌드 비용이 크다.

**완료 기준**
- 화면, API 응답, 스트리밍 동작이 지금과 같다.
- `next`, `@opennextjs/cloudflare`가 의존성에서 사라진다.
- 기존 테스트 139개와 신규 테스트가 통과하고, `npm audit`에 critical/high가 없다.

**하지 않는 것:** UI 변경, API 형식 변경, DB 마이그레이션, 번역 로직(`lib/`) 변경, 폴더 재배치.

## 2. 목표 구조

```
브라우저 ─┬─ /api/*   → worker/index.ts → app/api/*/route.ts → D1 · Workers AI · Gemini
          └─ 그 외    → dist/ 정적 파일 (없는 경로는 index.html)
```

- 화면은 Vite로 `dist/`에 빌드하고, Worker는 wrangler가 직접 번들링한다.
- Worker 이름, D1 바인딩, AI 바인딩, 시크릿, `compatibility_date`는 그대로 둔다.

## 3. 결정 사항 (추천안)

| # | 결정 | 추천 | 이유 |
|---|---|---|---|
| A | 교체 전 Next.js 패치 | **먼저 배포** | 현재 취약점을 바로 줄이고, 롤백할 안전한 버전을 확보 |
| B | API 라우터 | **직접 작성 (약 30줄)** | 고정 경로 9개뿐이라 Hono가 필요 없음 |
| C | 핸들러 형태 | **`(request, env, ctx)`** | Workers 기본 형태. 모킹 없이 가짜 `env`로 테스트 가능 |
| D | 화면 라우터 | **wouter** | `Link`와 현재 경로만 필요. 기존 코드와 거의 1:1 대응 |
| E | Cloudflare Vite 플러그인 | **사용 안 함** | 최신 버전은 `wrangler.toml`을 읽지 않아 설정 이전까지 필요해짐 |
| F | 파일 위치 | **`app/` 유지** | 차이를 작게 유지해 리뷰와 롤백을 쉽게 함 |
| G | Node 버전 | **22 (CI·로컬)** | 최신 wrangler가 22.19 이상을 요구 |

## 4. 작업 단계

### PR 1 — Next.js 15 패치 (선행)
1. `npm audit fix`로 `next` 15.5.29, OpenNext, wrangler를 갱신한다.
2. `.github/workflows/deploy.yml`의 두 job을 Node 22로 올린다. **wrangler가 함께 올라가므로 필수다.**
3. 같은 파일의 `checkout`/`setup-node`를 v5로 올린다 (백로그 T19).
4. 배포 후 §6 체크리스트를 실행하고, 버전 ID를 롤백 지점으로 기록한다.

> 호환성을 깨지 않고는 고칠 수 없는 6건(high 1, moderate 5)이 남는다. Next.js에 포함된 `postcss`와 OpenNext가 쓰는 `terser` 관련이며, PR 2에서 두 패키지와 함께 사라진다.

### PR 2 — Vite + Worker 교체
한 PR 안에서 커밋을 나눈다. 중간 커밋은 단독으로 배포하지 않는다.

**커밋 1 · API**
- `worker/index.ts` 신규: 경로와 메서드 연결, 없는 API는 JSON 404, 지원하지 않는 메서드는 405.
- `app/api/*/route.ts` 9개 변경:

| 현재 | 변경 |
|---|---|
| `NextRequest` / `NextResponse` | `Request` / `Response` |
| `request.nextUrl.searchParams` | `new URL(request.url).searchParams` |
| `getCloudflareContext()` | 인자로 받은 `env`, `ctx` |

- `ctx.waitUntil` 호출 순서(스트림 종료 → 백그라운드 저장)는 바꾸지 않는다.

**커밋 2 · 화면**
- `index.html`, `app/main.tsx` 신규. `app/layout.tsx`의 제목, 설명, `lang="ko"`, 공통 레이아웃을 옮기고 원본은 삭제한다.
- `components/Navigation.tsx`를 wouter로 바꾼다.
- 정의되지 않은 주소에 보여줄 "페이지를 찾을 수 없습니다" 화면을 추가한다. 없으면 빈 화면이 된다.

**커밋 3 · 빌드, 린트, 배포**
- `vite.config.mts` 신규: React, Tailwind, `@` 별칭, 개발용 `/api` 프록시.
- `wrangler.toml`:
  ```toml
  main = "worker/index.ts"
  assets = { directory = "dist", not_found_handling = "single-page-application", run_worker_first = ["/api/*"] }
  ```
- `package.json` 스크립트: `dev`(Vite), `dev:wrangler`(API), `build`(`tsc --noEmit && vite build`), `lint`(`eslint .`).
- ESLint: `typescript-eslint`와 `react-hooks`로 교체한다. 훅 규칙은 지금처럼 `rules-of-hooks`, `exhaustive-deps`만 켠다. v7 전체 추천 규칙은 기존 코드에서 오류 7건을 내므로 이번 범위에서 제외한다.
- `tsconfig.json`에서 Next 플러그인과 `.next` 경로를 제거하고 `jsx`를 `react-jsx`로 바꾼다.
- 삭제: `next.config.ts`, `open-next.config.ts`, `postcss.config.mjs`, `next-env.d.ts`.
- CI의 OpenNext 빌드 단계 이름을 바꾼다. 마이그레이션, 시크릿, 배포 순서는 유지한다.

**커밋 4 · 문서**
- `CLAUDE.md`, `README.md`의 구조, 명령, AI 모델, 임베딩 설명을 현재 상태로 고친다.
- `docs/IMPROVEMENTS.md`에 T20을 추가하고 T19를 완료 처리한다.

### PR 3 — 정리 (배포 1주 후, 선택)
- 사용처가 없는 `lib/ai/embedding.ts`와 `OPENAI_API_KEY` 동기화를 제거한다.
- 불필요해진 `"use client"`와 `tailwind.config.ts`를 제거한다.

## 5. 테스트

| 대상 | 확인할 내용 |
|---|---|
| `worker/index.test.ts` | 9개 경로와 메서드가 올바른 핸들러로 연결됨, `env`/`ctx` 전달, 404, 405 |
| API 라우트 | `better-sqlite3`로 히스토리 조회 파라미터, 수정, 삭제를 실제 SQL로 검증 |
| `/api/translate`, `/api/read` | Gemini `fetch`를 모킹해 NDJSON 순서, 응답이 끝난 뒤 `waitUntil`로 저장되는지 검증 |
| `Navigation` | 탭 클릭 시 페이지가 바뀌고 활성 표시가 이동함 |
| 앱 라우팅 | 4개 주소 직접 진입, 없는 주소의 안내 화면 |

각 테스트는 해당 코드를 망가뜨렸을 때 실제로 실패하는지 확인한다.

## 6. 배포 전후 체크리스트

배포 전에는 로컬 `wrangler dev`에서, 배포 후에는 운영에서 같은 항목을 확인한다.

- [ ] 한→영 번역이 점진적으로 표시되고 자동 복사됨
- [ ] 같은 문장 재번역 시 캐시 응답
- [ ] 입력 중 유사 번역 패널 표시, 예시 선택 후 번역
- [ ] 새 번역의 `embedding_v2`가 저장됨 (백그라운드 작업)
- [ ] 영→한 읽기 번역 후 "읽기 기록"에 표시, 삭제 동작 **(F14의 남은 확인도 함께 완료)**
- [ ] 히스토리 검색, 필터, 즐겨찾기, 삭제
- [ ] 설정 저장, 자동 분류, CSV 다운로드
- [ ] `/history` 등에서 새로고침해도 정상 표시
- [ ] 모바일 폭에서 화면 이상 없음
- [ ] (운영만) 로그아웃 상태에서 화면과 `/api/history` 모두 Cloudflare Access가 차단

**로컬 확인 준비물:** 현재 저장소에 `.dev.vars`가 없다. 실제 번역을 확인하려면 사용자가 직접 `GEMINI_API_KEY`를 넣어 만들어야 한다. Workers AI는 로컬에서도 Cloudflare 계정을 호출하며, 운영 주소가 Access로 보호돼 있어 `wrangler dev` 실행 시 로그인이 필요하다. AI 없이 확인할 때는 `wrangler dev --local`을 쓴다.

## 7. 위험과 대응

| 위험 | 대응 |
|---|---|
| API 주소가 `index.html`로 응답됨 | `run_worker_first = ["/api/*"]` 설정, 404 테스트 |
| 백그라운드 저장이 조용히 누락됨 | `waitUntil` 테스트, 체크리스트에서 DB 값 확인 |
| 스타일 누락 | 시험 빌드 비교에서 실제로 빠진 클래스는 사용하지 않는 `ml-0`뿐. 화면으로 재확인 |
| 미리보기 URL로 운영 데이터 노출 | 미리보기 배포를 쓰지 않고 로컬에서 검증 |
| 배포 후 장애 | 아래 롤백 |

**롤백:** `npx wrangler rollback 321aa7c8-fb30-44b9-b521-7b03df2cae21`(PR 1 버전)로 즉시 되돌린 뒤 PR 2를 revert한다. DB 스키마가 바뀌지 않아 데이터 복구는 필요 없다.

## 8. 시험으로 확인한 사실 (임시 복사본)

| 항목 | 결과 |
|---|---|
| 기존 테스트 | 139개 통과 |
| `npm audit` | 0건 |
| Worker 크기 (gzip) | 962 KB → 16 KB |
| 페이지 4개 주소, 조회 API 4개 | 로컬에서 정상 응답 |
| 개발 프록시를 통한 스트리밍 | 0.5초 간격 조각이 그대로 전달됨 (모의 응답) |
| 응답 종료 후 `ctx.waitUntil` | 실행됨 (모의 작업) |

**미확인:** 브라우저 화면, 실제 Gemini 스트리밍, 실제 bge-m3 임베딩. 시험판은 `cloudflare:workers`에서 `env`를 가져왔으므로, 결정 C의 인자 전달 방식은 구현할 때 검증한다.

## 9. 예상 작업량

PR 1은 1~2시간, PR 2는 하루 안팎, PR 3은 1시간 이내.
