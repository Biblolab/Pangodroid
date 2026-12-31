export interface ConnectionSettings {
  baseUrl: string;
  apiKey: string;
  orgId: string;
  orgName: string;
  siteId?: number | null;
  siteName?: string | null;
}

export interface PangolinOrg {
  orgId: string;
  name: string;
  subnet?: string;
  utilitySubnet?: string;
}

export interface PangolinSite {
  siteId: number;
  niceId: string;
  name: string;
  type: string;
  online?: boolean | null;
  subnet?: string | null;
  address?: string | null;
  status?: string | null;
  resourceCount?: number;
}

export interface PangolinDomain {
  domainId: string;
  baseDomain: string;
  verified: boolean;
  type?: string | null;
  errorMessage?: string | null;
}

export interface TargetSummary {
  targetId: number;
  ip: string;
  port: number;
  enabled: boolean;
  healthStatus: string | null;
  siteName: string | null;
}

export interface PangolinResource {
  resourceId: number;
  niceId: string;
  name: string;
  fullDomain: string | null;
  subdomain?: string | null;
  domainId?: string | null;
  enabled: boolean;
  mode: string | null;
  ssl?: boolean;
  health: string | null;
  sso?: boolean;
  blockAccess?: boolean;
  applyRules?: boolean;
  emailWhitelistEnabled?: boolean;
  targets: TargetSummary[];
  sites?: { siteId: number; siteName: string; siteNiceId?: string; online?: boolean }[];
}

export interface PangolinTarget {
  targetId: number;
  resourceId: number;
  siteId: number;
  ip: string;
  port: number;
  mode: string;
  method: string | null;
  enabled: boolean;
  path: string | null;
  pathMatchType: string | null;
  rewritePath: string | null;
  rewritePathType: string | null;
  priority: number | null;
  siteName: string | null;
  siteType: string | null;
  hcEnabled: boolean | null;
  hcHealth: string | null;
}

export type RuleAction = 'ACCEPT' | 'DROP' | 'PASS';
export type RuleMatch = 'PATH' | 'COUNTRY' | 'COUNTRY_IS_NOT' | 'IP' | 'CIDR' | 'ASN' | 'REGION' | 'METHOD';

export interface PangolinRule {
  ruleId: number;
  resourceId?: number | null;
  action: RuleAction;
  match: RuleMatch;
  value: string;
  priority: number;
  enabled: boolean;
}

export interface RequestLogEntry {
  timestamp: string;
  action: boolean;
  reason?: number | null;
  host?: string | null;
  path?: string | null;
  method?: string | null;
  ip?: string | null;
  location?: string | null;
  actor?: string | null;
  actorDisplayName?: string | null;
  resourceId?: number | null;
  resourceName?: string | null;
  userAgent?: string | null;
  scheme?: string | null;
  originalRequestURL?: string | null;
  query?: string | null;
  headers?: string | null;
  metadata?: string | null;
  tls?: boolean | null;
  actorType?: string | null;
  actorId?: string | null;
}
