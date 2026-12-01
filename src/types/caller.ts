export type CallerStatus =
  | 'verified'
  | 'safe'
  | 'unknown'
  | 'suspicious'
  | 'spam'
  | 'blocked';

export type MatchSource =
  | 'contact'
  | 'blocklist'
  | 'rule'
  | 'community'
  | 'k-anonymity'
  | 'none';

export interface CryptoTrace {
  rawInput: string;
  normalizedNumber: string;
  sha256Full: string;
  prefixSent: string;
  suffixKeptLocal: string;
  bucketCandidatesChecked: number;
  kAnonymityEnabled: boolean;
}

export interface CallerVerdict {
  number: string;
  normalizedNumber: string;
  status: CallerStatus;
  riskScore: number; // 0 (safe) to 100 (high-risk spam/scam)
  label: string;
  category?: string;
  reasons: string[];
  matchedBy: MatchSource;
  cryptoTrace: CryptoTrace;
  evaluatedAt: string;
}

export interface LocalContact {
  id: string;
  name: string;
  number: string;
  normalizedNumber: string;
  note?: string;
  createdAt: string;
}

export interface BlockedEntry {
  id: string;
  number: string;
  normalizedNumber: string;
  reason: string;
  createdAt: string;
}

export type RuleAction = 'block' | 'flag_spam' | 'flag_suspicious';

export interface SpamRule {
  id: string;
  name: string;
  description: string;
  pattern: string; // Regex string tested against normalizedNumber
  action: RuleAction;
  riskPoints: number;
  enabled: boolean;
  builtin?: boolean;
}

export interface CommunityHashEntry {
  sha256: string;
  prefix: string;
  label: string;
  category: string;
  riskScore: number;
  source: string;
  addedAt: string;
}

export interface CallLogEntry {
  id: string;
  number: string;
  normalizedNumber: string;
  label: string;
  status: CallerStatus;
  riskScore: number;
  matchedBy: MatchSource;
  disposition: 'accepted' | 'declined' | 'blocked' | 'lookup';
  timestamp: string;
}

export interface PrivacySettings {
  kAnonymityLookupEnabled: boolean;
  autoBlockHighRisk: boolean;
  highRiskThreshold: number;
  neighborSpoofPrefix: string; // Optional user-chosen local prefix (e.g., "+1555") — never required
  customDirectoryUrl: string; // Optional self-hosted k-anonymity endpoint
}

export interface DirectoryRecord {
  sha256: string;
  label: string;
  category: 'scam' | 'telemarketer' | 'robocall' | 'verified' | 'suspicious';
  riskScore: number;
  reportsCount: number;
}
