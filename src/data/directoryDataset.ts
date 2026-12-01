import { sha256Hex } from '../privacy/kAnonymity';
import type { DirectoryRecord } from '../types/caller';

export interface SeedDirectorySource {
  demoNumber: string;
  label: string;
  category: DirectoryRecord['category'];
  riskScore: number;
  reportsCount: number;
}

/**
 * Sample scenarios used to populate the local k-anonymity hash directory
 * (hashed at runtime into SHA-256 so the directory only stores digests).
 * Also used by the Call Simulator presets.
 */
export const DEMO_DIRECTORY_SOURCES: SeedDirectorySource[] = [
  {
    demoNumber: '+18005550199',
    label: 'Impersonation Scam ("Bank Fraud Dept")',
    category: 'scam',
    riskScore: 95,
    reportsCount: 412,
  },
  {
    demoNumber: '+18885550147',
    label: 'Automated Tax Relief Robocaller',
    category: 'robocall',
    riskScore: 88,
    reportsCount: 289,
  },
  {
    demoNumber: '+12025550173',
    label: 'Extended Auto Warranty Telemarketer',
    category: 'telemarketer',
    riskScore: 76,
    reportsCount: 154,
  },
  {
    demoNumber: '+14155550120',
    label: 'City General Clinic (Verified)',
    category: 'verified',
    riskScore: 5,
    reportsCount: 0,
  },
  {
    demoNumber: '+442079460921',
    label: 'Parcel Delivery Verification (Verified)',
    category: 'verified',
    riskScore: 8,
    reportsCount: 0,
  },
  {
    demoNumber: '+13105550188',
    label: 'Crypto Recovery Phishing Ring',
    category: 'scam',
    riskScore: 98,
    reportsCount: 620,
  },
];

let cachedDirectory: DirectoryRecord[] | null = null;

/**
 * Builds the hashed k-anonymity directory and adds synthetic decoy suffixes
 * sharing the same 5-char prefixes so users can observe realistic k-anonymity
 * bucket filtering in the Crypto Trace panel.
 */
export async function getOfflinePrivacyDirectory(): Promise<DirectoryRecord[]> {
  if (cachedDirectory) return cachedDirectory;

  const records: DirectoryRecord[] = [];
  for (const item of DEMO_DIRECTORY_SOURCES) {
    const sha256 = await sha256Hex(item.demoNumber);
    const prefix = sha256.slice(0, 5);

    records.push({
      sha256,
      label: item.label,
      category: item.category,
      riskScore: item.riskScore,
      reportsCount: item.reportsCount,
    });

    // Add 3 decoy bucket neighbors sharing the same 5-char prefix
    for (let i = 1; i <= 3; i += 1) {
      const decoyHash = `${prefix}${i.toString(16).padStart(59, 'a')}`;
      records.push({
        sha256: decoyHash,
        label: 'Unrelated Bucket Entry',
        category: 'suspicious',
        riskScore: 50,
        reportsCount: 12,
      });
    }
  }

  cachedDirectory = records;
  return records;
}
