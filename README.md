# 맞춤 키워드 앱

블로거의 주제와 수준, 말투에 맞춰 오늘 쓸 키워드와 네이버·구글 제목을 추천하는 웹 앱 프로토타입입니다.

## 현재 기능

- 경제·금융, 여행·맛집, 생활·살림, 건강·보험, 투자·주식, 육아·교육, IT·테크, 뷰티·패션 8개 카테고리
- 추천, 직접 검사, 저장함, 요금제 4개 화면
- 말투 4종과 지수 4단계
- 네이버 제목과 구글 제목 분리 추천
- 해시태그 10개와 영문 슬러그 자동 생성
- 주간 발행표와 요금제 잠금

현재 키워드와 수치는 샘플 데이터입니다. 실제 검색량, 발행량, CPC 데이터 연결은 아직 되지 않았습니다.

## 구조

- `client/`: React 클라이언트
- `server/`: 서버 액션과 데이터 스키마
- `drizzle/`: 데이터베이스 마이그레이션
- `DATA-PLAN.md`: 데이터 연결 계획

이 코드는 Muse 웹 아티팩트 런타임을 기준으로 만든 프로토타입입니다. 일반 웹 서버에 바로 배포하려면 런타임 의존성을 교체하는 작업이 필요합니다.

## 설치와 빌드

클론한 뒤 Bun(1.3 이상)으로 바로 설치·검사·빌드할 수 있습니다.

```bash
bun install
bun run typecheck      # client와 server 타입 검사
bun run build:client   # client/dist/ 에 정적 프리뷰 생성
```

- `bun run build:client`는 기본으로 SDK 없이 도는 portable 빌드(`Bun.build` + tailwind, `client/dist/`)입니다. 결과물 `client/dist/index.html`은 아무 정적 서버로 열어 볼 수 있습니다(데이터 호출은 `./actions`가 없어 실패 알림으로 처리됩니다).
- Muse 아티팩트 빌더의 호스트 번들러를 쓰려면 `HOST_SDK_BUILD=1 bun run build:client`로 명시합니다. 아티팩트 빌더가 이 빌드를 돌릴 때 세팅하는 `HATCH_SPACES_BUILD_DRIVER=1`도 같은 호스트 번들러를 탑니다. 이 경로는 실패를 숨기지 않습니다(SDK가 없으면 그 사실을 알리고 portable 빌드를 안내하며 종료). `PORTABLE_CLIENT_BUILD=1`은 기본과 같은 portable 경로를 이름으로 지정하며, 호스트 플래그와 함께 주면 서로 다른 번들러를 요구한다는 오류로 멈춥니다.
- `bun run build:server`와 실제 서버 실행은 Muse 런타임이 제공하는 `@hatch/space-sdk`가 있어야 합니다. 그 패키지는 npm에 없고 Muse 샌드박스 안에만 있어서, 외부 클론에서는 서버 빌드 대신 클라이언트 빌드까지만 검증할 수 있습니다.
- `bun run typecheck`는 `shims/space-sdk/index.d.ts`로 호스트 SDK 타입 자리를 채워 외부에서도 통과합니다.

## 호스트 SDK 대체

client는 원래 `@hatch/space-sdk`에서 React Query 클라이언트, 액션 클라이언트, 안전영역 상단 가림막, 실패 알림을 가져왔습니다. 이 패키지는 샌드박스 밖에서 설치할 수 없어서, 같은 역할을 `client/src/space/`에 두고 앱은 그쪽만 씁니다. 액션 호출 규약은 호스트와 같습니다(`POST ./actions`에 `{action, args, actionCallId}` + `x-request-id` 헤더, 응답 `{ok, data}` 또는 `{error: {code, message}}`). 스페이스 루트 규칙(`[data-generated-space-root]`의 fixed·inset·overflow·스크롤바 숨김, `.hatch-space-root`의 `--header-height`·`--bottom-padding`·safe-area 패딩과 배경/글자색)은 호스트 SDK 스타일시트 규격대로 `client/src/theme.css`에 있습니다.

`server/`는 호스트가 넘겨주는 `ctx.db()`, `ctx.invalidateQueries()`, `defineAction`을 그대로 쓰므로 코드를 바꾸지 않았습니다. `shims/space-sdk/index.d.ts`는 타입 검사용 선언 파일이며 실행되지 않습니다.

## 공동 작업

작업 전에 `AGENTS.md`를 먼저 읽어 주세요.
