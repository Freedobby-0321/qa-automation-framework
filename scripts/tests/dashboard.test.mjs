// 대시보드 판정 규칙의 테스트 (docs/specs/dashboard.md DASH-01~12, 15).
// 가짜 입력만 쓰고 대상 사이트에 요청을 보내지 않는다. 사용: npm run test:dashboard
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildData, BuildError } from '../lib/dashboard.mjs';

const FILE = 'sites/shop/ui/tests/a.spec.ts';
const result = (status, message) => ({ status, ...(message ? { error: { message }, errors: [{ message }] } : {}) });
const PASS = { status: 'expected', results: [result('passed')] };
const FAIL = { status: 'unexpected', results: [result('failed', '\u001b[2mexpect(\u001b[22mreceived).toBe(expected)')] };
const TIMEOUT = { status: 'unexpected', results: [result('timedOut', 'Test timeout of 30000ms exceeded.')] };
const SKIP = { status: 'skipped', results: [] };

/** Playwright JSON 모양을 만든다. 항목: { title, project, site, file, tags, outcome, describe } */
function report(items) {
  const suites = items.map(({ title, project = 'ui-chromium', site = 'shop', file = FILE, tags = [], outcome = SKIP, describe }) => {
    const spec = { title, file, tags, tests: [{ projectName: `${site}/${project}`, ...outcome }] };
    return describe ? { title: file, specs: [], suites: [{ title: describe, specs: [spec] }] } : { title: file, specs: [spec] };
  });
  return { suites, stats: { startTime: '2026-12-27T00:00:00Z' } };
}

const site = (name, extra = { dashboard: true }) => ({ name, ui: {}, api: null, ...extra });
const defectTable = (...rows) =>
  ['| ID | 사이트 | 케이스 | 제목 | 심각도 (제안) | 상태 |', '|---|---|---|---|---|---|', ...rows].join('\n');
const specText = (rows, status = '**승인** (G1)') =>
  [`| 상태 | ${status} |`, '', '| ID | 우선 | 기대 결과 |', '|---|---|---|', ...rows.map(([id, text]) => `| ${id} | P1 | ${text} |`)].join('\n');

/** 목록의 각 항목에 outcome을 주면 본 실행(또는 알려진 결함 실행)의 결과가 된다 */
function build(items, options = {}) {
  const ran = items.filter((i) => i.outcome);
  const known = (i) => (i.project ?? '').endsWith('known-defects');
  return buildData({
    sites: options.sites ?? [site('shop')],
    list: report(items.map((i) => ({ ...i, outcome: SKIP }))),
    reports: options.reports ?? [
      { site: 'shop', kind: 'ui', type: 'main', report: report(ran.filter((i) => !known(i))) },
      { site: 'shop', kind: 'ui', type: 'known', report: report(ran.filter(known)) },
    ],
    specs: options.specs ?? [],
    defectsMarkdown: options.defects ?? defectTable(),
    mutation: options.mutation ?? [],
    generatedAt: '2026-12-27T00:00:00Z',
  });
}
const verdicts = (data) => data.cases.map((c) => c.verdict);
const KNOWN = { project: 'ui-known-defects', tags: ['known-defect'] };
const knownRow = defectTable('| DEF-001 | shop | K-01 | 버그 | 중간 | 열림 |');

test('DASH-01 일반 테스트가 통과하면 통과', () => {
  assert.deepEqual(verdicts(build([{ title: 'A-01 하나', outcome: PASS }])), ['통과']);
});

test('DASH-02 일반 테스트의 단언 실패와 시간 초과는 새 실패', () => {
  const data = build([{ title: 'A-01 단언', outcome: FAIL }, { title: 'A-02 시간', outcome: TIMEOUT }]);
  assert.deepEqual(verdicts(data), ['새 실패', '새 실패']);
});

test('DASH-03 알려진 결함은 결과에 따라 셋으로 나뉜다', () => {
  for (const [outcome, expected] of [[FAIL, '예상된 실패'], [PASS, '재확인 필요'], [TIMEOUT, '재확인 필요']]) {
    const data = build([{ title: 'K-01 버그', ...KNOWN, outcome }], { defects: knownRow });
    assert.deepEqual(verdicts(data), [expected]);
  }
});

test('DASH-04 환경 점검이 실패해 건너뛴 테스트는 실행 안 됨', () => {
  const env = { title: 'ENV-01 열린다', project: 'ui-env', file: 'sites/shop/ui/env/a.check.ts', outcome: FAIL };
  const data = build([env, { title: 'A-01 하나', outcome: SKIP }]);
  assert.deepEqual(verdicts(data), ['실행 안 됨']);
  assert.equal(data.runs.find((r) => r.type === 'main').env, '실패');
});

test('DASH-05 브라우저 하나만 실패해도 새 실패이고 어느 브라우저인지 남는다', () => {
  const items = ['ui-chromium', 'ui-firefox', 'ui-webkit', 'ui-mobile'].map((project) => ({
    title: 'A-01 하나', project, outcome: project === 'ui-webkit' ? FAIL : PASS,
  }));
  const [c] = build(items).cases;
  assert.equal(c.verdict, '새 실패');
  assert.deepEqual(c.browsers.filter((b) => b.verdict !== '통과').map((b) => b.name), ['WebKit']);
});

