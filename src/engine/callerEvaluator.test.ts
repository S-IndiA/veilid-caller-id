import { describe, expect, it } from 'vitest';
import { getOfflinePrivacyDirectory } from '../data/directoryDataset';
import { compareSemver } from '../privacy/githubUpdater';
import {
  normalizePhoneNumber,
  queryKAnonymityBucket,
  sha256Hex,
  splitHashForKAnonymity,
} from '../privacy/kAnonymity';
import { DEFAULT_SETTINGS } from '../storage/db';
import { evaluateCallerNumber } from './callerEvaluator';
import { parseCommunityBlocklist } from './rulesEngine';

describe('k-Anonymity & Phone Normalization', () => {
  it('normalizes formatted numbers into E.164', () => {
    expect(normalizePhoneNumber('(800) 555-0199')).toBe('+18005550199');
    expect(normalizePhoneNumber(' +44 20 7946 0921 ')).toBe('+442079460921');
  });

  it('splits SHA-256 into 5-char prefix and 59-char local suffix', async () => {
    const hash = await sha256Hex('+18005550199');
    const { prefix, suffix } = splitHashForKAnonymity(hash);
    expect(hash).toHaveLength(64);
    expect(prefix).toHaveLength(5);
    expect(suffix).toHaveLength(59);
    expect(prefix + suffix).toBe(hash);
  });

  it('never leaks lookup when k-anonymity is disabled', async () => {
    const dir = await getOfflinePrivacyDirectory();
    const res = await queryKAnonymityBucket('+18005550199', dir, {
      enabled: false,
    });
    expect(res.match).toBeNull();
    expect(res.trace.bucketCandidatesChecked).toBe(0);
    expect(res.trace.kAnonymityEnabled).toBe(false);
  });
});

describe('Caller Evaluation Pipeline', () => {
  it('prioritizes local contacts over everything else', async () => {
    const dir = await getOfflinePrivacyDirectory();
    const verdict = await evaluateCallerNumber('+18005550199', {
      contacts: [
        {
          id: 'c1',
          name: 'Trusted Support',
          number: '+18005550199',
          normalizedNumber: '+18005550199',
          createdAt: new Date().toISOString(),
        },
      ],
      blocklist: [],
      rules: [],
      communityHashes: [],
      directory: dir,
      settings: DEFAULT_SETTINGS,
    });
    expect(verdict.status).toBe('safe');
    expect(verdict.matchedBy).toBe('contact');
    expect(verdict.riskScore).toBe(0);
  });

  it('detects k-anonymity scam match and auto-blocks high risk', async () => {
    const dir = await getOfflinePrivacyDirectory();
    const verdict = await evaluateCallerNumber('+18005550199', {
      contacts: [],
      blocklist: [],
      rules: [],
      communityHashes: [],
      directory: dir,
      settings: DEFAULT_SETTINGS,
    });
    expect(verdict.matchedBy).toBe('k-anonymity');
    expect(verdict.status).toBe('blocked');
    expect(verdict.riskScore).toBeGreaterThanOrEqual(75);
    expect(verdict.cryptoTrace.bucketCandidatesChecked).toBeGreaterThanOrEqual(4);
  });

  it('imports community blocklist and matches via local SHA-256', async () => {
    const imported = await parseCommunityBlocklist(
      '+19005550111,Fake Prize Hotline,scam,92'
    );
    expect(imported).toHaveLength(1);
    const verdict = await evaluateCallerNumber('+19005550111', {
      contacts: [],
      blocklist: [],
      rules: [],
      communityHashes: imported,
      directory: [],
      settings: DEFAULT_SETTINGS,
    });
    expect(verdict.matchedBy).toBe('community');
    expect(verdict.status).toBe('blocked');
  });
});

describe('GitHub Semver Comparison', () => {
  it('compares semantic versions accurately', () => {
    expect(compareSemver('1.1.0', '1.0.0')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.1')).toBeLessThan(0);
  });
});
