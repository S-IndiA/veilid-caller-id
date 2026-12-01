import type { CryptoTrace, DirectoryRecord } from '../types/caller';

export const K_ANONYMITY_PREFIX_LENGTH = 5;

/**
 * Normalizes a phone number into a canonical E.164-like form without
 * transmitting or storing formatting noise.
 * - Strips spaces, dashes, parentheses, and dots.
 * - Preserves leading `+` if present; otherwise assumes `+1` for 10-digit NANP
 *   numbers or prepends `+` for 11+ digit numbers.
 */
export function normalizePhoneNumber(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  if (hasPlus) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+1${digits}`;
  }
  return `+${digits}`;
}

/**
 * Computes a lowercase hex SHA-256 digest using the standard Web Crypto API.
 * Works in browsers and Node >= 19 / Vitest without external dependencies.
 */
export async function sha256Hex(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(value);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Constant-time string comparison for SHA-256 hex digests to avoid
 * timing side-channels during local suffix matching.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Splits a SHA-256 hash into a 5-character k-anonymity prefix (1 in 1,048,576
 * buckets) and the remaining 59-character local-only suffix.
 */
export function splitHashForKAnonymity(sha256: string): {
  prefix: string;
  suffix: string;
} {
  return {
    prefix: sha256.slice(0, K_ANONYMITY_PREFIX_LENGTH),
    suffix: sha256.slice(K_ANONYMITY_PREFIX_LENGTH),
  };
}

/**
 * Queries a k-anonymity bucket (either the built-in offline privacy directory
 * or a user-configured self-hosted endpoint that accepts `?prefix=<5-hex>`).
 * Full phone numbers and full hashes NEVER leave the client.
 */
export async function queryKAnonymityBucket(
  normalizedNumber: string,
  localDirectory: DirectoryRecord[],
  options: {
    enabled: boolean;
    customDirectoryUrl?: string;
    rawInput?: string;
  }
): Promise<{
  match: DirectoryRecord | null;
  trace: CryptoTrace;
}> {
  const sha256Full = await sha256Hex(normalizedNumber);
  const { prefix, suffix } = splitHashForKAnonymity(sha256Full);

  if (!options.enabled) {
    return {
      match: null,
      trace: {
        rawInput: options.rawInput ?? normalizedNumber,
        normalizedNumber,
        sha256Full,
        prefixSent: '(disabled — offline only)',
        suffixKeptLocal: suffix,
        bucketCandidatesChecked: 0,
        kAnonymityEnabled: false,
      },
    };
  }

  let candidates: DirectoryRecord[] = localDirectory.filter((entry) =>
    entry.sha256.startsWith(prefix)
  );

  // Optional self-hosted k-anonymity endpoint (only receives the 5-char prefix)
  const customUrl = options.customDirectoryUrl?.trim();
  if (customUrl) {
    try {
      const url = new URL(customUrl);
      url.searchParams.set('prefix', prefix);
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (response.ok) {
        const remote = (await response.json()) as { records?: DirectoryRecord[] };
        if (Array.isArray(remote.records)) {
          candidates = [...candidates, ...remote.records];
        }
      }
    } catch {
      // Fail closed to local directory if offline or unreachable
    }
  }

  let matched: DirectoryRecord | null = null;
  for (const candidate of candidates) {
    if (constantTimeEqual(candidate.sha256, sha256Full)) {
      matched = candidate;
    }
  }

  return {
    match: matched,
    trace: {
      rawInput: options.rawInput ?? normalizedNumber,
      normalizedNumber,
      sha256Full,
      prefixSent: prefix,
      suffixKeptLocal: suffix,
      bucketCandidatesChecked: candidates.length,
      kAnonymityEnabled: true,
    },
  };
}
