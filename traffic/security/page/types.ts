/** Shape of `/data.json`, written by server.py. Times are Unix seconds. */
export type Site = 'portal' | 'intro';
export type Level = 'high' | 'medium' | 'low';

export type SiteSummary = {
  requests: number;
  visitors: number;
  ips: number;
  flaggedIps: number;
  flaggedRequests: number;
  probes: number;
  errors4: number;
  errors5: number;
  /** `null` for a site without sign-in. */
  failedSignIns: number | null;
  countries: Array<{ code: string; visitors: number }>;
};

export type SuspectIp = {
  ip: string;
  score: number;
  level: Level;
  reasons: Array<string>;
  /** Country code; `null` if unknown. */
  code: string | null;
  requests: Partial<Record<Site, number>>;
  first: number;
  last: number;
  /** End of the current ban; `null` if none. */
  bannedUntil: number | null;
  /** Most requests within one minute. */
  burst: number;
  burstAt: number;
  /** Signed in at least once: probably a member. */
  signedIn: boolean;
  /** Cloudflare address that real visitors use too (WARP, Private Relay). */
  shared: boolean;
  rejectedPosts: number;
  agents: Array<string>;
  urls: Array<string>;
  paths: Array<{
    site: Site;
    method: string;
    path: string;
    status: number;
    count: number;
  }>;
  pathCount: number;
};

export type Report = {
  window: string;
  updated: number;
  /** All banned IPs, also those not in `ips`; `null` until fail2ban is read. */
  banned: Array<{ ip: string; until: number }> | null;
  /** Shell command that takes `banip` or `unbanip` and the IPs. */
  jailCommand: string;
  jailWatchesIntro: boolean;
  timeline: Array<{ at: number } & Record<Site, number>>;
  sites: Record<Site, SiteSummary>;
  alerts: Array<{ ip: string; text: string }>;
  ips: Array<SuspectIp>;
};
