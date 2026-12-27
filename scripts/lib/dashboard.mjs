// 대시보드의 data.json을 만드는 규칙 (docs/specs/dashboard.md). 파일을 읽지 않는 순수 함수만 둔다.
// 결과 파일에서는 정해 둔 항목만 옮긴다. 오류 문구, 첨부, 표준 출력은 복사하지 않는다.
import { stripVTControlCharacters } from 'node:util';

const CASE_PROJECTS = new Set([
  'ui-chromium', 'ui-firefox', 'ui-webkit', 'ui-mobile', 'ui-known-defects', 'api', 'api-known-defects',
]);
const ENV_PROJECTS = new Set(['ui-env', 'ui-setup', 'api-env']);
const BROWSERS = {
  'ui-chromium': 'Chromium',
  'ui-firefox': 'Firefox',
  'ui-webkit': 'WebKit',
  'ui-mobile': '모바일',
  'ui-known-defects': 'Chromium',
  api: 'API',
  'api-known-defects': 'API',
};

const ID = '[A-Z]+(?:-[A-Z]+)*-\\d+[a-z]?';
const ID_ONLY = new RegExp(`^${ID}$`);
const ID_PREFIX = new RegExp(`^(${ID})(?=\\s|$)\\s*`);
const baseId = (id) => id.replace(/(?<=\d)[a-z]$/, '');

/** 앞에 있을수록 케이스의 판정으로 먼저 쓴다 */
const VERDICT_ORDER = ['새 실패', '재확인 필요', '실행 안 됨', '결과 없음', '예상된 실패', '통과'];
const MUTATION_ORDER = ['미검출', '판정 실패', '검출'];

export class BuildError extends Error {}

/** 마크다운 문장을 화면에 보일 글자로 바꾼다 */
const plain = (value) =>
  value
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .trim();

const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replaceAll('\\|', '|').trim());

/** 첫 열이 ID인 표의 행과 명세의 승인 상태 */
export function parseSpec(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const statusCell = lines.map((line) => line.match(/^\|\s*상태\s*\|(.*)\|\s*$/)?.[1]).find(Boolean) ?? '';
  const status = !statusCell.includes('승인 대기') && statusCell.includes('승인') ? '승인' : '승인 대기';

  const rows = new Map();
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\|\s*ID\s*\|/.test(lines[i])) continue;
    const expectedAt = cells(lines[i]).indexOf('기대 결과');
    for (i += 1; i < lines.length && lines[i].startsWith('|'); i += 1) {
      const row = cells(lines[i]);
      const id = plain(row[0] ?? '');
      if (ID_ONLY.test(id) && !rows.has(id)) rows.set(id, plain(row[expectedAt] ?? ''));
    }
  }
  return { status, rows };
}

/** `- **이름:** 값` 항목. 값이 없으면 뒤의 들여 쓴 줄을 읽는다 */
function field(lines, label) {
  const start = lines.findIndex((line) => new RegExp(`^- \\*\\*${label}:?\\*\\*`).test(line));
  if (start < 0) return [];
  const inline = lines[start].replace(new RegExp(`^- \\*\\*${label}:?\\*\\*:?`), '').trim();
  const nested = [];
  for (let i = start + 1; i < lines.length && /^\s{2,}\S/.test(lines[i]); i += 1) {
    nested.push(lines[i].trim().replace(/^(\d+\.|-)\s*/, ''));
  }
  return [inline, ...nested].filter(Boolean);
}

export function parseDefects(markdown) {
  const text = markdown.replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const header = lines.findIndex((line) => /^\|\s*ID\s*\|\s*사이트\s*\|/.test(line));
  if (header < 0) throw new BuildError('docs/defects.md: "| ID | 사이트 |"로 시작하는 결함 표가 없다');

  const defects = [];
  for (let i = header + 2; i < lines.length && lines[i].startsWith('|'); i += 1) {
    const [id, site, caseList, title, severity, state] = cells(lines[i]).map(plain);
    const cases = (caseList ?? '').split(',').map((value) => value.trim()).filter(Boolean);
    defects.push({ id, site, cases, title, severity, state, steps: [], expected: '', actual: '', image: null });
  }

  for (const section of text.split(/^## /m)) {
    const defect = defects.find((d) => section.startsWith(`${d.id} `));
    if (!defect) continue;
    const body = section.split('\n');
    defect.steps = field(body, '재현 절차').map(plain);
    defect.expected = plain(field(body, '기대').join(' '));
    defect.actual = plain(field(body, '실제').join(' '));
    // 그림은 docs/defects/ 아래의 파일만 연결한다
    defect.image = field(body, '증거').join(' ').match(/\]\((defects\/[\w.-]+\.(?:png|jpg))\)/)?.[1] ?? null;
  }
  return defects;
}

