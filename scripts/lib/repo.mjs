// 문서와 대시보드의 원문 링크에 쓰는 저장소 주소. package.json의 repository에 적는다.
// 예: "repository": "https://github.com/<계정>/<저장소>"
// 적지 않으면 Actions에서는 그 저장소, 그 밖에서는 링크 없이 만든다.
import { readFileSync } from 'node:fs';

export function repoUrl({ actions = false } = {}) {
  const { repository } = JSON.parse(readFileSync('package.json', 'utf8'));
  const url = typeof repository === 'string' ? repository : repository?.url;
  if (url) return url.replace(/^git\+/, '').replace(/\.git$/, '');
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY } = process.env;
  return actions && GITHUB_REPOSITORY ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}` : null;
}
