// 대시보드의 data.json을 만든다 (docs/specs/dashboard.md). 규칙은 scripts/lib/dashboard.mjs에 있다.
//
// 사용: npm run dashboard:build                                이 PC의 reports/ 결과
//       npm run dashboard:build -- --artifacts=<폴더>           Actions 보관물. 폴더 안에 보관물 이름의 폴더가 있다
//       [--run-url=<실행 주소>] [--commit=<커밋>] [--out=<파일>]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { buildData, BuildError } from './lib/dashboard.mjs';
import { repoUrl } from './lib/repo.mjs';
import { knownDefectsSuffix, loadSites } from './lib/sites.mjs';

const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const unknown = args.filter((arg) => !/^--(artifacts|run-url|commit|out)=/.test(arg));
if (unknown.length > 0) {
  console.error(`알 수 없는 인자: ${unknown.join(' ')}`);
  process.exit(1);
}
const artifacts = option('artifacts');
const out = option('out') ?? 'docs/dashboard/data.json';
if (artifacts && !existsSync(artifacts)) {
  console.error(`보관물 폴더가 없다: ${artifacts}`);
  process.exit(1);
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** 없거나 깨진 결과 파일은 null이다. 화면에는 "결과 없음"으로 나온다 */
function readReport(path) {
  if (!existsSync(path)) return null;
  try {
    return readJson(path);
  } catch {
    console.warn(`경고: 결과 파일을 읽지 못했다: ${path}`);
    return null;
  }
}

function listTests() {
  const run = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--list', '--reporter=json'], {
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  });
  try {
    return JSON.parse(run.stdout);
  } catch {
    throw new BuildError(`테스트 목록을 구하지 못했다:\n${run.stderr || run.stdout}`);
  }
}

const sites = loadSites();
const published = sites.filter((site) => site.dashboard === true);

const reports = [];
const specs = [];
const mutation = [];
for (const site of published) {
  for (const kind of ['ui', 'api'].filter((k) => site[k])) {
    const main = artifacts
      ? join(artifacts, `${kind === 'ui' ? 'ui-full-report' : 'api-report'}-${site.name}`, 'reports/results.json')
      : 'reports/results.json';
    const knownFile = `reports/results${knownDefectsSuffix(site, kind)}.json`;
    const known = artifacts ? join(artifacts, `known-defects-${site.name}`, knownFile) : knownFile;
    for (const [type, path] of [['main', main], ['known', known]]) {
      reports.push({ site: site.name, kind, type, report: readReport(path), url: option('run-url'), commit: option('commit') });
    }

    const specDir = join(site.dir, kind, 'specs');
    for (const file of existsSync(specDir) ? readdirSync(specDir).filter((f) => f.endsWith('.md')) : []) {
      const path = join(specDir, file);
      specs.push({ site: site.name, kind, path: posix.join('sites', site.name, kind, 'specs', file), text: readFileSync(path, 'utf8') });
    }

    const record = join('dashboard', 'mutation', `${site.name}-${kind}.json`);
    if (existsSync(record)) mutation.push(readJson(record));
  }
}

try {
  const data = buildData({
    sites,
    list: listTests(),
    reports,
    specs,
    defectsMarkdown: readFileSync('docs/defects.md', 'utf8'),
    mutation,
    generatedAt: new Date().toISOString(),
  });
  data.repo = repoUrl({ actions: true });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(data, null, 1)}\n`);
  const count = {};
  for (const c of data.cases) count[c.verdict] = (count[c.verdict] ?? 0) + 1;
  console.log(`${out}: 케이스 ${data.cases.length}개, 결함 ${data.defects.length}개`);
  console.log(Object.entries(count).map(([name, n]) => `${name} ${n}`).join(', '));
} catch (error) {
  if (!(error instanceof BuildError)) throw error;
  console.error(`대시보드를 만들지 못했다\n${error.message}`);
  process.exit(1);
}