/** Playwright JSON의 모든 테스트. 파일 안의 describe 제목을 전체 제목에 포함한다 */
function testsOf(report) {
  const found = [];
  const walk = (suite, describes) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const [site, project] = test.projectName.split('/');
        found.push({ site, project, spec, test, fullTitle: [...describes, spec.title].join(' › ') });
      }
    }
    for (const child of suite.suites ?? []) walk(child, [...describes, child.title]);
  };
  for (const fileSuite of report.suites ?? []) walk(fileSuite, []);
  return found;
}

/** 브라우저 하나의 결과를 판정한다 (명세 3.1) */
export function judge(test, known) {
  if (!test) return '결과 없음';
  const last = test.results?.at(-1);
  if (test.status === 'skipped' || !last || ['skipped', 'interrupted'].includes(last.status)) return '실행 안 됨';
  if (last.status === 'passed') return known ? '재확인 필요' : '통과';
  if (!known) return '새 실패';
  const errors = [last.error, ...(last.errors ?? [])].map((error) => error?.message ?? '').join('\n');
  const assertion = last.status === 'failed' && stripVTControlCharacters(errors).includes('expect(');
  return assertion ? '예상된 실패' : '재확인 필요';
}

const first = (order, values) => order.find((candidate) => values.includes(candidate));
const kindOf = (project) => (project.startsWith('api') ? 'api' : 'ui');

function mutationOf(entry, records) {
  if (entry.known) return { mutation: '대상 아님', mutationRaw: null };
  const record = records.find((r) => r.site === entry.site && r.kind === entry.kind);
  if (!record) return { mutation: '기록 없음', mutationRaw: null };
  const verdicts = record.rows
    .filter((row) => row.케이스 === entry.id)
    .map((row) => ({ raw: row.판정, shown: ['검출', '미검출'].includes(row.판정) ? row.판정 : '판정 실패' }));
  if (verdicts.length === 0) return { mutation: '미확인', mutationRaw: null };
  const shown = first(MUTATION_ORDER, verdicts.map((v) => v.shown));
  return { mutation: shown, mutationRaw: verdicts.find((v) => v.shown === shown).raw };
}

/**
 * @param input
 *   sites    site.json 목록
 *   list     playwright test --list --reporter=json 결과
 *   reports  [{ site, kind, type: 'main'|'known', report: 결과 JSON 또는 null, url, commit }]
 *   specs    [{ site, kind, path, text }]
 *   defectsMarkdown, mutation: [{ site, kind, ranAt, runUrl, rows }], generatedAt
 */
