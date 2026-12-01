import { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Database,
  Download,
  Github,
  History,
  Lock,
  PhoneIncoming,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { CallSimulatorModal } from './components/CallSimulatorModal';
import { CryptoTraceCard } from './components/CryptoTraceCard';
import {
  DEMO_DIRECTORY_SOURCES,
  getOfflinePrivacyDirectory,
} from './data/directoryDataset';
import { evaluateCallerNumber } from './engine/callerEvaluator';
import {
  isValidRegexPattern,
  parseCommunityBlocklist,
} from './engine/rulesEngine';
import {
  APP_VERSION,
  checkGitHubReleaseUpdate,
  DEFAULT_GITHUB_REPO,
  refreshPwaServiceWorker,
  type ReleaseUpdateInfo,
} from './privacy/githubUpdater';
import { normalizePhoneNumber } from './privacy/kAnonymity';
import {
  clearStore,
  DEFAULT_SETTINGS,
  deleteFromStore,
  ensureSeededDatabase,
  exportAllLocalData,
  putInStore,
  saveSettings,
  wipeAllLocalData,
} from './storage/db';
import type {
  BlockedEntry,
  CallLogEntry,
  CallerVerdict,
  CommunityHashEntry,
  DirectoryRecord,
  LocalContact,
  PrivacySettings,
  SpamRule,
} from './types/caller';

type TabKey = 'lookup' | 'simulator' | 'rules' | 'privacy';

function getStatusBadgeClass(status: CallerVerdict['status']): string {
  switch (status) {
    case 'verified':
    case 'safe':
      return 'badge badge-emerald';
    case 'suspicious':
      return 'badge badge-amber';
    case 'spam':
    case 'blocked':
      return 'badge badge-red';
    default:
      return 'badge badge-blue';
  }
}

function getRiskBarColor(score: number): string {
  if (score >= 70) return 'var(--red)';
  if (score >= 40) return 'var(--amber)';
  return 'var(--emerald)';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('lookup');
  const [directory, setDirectory] = useState<DirectoryRecord[]>([]);
  const [contacts, setContacts] = useState<LocalContact[]>([]);
  const [blocklist, setBlocklist] = useState<BlockedEntry[]>([]);
  const [rules, setRules] = useState<SpamRule[]>([]);
  const [communityHashes, setCommunityHashes] = useState<CommunityHashEntry[]>([]);
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>([]);
  const [settings, setSettings] = useState<PrivacySettings>(DEFAULT_SETTINGS);

  // Lookup state
  const [lookupInput, setLookupInput] = useState('+18005550199');
  const [verdict, setVerdict] = useState<CallerVerdict | null>(null);

  // Simulator state
  const [simNumber, setSimNumber] = useState('+18005550199');
  const [incomingCall, setIncomingCall] = useState<CallerVerdict | null>(null);

  // Rules & Lists inputs
  const [newContactName, setNewContactName] = useState('');
  const [newContactNumber, setNewContactNumber] = useState('');
  const [newRuleName, setNewRuleName] = useState('');
  const [newRulePattern, setNewRulePattern] = useState('');
  const [communityImportText, setCommunityImportText] = useState(
    '+19005550111,Fake Prize Hotline,scam,92\n+18775550192,Aggressive Debt Collector,spam,78'
  );
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // GitHub Auto-Update state
  const [githubRepo, setGithubRepo] = useState(DEFAULT_GITHUB_REPO);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<ReleaseUpdateInfo | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const [dir, seeded] = await Promise.all([
        getOfflinePrivacyDirectory(),
        ensureSeededDatabase(),
      ]);
      setDirectory(dir);
      setContacts(seeded.contacts);
      setBlocklist(seeded.blocklist);
      setRules(seeded.rules);
      setCommunityHashes(seeded.communityHashes);
      setCallLogs(seeded.callLogs);
      setSettings(seeded.settings);
    })();
  }, []);

  async function runLookup(numberStr: string) {
    const result = await evaluateCallerNumber(numberStr, {
      contacts,
      blocklist,
      rules,
      communityHashes,
      directory,
      settings,
    });
    setVerdict(result);

    if (result.normalizedNumber) {
      const logEntry: CallLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        number: result.number,
        normalizedNumber: result.normalizedNumber,
        label: result.label,
        status: result.status,
        riskScore: result.riskScore,
        matchedBy: result.matchedBy,
        disposition: 'lookup',
        timestamp: new Date().toISOString(),
      };
      await putInStore('callLogs', logEntry);
      setCallLogs((prev) => [logEntry, ...prev]);
    }
  }

  async function triggerIncomingCall(numberStr: string) {
    const result = await evaluateCallerNumber(numberStr, {
      contacts,
      blocklist,
      rules,
      communityHashes,
      directory,
      settings,
    });
    setIncomingCall(result);
  }

  async function handleCallDisposition(
    disposition: 'accepted' | 'declined' | 'blocked'
  ) {
    if (!incomingCall) return;
    const call = incomingCall;
    setIncomingCall(null);

    if (disposition === 'blocked' && call.normalizedNumber) {
      const exists = blocklist.some(
        (b) => b.normalizedNumber === call.normalizedNumber
      );
      if (!exists) {
        const entry: BlockedEntry = {
          id: `blk-${Date.now()}`,
          number: call.number,
          normalizedNumber: call.normalizedNumber,
          reason: `Blocked from simulator (${call.label})`,
          createdAt: new Date().toISOString(),
        };
        await putInStore('blocklist', entry);
        setBlocklist((prev) => [entry, ...prev]);
      }
    }

    const logEntry: CallLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      number: call.number,
      normalizedNumber: call.normalizedNumber || call.number,
      label: call.label,
      status: disposition === 'blocked' ? 'blocked' : call.status,
      riskScore: call.riskScore,
      matchedBy: call.matchedBy,
      disposition,
      timestamp: new Date().toISOString(),
    };
    await putInStore('callLogs', logEntry);
    setCallLogs((prev) => [logEntry, ...prev]);
    setStatusBanner(`Call ${disposition}: ${call.normalizedNumber || call.number}`);
  }

  async function handleBlockVerdictNumber(target: CallerVerdict) {
    if (!target.normalizedNumber) return;
    if (blocklist.some((b) => b.normalizedNumber === target.normalizedNumber)) {
      return;
    }
    const entry: BlockedEntry = {
      id: `blk-${Date.now()}`,
      number: target.number,
      normalizedNumber: target.normalizedNumber,
      reason: `User blocked (${target.label})`,
      createdAt: new Date().toISOString(),
    };
    await putInStore('blocklist', entry);
    setBlocklist((prev) => [entry, ...prev]);
    setStatusBanner(`Blocked ${target.normalizedNumber} locally.`);
  }

  async function handleAddContact(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizePhoneNumber(newContactNumber);
    if (!newContactName.trim() || !normalized) return;

    const entry: LocalContact = {
      id: `cnt-${Date.now()}`,
      name: newContactName.trim(),
      number: newContactNumber.trim(),
      normalizedNumber: normalized,
      createdAt: new Date().toISOString(),
    };
    await putInStore('contacts', entry);
    setContacts((prev) => [entry, ...prev]);
    setNewContactName('');
    setNewContactNumber('');
    setStatusBanner(`Saved local contact "${entry.name}".`);
  }

  async function handleToggleRule(rule: SpamRule) {
    const updated = { ...rule, enabled: !rule.enabled };
    await putInStore('rules', updated);
    setRules((prev) => prev.map((r) => (r.id === rule.id ? updated : r)));
  }

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!newRuleName.trim() || !isValidRegexPattern(newRulePattern)) {
      setStatusBanner('Please enter a valid rule name and regex pattern.');
      return;
    }
    const rule: SpamRule = {
      id: `rule-${Date.now()}`,
      name: newRuleName.trim(),
      description: 'Custom local regex rule',
      pattern: newRulePattern.trim(),
      action: 'flag_spam',
      riskPoints: 80,
      enabled: true,
    };
    await putInStore('rules', rule);
    setRules((prev) => [...prev, rule]);
    setNewRuleName('');
    setNewRulePattern('');
    setStatusBanner(`Added local rule "${rule.name}".`);
  }

  async function handleImportCommunity() {
    const entries = await parseCommunityBlocklist(
      communityImportText,
      'Offline Import'
    );
    for (const entry of entries) {
      await putInStore('communityHashes', entry);
    }
    setCommunityHashes((prev) => {
      const map = new Map(prev.map((x) => [x.sha256, x]));
      for (const e of entries) map.set(e.sha256, e);
      return Array.from(map.values());
    });
    setStatusBanner(
      `Hashed & imported ${entries.length} community entries into local IndexedDB.`
    );
  }

  async function handleSettingChange(patch: Partial<PrivacySettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    await saveSettings(next);
  }

  async function handleExportBackup() {
    const json = await exportAllLocalData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veilid-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleWipeAll() {
    await wipeAllLocalData();
    const seeded = await ensureSeededDatabase();
    setContacts(seeded.contacts);
    setBlocklist(seeded.blocklist);
    setRules(seeded.rules);
    setCommunityHashes(seeded.communityHashes);
    setCallLogs(seeded.callLogs);
    setSettings(seeded.settings);
    setVerdict(null);
    setStatusBanner('All local IndexedDB data wiped cleanly.');
  }

  async function handleCheckGitHubUpdates() {
    setUpdateChecking(true);
    setUpdateError(null);
    try {
      const [info] = await Promise.all([
        checkGitHubReleaseUpdate(githubRepo),
        refreshPwaServiceWorker().catch(() => false),
      ]);
      setUpdateInfo(info);
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : 'Failed to check GitHub releases.'
      );
    } finally {
      setUpdateChecking(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Shield size={22} />
          </div>
          <div>
            <h1>VeilID Caller ID</h1>
            <p>Zero-knowledge caller screening • Never asks for your details</p>
          </div>
        </div>

        <div className="privacy-pills">
          <span className="badge badge-emerald">
            <Lock size={12} /> No Account / No Sign-Up
          </span>
          <span className="badge badge-blue">
            <Database size={12} /> 100% Local IndexedDB
          </span>
          {updateInfo?.hasUpdate && (
            <button
              className="badge badge-amber"
              style={{ cursor: 'pointer' }}
              onClick={() => setActiveTab('privacy')}
            >
              <Download size={12} /> v{updateInfo.latestVersion} Available
            </button>
          )}
        </div>
      </header>

      <nav className="tabs" aria-label="Primary sections">
        <button
          className={`tab-btn ${activeTab === 'lookup' ? 'active' : ''}`}
          onClick={() => setActiveTab('lookup')}
        >
          <Search size={16} /> Lookup & Shield
        </button>
        <button
          className={`tab-btn ${activeTab === 'simulator' ? 'active' : ''}`}
          onClick={() => setActiveTab('simulator')}
        >
          <PhoneIncoming size={16} /> Call Simulator
        </button>
        <button
          className={`tab-btn ${activeTab === 'rules' ? 'active' : ''}`}
          onClick={() => setActiveTab('rules')}
        >
          <Ban size={16} /> Rules & Lists
        </button>
        <button
          className={`tab-btn ${activeTab === 'privacy' ? 'active' : ''}`}
          onClick={() => setActiveTab('privacy')}
        >
          <History size={16} /> Logs & Updates
        </button>
      </nav>

      {statusBanner && (
        <div
          className="card"
          style={{
            padding: '10px 14px',
            borderColor: 'rgba(16, 185, 129, 0.4)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: '0.85rem' }}>{statusBanner}</span>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setStatusBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'lookup' && (
        <section className="card">
          <h2 className="card-title">
            <Search size={18} /> Privacy-Preserving Number Lookup
          </h2>
          <p className="card-sub">
            Numbers are hashed locally with SHA-256. Only a 5-character prefix is
            checked against the k-anonymity bucket — your full number never leaves
            this device.
          </p>

          <form
            className="input-row"
            onSubmit={(e) => {
              e.preventDefault();
              void runLookup(lookupInput);
            }}
          >
            <input
              className="input"
              type="tel"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Enter phone number (e.g. +18005550199)"
              aria-label="Phone number to look up"
            />
            <button type="submit" className="btn btn-primary">
              <Shield size={16} /> Check Number
            </button>
          </form>

          <div className="preset-row">
            {DEMO_DIRECTORY_SOURCES.slice(0, 4).map((preset) => (
              <button
                key={preset.demoNumber}
                type="button"
                className="preset-chip"
                onClick={() => {
                  setLookupInput(preset.demoNumber);
                  void runLookup(preset.demoNumber);
                }}
              >
                {preset.demoNumber} ({preset.category})
              </button>
            ))}
            <button
              type="button"
              className="preset-chip"
              onClick={() => {
                setLookupInput('+2475550100');
                void runLookup('+2475550100');
              }}
            >
              +2475550100 (Wangiri Rule)
            </button>
          </div>

          {verdict && (
            <div className="verdict-box">
              <div className="verdict-header">
                <div>
                  <h3 className="verdict-title">{verdict.label}</h3>
                  <div className="list-item-sub">
                    {verdict.normalizedNumber || verdict.number} • Source:{' '}
                    {verdict.matchedBy}
                  </div>
                </div>
                <span className={getStatusBadgeClass(verdict.status)}>
                  {verdict.status.toUpperCase()} ({verdict.riskScore}/100)
                </span>
              </div>

              <div className="risk-bar-wrap">
                <div
                  className="risk-bar-fill"
                  style={{
                    width: `${verdict.riskScore}%`,
                    background: getRiskBarColor(verdict.riskScore),
                  }}
                />
              </div>

              <ul className="reasons-list">
                {verdict.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>

              {verdict.normalizedNumber && (
                <div className="input-row">
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => void handleBlockVerdictNumber(verdict)}
                  >
                    <Ban size={14} /> Block Locally
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setSimNumber(verdict.normalizedNumber);
                      void triggerIncomingCall(verdict.normalizedNumber);
                    }}
                  >
                    <PhoneIncoming size={14} /> Simulate Call
                  </button>
                </div>
              )}

              <CryptoTraceCard trace={verdict.cryptoTrace} />
            </div>
          )}
        </section>
      )}

      {activeTab === 'simulator' && (
        <section className="card">
          <h2 className="card-title">
            <PhoneIncoming size={18} /> Live Incoming Call Simulator
          </h2>
          <p className="card-sub">
            Test how VeilID screens incoming calls in real time using your local
            contacts, regex rules, imported blocklists, and k-anonymity buckets.
          </p>

          <form
            className="input-row"
            onSubmit={(e) => {
              e.preventDefault();
              void triggerIncomingCall(simNumber);
            }}
          >
            <input
              className="input"
              type="tel"
              value={simNumber}
              onChange={(e) => setSimNumber(e.target.value)}
              placeholder="Simulated caller number"
            />
            <button type="submit" className="btn btn-primary">
              <PhoneIncoming size={16} /> Ring Device
            </button>
          </form>

          <div className="preset-row">
            {DEMO_DIRECTORY_SOURCES.map((item) => (
              <button
                key={item.demoNumber}
                className="preset-chip"
                onClick={() => {
                  setSimNumber(item.demoNumber);
                  void triggerIncomingCall(item.demoNumber);
                }}
              >
                Ring: {item.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'rules' && (
        <>
          <div className="grid-2">
            <section className="card">
              <h2 className="card-title">
                <UserPlus size={18} /> Local Safe Contacts ({contacts.length})
              </h2>
              <p className="card-sub">
                Stored only in your browser IndexedDB. Never synced or uploaded.
              </p>

              <form className="list-stack" onSubmit={handleAddContact}>
                <input
                  className="input"
                  placeholder="Contact label (e.g. Dr. Patel)"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                />
                <div className="input-row">
                  <input
                    className="input"
                    placeholder="Phone (+14155550101)"
                    value={newContactNumber}
                    onChange={(e) => setNewContactNumber(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Plus size={14} /> Add
                  </button>
                </div>
              </form>

              <div className="list-stack" style={{ marginTop: 12 }}>
                {contacts.map((c) => (
                  <div key={c.id} className="list-item">
                    <div className="list-item-main">
                      <span className="list-item-title">{c.name}</span>
                      <span className="list-item-sub">{c.normalizedNumber}</span>
                    </div>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={async () => {
                        await deleteFromStore('contacts', c.id);
                        setContacts((p) => p.filter((x) => x.id !== c.id));
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="card">
              <h2 className="card-title">
                <Ban size={18} /> Personal Blocklist ({blocklist.length})
              </h2>
              <p className="card-sub">
                Numbers you blocked locally. Always rejected with 100/100 risk.
              </p>

              <div className="list-stack">
                {blocklist.length === 0 && (
                  <span className="list-item-sub">No blocked numbers yet.</span>
                )}
                {blocklist.map((b) => (
                  <div key={b.id} className="list-item">
                    <div className="list-item-main">
                      <span className="list-item-title">
                        {b.normalizedNumber}
                      </span>
                      <span className="list-item-sub">{b.reason}</span>
                    </div>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        await deleteFromStore('blocklist', b.id);
                        setBlocklist((p) => p.filter((x) => x.id !== b.id));
                      }}
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="card">
            <h2 className="card-title">
              <ShieldAlert size={18} /> Local Spam & Pattern Rules ({rules.length})
            </h2>
            <p className="card-sub">
              Evaluate suspicious patterns offline using local regular
              expressions and optional neighbor-spoofing detection.
            </p>

            <div className="input-row" style={{ marginBottom: 14 }}>
              <input
                className="input"
                placeholder="Optional neighbor-spoof prefix (e.g. +1555)"
                value={settings.neighborSpoofPrefix}
                onChange={(e) =>
                  void handleSettingChange({
                    neighborSpoofPrefix: e.target.value,
                  })
                }
              />
            </div>

            <div className="list-stack" style={{ marginBottom: 14 }}>
              {rules.map((rule) => (
                <div key={rule.id} className="list-item">
                  <div className="list-item-main">
                    <span className="list-item-title">{rule.name}</span>
                    <span className="list-item-sub">
                      {rule.description} • Pattern: <code>{rule.pattern}</code>
                    </span>
                  </div>
                  <button
                    className={`btn btn-sm ${
                      rule.enabled ? 'btn-primary' : 'btn-secondary'
                    }`}
                    onClick={() => void handleToggleRule(rule)}
                  >
                    {rule.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>

            <form className="input-row" onSubmit={handleAddRule}>
              <input
                className="input"
                placeholder="New rule name"
                value={newRuleName}
                onChange={(e) => setNewRuleName(e.target.value)}
              />
              <input
                className="input"
                placeholder="Regex (e.g. ^\+1900\d+)"
                value={newRulePattern}
                onChange={(e) => setNewRulePattern(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary">
                <Plus size={15} /> Add Rule
              </button>
            </form>
          </section>

          <section className="card">
            <h2 className="card-title">
              <Upload size={18} /> Offline Community Blocklist Import (
              {communityHashes.length} hashes)
            </h2>
            <p className="card-sub">
              Paste CSV, TXT, or JSON of numbers or SHA-256 digests. Numbers are
              immediately hashed locally into SHA-256 before storage.
            </p>
            <textarea
              className="textarea"
              value={communityImportText}
              onChange={(e) => setCommunityImportText(e.target.value)}
            />
            <div style={{ marginTop: 10 }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => void handleImportCommunity()}
              >
                <Upload size={14} /> Hash & Import Locally
              </button>
            </div>
          </section>
        </>
      )}

      {activeTab === 'privacy' && (
        <>
          <section className="card">
            <h2 className="card-title">
              <Github size={18} /> Auto-Update & Download via GitHub (v
              {APP_VERSION})
            </h2>
            <p className="card-sub">
              Checks public GitHub Releases anonymously (no cookies, no user ID,
              no telemetry) and refreshes the offline PWA Service Worker.
            </p>

            <div className="input-row" style={{ marginBottom: 12 }}>
              <input
                className="input"
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                placeholder="owner/repo (e.g. S-IndiA/veilid-caller-id)"
              />
              <button
                className="btn btn-primary"
                disabled={updateChecking}
                onClick={() => void handleCheckGitHubUpdates()}
              >
                <RefreshCw size={15} />
                {updateChecking ? 'Checking…' : 'Check GitHub Updates'}
              </button>
            </div>

            {updateError && (
              <div className="verdict-box" style={{ borderColor: 'var(--amber)' }}>
                <span style={{ fontSize: '0.86rem', color: 'var(--amber)' }}>
                  {updateError}
                </span>
              </div>
            )}

            {updateInfo && (
              <div className="verdict-box">
                <div className="verdict-header">
                  <div>
                    <h3 className="verdict-title">
                      {updateInfo.hasUpdate
                        ? `New Release v${updateInfo.latestVersion} Available`
                        : `You are up to date (v${updateInfo.currentVersion})`}
                    </h3>
                    <div className="list-item-sub">
                      Published:{' '}
                      {new Date(updateInfo.publishedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span
                    className={
                      updateInfo.hasUpdate
                        ? 'badge badge-amber'
                        : 'badge badge-emerald'
                    }
                  >
                    <CheckCircle2 size={12} /> v{updateInfo.latestVersion}
                  </span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                  {updateInfo.releaseNotes}
                </p>
                {updateInfo.downloadUrl && (
                  <a
                    className="btn btn-primary btn-sm"
                    href={updateInfo.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Download size={14} /> Download Release from GitHub
                  </a>
                )}
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">
              <Lock size={18} /> Privacy Controls & Local Storage
            </h2>
            <p className="card-sub">
              VeilID never asks for your phone number, email, or name. Toggle
              k-anonymity lookup or export/wipe your local IndexedDB at any time.
            </p>

            <div className="list-stack" style={{ marginBottom: 14 }}>
              <div className="list-item">
                <div className="list-item-main">
                  <span className="list-item-title">
                    k-Anonymity Prefix Lookup
                  </span>
                  <span className="list-item-sub">
                    Only sends 5-char SHA-256 prefix; disable for 100% air-gapped
                    mode.
                  </span>
                </div>
                <button
                  className={`btn btn-sm ${
                    settings.kAnonymityLookupEnabled
                      ? 'btn-primary'
                      : 'btn-secondary'
                  }`}
                  onClick={() =>
                    void handleSettingChange({
                      kAnonymityLookupEnabled:
                        !settings.kAnonymityLookupEnabled,
                    })
                  }
                >
                  {settings.kAnonymityLookupEnabled ? 'Enabled' : 'Offline Only'}
                </button>
              </div>

              <div className="list-item">
                <div className="list-item-main">
                  <span className="list-item-title">
                    Auto-Block High-Risk Calls (≥ {settings.highRiskThreshold})
                  </span>
                  <span className="list-item-sub">
                    Automatically marks high-risk matches as blocked.
                  </span>
                </div>
                <button
                  className={`btn btn-sm ${
                    settings.autoBlockHighRisk ? 'btn-primary' : 'btn-secondary'
                  }`}
                  onClick={() =>
                    void handleSettingChange({
                      autoBlockHighRisk: !settings.autoBlockHighRisk,
                    })
                  }
                >
                  {settings.autoBlockHighRisk ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>

            <div className="input-row">
              <button
                className="btn btn-secondary"
                onClick={() => void handleExportBackup()}
              >
                <Download size={15} /> Export Local JSON Backup
              </button>
              <button
                className="btn btn-danger"
                onClick={() => void handleWipeAll()}
              >
                <Trash2 size={15} /> Wipe All Local Data
              </button>
            </div>
          </section>

          <section className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <h2 className="card-title" style={{ margin: 0 }}>
                <History size={18} /> Local Call & Lookup Log ({callLogs.length})
              </h2>
              {callLogs.length > 0 && (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={async () => {
                    await clearStore('callLogs');
                    setCallLogs([]);
                  }}
                >
                  Clear Log
                </button>
              )}
            </div>

            <div className="list-stack">
              {callLogs.length === 0 && (
                <span className="list-item-sub">No local lookups or calls yet.</span>
              )}
              {callLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="list-item">
                  <div className="list-item-main">
                    <span className="list-item-title">
                      {log.label} ({log.normalizedNumber})
                    </span>
                    <span className="list-item-sub">
                      {log.disposition.toUpperCase()} •{' '}
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <span className={getStatusBadgeClass(log.status)}>
                    {log.status} ({log.riskScore})
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {incomingCall && (
        <CallSimulatorModal
          verdict={incomingCall}
          onAccept={() => void handleCallDisposition('accepted')}
          onDecline={() => void handleCallDisposition('declined')}
          onBlock={() => void handleCallDisposition('blocked')}
        />
      )}
    </div>
  );
}
