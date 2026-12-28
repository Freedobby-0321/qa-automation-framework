# QA 자동화 프레임워크 (빈 템플릿)

AI가 만들고, 코드가 실행하고, 사람이 승인하는 QA 자동화 틀입니다. Playwright + TypeScript로 화면(UI)과 API를 테스트합니다.
대상 사이트와 테스트는 들어 있지 않습니다. 자기 사이트를 붙여 씁니다. **테스트해도 되는 사이트에만** 쓰세요.

## 시작하기

Node.js 20.19 이상(20.x), 22.13 이상(22.x) 또는 24 이상이 필요합니다.

```bash
npm ci
npx playwright install chromium firefox webkit   # API만 테스트하면 생략
npm run site:new -- myshop --ui-url=https://내주소 --api-url=https://내API주소
npm run test:env                                  # 사이트가 열리는지 확인
```

처음 만든 사이트가 기본 사이트가 됩니다. 이후 절차는 [새 사이트 도입 절차](docs/onboarding/new-site.md)를 따르세요.
`package.json`에 `"repository": "https://github.com/<계정>/<저장소>"`를 넣으면 문서의 원문 링크가 연결됩니다.

## 작업 흐름

1. 무엇을 확인할지 정합니다.
2. AI가 화면이나 API를 탐색해 케이스 표(명세)를 씁니다. (`.claude/skills/qa-test-design`)
3. **사람이** 명세를 읽고 상태를 `승인`으로 바꿉니다.
4. AI가 테스트 코드를 씁니다. (`.claude/skills/qa-test-authoring`)
5. 실행합니다. AI 없이 돌아갑니다.
6. 실패를 분류합니다. (`.claude/skills/qa-failure-analysis`)

AI는 사이트에 비밀번호를 입력하지 않습니다. 로그인이 필요한 탐색과 실행은 사람이 합니다.

## 명령

| 명령 | 하는 일 |
|---|---|
| `npm run test:ui`, `npm run test:api` | 전체 테스트 |
| `npm run test:ui:smoke` | `@P1` 테스트만 |
| `npm run report` | 마지막 실행의 결과 리포트 열기 |
| `npm run explore:cli -- open <주소>` | 브라우저로 화면 탐색 (`site.json`의 선택자 속성 적용) |
| `npm run test:known-defects`, `npm run test:api:known-defects` | `@known-defect` 테스트 실행 (실패가 정상) |
| `npm run verify:known-defects` | 알려진 결함이 모두 여전히 실패하는지 확인 |
| `npm run check` | 타입 검사와 린트 |
| `npm run check:secrets` | 결과에 토큰·비밀번호가 남았는지 확인 |
| `npm run docs:build`, `npm run docs:check` | 기획서·명세를 HTML로 생성, 최신인지 확인 |
| `npm run dashboard:build`, `npm run dashboard:serve` | QA 현황 대시보드 만들기, 이 PC에서 보기 |
| `npm run test:dashboard` | 대시보드 자체의 테스트 |

다른 사이트를 고르려면 `-- --site=<이름>`을 붙입니다.

실패의 스크린샷과 trace는 `test-results/<사이트>-<ui|api>/`에 남습니다. 리포트와 `reports/results.json`은 실행할 때마다 덮어씁니다.
 이 PC에서 대시보드를 만들 때는 화면과 API를 한 번에 실행하세요.

```bash
npx playwright test --project=myshop/ui-chromium --project=myshop/api
npm run dashboard:build
```

## site.json

| 값 | 뜻 |
|---|---|
| `ci` | `true`면 GitHub Actions가 이 사이트를 돌립니다. 안정성을 확인한 뒤에 켭니다 |
| `uploadTraces` | `true`면 CI가 trace, 스크린샷, HTML 리포트를 올립니다. 입력한 비밀번호가 남으므로 **공개해도 되는 계정만 쓸 때** 켭니다. 끄면 결과 JSON만 올라갑니다. 비밀번호 환경 변수가 설정돼 있으면 켜도 결과 JSON만 올라갑니다 |
| `dashboard` | `true`면 대시보드에 올라갑니다. **게시되면 케이스 제목과 결함 내용을 누구나 봅니다** |

나머지 값은 [새 사이트 도입 절차](docs/onboarding/new-site.md)에 있습니다.

## 자동 실행

| 워크플로 | 시점 | 하는 일 |
|---|---|---|
| `ci.yml` | PR, 수동 | 정적 검사, `ci: true` 사이트의 UI `@P1`과 API 전체 |
| `nightly.yml` | 매일 03시(한국), 수동 | 전체 회귀, 알려진 결함 확인 |
| `mutation.yml` | 수동 | 결함 주입 확인 (`mutation/defects.json`을 쓴 사이트만) |
| `pages.yml` | 켠 경우만 | 문서와 대시보드를 GitHub Pages에 게시 |

- 비밀번호가 필요한 사이트는 저장소 Secrets에 넣고, 잡의 `env:`로 넘기는 줄을 직접 더해야 합니다.
- 대시보드 게시: Settings → Pages의 Source를 `GitHub Actions`로 바꾸고, Actions Variables에 `PAGES=true`를 만듭니다.

## 테스트 데이터

테스트가 서버에 만든 데이터는 테스트 끝에 지우는 코드를 fixture에 넣으세요. 가능하면 운영 서버가 아닌 테스트 서버에서 돌립니다.

## 폴더

```
sites/<이름>/   사이트별 설정, 명세(specs), 테스트(tests), Page Object, API 클라이언트
scripts/        실행, 문서 생성, 대시보드, 확인 스크립트
docs/           기획서, 명세 템플릿, 결함 기록, AI 검토 기록, 대시보드 화면
dashboard/      대시보드가 읽는 결함 주입 판정 기록
.claude/skills/ AI에게 주는 작업 규칙
```

MIT 라이선스 ([LICENSE](LICENSE)).
