import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.1.0';
export const DEFAULT_GITHUB_REPO = 'S-IndiA/veilid-caller-id';

export type AppPlatform = 'windows' | 'android' | 'web';

export function detectAppPlatform(): AppPlatform {
  if (typeof window !== 'undefined' && window.veilidPlatform?.isDesktop) {
    return 'windows';
  }
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    return 'android';
  }
  return 'web';
}

export interface ReleaseUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  platform: AppPlatform;
  releaseUrl: string;
  downloadUrl: string | null;
  releaseNotes: string;
  publishedAt: string;
}

/**
 * Compares two semantic version strings (e.g. "1.0.0" vs "1.2.1").
 * Returns > 0 if `a > b`, < 0 if `a < b`, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map(Number);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map(Number);
  const len = Math.max(cleanA.length, cleanB.length);
  for (let i = 0; i < len; i += 1) {
    const numA = cleanA[i] || 0;
    const numB = cleanB[i] || 0;
    if (numA !== numB) return numA - numB;
  }
  return 0;
}

/**
 * Checks the public GitHub Releases API for a newer version of VeilID
 * and selects the matching installer/package for Windows (.exe), Android (.apk),
 * or Web PWA (.zip). Sends ZERO user details, cookies, or tracking headers.
 */
export async function checkGitHubReleaseUpdate(
  repo = DEFAULT_GITHUB_REPO
): Promise<ReleaseUpdateInfo> {
  const cleanRepo = repo.trim() || DEFAULT_GITHUB_REPO;
  const endpoint = `https://api.github.com/repos/${cleanRepo}/releases/latest`;
  const platform = detectAppPlatform();

  const response = await fetch(endpoint, {
    method: 'GET',
    credentials: 'omit',
    headers: {
      Accept: 'application/vnd.github+json',
    },
  });

  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? `No published releases found yet for ${cleanRepo}.`
        : `GitHub API returned ${response.status}`
    );
  }

  const data = (await response.json()) as {
    tag_name?: string;
    html_url?: string;
    body?: string;
    published_at?: string;
    assets?: Array<{ name?: string; browser_download_url?: string }>;
  };

  const latestVersion = (data.tag_name || APP_VERSION).replace(/^v/i, '');
  const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;

  const assets = data.assets ?? [];
  const preferredExt =
    platform === 'windows' ? '.exe' : platform === 'android' ? '.apk' : '.zip';
  const matchedAsset =
    assets.find((a) => a.name?.toLowerCase().endsWith(preferredExt)) ??
    assets.find((a) => a.name?.toLowerCase().endsWith('.zip'));

  return {
    currentVersion: APP_VERSION,
    latestVersion,
    hasUpdate,
    platform,
    releaseUrl:
      data.html_url || `https://github.com/${cleanRepo}/releases`,
    downloadUrl: matchedAsset?.browser_download_url ?? data.html_url ?? null,
    releaseNotes: data.body?.trim() || 'No release notes provided.',
    publishedAt: data.published_at || new Date().toISOString(),
  };
}

/**
 * Triggers the browser's Service Worker to check for updated cached PWA assets.
 */
export async function refreshPwaServiceWorker(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return false;
  await reg.update();
  if (reg.waiting) {
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }
  return false;
}
