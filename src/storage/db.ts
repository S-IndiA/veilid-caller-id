import type {
  BlockedEntry,
  CallLogEntry,
  CommunityHashEntry,
  LocalContact,
  PrivacySettings,
  SpamRule,
} from '../types/caller';

const DB_NAME = 'veilid_caller_db';
const DB_VERSION = 1;

export type StoreName =
  | 'contacts'
  | 'blocklist'
  | 'rules'
  | 'communityHashes'
  | 'callLogs'
  | 'settings';

export const DEFAULT_SETTINGS: PrivacySettings = {
  kAnonymityLookupEnabled: true,
  autoBlockHighRisk: true,
  highRiskThreshold: 75,
  neighborSpoofPrefix: '',
  customDirectoryUrl: '',
};

export const DEFAULT_RULES: SpamRule[] = [
  {
    id: 'rule-repeating-digits',
    name: 'Repeating Digit Spoof',
    description: 'Flags numbers with 6+ identical consecutive digits (common VoIP spoof pattern).',
    pattern: '(\\d)\\1{5,}',
    action: 'flag_spam',
    riskPoints: 70,
    enabled: true,
    builtin: true,
  },
  {
    id: 'rule-sequential-digits',
    name: 'Sequential Digit Pattern',
    description: 'Flags synthetic sequential numbers like 123456 or 987654.',
    pattern: '(012345|123456|234567|345678|456789|987654|876543|765432|654321)',
    action: 'flag_suspicious',
    riskPoints: 55,
    enabled: true,
    builtin: true,
  },
  {
    id: 'rule-premium-rate-intl',
    name: 'High-Risk Premium / Wangiri Prefixes',
    description: 'Flags known one-ring scam prefixes (+247, +674, +683, +881, +882).',
    pattern: '^\\+(247|674|683|881|882)',
    action: 'block',
    riskPoints: 90,
    enabled: true,
    builtin: true,
  },
  {
    id: 'rule-tollfree-telemarketer',
    name: 'Toll-Free Telemarketing Prefix',
    description: 'Marks US/CA toll-free prefixes (+1800, +1888, +1877, +1866, +1855, +1844, +1833) as suspicious.',
    pattern: '^\\+1(800|888|877|866|855|844|833)\\d{7}$',
    action: 'flag_suspicious',
    riskPoints: 35,
    enabled: false,
    builtin: true,
  },
];

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('contacts')) {
        db.createObjectStore('contacts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('blocklist')) {
        db.createObjectStore('blocklist', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('rules')) {
        db.createObjectStore('rules', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('communityHashes')) {
        db.createObjectStore('communityHashes', { keyPath: 'sha256' });
      }
      if (!db.objectStoreNames.contains('callLogs')) {
        db.createObjectStore('callLogs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  storeName: StoreName,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  return withStore<T[]>(storeName, 'readonly', (store) => store.getAll());
}

export async function putInStore<T>(storeName: StoreName, value: T): Promise<IDBValidKey> {
  return withStore<IDBValidKey>(storeName, 'readwrite', (store) => store.put(value));
}

export async function deleteFromStore(storeName: StoreName, key: string): Promise<undefined> {
  return withStore<undefined>(storeName, 'readwrite', (store) => store.delete(key));
}

export async function clearStore(storeName: StoreName): Promise<undefined> {
  return withStore<undefined>(storeName, 'readwrite', (store) => store.clear());
}

export async function getSettings(): Promise<PrivacySettings> {
  const record = await withStore<{ id: string } & PrivacySettings | undefined>(
    'settings',
    'readonly',
    (store) => store.get('default')
  );
  if (!record) return { ...DEFAULT_SETTINGS };
  const { id: _id, ...rest } = record;
  return { ...DEFAULT_SETTINGS, ...rest };
}

export async function saveSettings(settings: PrivacySettings): Promise<void> {
  await putInStore('settings', { id: 'default', ...settings });
}

export async function ensureSeededDatabase(): Promise<{
  contacts: LocalContact[];
  blocklist: BlockedEntry[];
  rules: SpamRule[];
  communityHashes: CommunityHashEntry[];
  callLogs: CallLogEntry[];
  settings: PrivacySettings;
}> {
  const existingRules = await getAllFromStore<SpamRule>('rules');
  if (existingRules.length === 0) {
    for (const rule of DEFAULT_RULES) {
      await putInStore('rules', rule);
    }
  }

  const [contacts, blocklist, rules, communityHashes, callLogs, settings] =
    await Promise.all([
      getAllFromStore<LocalContact>('contacts'),
      getAllFromStore<BlockedEntry>('blocklist'),
      getAllFromStore<SpamRule>('rules'),
      getAllFromStore<CommunityHashEntry>('communityHashes'),
      getAllFromStore<CallLogEntry>('callLogs'),
      getSettings(),
    ]);

  return {
    contacts,
    blocklist,
    rules,
    communityHashes,
    callLogs: callLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    settings,
  };
}

export async function exportAllLocalData(): Promise<string> {
  const [contacts, blocklist, rules, communityHashes, callLogs, settings] =
    await Promise.all([
      getAllFromStore<LocalContact>('contacts'),
      getAllFromStore<BlockedEntry>('blocklist'),
      getAllFromStore<SpamRule>('rules'),
      getAllFromStore<CommunityHashEntry>('communityHashes'),
      getAllFromStore<CallLogEntry>('callLogs'),
      getSettings(),
    ]);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'VeilID',
      version: 1,
      data: { contacts, blocklist, rules, communityHashes, callLogs, settings },
    },
    null,
    2
  );
}

export async function wipeAllLocalData(): Promise<void> {
  const stores: StoreName[] = [
    'contacts',
    'blocklist',
    'rules',
    'communityHashes',
    'callLogs',
    'settings',
  ];
  await Promise.all(stores.map((s) => clearStore(s)));
}
