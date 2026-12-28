# 새 사이트 도입 절차

새 사이트를 이 프레임워크에 붙일 때 따르는 체크리스트입니다. 설정, 실행, CI, 확인 스크립트의 반복 작업은 줄였지만 **선택자, 기대 결과, 스키마는 사이트마다 새로 씁니다.** 어떤 사이트든 자동으로 테스트를 만들어 주는 도구가 아닙니다.

## 0. 시작 전 확인 (사람)

| 확인 | 이유 |
|---|---|
| 테스트해도 되는 사이트인가 (운영자 허락, 이용 약관, 연습용 공개 여부) | 허락 없는 사이트에 자동 요청을 보내지 않는다 |
| 라이선스와 재배포 조건 | 소스를 가져오지 않고 공개된 주소에 접속만 하는지 |
| 테스트 계정과 비밀번호는 누가 갖는가 | AI는 어떤 사이트에도 비밀번호를 입력하지 않는다. 로그인이 필요한 탐색과 실행은 사람이 한다 |
| 요청량 상한, 데이터 초기화 주기 | 작업자 2, 재시도 없음을 지킨다. 공유 데이터면 이름을 고유하게 만든다 |
| 기대 결과의 기준 문서 | 없으면 공식 문서(API 문서 등)를 기준으로 삼고, 문서에 없는 것은 `추정`으로 표시한다 |

## 1. 폴더 만들기

```bash
npm run site:new -- <이름> --ui-url=<화면 주소> --api-url=<API 주소>
```

- 주소는 하나만 줘도 된다 (`--ui-url`만, 또는 `--api-url`만).
- `sites/<이름>/site.json`과 폴더 뼈대, 사이트가 열리는지 보는 환경 점검 1건만 만든다. 테스트 코드는 만들지 않는다.
- 이름은 소문자 영문, 숫자, `-`다. 이미 있는 폴더는 덮어쓰지 않는다.

`site.json`에서 고르는 값:

| 항목 | 뜻 |
|---|---|
| `ui.testIdAttribute` | 테스트용 선택자 속성 이름 (`data-test`, `data-testid` 등) |
| `ui.crossBrowserGrep` | 이 태그가 붙은 테스트만 Firefox·WebKit에서도 돌린다. `null`이면 Chromium만 쓴다 |
| `ui.mobileSpec` | 모바일 화면으로 따로 돌릴 spec 파일 이름. `null`이면 모바일을 만들지 않는다 |
| `credentials.userEnv`, `passwordEnv` | 계정을 넘기는 환경 변수 이름. 값은 **코드나 저장소에 넣지 않는다** |
| `credentials.publicDemoFile` | 사이트가 화면이나 문서에 공개한 데모 계정만 파일로 둘 때의 경로 (사이트 폴더 기준) |
| `secretPatterns` | 결과에 남으면 안 되는 값의 정규식 (토큰 형식 등). 공통 패턴은 이미 있다 |
| `uploadTraces` | `true`면 CI가 리포트, trace, 스크린샷을 올린다. **trace에는 입력한 비밀번호가 남으므로** 공개해도 되는 계정만 쓰는 사이트에서 켠다. `false`면 결과 JSON만 검사해서 올린다. 비밀번호 환경 변수(`passwordEnv`)가 설정된 잡은 `true`여도 결과 JSON만 올린다 |
| `ci` | `true`면 GitHub Actions가 돌린다 (6절) |
| `dashboard` | `true`면 QA 현황 대시보드에 올라간다. **게시되면 누구나 본다** |

## 2. 기획서

`docs/plans/_template.md`를 복사해 단계 기획서를 쓰고 **승인받는다.** 승인 전에는 코드를 쓰지 않는다.

## 3. 탐색과 추정 명세

1. 비밀번호 없이 볼 수 있는 화면과 응답만 AI가 탐색한다 (`.claude/skills/qa-test-design`). 화면은 `npm run explore:cli -- open <주소>`로 본다.
2. 로그인이 필요한 것은 사람이 `sites/<이름>/ui/explore/`나 `api/explore/`의 스크립트를 실행하고, AI는 결과 파일을 읽는다.
3. `docs/specs/_template.md`를 `sites/<이름>/ui/specs/<기능>.md`로 복사해 쓴다. 기대 결과마다 근거(`문서`, `관찰`, `추정`)를 적는다.
4. 문서와 관찰이 다르면 맞추지 말고 "불일치" 절에 적어 사람에게 보고한다.
5. **상태를 `승인`으로 바꾸는 것은 사람이다.**

## 4. 테스트 작성 (승인된 명세로만)

`.claude/skills/qa-test-authoring`의 규칙을 따른다. 선택자는 `getByTestId`, `getByRole` 순이고 고정 대기, `skip`, 검증 삭제로 통과시키지 않는다.

```bash
npm run check
npm run test:list
```

## 5. 실행과 분석

```bash
npm run test:env -- --site=<이름>
npm run test:ui -- --site=<이름>
npm run test:api -- --site=<이름>
```

- 로그인하는 실행은 **사람이 한다.**
- 실패는 `.claude/skills/qa-failure-analysis`로 제품 결함, 테스트 코드 오류, 환경 문제, 명세 불일치로 나눈다.
- 실제 서버에서 확인한 제품 결함은 `@known-defect` 태그를 붙여 따로 돌리고 `docs/defects.md`에 기록한다. 기대 결과를 바꾸지 않고, 건너뛰지 않는다.
- `npm run verify:known-defects -- --site=<이름>`이 태그가 붙은 테스트가 모두 실패하는지 확인한다. 개수를 손으로 적을 필요가 없다.
- 안정성은 3회 연속으로 같은 결과인지 본다 (`test:stability`, `test:api:stability`).

## 6. CI에 넣기

- 처음에는 **수동 실행만** 한다. 안정성과 요청량을 확인한 뒤에 합류한다.
- 합류는 `site.json`의 `"ci": true`다. 워크플로는 고치지 않는다.
- 비밀번호가 필요한 사이트만 저장소 Secrets를 만들고 워크플로의 테스트 단계에 `env:`로 넘긴다. 포크에서 온 PR에는 전달되지 않는다.
- 테스트가 만든 데이터는 테스트 끝에 지우는 코드를 fixture에 넣는다.

QA 현황 대시보드에 올리려면 `"dashboard": true`를 더한다. 알려진 결함은 `docs/defects.md` 표의 `사이트`, `케이스` 열에 같은 ID로 적어야 대시보드가 만들어진다.

비밀번호를 Secrets로 넘기는 경우에는 테스트 단계가 아니라 **잡의 `env:`**에 둔다. 올릴 파일을 검사하는 단계도 같은 값을 알아야 찾을 수 있다.

## 7. 끝내기 전

- [ ] 기획서와 명세가 승인됐다
- [ ] `npm run check`, `npm run docs:check`가 통과한다
- [ ] 알려진 결함이 `docs/defects.md`에 재현 절차와 함께 있다
- [ ] 결과에 토큰·비밀번호가 남지 않는다 (`npm run check:secrets`)
- [ ] `docs/ai-review-log.md`에 AI 결과의 수용·반려가 기록됐다
- [ ] 테스트가 만든 데이터가 서버에 남지 않는다
