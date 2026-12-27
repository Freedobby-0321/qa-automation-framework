// GitHub Actions가 돌릴 사이트 목록을 만든다. site.json에서 "ci": true인 사이트만 고른다.
// 워크플로를 고치지 않고 사이트를 더하기 위해 있다. 출력은 GITHUB_OUTPUT 형식(이름=JSON)이다.
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSites } from './lib/sites.mjs';

const sites = loadSites().filter((site) => site.ci === true);
const has = (site, path) => existsSync(join(site.dir, path));
const names = (filter) => JSON.stringify(sites.filter(filter).map((site) => site.name));

/** 그 종류의 테스트 파일에 알려진 결함 태그가 있는가 */
function hasKnown(site, kind) {
  const dir = join(site.dir, kind, 'tests');
  if (!site[kind] || !existsSync(dir)) return false;
  return readdirSync(dir, { recursive: true })
    .filter((file) => file.endsWith('.ts'))
    .some((file) => readFileSync(join(dir, file), 'utf8').includes('@known-defect'));
}

const known = sites
  .map((site) => ({ site: site.name, ui: hasKnown(site, 'ui'), api: hasKnown(site, 'api') }))
  .filter((entry) => entry.ui || entry.api);

const outputs = [
  `ui=${names((site) => site.ui)}`,
  `api=${names((site) => site.api)}`,
  `known=${JSON.stringify(known)}`,
  `ui_rules=${names((site) => site.ui && has(site, 'ui/mutation/check-rules.mjs'))}`,
  `ui_defects=${names((site) => site.ui && has(site, 'ui/mutation/defects.json'))}`,
  `api_defects=${names((site) => site.api && has(site, 'api/mutation/defects.json'))}`,
].join('\n');

console.log(outputs);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${outputs}\n`);
