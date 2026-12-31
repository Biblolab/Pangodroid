/**
 * Pangolin API client.
 *
 * Two phases:
 * - PangolinSetupClient talks to the dashboard API (/api/v1) using the
 *   session cookie. Used only for first-run setup / sign-in and minting an API key.
 * - PangolinApiClient talks to the integration API (/api/v1/integration) with a
 *   Bearer API key (apiKeyId.secret). Used for all normal app requests.
 */

export class PangolinError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'PangolinError';
  }
}

export function normalizeServerUrl(raw: string): string {
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  return url.replace(/\/+$/, '');
}

interface Envelope<T> {
  data?: T;
  success?: boolean;
  error?: boolean | string;
  message?: string;
  [key: string]: unknown;
}

async function parseEnvelope<T>(res: Response): Promise<T> {
  const text = await res.text();
  let body: Envelope<T> | string | null = null;
  try {
    body = text ? (JSON.parse(text) as Envelope<T>) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const msg =
      (typeof body === 'object' && body && typeof body.message === 'string' && body.message) ||
      (typeof body === 'object' && body && typeof body.error === 'string' && body.error) ||
      (typeof body === 'string' && body.slice(0, 300)) ||
      `Request failed (${res.status})`;
    throw new PangolinError(res.status, msg);
  }
  if (typeof body === 'string') {
    throw new PangolinError(res.status, body.slice(0, 300) || 'Unexpected response');
  }
  if (!body || typeof body !== 'object') {
    return undefined as T;
  }
  if (body.success === false) {
    const msg =
      (typeof body.message === 'string' && body.message) ||
      (typeof body.error === 'string' && body.error) ||
      'Request failed';
    throw new PangolinError(res.status, msg);
  }
  return body.data as T;
}

function firstCookie(setCookie: string | null): string | null {
  if (!setCookie) return null;
  const first = setCookie.split(/,(?=[^;]+=)/)[0]?.split(';')[0]?.trim();
  if (!first || !first.includes('=')) return null;
  return first;
}

export const API_KEY_ACTIONS = [
  'getOrg',
  'listSites',
  'getSite',
  'listResources',
  'getResource',
  'createResource',
  'updateResource',
  'deleteResource',
  'listTargets',
  'getTarget',
  'createTarget',
  'updateTarget',
  'deleteTarget',
  'listResourceRules',
  'createResourceRule',
  'updateResourceRule',
  'deleteResourceRule',
  'listOrgDomains',
  'getDomain',
  'viewLogs',
];

export interface SetupClientOptions {
  baseUrl: string;
  timeoutMs?: number;
}

export class PangolinSetupClient {
  readonly baseUrl: string;
  private timeoutMs: number;
  private cookie: string | null = null;

  constructor(opts: SetupClientOptions) {
    this.baseUrl = normalizeServerUrl(opts.baseUrl);
    this.timeoutMs = opts.timeoutMs ?? 20000;
  }

  getCookie(): string | null {
    return this.cookie;
  }

