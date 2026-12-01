import { Lock, ShieldCheck } from 'lucide-react';
import type { CryptoTrace } from '../types/caller';

interface CryptoTraceCardProps {
  trace: CryptoTrace;
}

export function CryptoTraceCard({ trace }: CryptoTraceCardProps) {
  if (!trace.sha256Full) return null;

  return (
    <div className="crypto-card">
      <div className="crypto-card-header">
        <span className="crypto-title">
          <Lock size={15} />
          k-Anonymity Cryptographic Proof
        </span>
        <span className="badge badge-emerald">
          <ShieldCheck size={12} /> Full Number Never Leaves Device
        </span>
      </div>

      <div className="crypto-grid">
        <div className="crypto-row">
          <span className="crypto-label">Normalized E.164</span>
          <code className="crypto-val">{trace.normalizedNumber}</code>
        </div>
        <div className="crypto-row">
          <span className="crypto-label">5-Char Prefix (Bucket Key)</span>
          <code className="crypto-val prefix-highlight">{trace.prefixSent}</code>
        </div>
        <div className="crypto-row">
          <span className="crypto-label">59-Char Suffix (Local Only)</span>
          <code className="crypto-val muted-mono">
            {trace.suffixKeptLocal.slice(0, 24)}…
          </code>
        </div>
        <div className="crypto-row">
          <span className="crypto-label">Bucket Candidates Checked</span>
          <code className="crypto-val">{trace.bucketCandidatesChecked}</code>
        </div>
      </div>
    </div>
  );
}