export function buildData({ sites, list, reports, specs, defectsMarkdown, mutation, generatedAt }) {
  const published = new Set(sites.filter((site) => site.dashboard === true).map((site) => site.name));
  const records = mutation.filter((record) => published.has(record.site));

  // 케이스 목록. 목록의 상태는 모두 skipped라 쓰지 않는다
  const entries = new Map();
  for (const { site, project, spec, fullTitle } of testsOf(list)) {
    if (!published.has(site) || !CASE_PROJECTS.has(project)) continue;
    const kind = kindOf(project);
    const key = `${site}|${kind}|${spec.file}|${fullTitle}`;
    if (!entries.has(key)) {
      const id = spec.title.match(ID_PREFIX)?.[1] ?? '';
      entries.set(key, {
        site,
        kind,
        id,
        title: spec.title.replace(ID_PREFIX, '') || spec.title,
        tags: spec.tags ?? [],
        known: (spec.tags ?? []).includes('known-defect'),
        file: spec.file,
        fullTitle,
        projects: [],
      });
    }
    entries.get(key).projects.push(project);
  }

  const results = reports
    .filter((r) => published.has(r.site))
    .map((r) => ({
      ...r,
      tests: new Map(
        r.report ? testsOf(r.report).map((t) => [`${t.site}/${t.project}|${t.spec.file}|${t.fullTitle}`, t.test]) : [],
      ),
    }));

  const runs = results.map(({ site, kind, type, report, url, commit }) => {
    const env = report
      ? testsOf(report).filter((t) => t.site === site && ENV_PROJECTS.has(t.project) && kindOf(t.project) === kind)
      : [];
    const envState = env.length === 0 ? '확인 못 함' : env.every((t) => t.test.status === 'expected') ? '통과' : '실패';
    return { site, kind, type, url: url ?? null, commit: commit ?? null, startedAt: report?.stats?.startTime ?? null, found: Boolean(report), env: envState };
  });

  const specFiles = specs
    .filter((s) => published.has(s.site))
    .map((s) => {
      const parsed = parseSpec(s.text);
      if (parsed.rows.size === 0) throw new BuildError(`${s.path}: 첫 열이 ID인 표를 읽지 못했다`);
      return { ...s, ...parsed, covered: new Set() };
    });

  const defects = parseDefects(defectsMarkdown);
  const siteNames = new Set(sites.map((site) => site.name));
  const problems = defects.filter((d) => !siteNames.has(d.site)).map((d) => `${d.id}: 사이트 '${d.site}'가 없다`);

  const cases = [...entries.values()].map((entry) => {
    const browsers = entry.projects.map((project) => {
      const source = results.find(
        (r) => r.site === entry.site && r.kind === entry.kind && r.type === (project.endsWith('known-defects') ? 'known' : 'main'),
      );
      const test = source?.tests.get(`${entry.site}/${project}|${entry.file}|${entry.fullTitle}`);
      return { name: BROWSERS[project], verdict: judge(test, entry.known) };
    });

    const own = specFiles.filter((s) => s.site === entry.site && s.kind === entry.kind);
    const linked =
      own.find((s) => s.rows.has(entry.id)) ?? own.find((s) => s.rows.has(baseId(entry.id)));
    if (linked) linked.covered.add(linked.rows.has(entry.id) ? entry.id : baseId(entry.id));
    // @NF-01처럼 다른 케이스를 겸하는 태그
    for (const tag of entry.tags.filter((t) => ID_ONLY.test(t))) {
      for (const s of own) if (s.rows.has(tag)) s.covered.add(tag);
    }

    const defectIds = defects.filter((d) => d.site === entry.site && d.cases.includes(entry.id)).map((d) => d.id);
    if (entry.known && defectIds.length === 0) {
      problems.push(`${entry.site} ${entry.id || entry.title}: @known-defect인데 docs/defects.md의 표에 없다`);
    }

    return {
      site: entry.site,
      kind: entry.kind,
      id: entry.id,
      title: entry.title,
      tags: entry.tags,
      verdict: first(VERDICT_ORDER, browsers.map((b) => b.verdict)),
      browsers,
      file: entry.file,
      spec: linked ? { path: linked.path, status: linked.status } : null,
      defects: defectIds,
      ...mutationOf(entry, records),
    };
  });

  for (const defect of defects.filter((d) => published.has(d.site))) {
    for (const id of defect.cases) {
      if (!cases.some((c) => c.site === defect.site && c.id === id)) {
        problems.push(`${defect.id}: 케이스 ${id}에 해당하는 테스트가 ${defect.site}에 없다`);
      }
    }
  }
  if (problems.length > 0) throw new BuildError(problems.join('\n'));

  // 명세에만 있고 테스트가 없는 케이스
  for (const s of specFiles) {
    for (const [id, expected] of s.rows) {
      const coveredElsewhere = specFiles.some((o) => o.site === s.site && o.kind === s.kind && o.covered.has(id));
      if (coveredElsewhere) continue;
      cases.push({
        site: s.site, kind: s.kind, id, title: expected, tags: [], verdict: '미자동화', browsers: [],
        file: null, spec: { path: s.path, status: s.status }, defects: [], mutation: null, mutationRaw: null,
      });
    }
  }

  return {
    generatedAt,
    runs,
    cases,
    defects: defects.filter((d) => published.has(d.site)),
    mutation: records.map(({ site, kind, ranAt, runUrl }) => ({ site, kind, ranAt, runUrl })),
  };
}