  private async request<T>(
    path: string,
    init: { method?: string; body?: unknown; timeoutMs?: number } = {},
  ): Promise<T> {
    const method = (init.method || 'GET').toUpperCase();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? this.timeoutMs);
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (method !== 'GET') headers['x-csrf-token'] = 'x-csrf-protection';
      if (init.body !== undefined) headers['Content-Type'] = 'application/json';
      if (this.cookie) headers['Cookie'] = this.cookie;
      const res = await fetch(this.baseUrl + '/api/v1' + path, {
        method,
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
      });
      const nextCookie = firstCookie(res.headers.get('set-cookie'));
      if (nextCookie) this.cookie = nextCookie;
      return await parseEnvelope<T>(res);
    } catch (e) {
      if (e instanceof PangolinError) throw e;
      if (controller.signal.aborted) {
        throw new PangolinError(0, 'The request timed out.');
      }
      const msg = e instanceof Error ? e.message : String(e);
      throw new PangolinError(0, /network|fetch/i.test(msg) ? 'Could not reach the server.' : msg);
    } finally {
      clearTimeout(timer);
    }
  }

  /** True once a server admin exists (initial setup has been completed). */
  async isInitialSetupComplete(): Promise<boolean> {
    const data = await this.request<{ complete?: boolean }>('/auth/initial-setup-complete');
    return data?.complete === true;
  }

  async validateSetupToken(token: string): Promise<boolean> {
    const data = await this.request<{ valid?: boolean; message?: string }>(
      '/auth/validate-setup-token',
      { method: 'POST', body: { token } },
    );
    return data?.valid === true;
  }

  async setServerAdmin(email: string, password: string, setupToken: string): Promise<void> {
    await this.request('/auth/set-server-admin', {
      method: 'PUT',
      body: { email, password, setupToken },
    });
  }

  async login(email: string, password: string): Promise<void> {
    await this.request('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  }

  async pickOrgDefaults(): Promise<{ subnet: string; utilitySubnet: string }> {
    const data = await this.request<{ subnet?: string; utilitySubnet?: string }>(
      '/pick-org-defaults',
    );
    return {
      subnet: data?.subnet || '10.0.0.0/16',
      utilitySubnet: data?.utilitySubnet || '10.255.0.0/24',
    };
  }

  async listOrgs(): Promise<{ orgId: string; name: string }[]> {
    const data = await this.request<{ orgs?: { orgId?: string; name?: string }[] }>('/orgs');
    return (data?.orgs ?? [])
      .filter((o) => typeof o?.orgId === 'string' && o.orgId.length > 0)
      .map((o) => ({ orgId: String(o.orgId), name: String(o.name || o.orgId) }));
  }

  async createOrg(input: {
    orgId: string;
    name: string;
    subnet: string;
    utilitySubnet: string;
  }): Promise<{ orgId: string; name: string }> {
    const data = await this.request<{ orgId?: string; name?: string }>('/org', {
      method: 'PUT',
      body: input,
    });
    return { orgId: String(data?.orgId || input.orgId), name: String(data?.name || input.name) };
  }

  async createLocalSite(orgId: string, name: string): Promise<{ siteId: number; name: string }> {
    const data = await this.request<{ siteId?: number; name?: string }>(
      `/org/${encodeURIComponent(orgId)}/site`,
      { method: 'PUT', body: { name, type: 'local' } },
    );
    return { siteId: Number(data?.siteId ?? 0), name: String(data?.name || name) };
  }

  async createApiKey(orgId: string, name: string): Promise<{ apiKeyId: string; apiKey: string }> {
    const data = await this.request<{ apiKeyId?: string; apiKey?: string }>(
      `/org/${encodeURIComponent(orgId)}/api-key`,
      { method: 'PUT', body: { name } },
    );
    if (!data?.apiKeyId || !data?.apiKey) {
      throw new PangolinError(0, 'The server did not return an API key.');
    }
    return { apiKeyId: data.apiKeyId, apiKey: data.apiKey };
  }

  async setApiKeyActions(orgId: string, apiKeyId: string, actionIds: string[]): Promise<void> {
    await this.request(`/org/${encodeURIComponent(orgId)}/api-key/${encodeURIComponent(apiKeyId)}/actions`, {
      method: 'POST',
      body: { actionIds },
    });
  }

  async logout(): Promise<void> {
    try {
      await this.request('/auth/logout', { method: 'POST' });
    } catch {
      // best effort
    }
    this.cookie = null;
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
}

export class PangolinApiClient {
  readonly baseUrl: string;
  readonly apiKey: string;
  private timeoutMs: number;

  constructor(opts: ApiClientOptions) {
    this.baseUrl = normalizeServerUrl(opts.baseUrl);
    this.apiKey = opts.apiKey.trim();
    this.timeoutMs = opts.timeoutMs ?? 20000;
  }

  private async request<T>(
    path: string,
    init: {
      method?: string;
      body?: unknown;
      query?: Record<string, string | number | boolean | null | undefined>;
      timeoutMs?: number;
    } = {},
  ): Promise<T> {
    const method = (init.method || 'GET').toUpperCase();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? this.timeoutMs);
    try {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(init.query ?? {})) {
        if (v !== null && v !== undefined && v !== '') qs.set(k, String(v));
      }
      const url = `${this.baseUrl}/api/v1/integration${path}${qs.toString() ? `?${qs.toString()}` : ''}`;
      const headers: Record<string, string> = {
        Accept: 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      };
      if (init.body !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(url, {
        method,
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
      });
      return await parseEnvelope<T>(res);
    } catch (e) {
      if (e instanceof PangolinError) throw e;
      if (controller.signal.aborted) {
        throw new PangolinError(0, 'The request timed out.');
      }
      const msg = e instanceof Error ? e.message : String(e);
      throw new PangolinError(0, /network|fetch/i.test(msg) ? 'Could not reach the server.' : msg);
    } finally {
      clearTimeout(timer);
    }
  }

  async getOrg(orgId: string): Promise<{ orgId: string; name: string }> {
    const data = await this.request<{ org?: { orgId?: string; name?: string } }>(
      `/org/${encodeURIComponent(orgId)}`,
    );
    return { orgId: String(data?.org?.orgId || orgId), name: String(data?.org?.name || orgId) };
  }

  async listSites(orgId: string): Promise<unknown[]> {
    const data = await this.request<{ sites?: unknown[] }>(
      `/org/${encodeURIComponent(orgId)}/sites`,
      { query: { pageSize: 100, page: 1 } },
    );
    return Array.isArray(data?.sites) ? data.sites : [];
  }

  async listDomains(orgId: string): Promise<unknown[]> {
    const data = await this.request<{ domains?: unknown[] }>(
      `/org/${encodeURIComponent(orgId)}/domains`,
      { query: { pageSize: 100, page: 1 } },
    );
    return Array.isArray(data?.domains) ? data.domains : [];
  }

  async listResources(orgId: string): Promise<unknown[]> {
    const data = await this.request<{ resources?: unknown[] }>(
      `/org/${encodeURIComponent(orgId)}/public-resources`,
      { query: { pageSize: 100, page: 1 } },
    );
    return Array.isArray(data?.resources) ? data.resources : [];
  }

  async getResource(resourceId: number): Promise<unknown> {
    return this.request<unknown>(`/public-resource/${resourceId}`);
  }

  async createResource(orgId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.request<unknown>(`/org/${encodeURIComponent(orgId)}/public-resource`, {
      method: 'PUT',
      body,
    });
  }

  async updateResource(resourceId: number, body: Record<string, unknown>): Promise<unknown> {
    return this.request<unknown>(`/public-resource/${resourceId}`, {
      method: 'POST',
      body,
    });
  }

  async deleteResource(resourceId: number): Promise<void> {
    await this.request(`/public-resource/${resourceId}`, { method: 'DELETE' });
  }

  async listTargets(resourceId: number): Promise<unknown[]> {
    const data = await this.request<{ targets?: unknown[] }>(
      `/public-resource/${resourceId}/targets`,
      { query: { limit: 1000, offset: 0 } },
    );
    return Array.isArray(data?.targets) ? data.targets : [];
  }

  async createTarget(resourceId: number, body: Record<string, unknown>): Promise<unknown> {
    return this.request<unknown>(`/public-resource/${resourceId}/target`, {
      method: 'PUT',
      body,
    });
  }

  async updateTarget(targetId: number, body: Record<string, unknown>): Promise<unknown> {
    return this.request<unknown>(`/target/${targetId}`, { method: 'POST', body });
  }

  async deleteTarget(targetId: number): Promise<void> {
    await this.request(`/target/${targetId}`, { method: 'DELETE' });
  }

  async listRules(resourceId: number): Promise<unknown[]> {
    const data = await this.request<{ rules?: unknown[] }>(
      `/public-resource/${resourceId}/rules`,
      { query: { limit: 1000, offset: 0 } },
    );
    return Array.isArray(data?.rules) ? data.rules : [];
  }

  async createRule(resourceId: number, body: Record<string, unknown>): Promise<unknown> {
    return this.request<unknown>(`/public-resource/${resourceId}/rule`, {
      method: 'PUT',
      body,
    });
  }

  async updateRule(resourceId: number, ruleId: number, body: Record<string, unknown>): Promise<unknown> {
    return this.request<unknown>(`/public-resource/${resourceId}/rule/${ruleId}`, {
      method: 'POST',
      body,
    });
  }

  async deleteRule(resourceId: number, ruleId: number): Promise<void> {
    await this.request(`/public-resource/${resourceId}/rule/${ruleId}`, { method: 'DELETE' });
  }

  async getRequestLogs(
    orgId: string,
    query: Record<string, string | number | boolean | null | undefined>,
  ): Promise<{
    log: unknown[];
    pagination: { total?: number; limit?: number; offset?: number };
    filterAttributes: { resources?: { id: number; name: string }[]; locations?: string[]; hosts?: string[]; paths?: string[] };
  }> {
    const data = await this.request<{
      log?: unknown[];
      pagination?: { total?: number; limit?: number; offset?: number };
      filterAttributes?: {
        resources?: { id: number; name: string }[];
        locations?: string[];
        hosts?: string[];
        paths?: string[];
      };
    }>(`/org/${encodeURIComponent(orgId)}/logs/request`, { query, timeoutMs: 30000 });
    return {
      log: Array.isArray(data?.log) ? data.log : [],
      pagination: data?.pagination ?? {},
      filterAttributes: data?.filterAttributes ?? {},
    };
  }
}
