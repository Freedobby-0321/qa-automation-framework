// 결함 주입 판정을 대시보드 기록으로 옮긴다 (6단계 기획 D3=A). 옮긴 파일은 사람이 커밋한다.
//
// 사용: npm run dashboard:mutation -- --site=<이름> --kind=<ui|api>
//   [--from=<판정 파일>]     기본: reports/defect-check-<이름>-<종류>.json
//   [--run-url=<실행 주소>] [--commit=<커밋>] [--ran-at=<ISO 시각>]   ran-at이 없으면 판정 파일의 수정 시각
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pickSite } from './lib/sites.mjs';

const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

function fail(message) {
  console.error(message);
  console.error('사용법: npm run dashboard:mutation -- --site=<이름> --kind=<ui|api> [--from=<파일>]');
  process.exit(1);
}

const kind = option('kind');
const siteName = option('site');
if (!['ui', 'api'].includes(kind) || !siteName) fail('--site와 --kind가 필요하다.');
try {
  pickSite(kind, siteName);
} catch (error) {
  fail(error.message);
}

const from = option('from') ?? `reports/defect-check-${siteName}-${kind}.json`;
if (!existsSync(from)) fail(`판정 파일이 없다: ${from}`);
const rows = JSON.parse(readFileSync(from, 'utf8'));
const valid = Array.isArray(rows) && rows.length > 0 && rows.every((r) => [r.결함, r.케이스, r.판정].every((v) => typeof v === 'string'));
if (!valid) fail(`${from}: verify-defects의 판정 형식(결함, 케이스, 판정)이 아니다.`);

const record = {
  site: siteName,
  kind,
  ranAt: option('ran-at') ?? statSync(from).mtime.toISOString(),
  runUrl: option('run-url') ?? null,
  commit: option('commit') ?? null,
  rows: rows.map(({ 결함, 케이스, 판정 }) => ({ 결함, 케이스, 판정 })),
};
const dir = join('dashboard', 'mutation');
mkdirSync(dir, { recursive: true });
const file = join(dir, `${siteName}-${kind}.json`);
writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
console.log(`${file}에 ${rows.length}건을 옮겼다. 확인하고 커밋한다.`);
