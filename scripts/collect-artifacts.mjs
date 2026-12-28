// Actions에 올릴 파일을 upload/에 모은다. 폴더 구조는 저장소에서와 같다.
// trace와 스크린샷에는 입력한 비밀번호가 그대로 남고, 비밀 값 검사는 그 안을 볼 수 없다.
// 그래서 site.json의 uploadTraces가 true인 사이트(공개해도 되는 계정만 쓰는 곳)만 리포트와 trace를 올리고,
// 그 밖의 사이트는 결과 JSON만 검사해서 올린다. UI가 없는 사이트는 trace가 없어 제한하지 않는다.
// 비밀번호 환경 변수(credentials.passwordEnv)가 설정돼 있으면 비공개 값일 수 있으므로 true여도 trace를 올리지 않는다.
//
// 사용: node scripts/collect-artifacts.mjs <사이트> [--known-defects]
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { knownDefectsSuffix, loadSites } from './lib/sites.mjs';

const [name, ...flags] = process.argv.slice(2);
const site = loadSites().find((candidate) => candidate.name === name);
if (!site || flags.some((flag) => flag !== '--known-defects')) {
  console.error('사용법: node scripts/collect-artifacts.mjs <사이트> [--known-defects]');
  process.exit(1);
}

const known = flags.includes('--known-defects');
const passwordEnv = site.credentials?.passwordEnv;
const overridden = Boolean(passwordEnv && process.env[passwordEnv]);
const full = !site.ui || (site.uploadTraces === true && !overridden);
const suffixes = known ? ['ui', 'api'].filter((kind) => site[kind]).map((kind) => knownDefectsSuffix(site, kind)) : [''];
const results = suffixes.map((suffix) => `reports/results${suffix}.json`);
// 본 실행의 test-results는 실패했을 때만 워크플로가 따로 올린다
const evidence = suffixes.flatMap((suffix) => [`playwright-report${suffix}`, ...(known ? [`test-results${suffix}`] : [])]);

rmSync('upload', { recursive: true, force: true });
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `traces=${full}\n`);

// 올릴 것을 검사한다. 통과하지 못하면 아무것도 모으지 않는다
if (!full || known) {
  const targets = full ? [] : results.filter(existsSync);
  if (!full && targets.length === 0) {
    console.error('올릴 결과 파일이 없다');
    process.exit(1);
  }
  const check = spawnSync(process.execPath, ['scripts/check-report-secrets.mjs', ...targets], { stdio: 'inherit' });
  if (check.status !== 0) process.exit(1);
}

for (const path of [...results, ...(full ? evidence : [])].filter(existsSync)) {
  const target = join('upload', path);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(path, target, { recursive: true });
  console.log(`올림: ${path}`);
}
if (!full) {
  const reason = overridden ? `${passwordEnv}가 설정돼 있어서` : 'uploadTraces가 아니어서';
  console.log(`${site.name}: ${reason} 리포트와 trace는 올리지 않는다`);
}
