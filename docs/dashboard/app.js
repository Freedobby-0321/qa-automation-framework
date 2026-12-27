// QA 현황 대시보드 (docs/specs/dashboard.md 6절). data.json만 읽는 읽기 전용 화면이다.
// 데이터는 textContent로만 넣는다.

const app = document.getElementById('app');

const TONE = {
  통과: 'ok', 검출: 'ok',
  '예상된 실패': 'warn', '재확인 필요': 'warn', '판정 실패': 'warn', '실행 안 됨': 'warn', '결과 없음': 'warn',
  '새 실패': 'bad', 미검출: 'bad',
  미확인: 'mute', '대상 아님': 'mute', '기록 없음': 'mute', 미자동화: 'mute',
};

// 결함 표에만 있고 태그가 없는 케이스(닫힌 결함)는 알려진 결함이 아니다
const isKnown = (c) => c.tags.includes('known-defect');
const isUnverified = (c) => !isKnown(c) && ['미확인', '미검출', '판정 실패'].includes(c.mutation);
const FILTERS = [
  ['all', '전체', () => true],
  ['new', '새 실패', (c) => c.verdict === '새 실패'],
  ['recheck', '재확인 필요', (c) => c.verdict === '재확인 필요'],
  ['known', '예상된 실패', (c) => c.verdict === '예상된 실패'],
  ['missing', '확인하지 못함', (c) => c.verdict === '실행 안 됨' || c.verdict === '결과 없음'],
  ['unverified', '주입 미확인', isUnverified],
  ['manual', '미자동화', (c) => c.verdict === '미자동화'],
];

let data;
let query = '';

/** 요소를 만든다. 문자열 자식은 글자 그대로 들어간다 */
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value);
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

const badge = (text) => (text ? h('span', { class: 'v', 'data-tone': TONE[text] }, text) : '–');
const external = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
/** 실행 주소는 GitHub 주소만 링크로 만든다 */
const runLink = (url, text) => (url?.startsWith('https://github.com/') ? external(url, text) : null);
/** 저장소의 파일 링크. 저장소 주소가 없으면 글자만 보인다 */
const source = (path, text) => (data.repo?.startsWith('https://') ? external(`${data.repo}/blob/main/${path}`, text) : text);
const card = (title, ...children) => h('section', { class: 'card' }, h('h2', {}, title), ...children);
const heading = (title, sub) => h('div', {}, h('h1', {}, title), sub ? h('p', { class: 'sub' }, ...[sub].flat()) : null);
const table = (heads, rows) =>
  h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, heads.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows)));
const kindName = (c) => `${c.site} · ${c.kind.toUpperCase()}`;
const when = (iso) => (iso ? new Date(iso).toLocaleString('ko-KR') : '기록 없음');

/** 위에서부터 처음 맞는 것 하나 (명세 6절) */
function banner() {
  if (data.cases.length === 0) return ['warn', '표시할 테스트가 없습니다. 사이트의 site.json에서 dashboard를 true로 바꾸세요', null];
  const count = (...verdicts) => data.cases.filter((c) => verdicts.includes(c.verdict)).length;
  if (count('새 실패')) return ['bad', `새 실패 ${count('새 실패')}건`, 'new'];
  if (data.runs.some((r) => r.env === '실패')) return ['bad', '환경 점검이 실패해 일부 테스트가 실행되지 않았습니다', 'missing'];
  if (count('실행 안 됨', '결과 없음')) return ['warn', `확인하지 못한 테스트 ${count('실행 안 됨', '결과 없음')}건`, 'missing'];
  if (count('재확인 필요')) return ['warn', `재확인이 필요한 알려진 결함 ${count('재확인 필요')}건`, 'recheck'];
  return ['ok', '새 실패 없음', null];
}

