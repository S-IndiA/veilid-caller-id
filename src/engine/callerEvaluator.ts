import {
  constantTimeEqual,
  normalizePhoneNumber,
  queryKAnonymityBucket,
  sha256Hex,
  splitHashForKAnonymity,
} from '../privacy/kAnonymity';
import type {
  BlockedEntry,
  CallerStatus,
  CallerVerdict,
  CommunityHashEntry,
  DirectoryRecord,
  LocalContact,
  PrivacySettings,
  SpamRule,
} from '../types/caller';
import { evaluateSpamRules, isNeighborSpoofCandidate } from './rulesEngine';

export interface EvaluationContext {
  contacts: LocalContact[];
  blocklist: BlockedEntry[];
  rules: SpamRule[];
  communityHashes: CommunityHashEntry[];
  directory: DirectoryRecord[];
  settings: PrivacySettings;
}

/**
 * Evaluates a phone number through VeilID's privacy-first pipeline:
 * 1. Local Contacts (always safe)
 * 2. Personal Blocklist (always blocked)
 * 3. Local Regex & Neighbor-Spoof Rules
 * 4. Imported Offline Community Hash Blocklists
 * 5. k-Anonymity SHA-256 Prefix Lookup (if enabled)
 */
export async function evaluateCallerNumber(
  rawInput: string,
  ctx: EvaluationContext
): Promise<CallerVerdict> {
  const normalizedNumber = normalizePhoneNumber(rawInput);
  const now = new Date().toISOString();

  if (!normalizedNumber) {
    return {
      number: rawInput,
      normalizedNumber: '',
      status: 'unknown',
      riskScore: 0,
      label: 'Invalid Phone Number',
      reasons: ['Enter a valid phone number with digits.'],
      matchedBy: 'none',
      cryptoTrace: {
        rawInput,
        normalizedNumber: '',
        sha256Full: '',
        prefixSent: '(none)',
        suffixKeptLocal: '',
        bucketCandidatesChecked: 0,
        kAnonymityEnabled: ctx.settings.kAnonymityLookupEnabled,
      },
      evaluatedAt: now,
    };
  }

  const sha256Full = await sha256Hex(normalizedNumber);
  const { prefix, suffix } = splitHashForKAnonymity(sha256Full);
  const baseTrace = {
    rawInput,
    normalizedNumber,
    sha256Full,
    prefixSent: '(local match — no lookup needed)',
    suffixKeptLocal: suffix,
    bucketCandidatesChecked: 0,
    kAnonymityEnabled: ctx.settings.kAnonymityLookupEnabled,
  };

  // 1. Local Contacts
  const contact = ctx.contacts.find(
    (c) => c.normalizedNumber === normalizedNumber
  );
  if (contact) {
    return {
      number: rawInput,
      normalizedNumber,
      status: 'safe',
      riskScore: 0,
      label: contact.name,
      category: 'Local Contact',
      reasons: ['Matched your local-only contacts (never uploaded).'],
      matchedBy: 'contact',
      cryptoTrace: baseTrace,
      evaluatedAt: now,
    };
  }

  // 2. Personal Blocklist
  const blocked = ctx.blocklist.find(
    (b) => b.normalizedNumber === normalizedNumber
  );
  if (blocked) {
    return {
      number: rawInput,
      normalizedNumber,
      status: 'blocked',
      riskScore: 100,
      label: 'Blocked by You',
      category: 'Personal Blocklist',
      reasons: [blocked.reason || 'Present in your local personal blocklist.'],
      matchedBy: 'blocklist',
      cryptoTrace: baseTrace,
      evaluatedAt: now,
    };
  }

  // 3. Local Regex Rules & Neighbor Spoofing
  const ruleMatches = evaluateSpamRules(normalizedNumber, ctx.rules);
  const neighborSpoof = isNeighborSpoofCandidate(
    normalizedNumber,
    ctx.settings.neighborSpoofPrefix
  );

  if (ruleMatches.length > 0 || neighborSpoof) {
    let riskScore = 0;
    const reasons: string[] = [];
    let shouldBlock = false;
    let isSpam = false;

    for (const { rule } of ruleMatches) {
      riskScore = Math.max(riskScore, rule.riskPoints);
      reasons.push(`Matched local rule: ${rule.name}`);
      if (rule.action === 'block') shouldBlock = true;
      if (rule.action === 'flag_spam') isSpam = true;
    }

    if (neighborSpoof) {
      riskScore = Math.max(riskScore, 60);
      reasons.push(
        `Shares your configured local prefix (${ctx.settings.neighborSpoofPrefix}) — possible neighbor spoofing.`
      );
    }

    let status: CallerStatus = 'suspicious';
    if (
      shouldBlock ||
      (ctx.settings.autoBlockHighRisk && riskScore >= ctx.settings.highRiskThreshold)
    ) {
      status = 'blocked';
    } else if (isSpam || riskScore >= 70) {
      status = 'spam';
    }

    return {
      number: rawInput,
      normalizedNumber,
      status,
      riskScore,
      label:
        ruleMatches[0]?.rule.name ?? 'Potential Neighbor Spoof',
      category: 'Local Rule Match',
      reasons,
      matchedBy: 'rule',
      cryptoTrace: baseTrace,
      evaluatedAt: now,
    };
  }

  // 4. Imported Community Hash Blocklist (100% offline SHA-256 comparison)
  const communityMatch = ctx.communityHashes.find(
    (entry) =>
      entry.prefix === prefix && constantTimeEqual(entry.sha256, sha256Full)
  );
  if (communityMatch) {
    const blockedByThreshold =
      ctx.settings.autoBlockHighRisk &&
      communityMatch.riskScore >= ctx.settings.highRiskThreshold;
    return {
      number: rawInput,
      normalizedNumber,
      status: blockedByThreshold ? 'blocked' : 'spam',
      riskScore: communityMatch.riskScore,
      label: communityMatch.label,
      category: communityMatch.category,
      reasons: [
        `Matched offline community blocklist (${communityMatch.source}) via SHA-256.`,
      ],
      matchedBy: 'community',
      cryptoTrace: baseTrace,
      evaluatedAt: now,
    };
  }

  // 5. k-Anonymity Bucket Lookup
  const { match, trace } = await queryKAnonymityBucket(
    normalizedNumber,
    ctx.directory,
    {
      enabled: ctx.settings.kAnonymityLookupEnabled,
      customDirectoryUrl: ctx.settings.customDirectoryUrl,
      rawInput,
    }
  );

  if (match) {
    let status: CallerStatus = 'suspicious';
    if (match.category === 'verified') {
      status = 'verified';
    } else if (
      ctx.settings.autoBlockHighRisk &&
      match.riskScore >= ctx.settings.highRiskThreshold
    ) {
      status = 'blocked';
    } else if (match.riskScore >= 70) {
      status = 'spam';
    }

    return {
      number: rawInput,
      normalizedNumber,
      status,
      riskScore: match.riskScore,
      label: match.label,
      category: match.category,
      reasons: [
        match.category === 'verified'
          ? 'Verified entity matched locally inside k-anonymity bucket.'
          : `Matched ${match.reportsCount} community reports locally inside k-anonymity bucket (${trace.bucketCandidatesChecked} candidates).`,
      ],
      matchedBy: 'k-anonymity',
      cryptoTrace: trace,
      evaluatedAt: now,
    };
  }

  return {
    number: rawInput,
    normalizedNumber,
    status: 'unknown',
    riskScore: 15,
    label: 'Unknown Caller',
    category: 'Unlisted',
    reasons: [
      ctx.settings.kAnonymityLookupEnabled
        ? `No match among ${trace.bucketCandidatesChecked} k-anonymity candidates for prefix ${trace.prefixSent}.`
        : 'Not in local contacts, rules, or offline blocklists.',
    ],
    matchedBy: 'none',
    cryptoTrace: trace,
    evaluatedAt: now,
  };
}
