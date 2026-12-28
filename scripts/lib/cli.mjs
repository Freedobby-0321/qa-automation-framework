// playwright-cli를 부를 때의 공통 설정. site.json의 선택자 속성 이름을 넘겨
// getByTestId가 테스트와 같은 속성을 찾게 한다. 도구의 기본값은 data-testid다.
export const CLI = 'node_modules/@playwright/cli/playwright-cli.js';

export function cliEnv(site) {
  return { ...process.env, PLAYWRIGHT_MCP_TEST_ID_ATTRIBUTE: site.ui.testIdAttribute };
}