function overview() {
  const tests = data.cases.filter((c) => c.verdict !== '미자동화');
  const manual = data.cases.length - tests.length;
  const normal = tests.filter((c) => !isKnown(c));
  const recorded = normal.filter((c) => c.mutation !== '기록 없음');
  const noRecord = [...new Set(normal.filter((c) => c.mutation === '기록 없음').map(kindName))];
  const open = data.defects.filter((d) => d.state === '열림');
  const [tone, message, filter] = banner();

  const tile = (testid, label, value, note, href) =>
    h('a', { class: 'card tile', href }, h('span', {}, label), h('strong', { 'data-testid': testid }, String(value)), h('span', {}, note));

  const groups = [...new Set(normal.map(kindName))].map((name) => {
    const own = normal.filter((c) => kindName(c) === name);
    if (own.every((c) => c.mutation === '기록 없음')) {
      return h('div', { class: 'bar' }, h('div', {}, h('span', {}, name), h('span', {}, '기록 없음')));
    }
    const done = own.filter((c) => c.mutation === '검출').length;
    const ran = data.mutation.find((m) => `${m.site} · ${m.kind.toUpperCase()}` === name);
    return h('div', { class: 'bar' },
      h('div', {}, h('span', {}, name), h('span', {}, `${done} / ${own.length}`)),
      h('progress', { value: done, max: own.length, 'aria-label': `${name} 결함 주입 검출` }),
      h('p', { class: 'sub' }, `판정 실행: ${when(ran?.ranAt)} `, runLink(ran?.runUrl, '실행 보기')));
  });

  const runs = data.runs
    .filter((r) => data.cases.some((c) => c.site === r.site && c.kind === r.kind && (r.type === 'known') === isKnown(c)))
    .map((r) =>
      h('tr', {},
        h('td', {}, `${r.site} · ${r.kind.toUpperCase()}${r.type === 'known' ? ' · 알려진 결함' : ''}`),
        h('td', {}, r.found ? when(r.startedAt) : badge('결과 없음')),
        h('td', {}, r.env),
        h('td', {}, runLink(r.url, r.commit?.slice(0, 7) || '실행 보기') ?? '–')));

  return [
    heading('개요', `만든 시각: ${when(data.generatedAt)}`),
    h('div', { class: 'card banner', 'data-testid': 'banner', 'data-tone': tone },
      message, filter ? [' ', h('a', { href: `#/cases?f=${filter}` }, '케이스 보기')] : null),
    h('div', { class: 'tiles' },
      tile('count-tests', '테스트', tests.length, manual ? `명세에만 있는 케이스 ${manual}개` : '명세에만 있는 케이스 없음', '#/cases'),
      tile('count-passed', '정상 통과', tests.filter((c) => c.verdict === '통과').length, '알려진 결함 제외', '#/cases'),
      tile('count-defects', '알려진 결함', open.length, `알려진 결함 테스트 ${tests.filter(isKnown).length}개`, '#/defects'),
      tile('count-unverified', '결함 주입 미확인',
        recorded.length || !normal.length ? recorded.filter((c) => c.mutation !== '검출').length : '기록 없음',
        noRecord.length ? `기록 없음: ${noRecord.join(', ')}` : `알려진 결함이 아닌 ${normal.length}개 중`, '#/cases?f=unverified')),
    card('결함을 주입해 검출을 확인한 테스트', ...groups),
    card('읽은 실행 결과', table(['대상', '시작 시각', '환경 점검', '실행'], runs)),
  ];
}

function cases(params) {
  const current = FILTERS.find(([key]) => key === params.get('f')) ?? FILTERS[0];
  const body = h('tbody', {});
  const fill = () => {
    const needle = query.trim().toLowerCase();
    const rows = data.cases
      .map((c, n) => [c, n])
      .filter(([c]) => current[2](c) && `${c.id} ${c.title}`.toLowerCase().includes(needle))
      .map(([c, n]) =>
        h('tr', { 'data-testid': 'case-row' },
          h('td', { class: 'id' }, h('a', { href: `#/cases/${n}` }, c.id || '(ID 없음)')),
          h('td', {}, h('a', { href: `#/cases/${n}` }, c.title)),
          h('td', {}, `${kindName(c)}${c.tags.filter((t) => /^P\d$/.test(t)).map((t) => ` · ${t}`).join('')}`),
          h('td', {}, c.spec?.status ?? '명세 없음'),
          h('td', {}, badge(c.verdict)),
          h('td', {}, c.defects.join(', ') || '–'),
          h('td', {}, badge(c.mutation))));
    body.replaceChildren(...rows);
  };

  const list = table(['케이스', '제목', '구분', '명세', '최근 결과', '결함', '결함 주입'], []);
  list.querySelector('tbody').replaceWith(body);
  fill();

  return [
    heading('케이스 추적', '명세, 테스트 결과, 결함, 결함 주입을 한 줄로 봅니다'),
    h('div', { class: 'tools' },
      FILTERS.map(([key, label, match]) =>
        h('button', {
          type: 'button',
          'aria-pressed': String(key === current[0]),
          onclick: () => { location.hash = `#/cases?f=${key}`; },
        }, `${label} ${data.cases.filter(match).length}`)),
      h('input', {
        type: 'search', 'aria-label': '케이스 ID, 제목 검색', placeholder: '케이스 ID, 제목', value: query,
        oninput: (event) => { query = event.target.value; fill(); },
      })),
    list,
  ];
}

