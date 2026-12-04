export type QualityLevel =
  | 'standard' | 'exhigh' | 'lossless' | 'hires' | 'jefmffect' | 'jyeffect' | 'vivid' | 'jymaster' | 'sky';

export type ProviderId = 'netease' | 'bilibili' | 'qq' | 'kugou' | 'kuwo' | 'migu' | 'bodian' | 'joox' | 'relay';

export type StrategyId = 'official' | 'unm' | 'unm-alt' | 'relay';

export interface TrackRef {
  trackId: string;
  origin: ProviderId;
  title: string;
  artist: string;
  album?: string;
  durationMs: number;
}

export interface UnlockCandidate {
  url: string;
  backupUrls: string[];
  provider: ProviderId;
  strategy: StrategyId;
  claimedQuality?: QualityLevel;
  claimedBr?: number;
  actualBr?: number;
  size?: number;
  mime?: string;
  headers: Record<string, string>;
  expiresAt?: number;
}

export type FailCode =
  | 'NO_MAPPING' | 'NOT_FOUND' | 'NO_RIGHTS' | 'TRIAL_ONLY' | 'BR_TOO_LOW' | 'NOT_AUDIO'
  | 'TOO_SMALL' | 'RISK_CONTROL' | 'SIGN_INVALID' | 'TIMEOUT' | 'UPSTREAM_5XX'
  | 'REGION_BLOCKED' | 'PROVIDER_DOWN' | 'BUDGET_EXCEEDED' | 'BREAKER_OPEN';

export interface UnlockAttempt {
  strategy: StrategyId;
  provider?: string;
  ok: boolean;
  code?: FailCode;
  httpStatus?: number;
  ms: number;
  note?: string;
}

export * from './lyric/krc';
