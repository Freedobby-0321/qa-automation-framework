// playwright-cli로 직접 탐색한다. 사이트 설정을 넘기는 것 말고는 인자를 그대로 전한다.
//
// 사용: npm run explore:cli -- open <주소> [--site=<이름>]
//       npm run explore:cli -- snapshot
import { spawnSync } from 'node:child_process';
import { CLI, cliEnv } from './lib/cli.mjs';
import { pickSite, splitSiteArg } from './lib/sites.mjs';

const { site: siteName, rest } = splitSiteArg(process.argv.slice(2));
let site;
try {
  site = pickSite('ui', siteName);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const result = spawnSync(process.execPath, [CLI, ...rest], { stdio: 'inherit', env: cliEnv(site) });
process.exit(result.status ?? 1);
