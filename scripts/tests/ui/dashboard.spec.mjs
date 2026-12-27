// 대시보드 화면 테스트 (docs/specs/dashboard.md DASH-13, 14, 16). data.json은 가짜로 바꿔 준다.
import { expect, test } from '@playwright/test';

const testCase = (id, extra = {}) => ({
  site: 'shop', kind: 'ui', id, title: `${id} 제목`, tags: [], verdict: '통과', browsers: [{ name: 'Chromium', verdict: '통과' }],
  file: 'sites/shop/ui/tests/a.spec.ts', spec: null, defects: [], mutation: '검출', mutationRaw: '검출', ...extra,
});
const known = (verdict) =>
  testCase('K-01', { verdict, tags: ['known-defect'], defects: ['DEF-001'], mutation: '대상 아님', mutationRaw: null });
const dataset = (cases, env = '통과') => ({
  generatedAt: '2026-12-27T00:00:00Z',
  runs: [{ site: 'shop', kind: 'ui', type: 'main', url: null, commit: null, startedAt: null, found: true, env }],
  cases,
  defects: [{ id: 'DEF-001', site: 'shop', cases: ['K-01'], title: '버그', severity: '중간', state: '열림', steps: ['연다'], expected: '차단', actual: '통과', image: null }],
  mutation: [],
});
const serve = (page, body) => page.route('**/dashboard/data.json', (route) => route.fulfill({ contentType: 'application/json', body }));
const open = async (page, data, hash = '') => {
  await serve(page, JSON.stringify(data));
  await page.goto(`/dashboard/${hash}`);
};

test('DASH-13 필터, 검색, 케이스 열기', async ({ page }) => {
  await open(page, dataset([testCase('A-01'), testCase('A-02', { verdict: '새 실패' }), known('예상된 실패')]));
  await expect(page.getByTestId('count-tests')).toHaveText('3');
  await page.getByRole('link', { name: '케이스 추적' }).click();
  await expect(page.getByTestId('case-row')).toHaveCount(3);

  await page.getByRole('button', { name: '새 실패 1' }).click();
  await expect(page.getByTestId('case-row')).toHaveCount(1);
  await page.getByRole('button', { name: '전체 3' }).click();
  await page.getByRole('searchbox').fill('k-01');
  await expect(page.getByTestId('case-row')).toHaveCount(1);

  await page.getByRole('link', { name: 'K-01', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('K-01 K-01 제목');
  await expect(page.getByText('연다')).toBeVisible();
  await expect(page.getByRole('term').filter({ hasText: 'Chromium' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('[object');

  await page.getByRole('link', { name: '알려진 결함' }).click();
  await expect(page.getByRole('row', { name: /DEF-001/ }).getByRole('link', { name: 'K-01' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('[object');
});

for (const [name, body] of [['없음', null], ['깨짐', '{not json'], ['형식이 다름', '{"cases":1}']]) {
  test(`DASH-14 data.json ${name}`, async ({ page }) => {
    await page.route('**/dashboard/data.json', (route) =>
      body === null ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: 'application/json', body }),
    );
    await page.goto('/dashboard/');
    await expect(page.getByTestId('banner')).toHaveText('결과를 읽지 못했습니다');
    await expect(page.getByTestId('count-tests')).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
  });
}

const banners = [
  ['새 실패가 가장 먼저', dataset([testCase('A-01', { verdict: '새 실패' })], '실패'), '새 실패 1건'],
  ['환경 점검 실패', dataset([testCase('A-01', { verdict: '실행 안 됨' })], '실패'), '환경 점검이 실패해 일부 테스트가 실행되지 않았습니다'],
  ['확인 못 함', dataset([testCase('A-01', { verdict: '결과 없음' }), known('재확인 필요')]), '확인하지 못한 테스트 1건'],
  ['재확인', dataset([testCase('A-01'), known('재확인 필요')]), '재확인이 필요한 알려진 결함 1건'],
  ['모두 정상', dataset([testCase('A-01'), known('예상된 실패')]), '새 실패 없음'],
];
for (const [name, data, message] of banners) {
  test(`DASH-16 배너: ${name}`, async ({ page }) => {
    await open(page, data);
    await expect(page.getByTestId('banner')).toContainText(message);
    if (message !== '새 실패 없음') await expect(page.getByTestId('banner')).not.toContainText('새 실패 없음');
  });
}

test('DASH-16 배너: 테스트가 하나도 없음', async ({ page }) => {
  await page.route('**/dashboard/data.json', (route) =>
    route.fulfill({ json: { generatedAt: '2026-01-01T00:00:00Z', repo: null, runs: [], cases: [], defects: [], mutation: [] } }),
  );
  await page.goto('/dashboard/');

  await expect(page.getByTestId('banner')).toContainText('표시할 테스트가 없습니다');
});

