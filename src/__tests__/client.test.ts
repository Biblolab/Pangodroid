import { PangolinApiClient, normalizeServerUrl } from '../api/pangolin';
import { normalizeLogEntry, normalizeResources, normalizeRules, normalizeTargets, slugifyOrgId } from '../utils/pangolin';

let failures = 0;
declare const process: { exit(code: number): never };
function check(name: string, cond: boolean) {
  if (cond) console.log(`  ok - ${name}`);
  else {
    failures++;
    console.log(`  FAIL - ${name}`);
  }
}

check('https added', normalizeServerUrl('pangolin.example.com') === 'https://pangolin.example.com');
check('trailing slash removed', normalizeServerUrl('https://pangolin.example.com/') === 'https://pangolin.example.com');
check('http kept', normalizeServerUrl('http://10.0.0.5:3000') === 'http://10.0.0.5:3000');

const resources = normalizeResources([
  { resourceId: 2, name: 'zeta', fullDomain: 'z.example.com', enabled: true, targets: [{ targetId: 3, ip: 'app', port: 3000, enabled: true }] },
  { resourceId: 1, name: 'alpha', fullDomain: 'a.example.com', enabled: false, targets: [] },
]);
check('resources sorted by name', resources.map((r) => r.name).join(',') === 'alpha,zeta');
check('target summary normalized', resources[1].targets[0]?.ip === 'app' && resources[1].targets[0]?.port === 3000);
check('invalid resource filtered', normalizeResources([{ name: 'nope' }]).length === 0);

const targets = normalizeTargets([{ targetId: 5, resourceId: 2, siteId: 1, ip: 'dockhand', port: 3000, mode: 'http', enabled: true, siteName: 'local' }]);
check('target normalized', targets[0]?.siteName === 'local' && targets[0]?.enabled === true);

const rules = normalizeRules([
  { ruleId: 2, action: 'ACCEPT', match: 'PATH', value: 'api/*', priority: 5, enabled: true },
  { ruleId: 1, action: 'PASS', match: 'PATH', value: '/configure/*', priority: 1, enabled: true },
]);
check('rules sorted by priority', rules[0]?.ruleId === 1 && rules[1]?.ruleId === 2);
check('rule action kept', rules[0]?.action === 'PASS');
check('slugify lowers and trims', slugifyOrgId('My Homelab!') === 'my-homelab');
check('slugify fallback', slugifyOrgId('!!!') === 'homelab');

const accessResource = normalizeResources([
  { resourceId: 9, niceId: 'app', name: 'App', blockAccess: true, applyRules: false, emailWhitelistEnabled: true, sso: true },
])[0];
check('resource access fields kept', accessResource?.blockAccess === true && accessResource?.applyRules === false && accessResource?.emailWhitelistEnabled === true && accessResource?.sso === true);

const logDetail = normalizeLogEntry({
  timestamp: '2026-12-30T10:00:00Z',
  action: false,
  reason: 203,
  headers: { 'user-agent': 'Stremio', 'x-test': '1' },
  metadata: { foo: 'bar' },
  query: { a: 'b' },
  tls: true,
  actorType: 'user',
  actorId: 'u1',
  scheme: 'https',
  originalRequestURL: 'https://stremio.example.com/api/image/1',
});
check('log extra fields kept', logDetail.headers?.includes('x-test') === true && logDetail.metadata?.includes('foo') === true && logDetail.query?.includes('a') === true);
check('log flags kept', logDetail.tls === true && logDetail.actorType === 'user' && logDetail.actorId === 'u1');

async function checkListDomainsQuery() {
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    calls.push(String(input));
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true, data: { domains: [] } }),
    } as unknown as Response;
  }) as typeof fetch;
  try {
    const client = new PangolinApiClient({ baseUrl: 'https://pango.example', apiKey: 'key.secret' });
    await client.listDomains('punk');
    const url = new URL(calls[0]);
    check(
      'listDomains uses limit/offset',
      url.searchParams.get('limit') === '1000' &&
        url.searchParams.get('offset') === '0' &&
        !url.searchParams.has('page') &&
        !url.searchParams.has('pageSize'),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

void checkListDomainsQuery().then(() => {
  console.log(failures === 0 ? '\nALL CLIENT TESTS PASSED' : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
});
