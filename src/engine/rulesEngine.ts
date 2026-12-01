import {
  normalizePhoneNumber,
  sha256Hex,
  splitHashForKAnonymity,
} from '../privacy/kAnonymity';
import type { CommunityHashEntry, SpamRule } from '../types/caller';

export interface RuleMatchResult {
  rule: SpamRule;
}

/**
 * Evaluates all enabled local regex rules against a normalized phone number.
 */
export function evaluateSpamRules(
  normalizedNumber: string,
  rules: SpamRule[]
): RuleMatchResult[] {
  const matches: RuleMatchResult[] = [];
  for (const rule of rules) {
    if (!rule.enabled || !rule.pattern.trim()) continue;
    try {
      const regex = new RegExp(rule.pattern, 'i');
      if (regex.test(normalizedNumber)) {
        matches.push({ rule });
      }
    } catch {
      // Ignore malformed user-supplied regex rather than crashing evaluation
    }
  }
  return matches;
}

/**
 * Detects potential "neighbor spoofing" when the user optionally configures a
 * local prefix (e.g., "+1555") and an unknown caller shares that exact prefix.
 */
export function isNeighborSpoofCandidate(
  normalizedNumber: string,
  neighborSpoofPrefix: string
): boolean {
  const cleanPrefix = normalizePhoneNumber(neighborSpoofPrefix);
  if (!cleanPrefix || cleanPrefix.length < 4) return false;
  return normalizedNumber.startsWith(cleanPrefix);
}

/**
 * Validates whether a regex pattern compiles cleanly.
 */
export function isValidRegexPattern(pattern: string): boolean {
  if (!pattern.trim()) return false;
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

/**
 * Parses an imported community blocklist (TXT, CSV, or JSON) completely offline.
 * Raw phone numbers are normalized and hashed into SHA-256 immediately so
 * plaintext numbers don't even need to be retained.
 */
export async function parseCommunityBlocklist(
  rawText: string,
  sourceName = 'Local Import'
): Promise<CommunityHashEntry[]> {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const entries: CommunityHashEntry[] = [];
  const seen = new Set<string>();
  const now = new Date().toISOString();

  // Support JSON array of strings or objects
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown[];
      for (const item of parsed) {
        if (typeof item === 'string') {
          const entry = await buildCommunityEntry(item, 'Community Blocklist', 'spam', 85, sourceName, now);
          if (entry && !seen.has(entry.sha256)) {
            seen.add(entry.sha256);
            entries.push(entry);
          }
        } else if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const rawVal = String(rec.sha256 ?? rec.number ?? rec.phone ?? '').trim();
          const label = String(rec.label ?? 'Community Blocklist').trim();
          const category = String(rec.category ?? 'spam').trim();
          const riskScore = Number(rec.riskScore ?? 85);
          const entry = await buildCommunityEntry(rawVal, label, category, riskScore, sourceName, now);
          if (entry && !seen.has(entry.sha256)) {
            seen.add(entry.sha256);
            entries.push(entry);
          }
        }
      }
      return entries;
    } catch {
      // Fall through to line-by-line parsing if JSON fails
    }
  }

  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine || cleanLine.startsWith('#')) continue;

    const parts = cleanLine.split(',').map((p) => p.trim());
    const rawVal = parts[0];
    if (!rawVal || rawVal.toLowerCase() === 'number' || rawVal.toLowerCase() === 'sha256') {
      continue;
    }
    const label = parts[1] || 'Community Blocklist';
    const category = parts[2] || 'spam';
    const riskScore = parts[3] && !Number.isNaN(Number(parts[3])) ? Number(parts[3]) : 85;

    const entry = await buildCommunityEntry(rawVal, label, category, riskScore, sourceName, now);
    if (entry && !seen.has(entry.sha256)) {
      seen.add(entry.sha256);
      entries.push(entry);
    }
  }

  return entries;
}

async function buildCommunityEntry(
  rawValue: string,
  label: string,
  category: string,
  riskScore: number,
  source: string,
  addedAt: string
): Promise<CommunityHashEntry | null> {
  if (!rawValue) return null;

  let sha256: string;
  if (SHA256_HEX_RE.test(rawValue)) {
    sha256 = rawValue.toLowerCase();
  } else {
    const normalized = normalizePhoneNumber(rawValue);
    if (!normalized) return null;
    sha256 = await sha256Hex(normalized);
  }

  const { prefix } = splitHashForKAnonymity(sha256);
  return {
    sha256,
    prefix,
    label,
    category,
    riskScore: Math.max(0, Math.min(100, riskScore)),
    source,
    addedAt,
  };
}