function detail(index) {
  const c = data.cases[index];
  if (!c) return [heading('없는 케이스입니다', h('a', { href: '#/cases' }, '케이스 추적으로'))];
  const defects = data.defects.filter((d) => d.site === c.site && c.defects.includes(d.id));
  const runs = data.runs.filter((r) => r.site === c.site && r.kind === c.kind && (r.type === 'known') === isKnown(c));
  const item = (term, ...value) => [h('dt', {}, term), h('dd', {}, ...value)];

  const left = [
    c.verdict === '미자동화' ? card('명세의 기대 결과', h('p', {}, c.title), h('p', { class: 'sub' }, '이 케이스를 실행하는 테스트가 없습니다.')) : null,
    ...defects.map((d) =>
      card(`${d.id} ${d.title}`,
        h('h2', {}, '재현 절차'), h('ol', {}, d.steps.map((step) => h('li', {}, step))),
        h('dl', {}, item('기대', d.expected), item('실제', d.actual)),
        d.image ? h('p', {}, h('img', { src: `../${d.image}`, alt: `${d.id} 증거 화면` })) : null)),
    c.browsers.length
      ? card('브라우저별 결과', h('dl', {}, c.browsers.map((b) => item(b.name, badge(b.verdict)))))
      : null,
  ];

  const right = card('추적 정보',
    h('dl', {},
      item('명세', c.spec ? [source(c.spec.path, c.spec.path.split('/').at(-1)), ` · ${c.spec.status}`] : '명세 없음'),
      item('테스트 코드', c.file ? source(c.file, c.file.split('/').at(-1)) : '없음'),
      item('최근 결과', badge(c.verdict)),
      item('결함', defects.map((d) => `${d.id} · ${d.severity} (AI 제안)`).join(', ') || '–'),
      item('결함 주입', badge(c.mutation), c.mutationRaw && c.mutationRaw !== c.mutation ? ` (${c.mutationRaw})` : ''),
      item('실행', runs.map((r) => runLink(r.url, 'Actions에서 보기')).find(Boolean) ?? '–')));

  return [
    h('a', { href: '#/cases' }, '← 케이스 추적'),
    heading(c.verdict === '미자동화' ? c.id : `${c.id} ${c.title}`.trim(), kindName(c)),
    h('div', { class: 'cols' }, h('div', {}, left), h('div', {}, right)),
  ];
}

function defects() {
  const rows = data.defects.map((d) =>
    h('tr', {},
      h('td', { class: 'id' }, d.id),
      h('td', {}, d.site),
      h('td', {}, d.cases.map((id, i) => {
        const n = data.cases.findIndex((c) => c.site === d.site && c.id === id);
        return [i ? ', ' : '', h('a', { href: `#/cases/${n}` }, id)];
      })),
      h('td', {}, d.title),
      h('td', {}, d.severity),
      h('td', {}, d.state)));
  return [
    heading(`알려진 결함 ${data.defects.length}건`, ['심각도는 AI 제안이며 사람이 확정합니다. ', source('docs/defects.md', '결함 기록 원문')]),
    table(['ID', '사이트', '케이스', '제목', '심각도 (제안)', '상태'], rows),
  ];
}

function render() {
  const [path, search] = location.hash.replace(/^#/, '').split('?');
  const [, page = '', index] = path.split('/');
  const params = new URLSearchParams(search);
  const view = page === 'cases' ? (index === undefined ? cases(params) : detail(Number(index))) : page === 'defects' ? defects() : overview();
  app.replaceChildren(...view.filter(Boolean));
  for (const link of document.querySelectorAll('nav a')) {
    const active = link.getAttribute('href') === (page ? `#/${page}` : '#/');
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

/** 읽지 못했을 때는 0건이나 빈 표를 그리지 않는다 */
function unreadable() {
  app.replaceChildren(
    h('div', { class: 'card banner', 'data-testid': 'banner', 'data-tone': 'bad' }, '결과를 읽지 못했습니다'),
    h('p', { class: 'sub' }, '이 PC에서 볼 때는 npm run dashboard:build 뒤 npm run dashboard:serve로 엽니다.'));
}

try {
  const response = await fetch('data.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`data.json ${response.status}`);
  data = await response.json();
  if (![data.runs, data.cases, data.defects, data.mutation].every(Array.isArray)) throw new Error('data.json 형식');
  render();
  window.addEventListener('hashchange', render);
} catch (error) {
  console.error(error);
  unreadable();
}
