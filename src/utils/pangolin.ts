import type { TransKey } from '../i18n/translations';
import type {
  PangolinDomain,
  PangolinResource,
  PangolinRule,
  PangolinSite,
  PangolinTarget,
  RequestLogEntry,
  RuleAction,
  RuleMatch,
  TargetSummary,
} from '../types';

function asObj(v: unknown): Record<string, any> {
  return v && typeof v === 'object' ? (v as Record<string, any>) : {};
}

export function normalizeSites(data: unknown[]): PangolinSite[] {
  return data.map((raw) => {
    const o = asObj(raw);
    return {
      siteId: Number(o.siteId ?? 0),
      niceId: String(o.niceId ?? ''),
      name: String(o.name ?? `Site ${o.siteId ?? ''}`),
      type: String(o.type ?? ''),
      online: typeof o.online === 'boolean' ? o.online : null,
      subnet: typeof o.subnet === 'string' ? o.subnet : null,
      address: typeof o.address === 'string' ? o.address : null,
      status: typeof o.status === 'string' ? o.status : null,
      resourceCount: typeof o.resourceCount === 'number' ? o.resourceCount : undefined,
    };
  }).filter((s) => s.siteId > 0);
}

export function normalizeDomains(data: unknown[]): PangolinDomain[] {
  return data.map((raw) => {
    const o = asObj(raw);
    return {
      domainId: String(o.domainId ?? ''),
      baseDomain: String(o.baseDomain ?? o.domain ?? ''),
      verified: o.verified === true,
      type: typeof o.type === 'string' ? o.type : null,
      errorMessage: typeof o.errorMessage === 'string' ? o.errorMessage : null,
    };
  }).filter((d) => d.domainId.length > 0 && d.baseDomain.length > 0);
}

function normalizeTargetSummary(raw: unknown): TargetSummary | null {
  const o = asObj(raw);
  const id = Number(o.targetId ?? 0);
  if (!id) return null;
  return {
    targetId: id,
    ip: String(o.ip ?? ''),
    port: Number(o.port ?? 0),
    enabled: o.enabled !== false,
    healthStatus: typeof o.healthStatus === 'string' ? o.healthStatus : typeof o.hcHealth === 'string' ? o.hcHealth : null,
    siteName: typeof o.siteName === 'string' ? o.siteName : null,
  };
}

export function normalizeResources(data: unknown[]): PangolinResource[] {
  return data.map((raw) => {
    const o = asObj(raw);
    const targets = Array.isArray(o.targets)
      ? (o.targets.map(normalizeTargetSummary).filter(Boolean) as TargetSummary[])
      : [];
    return {
      resourceId: Number(o.resourceId ?? 0),
      niceId: String(o.niceId ?? ''),
      name: String(o.name ?? `Resource ${o.resourceId ?? ''}`),
      fullDomain: typeof o.fullDomain === 'string' ? o.fullDomain : null,
      subdomain: typeof o.subdomain === 'string' ? o.subdomain : null,
      domainId: typeof o.domainId === 'string' ? o.domainId : null,
      enabled: o.enabled !== false,
      mode: typeof o.mode === 'string' ? o.mode : null,
      ssl: o.ssl === true,
      health: typeof o.health === 'string' ? o.health : null,
      sso: o.sso === true,
      blockAccess: o.blockAccess === true,
      applyRules: o.applyRules === true,
      emailWhitelistEnabled: o.emailWhitelistEnabled === true,
      targets,
      sites: Array.isArray(o.sites)
        ? o.sites.map((s: unknown) => {
            const x = asObj(s);
            return {
              siteId: Number(x.siteId ?? 0),
              siteName: String(x.siteName ?? ''),
              siteNiceId: typeof x.siteNiceId === 'string' ? x.siteNiceId : undefined,
              online: typeof x.online === 'boolean' ? x.online : undefined,
            };
          })
        : undefined,
    };
  }).filter((r) => r.resourceId > 0).sort((a, b) => a.name.localeCompare(b.name));
}

export function normalizeTargets(data: unknown[]): PangolinTarget[] {
  return data.map((raw) => {
    const o = asObj(raw);
    return {
      targetId: Number(o.targetId ?? 0),
      resourceId: Number(o.resourceId ?? 0),
      siteId: Number(o.siteId ?? 0),
      ip: String(o.ip ?? ''),
      port: Number(o.port ?? 0),
      mode: String(o.mode ?? 'http'),
      method: typeof o.method === 'string' ? o.method : null,
      enabled: o.enabled !== false,
      path: typeof o.path === 'string' ? o.path : null,
      pathMatchType: typeof o.pathMatchType === 'string' ? o.pathMatchType : null,
      rewritePath: typeof o.rewritePath === 'string' ? o.rewritePath : null,
      rewritePathType: typeof o.rewritePathType === 'string' ? o.rewritePathType : null,
      priority: typeof o.priority === 'number' ? o.priority : null,
      siteName: typeof o.siteName === 'string' ? o.siteName : null,
      siteType: typeof o.siteType === 'string' ? o.siteType : null,
      hcEnabled: typeof o.hcEnabled === 'boolean' ? o.hcEnabled : null,
      hcHealth: typeof o.hcHealth === 'string' ? o.hcHealth : null,
    };
  }).filter((t) => t.targetId > 0);
}