test('DASH-06 결과 파일이 없으면 결과 없음', () => {
  const reports = [{ site: 'shop', kind: 'ui', type: 'main', report: null }];
  const data = build([{ title: 'A-01 하나' }], { reports });
  assert.deepEqual(verdicts(data), ['결과 없음']);
  assert.equal(data.runs[0].found, false);
});

test('DASH-07 오류, 첨부, 표준 출력의 값은 data.json에 들어가지 않는다', () => {
  const secret = 'PLANTED-token-abcdef123456';
  const leaking = {
    status: 'unexpected',
    results: [{
      status: 'failed',
      error: { message: `expect( ${secret}` },
      errors: [{ message: secret }],
      stdout: [{ text: secret }],
      attachments: [{ name: 'log', body: Buffer.from(secret).toString('base64') }],
    }],
  };
  const text = JSON.stringify(build([{ title: 'A-01 하나', outcome: leaking }]));
  assert.ok(!text.includes(secret));
  assert.ok(!text.includes(Buffer.from(secret).toString('base64')));
});

test('DASH-08 내 ID, ID 없는 제목, 두 사이트의 같은 ID가 따로 있다', () => {
  const data = build(
    [
      { title: 'TC-001 내 케이스' },
      { title: 'ID 없는 케이스' },
      { title: 'A-01 하나' },
      { title: 'A-01 하나', site: 'other', file: 'sites/other/ui/tests/a.spec.ts' },
    ],
    { sites: [site('shop'), site('other')] },
  );
  assert.deepEqual(data.cases.map((c) => [c.site, c.id, c.title]), [
    ['shop', 'TC-001', '내 케이스'],
    ['shop', '', 'ID 없는 케이스'],
    ['shop', 'A-01', '하나'],
    ['other', 'A-01', '하나'],
  ]);
});

test('DASH-09 테스트 없는 명세 행은 미자동화, 태그로 겸하는 행은 자동화', () => {
  const specs = [{ site: 'shop', kind: 'ui', path: 's.md', text: specText([['A-01', '하나'], ['A-02', '없는 것'], ['NF-01', '호환']]) }];
  const data = build([{ title: 'A-01 하나', tags: ['NF-01'] }], { specs });
  assert.deepEqual(data.cases.map((c) => [c.id, c.verdict === '미자동화']), [['A-01', false], ['A-02', true]]);
});

test('DASH-10 끝에 소문자가 붙은 ID는 같은 명세 행에 연결된다', () => {
  const specs = [{ site: 'shop', kind: 'ui', path: 's.md', text: specText([['AUTH-04', '토큰 없음']]) }];
  const data = build([{ title: 'AUTH-04a 하나' }, { title: 'AUTH-04b 둘' }], { specs });
  assert.deepEqual(data.cases.map((c) => c.spec?.status), ['승인', '승인']);
});

test('DASH-11 결함 주입 표시', () => {
  const rows = [['A-01', '검출'], ['A-02', '미검출'], ['A-03', '주입 실패']].map(([id, v]) => ({ 결함: 'd', 케이스: id, 판정: v }));
  const items = ['A-01', 'A-02', 'A-03', 'A-04'].map((id) => ({ title: `${id} x` }));
  const data = build([...items, { title: 'K-01 버그', ...KNOWN }], {
    defects: knownRow,
    mutation: [{ site: 'shop', kind: 'ui', ranAt: 't', runUrl: null, rows }],
  });
  assert.deepEqual(data.cases.map((c) => c.mutation), ['검출', '미검출', '판정 실패', '미확인', '대상 아님']);
  assert.equal(data.cases[2].mutationRaw, '주입 실패');
  assert.equal(build(items).cases[0].mutation, '기록 없음');
});

test('DASH-12 게시를 켜지 않은 사이트는 어느 묶음에도 없다', () => {
  for (const extra of [{}, { dashboard: false }]) {
    const data = build([{ title: 'A-01 하나' }, { title: 'SECRET-01 비공개', site: 'private' }], {
      sites: [site('shop'), site('private', extra)],
      defects: defectTable('| DEF-009 | private | SECRET-01 | 비공개 결함 | 높음 | 열림 |'),
      mutation: [{ site: 'private', kind: 'ui', ranAt: 't', runUrl: null, rows: [] }],
      reports: [{ site: 'private', kind: 'ui', type: 'main', report: report([]) }],
      specs: [{ site: 'private', kind: 'ui', path: 'sites/private/s.md', text: specText([['SECRET-02', '비공개']]) }],
    });
    assert.ok(!JSON.stringify(data).includes('private'));
    assert.ok(!JSON.stringify(data).includes('SECRET'));
  }
});

test('DASH-15 태그와 결함 표가 어긋나면 케이스를 알리고 실패한다', () => {
  assert.throws(() => build([{ title: 'K-01 버그', ...KNOWN }]), (e) => e instanceof BuildError && e.message.includes('K-01'));
  assert.throws(
    () => build([{ title: 'A-01 하나' }], { defects: knownRow }),
    (e) => e instanceof BuildError && e.message.includes('K-01'),
  );
});