export function normalizeRules(data: unknown[]): PangolinRule[] {
  return data.map((raw) => {
    const o = asObj(raw);
    const action = String(o.action ?? 'ACCEPT') as RuleAction;
    return {
      ruleId: Number(o.ruleId ?? 0),
      resourceId: typeof o.resourceId === 'number' ? o.resourceId : null,
      action: (action === 'PASS' || action === 'DROP' ? action : 'ACCEPT') as RuleAction,
      match: String(o.match ?? 'PATH') as RuleMatch,
      value: String(o.value ?? ''),
      priority: Number(o.priority ?? 0),
      enabled: o.enabled !== false,
    };
  }).filter((r) => r.ruleId > 0).sort((a, b) => a.priority - b.priority || a.ruleId - b.ruleId);
}

function detailText(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function normalizeLogEntry(raw: unknown): RequestLogEntry {
  const o = asObj(raw);
  return {
    timestamp: String(o.timestamp ?? ''),
    action: o.action === true,
    reason: typeof o.reason === 'number' ? o.reason : null,
    host: typeof o.host === 'string' ? o.host : null,
    path: typeof o.path === 'string' ? o.path : null,
    method: typeof o.method === 'string' ? o.method : null,
    ip: typeof o.ip === 'string' ? o.ip : null,
    location: typeof o.location === 'string' ? o.location : null,
    actor: typeof o.actor === 'string' ? o.actor : null,
    actorDisplayName: typeof o.actorDisplayName === 'string' ? o.actorDisplayName : null,
    resourceId: typeof o.resourceId === 'number' ? o.resourceId : null,
    resourceName: typeof o.resourceName === 'string' ? o.resourceName : null,
    userAgent: typeof o.userAgent === 'string' ? o.userAgent : null,
    scheme: typeof o.scheme === 'string' ? o.scheme : null,
    originalRequestURL: typeof o.originalRequestURL === 'string' ? o.originalRequestURL : null,
    query: detailText(o.query),
    headers: detailText(o.headers),
    metadata: detailText(o.metadata),
    tls: typeof o.tls === 'boolean' ? o.tls : null,
    actorType: typeof o.actorType === 'string' ? o.actorType : null,
    actorId: typeof o.actorId === 'string' ? o.actorId : null,
  };
}

export function ruleActionLabelKey(action: RuleAction): 'rule_action_accept' | 'rule_action_pass' | 'rule_action_drop' {
  if (action === 'PASS') return 'rule_action_pass';
  if (action === 'DROP') return 'rule_action_drop';
  return 'rule_action_accept';
}

export function formatDateTime(value: string | null | undefined, locale: string): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  try {
    return d.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return value;
  }
}

export function slugifyOrgId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return slug || 'homelab';
}

const REASON_KEYS: Record<number, TransKey> = {
  100: 'requests_reason_100',
  101: 'requests_reason_101',
  102: 'requests_reason_102',
  103: 'requests_reason_103',
  104: 'requests_reason_104',
  105: 'requests_reason_105',
  106: 'requests_reason_106',
  107: 'requests_reason_107',
  108: 'requests_reason_108',
  109: 'requests_reason_109',
  110: 'requests_reason_110',
  201: 'requests_reason_201',
  202: 'requests_reason_202',
  203: 'requests_reason_203',
  204: 'requests_reason_204',
  205: 'requests_reason_205',
  299: 'requests_reason_299',
};

export function reasonLabel(reason: number | null | undefined, t: (key: TransKey, vars?: Record<string, string | number>) => string): string {
  if (reason === null || reason === undefined) return '';
  const key = REASON_KEYS[reason];
  return key ? t(key) : t('requests_reason_other', { code: reason });
}

/** Heuristic path pattern for a quick Bypass Auth rule from a blocked request. */
export function suggestRulePattern(path: string | null | undefined): string | null {
  if (!path) return null;
  const clean = path.split('?')[0]?.trim() || '';
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  const [first, second] = parts;
  if ((first === 'api' || first === 'stremio') && second) return `${first}/${second}/*`;
  return `${first}/*`;
}

export function canSuggestRule(entry: RequestLogEntry): boolean {
  if (entry.action) return false;
  if (!entry.resourceId || !entry.path) return false;
  return [203, 204, 205, 299].includes(Number(entry.reason));
}
